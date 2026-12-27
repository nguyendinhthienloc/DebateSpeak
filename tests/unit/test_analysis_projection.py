"""Caller isolation and exact proposed frontend contract; scripted inputs only."""

import copy
import json

import pytest
from app.adapters.llm import LLMResult
from pydantic import ValidationError

from tests.unit.test_analysis_engine import (
    ScriptedLLM,
    default_output,
    evidence,
    request,
    scores,
)
from workers.analysis.coaches import coach, language_chunks
from workers.analysis.judging import consensus, judge_debate
from workers.analysis.models import (
    AnalysisRequest,
    DimensionAssessment,
    GroundingError,
    JudgeAssessment,
)
from workers.analysis.pipeline import AnalysisPipeline
from workers.analysis.projection import (
    ARGUMENT_DIMENSIONS,
    LANGUAGE_DIMENSIONS,
    project_feedback,
)
from workers.analysis.provider import InvalidOutputError, ProviderError
from workers.analysis.store import MemoryStore


def structured_output(role, payload):
    result = default_output(role, payload)
    if role in {"LANGUAGE_COACH", "ARGUMENT_COACH"}:
        speaker = payload["speaker_id"]
        result["items"][0]["note_kind"] = (
            "GRAMMAR" if role == "LANGUAGE_COACH" else "FALLACY"
        )
        if role == "ARGUMENT_COACH":
            other = "B" if speaker == "A" else "A"
            result["points_assessed"] = True
            result["points"] = [
                {
                    "speaker_id": speaker,
                    "quote": evidence(speaker)[0],
                    "outcome": "ANSWERED",
                    "answer": evidence(other)[0],
                    "comment": f"POINT_{speaker}_OWN",
                }
            ]
    elif role.startswith("DEBATE_JUDGE"):
        for score in result["scores"]:
            score["dimensions"] = [
                {
                    "name": name,
                    "score": None if name == "FLUENCY" else 41,
                    "reason": f"DIMENSION_{score['speaker_id']}_OWN",
                    "citations": []
                    if name == "FLUENCY"
                    else evidence(score["speaker_id"]),
                }
                for name in (*LANGUAGE_DIMENSIONS, *ARGUMENT_DIMENSIONS)
            ]
    elif role == "CLAIM_DETECTOR":
        result = {"claims": []}
    elif role == "LEARNING_COACH":
        for speaker in result["speakers"]:
            speaker["summary"] = f"SUMMARY_{speaker['speaker_id']}_OWN"
            note = next(
                n
                for n in payload["language"]["feedback"]
                if n["speaker_id"] == speaker["speaker_id"]
            )
            for recommendation in speaker["recommendations"]:
                recommendation["note_id"] = note["feedback_id"]
    return result


async def completed_record():
    async def facts(claims):
        return {"available": True, "demo": False, "results": []}

    snapshot = request(motion="Cities should improve public transport")
    pipeline = AnalysisPipeline(MemoryStore(), ScriptedLLM(structured_output), facts)
    await pipeline.submit("projection-job", snapshot)
    result = await pipeline.run("projection-job")
    assert result["status"] == "completed"
    return result


@pytest.mark.asyncio
@pytest.mark.parametrize("job_status", ["queued", "running"])
async def test_retained_report_is_not_published_as_final_during_retry(job_status):
    record = await completed_record()
    record["status"] = job_status
    record["stages"]["fact_check"]["status"] = "partial"
    for viewer in ("A", "B"):
        body = project_feedback(record, viewer)
        assert body["summary"] == {"status": "PROCESSING"}
        assert body["practice"] == {"status": "PROCESSING"}
        assert body["language"]["status"] == "READY"
        assert body["argument"]["status"] == "READY"
    assert record["stages"]["report"]["status"] == "succeeded"

    record["status"] = "partial"  # The bounded retry has finished.
    for viewer in ("A", "B"):
        body = project_feedback(record, viewer)
        assert body["summary"]["status"] == "READY"
        assert body["practice"]["status"] == "READY"
        assert body["can_retry"] is True


