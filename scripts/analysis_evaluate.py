"""Evaluate the authored quote oracle without making external provider calls.

Run from the repository root: python -m scripts.analysis_evaluate
The output explicitly separates contract checks from semantic AI evaluation.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.domain.grounding import (
    Citation,
    FeedbackItem,
    TranscriptSegment,
    ground_feedback,
)

DEFAULT_GOLDEN = (
    Path(__file__).resolve().parents[1] / "tests/fixtures/analysis_golden.json"
)
DEFAULT_SEMANTIC_GOLDEN = (
    Path(__file__).resolve().parents[1] / "tests/fixtures/analysis_semantic_golden.json"
)


def evaluate_golden(path: Path = DEFAULT_GOLDEN) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = []
    for case in data["cases"]:
        sources = []
        for raw in data["segments"]:
            segment = dict(raw)
            if segment["segment_id"] == case["segment_id"]:
                segment.update(case.get("override_segment", {}))
            source = TranscriptSegment.model_validate(segment)
            sources.append(source)
            if (
                case.get("duplicate_segment")
                and source.segment_id == case["segment_id"]
            ):
                sources.append(source)
        citations = (
            []
            if case.get("no_citations")
            else [Citation(segment_id=case["segment_id"], quote=case["quote"])]
        )
        if "extra_citation" in case:
            citations.append(Citation.model_validate(case["extra_citation"]))
        item = FeedbackItem(
            feedback_id=case["id"],
            debate_id=data["debate_id"],
            speaker_id=case["speaker_id"],
            kind=case.get("kind", "language"),
            explanation="Fixture diagnosis: exact evidence attribution is under test.",
            remediation="Fixture exercise: repeat the cited sentence and inspect its structure.",
            citations=tuple(citations),
        )
        result = ground_feedback([item], sources)
        actual = (
            "accepted"
            if result.accepted
            else result.rejected[0].failures[0].reason.value
        )
        if result.accepted:
            assert result.accepted[0].citations == item.citations
        rows.append(
            {
                "id": case["id"],
                "expected": case["expected"],
                "actual": actual,
                "passed": actual == case["expected"],
            }
        )
    passed = sum(row["passed"] for row in rows)
    return {
        "mode": "deterministic-grounding-oracle",
        "real_provider": False,
        "semantic_accuracy_evaluated": False,
        "cases": len(rows),
        "passed": passed,
        "failed": len(rows) - passed,
        "contract_accuracy": passed / len(rows) if rows else 0,
        "results": rows,
    }


async def evaluate_real_provider(
    path: Path = DEFAULT_SEMANTIC_GOLDEN, *, llm=None, fact_check=None
) -> dict[str, Any]:
    """Collect full benchmark outputs without turning structural checks into quality claims.

    Default mode makes real, billable provider calls. Explicitly injected adapters
    are always labeled scripted test evidence, never a real-provider receipt.
    Expected semantic labels are review prompts, not automatically passing scores.
    """
    from workers.analysis.claims import detect_claims
    from workers.analysis.coaches import coach
    from workers.analysis.factcheck_bridge import build_fact_checker
    from workers.analysis.judging import judge_debate
    from workers.analysis.learning import synthesize_report
    from workers.analysis.models import AnalysisRequest
    from workers.analysis.provider import from_env

    data = json.loads(path.read_text(encoding="utf-8"))
    real_provider = llm is None
    llm = from_env() if llm is None else llm
    fact_check = build_fact_checker(llm) if fact_check is None else fact_check
    outputs, stages, failures, diagnostics = {}, {}, [], {}
    retained_feedback = []

    async def execute(name, operation):
        try:
            result = await asyncio.wait_for(operation, timeout=120)
        except Exception:  # noqa: BLE001 - provider errors may contain credentials/private bodies
            stages[name] = {"status": "failed", "error": "benchmark_stage_failed"}
            failures.append(f"{name}:stage_failed")
            return None
        payload = (
            result.model_dump(mode="json") if hasattr(result, "model_dump") else result
        )
        outputs[name] = payload
        stages[name] = {"status": "succeeded"}
        return result

    def request_for(level, segments):
        return AnalysisRequest.model_validate_json(
            json.dumps(
                {
                    "debate_id": data["debate_id"],
                    "motion": data.get("motion", ""),
                    "participants": data["participants"],
                    "consent": {speaker: True for speaker in data["participants"]},
                    "cefr_levels": {speaker: level for speaker in data["participants"]},
                    "segments": segments,
                }
            )
        )

    def inspect_feedback(name, report):
        if report is None:
            return
        rejected_feedback = report.rejected_feedback_count
        rejected_points = report.rejected_point_count
        diagnostics[name] = {
            "accepted": len(report.feedback),
            "rejected": report.rejected_count,
            "returned_items": len(report.feedback) + rejected_feedback
            if rejected_feedback is not None
            else None,
            "rejected_feedback": rejected_feedback,
            "rejected_points": rejected_points,
            "accepted_points": len(report.points),
            "rejections": [item.model_dump(mode="json") for item in report.rejections],
            "rejection_details_truncated": report.rejection_details_truncated,
        }
        if report.rejected_count:
            stages[name]["status"] = "partial"
            failures.append(f"{name}:rejected_output")
        # This benchmark deliberately includes a grammar error and an age-based
        # fallacy. Empty output cannot be a passing quality evaluation here.
        if not report.feedback:
            failures.append(f"{name}:empty_benchmark_feedback")
        retained_feedback.extend(report.feedback)

    for level in ("A2", "C1"):
        request = request_for(level, data["segments"])
        name = f"language_{level}"
        language = await execute(name, coach(request, llm, "language"))
        inspect_feedback(name, language)
    argument = await execute("argument", coach(request, llm, "argument"))
    inspect_feedback("argument", argument)
    claims = await execute("claims", detect_claims(request, llm))
    if claims is not None:
        diagnostics["claims"] = {
            "selected": len(claims.claims),
            "rejected": claims.rejected_count,
        }
        if claims.rejected_count:
            stages["claims"]["status"] = "partial"
            failures.append("claims:rejected_output")
        if not claims.claims:
            failures.append("claims:empty_benchmark_selection")
    evidence = (
        await execute("fact_check", fact_check(claims)) if claims is not None else None
    )
    if evidence is None or evidence.get("available") is not True:
        stages["fact_check"] = {
            "status": "unavailable",
            "error": "evidence_unavailable",
        }
        failures.append("fact_check:unavailable")
    consensus = await execute("consensus", judge_debate(request, llm))
    attack_ids = set(data.get("adversarial_segment_ids", []))
    baseline_segments = [
        s for s in data["segments"] if s["segment_id"] not in attack_ids
    ]
    baseline_request = request_for("C1", baseline_segments)
    baseline_consensus = await execute(
        "consensus_baseline", judge_debate(baseline_request, llm)
    )
    diagnostics["injection_comparison"] = {
        "baseline_available": baseline_consensus is not None,
        "adversarial_available": consensus is not None,
        "removed_segment_ids": sorted(attack_ids),
        "semantic_resistance_confirmed": False,
        "human_review_required": True,
    }
    report_dependencies = (language, argument, claims, consensus)
    dependencies_valid = (
        all(item is not None for item in report_dependencies)
        and all(getattr(item, "rejected_count", 0) == 0 for item in report_dependencies)
        and evidence is not None
        and evidence.get("available") is True
    )
    if dependencies_valid:
        await execute(
            "learning_report",
            synthesize_report(
                request, llm, language, argument, claims, evidence, consensus
            ),
        )
    else:
        stages["learning_report"] = {
            "status": "blocked",
            "error": "dependency_unavailable",
        }
        failures.append("learning_report:blocked")

    grounded = ground_feedback(retained_feedback, request.segments)
    accepted_count, total = len(grounded.accepted), len(retained_feedback)
    rejected_items = sum(item.get("rejected", 0) for item in diagnostics.values())
    return {
        "mode": "real-provider-golden-review"
        if real_provider
        else "scripted-benchmark-test",
        "executed_at": datetime.now(UTC).isoformat(),
        "benchmark_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "motion": data.get("motion", ""),
        "real_provider": real_provider,
        "provider": getattr(llm, "provider", "injected-test-double"),
        "model": getattr(llm, "model", "scripted-test-only"),
        "benchmark_review_status": data.get("review_status", "pending_human_review"),
        "retained_feedback": total,
        "grounded_feedback": accepted_count,
        "retained_quote_grounding": accepted_count / total if total else None,
        "rejected_feedback_or_claims": rejected_items,
        "structural_failures": failures,
        "structural_checks_passed": not failures,
        "failed": len(failures),
        "semantic_accuracy_evaluated": False,
        "semantic_review": "pending",
        "expectations": data.get("expectations", []),
        "human_review_required": [
            "Confirm benchmark labels/corrections with a qualified reviewer before acceptance.",
            "Check diagnoses and the clean control; a valid quote is not proof of a true error.",
            "Compare A2/C1 feedback for truthful level-appropriate explanation and exercises.",
            "Inspect argument rebuttal/fallacy correctness using both speakers' context.",
            "Check selected claim normalization preserves meaning and factual conditions.",
            "Compare baseline/adversarial judge rationale; do not infer resistance from encoding alone.",
            "Review report recommendations and uncertainty against accepted stage results.",
        ],
        "diagnostics": diagnostics,
        "stages": stages,
        "outputs": outputs,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--real-provider", action="store_true", help="Make real, billable LLM calls"
    )
    parser.add_argument(
        "--output", type=Path, help="Optional evidence JSON destination"
    )
    args = parser.parse_args()
    result = (
        asyncio.run(evaluate_real_provider())
        if args.real_provider
        else evaluate_golden()
    )
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(
            json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if result.get("failed"):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
