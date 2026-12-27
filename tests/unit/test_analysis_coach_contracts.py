"""Offline reproductions of cross-role notes and target ownership seen live."""

import json
from collections import Counter

import pytest
from pydantic import ValidationError

from tests.unit.test_analysis_engine import (
    ScriptedLLM,
    default_output,
    evidence,
    request,
)
from workers.analysis.coaches import coach
from workers.analysis.models import (
    ArgumentCoachDraft,
    CoachReport,
    LanguageCoachDraft,
)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "kind,wrong_note", [("language", "FALLACY"), ("argument", "GRAMMAR")]
)
async def test_persistent_cross_role_notes_fail_after_one_bounded_schema_repair(
    kind, wrong_note
):
    attempts = Counter()

    def script(role, payload):
        speaker = payload["speaker_id"]
        attempts[speaker] += 1
        if speaker == "B":
            return {"items": []}
        result = default_output(role, payload)
        result["items"][0]["note_kind"] = wrong_note
        return result

    llm = ScriptedLLM(script)
    with pytest.raises(ValidationError):
        await coach(request(), llm, kind)
    assert attempts["A"] == 2
    assert all(
        call["schema"]
        is (LanguageCoachDraft if kind == "language" else ArgumentCoachDraft)
        for call in llm.calls
    )


@pytest.mark.asyncio
async def test_cross_role_note_can_be_repaired_without_admitting_wrong_category():
    attempts = Counter()

    def script(role, payload):
        speaker = payload["speaker_id"]
        attempts[speaker] += 1
        if speaker == "B":
            return {"items": [], "points": [], "points_assessed": False}
        result = default_output(role, payload)
        result["items"][0]["note_kind"] = (
            "FALLACY" if attempts[speaker] == 1 else "GRAMMAR"
        )
        return result

    result = await coach(request(), ScriptedLLM(script), "language")
    assert attempts == Counter(A=2, B=1)
    assert len(result.feedback) == 1
    assert result.feedback[0].speaker_id == "A"
    assert set(result.note_kinds.values()) == {"GRAMMAR"}
    assert result.rejected_count == 0


@pytest.mark.asyncio
async def test_language_argument_points_are_schema_failures_not_accepted_feedback():
    def script(_, payload):
        if payload["speaker_id"] == "B":
            return {"items": []}
        return {
            "items": [],
            "points": [
                {
                    "speaker_id": "A",
                    "quote": evidence("A")[0],
                    "outcome": "NO_ANSWER",
                    "answer": None,
                }
            ],
        }

    with pytest.raises(ValidationError):
        await coach(request(), ScriptedLLM(script), "language")


@pytest.mark.parametrize("value", [True, 0, "false"])
def test_language_points_assessed_requires_exact_boolean_false(value):
    with pytest.raises(ValidationError):
        LanguageCoachDraft.model_validate({"items": [], "points_assessed": value})


@pytest.mark.asyncio
async def test_clean_target_returns_empty_items_without_manufactured_assessment():
    llm = ScriptedLLM(lambda *_: {"items": [], "points": [], "points_assessed": False})
    result = await coach(request(), llm, "language")
    assert result.feedback == []
    assert result.rejected_feedback_count == 0
    assert result.rejected_point_count == 0
    assert result.rejections == []
    assert result.rejected_count == 0


@pytest.mark.asyncio
async def test_opponent_point_is_rejected_separately_from_feedback_and_owned_point():
    def script(_, payload):
        # Reproduces the real target-b result returning target-a's argument point.
        return {
            "items": [],
            "points_assessed": True,
            "points": [
                {
                    "speaker_id": "A",
                    "quote": evidence("A")[0],
                    "outcome": "ANSWERED",
                    "answer": evidence("B")[0],
                }
            ],
        }

    result = await coach(request(), ScriptedLLM(script), "argument")
    assert len(result.points) == 1
    assert result.points[0].speaker_id == "A"
    assert result.rejected_count == result.rejected_point_count == 1
    assert result.rejected_feedback_count == 0
    rejection = result.rejections[0]
    assert rejection.component == "point"
    assert rejection.expected_speaker_id == "B"
    assert {"WRONG_TARGET_SPEAKER", "WRONG_SPEAKER"} <= set(rejection.reason_codes)
    serialized = json.dumps(rejection.model_dump())
    assert "He go to school" not in serialized
    assert "Public transport" not in serialized


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "mutation,expected_reason",
    [
        ("quote", "QUOTE_NOT_FOUND"),
        ("speaker", "WRONG_TARGET_SPEAKER"),
        ("blank_explanation", "EMPTY_EXPLANATION"),
        ("blank_remediation", "EMPTY_REMEDIATION"),
    ],
)
async def test_rejected_feedback_has_reason_codes_without_changing_guard(
    mutation, expected_reason
):
    def script(role, payload):
        if payload["speaker_id"] == "B":
            return {"items": []}
        result = default_output(role, payload)
        item = result["items"][0]
        if mutation == "quote":
            item["citations"][0]["quote"] = "Invented private draft text."
        elif mutation == "speaker":
            item["speaker_id"] = "B"
            item["citations"] = evidence("B")
        elif mutation == "blank_explanation":
            item["explanation"] = " "
        else:
            item["remediation"] = " "
        return result

    result = await coach(request(), ScriptedLLM(script), "language")
    assert result.feedback == []
    assert result.rejected_feedback_count == result.rejected_count == 1
    assert result.rejected_point_count == 0
    assert expected_reason in result.rejections[0].reason_codes
    assert "Invented private draft text" not in result.model_dump_json()


def test_historical_coach_report_remains_readable_without_inventing_new_diagnostics():
    report = CoachReport.model_validate({"feedback": [], "rejected_count": 3})
    assert report.rejected_count == 3
    assert report.rejected_feedback_count is None
    assert report.rejected_point_count is None
    assert report.rejections == []


@pytest.mark.asyncio
async def test_rejection_detail_storage_is_bounded_without_losing_counts():
    snapshot = request()
    source_a, source_b = snapshot.segments
    snapshot = request(
        segments=(
            source_a.model_copy(update={"text": "word " * 301}),
            source_b.model_copy(update={"text": "word " * 301}),
        )
    )

    def script(_, payload):
        return {
            "items": [
                {
                    "speaker_id": payload["speaker_id"],
                    "explanation": "Evidence must be exact.",
                    "remediation": "Find the original words.",
                    "citations": [
                        {
                            "segment_id": payload["segments"][0]["segment_id"],
                            "quote": "invented",
                        }
                    ],
                }
                for _ in range(100)
            ]
        }

    result = await coach(snapshot, ScriptedLLM(script), "language")
    assert result.rejected_feedback_count == result.rejected_count == 400
    assert result.rejected_point_count == 0
    assert len(result.rejections) == 200
    assert result.rejection_details_truncated == 200