@pytest.mark.asyncio
async def test_caller_report_maps_every_part_without_partner_private_output():
    record = await completed_record()
    for viewer, other in (("A", "B"), ("B", "A")):
        projected = project_feedback(record, viewer)
        assert all(
            projected[part]["status"] == "READY"
            for part in ("summary", "language", "argument", "evidence", "practice")
        )
        assert projected["motion"] == record["request"]["motion"]
        assert projected["summary"]["text"] == f"SUMMARY_{viewer}_OWN"
        assert f"SUMMARY_{other}_OWN" not in json.dumps(projected)
        assert f"DIMENSION_{other}_OWN" not in json.dumps(projected)
        assert f"POINT_{other}_OWN" not in json.dumps(projected)
        assert all(s["score"] == 41 for s in projected["summary"]["scores"])
        assert {s["name"] for s in projected["summary"]["scores"]} == set(
            ARGUMENT_DIMENSIONS
        )
        assert {s["name"] for s in projected["language"]["scores"]} == {
            "GRAMMAR",
            "VOCABULARY",
            "CLARITY",
        }
        assert all(value is None for value in projected["language"]["metrics"].values())
        notes = projected["language"]["notes"] + projected["argument"]["notes"]
        assert all(note["quote"]["line_id"] == f"s{viewer}" for note in notes)
        assert projected["argument"]["points"][0]["answer"]["line_id"] == f"s{other}"
        ids = {note["id"] for note in notes}
        assert all(drill["note_id"] in ids for drill in projected["practice"]["drills"])


@pytest.mark.asyncio
async def test_projection_denies_nonparticipant_and_does_not_mutate_private_record():
    record = await completed_record()
    original = copy.deepcopy(record)
    with pytest.raises(PermissionError):
        project_feedback(record, "outsider")
    project_feedback(record, "A")
    assert record == original


@pytest.mark.asyncio
async def test_old_generic_scores_and_untyped_notes_do_not_become_fake_ui_assessments():
    record = await completed_record()
    for speaker in record["stages"]["judge"]["output"]["speakers"]:
        speaker["dimensions"] = []
    record["stages"]["argument"]["output"]["points_assessed"] = False
    record["stages"]["language"]["output"]["note_kinds"] = {}
    projected = project_feedback(record, "A")
    assert projected["summary"]["text"] == "SUMMARY_A_OWN"
    assert projected["summary"]["scores"] == []
    assert projected["language"] == {"status": "UNAVAILABLE"}
    assert projected["argument"] == {"status": "UNAVAILABLE"}
    assert projected["practice"] == {"status": "UNAVAILABLE"}


@pytest.mark.asyncio
async def test_demo_report_cannot_appear_as_real_in_unmodified_frontend():
    record = await completed_record()
    record["demo"] = True
    projected = project_feedback(record, "A")
    assert projected["demo"] is True
    assert all(
        projected[part] == {"status": "UNAVAILABLE"}
        for part in ("summary", "language", "argument", "evidence", "practice")
    )


@pytest.mark.asyncio
async def test_processing_and_failed_parts_are_not_empty_ready_results():
    record = await completed_record()
    record["status"] = "running"
    record["stages"]["report"]["status"] = "pending"
    record["stages"]["language"]["status"] = "running"
    record["stages"]["argument"]["status"] = "failed"
    projected = project_feedback(record, "A")
    assert projected["summary"] == {"status": "PROCESSING"}
    assert projected["language"] == {"status": "PROCESSING"}
    assert projected["argument"] == {"status": "UNAVAILABLE"}


@pytest.mark.asyncio
async def test_argument_outcome_requires_real_other_speaker_answer():
    def invalid(role, payload):
        output = structured_output(role, payload)
        if role == "ARGUMENT_COACH":
            output["points"][0]["answer"] = evidence(payload["speaker_id"])[0]
        return output

    result = await coach(request(), ScriptedLLM(invalid), "argument")
    assert result.points == []
    assert result.rejected_count == 2


@pytest.mark.asyncio
async def test_language_note_kinds_and_unclear_overlap_are_enforced():
    snapshot = request(unclear_spans={"sA": [(0, 6)]})
    result = await coach(snapshot, ScriptedLLM(structured_output), "language")
    assert [item.speaker_id for item in result.feedback] == ["B"]
    assert result.rejected_count == 1


def test_flagged_lines_are_excluded_before_authorized_snapshot_analysis_and_roundtrip():
    original = request()
    data = original.model_dump(mode="json")
    data["segments"].append(
        {**data["segments"][0], "segment_id": "flagged", "text": "Not what I said."}
    )
    data["flagged_segment_ids"] = ["flagged"]
    snapshot = AnalysisRequest.model_validate(data)
    assert "flagged" not in {s.segment_id for s in snapshot.segments}
    assert AnalysisRequest.model_validate_json(snapshot.model_dump_json()) == snapshot


