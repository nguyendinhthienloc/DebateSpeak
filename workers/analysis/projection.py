"""Caller-only report mapping for the proposed web/AI_HANDOFF contract.

This is the trusted backend-to-UI boundary, not room membership authentication.
The HTTP backend must derive viewer_id from its authenticated user, never accept
it directly from an untrusted browser. Missing measurements remain absent/null.
"""

import hashlib

from .coaches import (
    ARGUMENT_KINDS,
    CEFR_NOTE_LIMITS,
    LANGUAGE_KINDS,
    checked_evidence,
    language_evidence_allowed,
)
from .factcheck_bridge import CHECK_FAILED
from .models import (
    AnalysisRequest,
    CoachReport,
    ConsensusReport,
    Evidence,
    LearningReport,
)
from .pipeline import dependency_ready, speakers_without_items

ARGUMENT_DIMENSIONS = (
    "ARGUMENT_QUALITY",
    "RELEVANCE",
    "EVIDENCE",
    "REASONING",
    "REBUTTAL",
    "COUNTERARGUMENTS",
)
LANGUAGE_DIMENSIONS = ("GRAMMAR", "VOCABULARY", "FLUENCY", "CLARITY")
METRIC_NAMES = (
    "words",
    "words_per_minute",
    "fillers_per_100_words",
    "pauses",
    "longest_pause_ms",
    "talk_share",
    "lexical_diversity",
    "words_per_sentence",
)

PARTS = ("summary", "language", "argument", "evidence", "practice")

NO_SOURCES_BECAUSE = {
    "opinion": "OPINION",
    "prediction": "PREDICTION",
    "no sources": "NO_RESULTS",
}


