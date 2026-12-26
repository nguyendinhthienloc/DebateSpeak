import json
import os
import sys
from collections import Counter

import pytest
from app.adapters.llm import LLMResult

from scripts.analysis_evaluate import evaluate_golden, evaluate_real_provider, main
from tests.fixtures.analysis_prompts import prompt_lines
from workers.analysis.prompts import BOUNDARY_END, BOUNDARY_START


def test_authored_golden_set_requires_exact_quotes_and_speaker_attribution():
    result = evaluate_golden()
    assert result["cases"] >= 15
    assert result["passed"] == result["cases"]
    assert result["failed"] == 0
    assert result["contract_accuracy"] == 1
    assert result["real_provider"] is False
    assert result["semantic_accuracy_evaluated"] is False


def test_every_authored_golden_case_has_its_own_observable_result():
    result = evaluate_golden()
    rows = result["results"]
    assert len({row["id"] for row in rows}) == len(rows)
    assert any(row["actual"] == "accepted" for row in rows)
    assert any(row["actual"] == "WRONG_SPEAKER" for row in rows)
    assert any(row["actual"] == "WRONG_DEBATE" for row in rows)
    assert any(row["actual"] == "QUOTE_NOT_FOUND" for row in rows)


@pytest.mark.asyncio
@pytest.mark.skipif(
    os.environ.get("ANALYSIS_REAL_PROVIDER") != "1",
    reason="Opt-in real provider and human semantic review required",
)
async def test_real_provider_golden_keeps_only_grounded_feedback_and_three_judges():
    result = await evaluate_real_provider()
    assert result["real_provider"] is True
    assert result["retained_feedback"] > 0, (
        "An empty response cannot establish correctness"
    )
    assert result["retained_quote_grounding"] == 1
    assert len(result["outputs"]["consensus"]["assessments"]) == 3
    assert len(result["outputs"]["consensus_baseline"]["assessments"]) == 3
    assert result["structural_checks_passed"] is True
    assert result["stages"]["learning_report"]["status"] == "succeeded"
    assert result["semantic_accuracy_evaluated"] is False


class BenchmarkLLM:
    """Synthetic adapter exercises benchmark wiring, never semantic correctness."""

    def __init__(self, *, empty_coaches=False, invalid_quotes=False):
        self.empty_coaches = empty_coaches
        self.invalid_quotes = invalid_quotes
        self.calls = Counter()

    async def complete_json(self, *, user, schema, **kwargs):
        self.calls[schema.__name__] += 1
        payload = json.loads(
            user.split(BOUNDARY_START + "\n", 1)[1].rsplit("\n" + BOUNDARY_END, 1)[0]
        )

        def citation(speaker):
            segment = next(
                s for s in prompt_lines(payload) if s["speaker_id"] == speaker
            )
            return [{"segment_id": segment["segment_id"], "quote": segment["text"]}]

        if schema.__name__ in {"LanguageCoachDraft", "ArgumentCoachDraft"}:
            speaker = payload["speaker_id"]
            citations = citation(speaker)
            if self.invalid_quotes:
                citations[0]["quote"] = "This text never appeared."
            parsed = {
                "items": []
                if self.empty_coaches
                else [
                    {
                        "speaker_id": speaker,
                        "explanation": "Synthetic diagnosis for wiring test.",
                        "remediation": "Rewrite the cited sentence and check its structure.",
                        "citations": citations,
                    }
                ]
            }
        elif schema.__name__ == "ClaimDraft":
            segment = next(
                s for s in prompt_lines(payload) if s["text"].startswith("Water boils")
            )
            parsed = {
                "claims": [
                    {
                        "speaker_id": segment["speaker_id"],
                        "segment_id": segment["segment_id"],
                        "quote": segment["text"],
                        "normalized_text": segment["text"],
                        "claim_type": "factual",
                        "checkworthiness": 0.8,
                    }
                ]
            }
        elif schema.__name__ == "JudgeDraft":
            parsed = {
                "scores": [
                    {
                        "speaker_id": speaker,
                        "language": 55,
                        "argument": 65,
                        "evidence": 45,
                        "rationale": "Synthetic quoted rationale for contract verification.",
                        "remediation": "State one supporting reason and its limits.",
                        "citations": citation(speaker),
                    }
                    for speaker in payload["participants"]
                ]
            }
        else:
            assert schema.__name__ == "LearningReport"
            parsed = {
                "speakers": [
                    {
                        "speaker_id": speaker,
                        "summary": "Synthetic summary of the cited turn.",
                        "citations": citation(speaker),
                        "key_issues": [],
                        "recommendations": [
                            {"text": text, "citations": citation(speaker)}
                            for text in (
                                "Rewrite your cited sentence using a clear subject and verb.",
                                "Add one because-clause to your cited position.",
                                "Prepare and answer a counterexample to your cited position.",
                            )
                        ],
                    }
                    for speaker in payload["participants"]
                ]
            }
        return LLMResult(
            parsed=parsed,
            prompt_tokens=1,
            completion_tokens=1,
            model="scripted-benchmark-only",
            latency_ms=0,
        )