@pytest.mark.parametrize("span", [[-1, 4], [2, 9999], [4, 4], [True, 4], ["1", 4]])
def test_unclear_span_metadata_rejects_invalid_bounds_and_coercion(span):
    with pytest.raises(ValidationError):
        request(unclear_spans={"sA": [span]})


@pytest.mark.asyncio
@pytest.mark.parametrize("level,cap", [("A2", 3), ("B1", 5), ("B2", 7), ("C1", 10)])
async def test_language_notes_ranked_and_capped_across_all_chunks(level, cap):
    def many(role, payload):
        result = structured_output(role, payload)
        source = result["items"][0]
        result["items"] = [
            {
                **source,
                "explanation": f"Issue {index}",
                "frequency": index + 1,
                "intelligibility_impact": 1,
            }
            for index in range(15)
        ]
        return result

    result = await coach(
        request(cefr_levels={"A": level, "B": level}), ScriptedLLM(many), "language"
    )
    for speaker in ("A", "B"):
        owned = [item for item in result.feedback if item.speaker_id == speaker]
        assert len(owned) == cap
        assert owned[0].explanation == "Issue 14"


def test_word_chunks_preserve_exact_source_ids_and_text_with_maximum_300_words():
    original = request().segments[0]
    text = "  ".join(f"word{index}" for index in range(701))
    source = original.model_copy(update={"text": text})
    chunks = language_chunks([source])
    assert [len(chunk[0]["text"].split()) for chunk in chunks] == [300, 300, 101]
    assert all(
        item["segment_id"] == source.segment_id and item["text"] in text
        for chunk in chunks
        for item in chunk
    )


@pytest.mark.asyncio
async def test_chunk_budget_reports_omitted_analysis_instead_of_silent_success():
    original = request()
    long = original.segments[0].model_copy(
        update={"text": " ".join(f"word{i}" for i in range(901))}
    )
    llm = ScriptedLLM(lambda *_: {"items": []})
    result = await coach(
        request(segments=(long, original.segments[1])), llm, "language", max_chunks=2
    )
    assert result.truncated_count == 2
    assert len(llm.calls) == 3  # two chunks A, one chunk B


@pytest.mark.asyncio
async def test_schema_failure_repairs_once_but_transport_failure_does_not_retry():
    calls = {}

    class RepairableLLM:
        async def complete_json(self, *, system, user, **kwargs):
            speaker = "A" if '"speaker_id": "A"' in user else "B"
            calls[speaker] = calls.get(speaker, 0) + 1
            if calls[speaker] == 1:
                raise InvalidOutputError("invalid schema")
            assert "Repair the previous invalid JSON/schema" in system
            return LLMResult(
                parsed={"items": []},
                prompt_tokens=1,
                completion_tokens=1,
                model="scripted",
                latency_ms=0,
            )

    result = await coach(request(), RepairableLLM(), "language")
    assert result.feedback == []
    assert calls == {"A": 2, "B": 2}
    count = 0

    class UnavailableLLM:
        async def complete_json(self, **kwargs):
            nonlocal count
            count += 1
            raise ProviderError("transport unavailable")

    with pytest.raises(ProviderError):
        await coach(request(), UnavailableLLM(), "language")
    assert count == 2  # both initial speaker calls, no repair/retry


@pytest.mark.asyncio
async def test_a_made_up_fluency_score_is_dropped_without_real_speech_metrics():
    def invented(role, payload):
        result = structured_output(role, payload)
        result["scores"][0]["dimensions"][2]["score"] = 99  # FLUENCY
        result["scores"][0]["dimensions"][2]["citations"] = evidence("A")
        return result

    report = await judge_debate(request(motion="Buses"), ScriptedLLM(invented))
    for assessment in report.assessments:
        given = {d.name: d.score for d in assessment.scores[0].dimensions}
        assert given["FLUENCY"] is None
        assert given["GRAMMAR"] == 41


def judge_script(change, judge="DEBATE_JUDGE_1"):
    """`change` edits one judge's answer; it gets the number of that judge's call."""
    calls = 0

    def script(role, payload):
        nonlocal calls
        result = structured_output(role, payload)
        if role == judge:
            calls += 1
            change(result, calls)
        return result

    return ScriptedLLM(script)