def project_feedback(record: dict, viewer_id: str) -> dict:
    """Return only the named participant's report, with honest part statuses.

    A succeeded generic old-schema coach is not enough to claim structured note
    kinds or point outcomes were assessed. No speech metrics are guessed from
    typed text. Callers can integrate Khoa's genuinely measured metrics later.
    """
    request = AnalysisRequest.model_validate(record["request"])
    if viewer_id not in request.participants:
        raise PermissionError("viewer is not a participant in this analysis")
    stages = record["stages"]
    unfinished = record["status"] in {"queued", "running"}

    def status(name):
        waiting = {"pending", "running", "blocked", "partial"}
        if record["status"] == "queued":
            waiting = waiting | {"failed"}  # A retry will run it again.
        if unfinished and stages[name]["status"] in waiting:
            return {"status": "PROCESSING"}
        return {"status": "UNAVAILABLE"}

    def usable(name):
        # While another try is coming, a partial stage must not look final: the API
        # saves a report as soon as no part is being written.
        return stages[name]["status"] == "succeeded" or (
            not unfinished and dependency_ready(name, stages[name])
        )

    def valid_quote(evidence, speaker=viewer_id, language=False):
        citations = [evidence]
        return checked_evidence(request, speaker, citations) and (
            not language or language_evidence_allowed(request, citations)
        )

    def quote(citation):
        return {"line_id": citation.segment_id, "text": citation.quote}

    result = {
        "motion": request.motion,
        "can_retry": record["status"] in {"partial", "failed"}
        and record.get("error") != "recovery_exhausted",
        "demo": bool(record.get("demo", False)),
        "summary": status("report"),
        "language": status("language"),
        "argument": status("argument"),
        "evidence": status("fact_check"),
        "practice": status("report"),
    }
    # The current frontend has no visual demo treatment. Fail closed instead of
    # showing a scripted learner assessment as if it were provider-backed.
    if result["demo"] or record["status"] in {
        "cancelled",
        "expired",
        "execution_conflict",
    }:
        for part in PARTS:
            result[part] = {"status": "UNAVAILABLE"}
        return result

    coaches = {}
    notes_by_id = {}
    for kind in ("language", "argument"):
        if not usable(kind) or viewer_id in speakers_without_items(
            stages[kind]["output"]
        ):
            continue
        report = CoachReport.model_validate(stages[kind]["output"])
        coaches[kind] = report
        owned = [item for item in report.feedback if item.speaker_id == viewer_id]
        allowed = LANGUAGE_KINDS if kind == "language" else ARGUMENT_KINDS
        # Untyped old output must not be labelled a grammar/fallacy finding by
        # inference from prose. The frontend needs explicit assessed note kinds.
        if any(
            report.note_kinds.get(item.feedback_id) not in allowed for item in owned
        ):
            continue
        notes = []
        for item in owned[: CEFR_NOTE_LIMITS[request.cefr_levels[viewer_id]]]:
            if not item.citations or not all(
                valid_quote(Evidence(**c.model_dump()), language=kind == "language")
                for c in item.citations
            ):
                continue
            note = {
                "id": item.feedback_id,
                "kind": report.note_kinds[item.feedback_id],
                "quote": quote(item.citations[0]),
                "problem": item.explanation,
                "repair": item.remediation,
            }
            notes.append(note)
        if kind == "language":
            result[kind] = {
                "status": "READY",
                "metrics": {name: None for name in METRIC_NAMES},
                "notes": notes,
                "scores": [],
            }
        elif report.points_assessed:
            points = []
            opponent = next(s for s in request.participants if s != viewer_id)
            for point in report.points:
                if point.speaker_id != viewer_id or not valid_quote(point.quote):
                    continue
                if point.outcome != "NO_ANSWER" and (
                    point.answer is None or not valid_quote(point.answer, opponent)
                ):
                    continue
                if point.outcome == "NO_ANSWER" and point.answer is not None:
                    continue
                points.append(
                    {
                        "id": point.point_id,
                        "quote": quote(point.quote),
                        "outcome": point.outcome,
                        "answer": quote(point.answer) if point.answer else None,
                        "comment": point.comment,
                    }
                )
            result[kind] = {"status": "READY", "points": points, "notes": notes}
        if result[kind]["status"] == "READY":
            notes_by_id.update({item["id"]: item for item in notes})

    consensus = None
    if stages["judge"]["status"] == "succeeded":
        consensus = ConsensusReport.model_validate(stages["judge"]["output"])
        own_score = next(
            (s for s in consensus.speakers if s.speaker_id == viewer_id), None
        )
        if own_score:
            scores = {
                d.name: {
                    "name": d.name,
                    "score": d.score,
                    "reason": d.reason,
                    "contested": d.contested,
                }
                for d in own_score.dimensions
                if d.score is not None
            }
            if result["language"]["status"] == "READY":
                result["language"]["scores"] = [
                    scores[name]
                    for name in LANGUAGE_DIMENSIONS
                    if name in scores and name != "FLUENCY"
                ]
        else:
            scores = {}
    else:
        scores = {}

    report_waiting = record["status"] in {"queued", "running"} and any(
        stage["status"] != "succeeded" for stage in stages.values()
    )
    if report_waiting:
        # A retained report may be rewritten by this retry. Keep the backend
        # from saving it as finished, while still exposing completed evidence.
        result["summary"] = {"status": "PROCESSING"}
        result["practice"] = {"status": "PROCESSING"}
    elif stages["report"]["status"] == "succeeded":
        report = LearningReport.model_validate(stages["report"]["output"])
        own = next((s for s in report.speakers if s.speaker_id == viewer_id), None)
        if own and all(valid_quote(c) for c in own.citations):
            if consensus:
                result["summary"] = {
                    "status": "READY",
                    "text": own.summary,
                    "judge": "DebateSpeak grounded judge v1",
                    "evaluators": len(consensus.assessments),
                    "scores": [
                        scores[name] for name in ARGUMENT_DIMENSIONS if name in scores
                    ],
                }
            drills = []
            for index, item in enumerate(own.recommendations):
                if item.note_id not in notes_by_id or not all(
                    valid_quote(c) for c in item.citations
                ):
                    continue
                identity = f"{record['job_id']}:{viewer_id}:{index}:{item.note_id}"
                drills.append(
                    {
                        "id": hashlib.sha256(identity.encode()).hexdigest()[:24],
                        "title": f"Practice {notes_by_id[item.note_id]['kind'].lower().replace('_', ' ')}",
                        "task": item.text,
                        "note_id": item.note_id,
                    }
                )
            # No linked drill is an unavailable feature, rather than a false
            # assertion that practice analysis ran and prescribed nothing.
            if drills:
                result["practice"] = {"status": "READY", "drills": drills}

    if usable("fact_check") and stages["claims"]["status"] == "succeeded":
        source_claims = {c["claim_id"]: c for c in stages["claims"]["output"]["claims"]}
        claims = []
        for item in stages["fact_check"]["output"].get("results", []):
            source = source_claims.get(item["claim_id"])
            if (
                not source
                or source["speaker_id"] != viewer_id
                or item["status"] == "not_selected"
            ):
                continue
            citation = Evidence(segment_id=source["segment_id"], quote=source["quote"])
            if (
                not valid_quote(citation)
                or item["quote"] != source["quote"]
                or item["speaker_id"] != viewer_id
            ):
                continue
            assessments = []
            for by, prefix in (("EVALUATOR", "evaluator"), ("SKEPTIC", "skeptic")):
                if item.get(f"{prefix}_verdict") is not None:
                    assessments.append(
                        {
                            "by": by,
                            "verdict": item[f"{prefix}_verdict"]
                            .upper()
                            .replace(" ", "_"),
                            "reason": item.get(f"{prefix}_rationale") or "",
                        }
                    )
            verdict = item["verdict"].upper().replace(" ", "_")
            sources = [
                {"title": s["title"], "url": s["url"], "snippet": s["snippet"]}
                for s in item["sources"]
            ]
            if not sources and verdict != "NOT_VERIFIABLE":
                verdict = "INSUFFICIENT_EVIDENCE"
            claims.append(
                {
                    "id": item["claim_id"],
                    "quote": quote(citation),
                    "claim": source["normalized_text"],
                    "verdict": verdict,
                    "contested": item["contested"],
                    "assessments": assessments,
                    "sources": sources,
                    "why": NO_SOURCES_BECAUSE.get(item.get("reason")),
                }
            )
            if item.get("reason") in CHECK_FAILED:
                claims[-1]["checked"] = False
        result["evidence"] = {"status": "READY", "claims": claims}
    if all(result[part]["status"] == "READY" for part in PARTS) and all(
        claim.get("checked", True) for claim in result["evidence"]["claims"]
    ):
        result["can_retry"] = False  # Only the other person misses something.
    return result