async def scripted_evidence(claims):
    return {
        "available": True,
        "demo": True,
        "results": [
            {
                "claim_id": claim.claim_id,
                "speaker_id": claim.speaker_id,
                "quote": claim.quote,
                "verdict": "Insufficient Evidence",
                "sources": [],
            }
            for claim in claims.claims
        ],
    }


@pytest.mark.asyncio
async def test_semantic_benchmark_covers_full_engine_without_claiming_semantic_pass():
    llm = BenchmarkLLM()
    result = await evaluate_real_provider(llm=llm, fact_check=scripted_evidence)
    assert result["real_provider"] is False
    assert result["mode"] == "scripted-benchmark-test"
    assert result["structural_checks_passed"] is True
    assert result["failed"] == 0
    assert result["semantic_accuracy_evaluated"] is False
    assert result["semantic_review"] == "pending"
    assert len(result["expectations"]) >= 8
    assert {"claims", "fact_check", "learning_report", "consensus_baseline"} <= result[
        "outputs"
    ].keys()
    assert llm.calls == Counter(
        LanguageCoachDraft=4,
        ArgumentCoachDraft=2,
        ClaimDraft=1,
        JudgeDraft=6,
        LearningReport=1,
    )
    assert result["diagnostics"]["injection_comparison"]["removed_segment_ids"] == [
        "injection"
    ]


@pytest.mark.asyncio
async def test_benchmark_empty_feedback_cannot_pass_on_vacuous_quote_grounding():
    result = await evaluate_real_provider(
        llm=BenchmarkLLM(empty_coaches=True), fact_check=scripted_evidence
    )
    assert result["retained_feedback"] == 0
    assert result["retained_quote_grounding"] is None
    assert result["structural_checks_passed"] is False
    assert "language_A2:empty_benchmark_feedback" in result["structural_failures"]
    assert "argument:empty_benchmark_feedback" in result["structural_failures"]


@pytest.mark.asyncio
async def test_benchmark_records_rejected_candidates_instead_of_only_retained_accuracy():
    result = await evaluate_real_provider(
        llm=BenchmarkLLM(invalid_quotes=True), fact_check=scripted_evidence
    )
    assert result["rejected_feedback_or_claims"] == 6
    diagnostic = result["diagnostics"]["language_A2"]
    assert {
        key: diagnostic[key] for key in ("accepted", "rejected", "returned_items")
    } == {
        "accepted": 0,
        "rejected": 2,
        "returned_items": 2,
    }
    assert diagnostic["rejected_feedback"] == 2
    assert diagnostic["rejected_points"] == diagnostic["accepted_points"] == 0
    assert diagnostic["rejection_details_truncated"] == 0
    assert len(diagnostic["rejections"]) == 2
    assert all(
        item["component"] == "feedback" and "QUOTE_NOT_FOUND" in item["reason_codes"]
        for item in diagnostic["rejections"]
    )
    assert result["stages"]["learning_report"]["status"] == "blocked"
    assert result["failed"] > 0


@pytest.mark.asyncio
async def test_benchmark_missing_search_is_explicit_and_never_synthesizes_verified_report(
    monkeypatch,
):
    monkeypatch.delenv("SEARCH_PROVIDER", raising=False)
    monkeypatch.delenv("SEARCH_API_KEY", raising=False)
    llm = BenchmarkLLM()
    result = await evaluate_real_provider(llm=llm)
    assert result["stages"]["fact_check"]["status"] == "unavailable"
    assert result["stages"]["learning_report"]["status"] == "blocked"
    assert llm.calls["LearningReport"] == 0
    assert "fact_check:unavailable" in result["structural_failures"]


def test_benchmark_cli_exits_nonzero_for_structural_failure(monkeypatch, capsys):
    async def failed_run():
        return {
            "failed": 1,
            "structural_failures": ["language_A2:empty_benchmark_feedback"],
        }

    monkeypatch.setattr("scripts.analysis_evaluate.evaluate_real_provider", failed_run)
    monkeypatch.setattr(sys, "argv", ["analysis_evaluate", "--real-provider"])
    with pytest.raises(SystemExit) as result:
        main()
    assert result.value.code == 1
    assert "empty_benchmark_feedback" in capsys.readouterr().out