@pytest.mark.asyncio
async def test_an_extra_field_in_a_judge_answer_is_ignored():
    def chatty(result, call):
        result["note"] = "extra"
        result["scores"][0]["confidence"] = 0.9
        result["scores"][0]["dimensions"][0]["remediation"] = "extra"
        result["scores"][0]["citations"][0]["speaker_id"] = "A"

    llm = judge_script(chatty)
    report = await judge_debate(request(motion="Buses"), llm)
    assert len(llm.calls) == 3
    assert "extra" not in report.model_dump_json()


@pytest.mark.asyncio
async def test_a_wrong_citation_removes_only_that_dimension():
    def misquote(result, call):
        by_name = {d["name"]: d for d in result["scores"][0]["dimensions"]}
        by_name["REASONING"]["citations"][0]["quote"] = "fabricated"
        by_name["REBUTTAL"]["citations"] = []

    llm = judge_script(misquote)
    report = await judge_debate(request(motion="Buses"), llm)
    assert len(llm.calls) == 3
    first = {d.name: d for d in report.assessments[0].scores[0].dimensions}
    assert (first["REASONING"].score, first["REASONING"].citations) == (None, [])
    assert first["REBUTTAL"].score is None
    assert first["EVIDENCE"].score == 41
    combined = {d.name: d.assessed_by for d in report.speakers[0].dimensions}
    assert (combined["REASONING"], combined["REBUTTAL"], combined["EVIDENCE"]) == (
        2,
        2,
        3,
    )


@pytest.mark.asyncio
async def test_a_wrong_overall_citation_goes_when_a_right_one_is_left():
    def misquote(result, call):
        # The other person's words.
        result["scores"][0]["citations"].extend(evidence("B"))

    llm = judge_script(misquote)
    report = await judge_debate(request(motion="Buses"), llm)
    assert len(llm.calls) == 3
    kept = report.assessments[0].scores[0].citations
    assert [c.model_dump() for c in kept] == evidence("A")


@pytest.mark.asyncio
@pytest.mark.parametrize("problem", ["schema", "quotes", "speaker", "repeated"])
async def test_a_judge_gets_one_chance_to_repair_an_invalid_answer(problem):
    def spoil(result):
        score = result["scores"][0]
        if problem == "schema":
            score["language"] = "high"
        elif problem == "quotes":
            score["citations"][0]["quote"] = "fabricated"
        elif problem == "speaker":
            score["speaker_id"] = "X"
        else:
            score["dimensions"].append(score["dimensions"][0])

    llm = judge_script(lambda result, call: spoil(result) if call == 1 else None)
    report = await judge_debate(request(motion="Buses"), llm)
    assert len(report.assessments) == 3
    assert len(llm.calls) == 4
    # The judges run side by side, so the repair is not always the last call.
    first = [c for c in llm.calls if c["role"] == "DEBATE_JUDGE_1"]
    assert "previous answer was not valid" not in first[0]["system"]
    assert "previous answer was not valid" in first[1]["system"]

    llm = judge_script(lambda result, call: spoil(result))
    with pytest.raises((GroundingError, ValidationError)):
        await judge_debate(request(motion="Buses"), llm)
    assert len([c for c in llm.calls if c["role"] == "DEBATE_JUDGE_1"]) == 2


@pytest.mark.asyncio
async def test_only_the_speaker_who_lost_every_note_loses_the_section():
    async def facts(claims):
        return {"available": True, "demo": False, "results": []}

    def misquoted_notes_for_a(role, payload):
        if role == "LEARNING_COACH" and not any(
            n["speaker_id"] == "A" for n in payload["language"]["feedback"]
        ):
            # A has no language note, so their drills use the argument note.
            payload = {**payload, "language": payload["argument"]}
        result = structured_output(role, payload)
        if role == "LANGUAGE_COACH" and payload["speaker_id"] == "A":
            result["items"][0]["citations"][0]["quote"] = "fabricated"
        return result

    pipeline = AnalysisPipeline(
        MemoryStore(), ScriptedLLM(misquoted_notes_for_a), facts
    )
    await pipeline.submit("one-lost", request(motion="Buses"))
    record = await pipeline.run("one-lost")
    a, b = project_feedback(record, "A"), project_feedback(record, "B")
    assert a["language"] == {"status": "UNAVAILABLE"}
    assert a["can_retry"] is True
    assert b["language"]["status"] == "READY"
    assert b["language"]["notes"]
    # B has every part, so another paid run would bring them nothing.
    assert b["can_retry"] is False
    for report in (a, b):
        assert report["summary"]["status"] == "READY"
        assert report["argument"]["status"] == "READY"

    # Another try is coming, so the API must not save this one as final.
    record["status"] = "queued"
    assert project_feedback(record, "A")["language"] == {"status": "PROCESSING"}
    assert project_feedback(record, "B")["language"] == {"status": "PROCESSING"}


@pytest.mark.asyncio
async def test_language_dimension_cannot_penalize_unclear_source_words():
    report = await judge_debate(
        request(unclear_spans={"sA": [(0, 6)]}), ScriptedLLM(structured_output)
    )
    owner = next(s.speaker_id for s in request().segments if s.segment_id == "sA")
    unclear = next(s for s in report.speakers if s.speaker_id == owner)
    language = {"GRAMMAR", "VOCABULARY", "CLARITY"}
    assert all(d.score is None for d in unclear.dimensions if d.name in language)
    assert any(d.score is not None for d in unclear.dimensions)


def reasoning(values):
    """Both speakers' consensus on REASONING; None means that judge left it out."""
    panel = []
    for index, value in enumerate(values):
        own = scores(80)
        for score in own:
            score["dimensions"] = [
                DimensionAssessment(
                    name="REASONING",
                    score=value,
                    reason=f"Reason of judge {index}.",
                    citations=[] if value is None else evidence(score["speaker_id"]),
                )
            ]
        panel.append(JudgeAssessment(judge_id=f"judge{index}", scores=own))
    return panel, consensus(panel, ("A", "B")).speakers[0]


def test_a_dimension_score_is_its_own_median_with_one_reason():
    _, speaker = reasoning([40, 70, 50])
    assert speaker.median == 80
    dimension = speaker.dimensions[0]
    assert (dimension.score, dimension.spread, dimension.contested) == (50, 30, True)
    assert dimension.assessed_by == 3
    assert dimension.reason == "Reason of judge 2."


def test_a_score_needs_two_of_three_judges():
    _, speaker = reasoning([70, None, 80])
    dimension = speaker.dimensions[0]
    assert (dimension.score, dimension.spread, dimension.contested) == (75, 10, False)
    assert dimension.assessed_by == 2
    assert dimension.reason == "Reason of judge 0. Scored by 2 of 3 judges."

    _, speaker = reasoning([70, None, None])
    assert speaker.dimensions[0].score is None
    assert speaker.dimensions[0].assessed_by == 1


def test_a_dimension_a_judge_never_mentions_counts_as_not_scored():
    panel, _ = reasoning([40, 50, 70])
    panel[0].scores[0].dimensions = []
    first, second = consensus(panel, ("A", "B")).speakers
    assert (first.dimensions[0].score, first.dimensions[0].assessed_by) == (60, 2)
    assert (second.dimensions[0].score, second.dimensions[0].assessed_by) == (50, 3)


@pytest.mark.asyncio
async def test_the_summary_survives_a_missing_argument_score():
    record = await completed_record()
    speakers = record["stages"]["judge"]["output"]["speakers"]
    own = next(s for s in speakers if s["speaker_id"] == "A")
    for dimension in own["dimensions"]:
        dimension.pop("assessed_by", None)  # Reports saved before this rule lack it.
        if dimension["name"] == "COUNTERARGUMENTS":
            dimension["score"] = None
    summary = project_feedback(record, "A")["summary"]
    assert summary["status"] == "READY"
    assert summary["text"] == "SUMMARY_A_OWN"
    names = [s["name"] for s in summary["scores"]]
    assert names == [n for n in ARGUMENT_DIMENSIONS if n != "COUNTERARGUMENTS"]


@pytest.mark.asyncio
@pytest.mark.parametrize("terminal", ["cancelled", "expired", "execution_conflict"])
async def test_terminal_job_cannot_publish_previously_successful_private_parts(
    terminal,
):
    record = await completed_record()
    record["status"] = terminal
    projected = project_feedback(record, "A")
    assert projected["can_retry"] is False
    assert all(
        projected[name] == {"status": "UNAVAILABLE"}
        for name in ("summary", "language", "argument", "evidence", "practice")
    )


@pytest.mark.asyncio
async def test_exhausted_crash_recovery_does_not_offer_a_retry_that_service_will_reject():
    record = await completed_record()
    record["status"] = "failed"
    record["error"] = "recovery_exhausted"
    assert project_feedback(record, "A")["can_retry"] is False
