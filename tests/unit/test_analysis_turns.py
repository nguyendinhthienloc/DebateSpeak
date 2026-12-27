"""The AI reads whole turns with short ids; results keep the stored line ids."""

import pytest
from app.domain.grounding import TranscriptSegment
from pydantic import ValidationError

from tests.unit.test_analysis_engine import ScriptedLLM, scores
from workers.analysis.claims import detect_claims
from workers.analysis.coaches import coach
from workers.analysis.judging import RUBRIC, judge_debate
from workers.analysis.learning import synthesize_report
from workers.analysis.models import (
    AnalysisRequest,
    ClaimReport,
    CoachReport,
    Evidence,
    JudgeDraft,
)
from workers.analysis.turns import prompt_turns, restore_ids

LINH = "3f0c9a52-0000-4000-8000-000000000001"
NAM = "3f0c9a52-0000-4000-8000-000000000002"
SKIP = (
    "Skip talk that is not part of the debate, such as greetings, sound checks and "
    "agreeing the rules. Do not score it."
)


def line_id(number):
    return f"7b1d0000-0000-4000-8000-00000000000{number}"


def debate(*lines, **changes):
    lines = lines or ((LINH, "We need eight hour"), (LINH, "sleep."), (NAM, "No."))
    values = {
        "debate_id": "debate-1",
        "motion": "Schools should start later",
        "participants": (LINH, NAM),
        "consent": {LINH: True, NAM: True},
        "cefr_levels": {LINH: "A2", NAM: "C1"},
        "sides": {LINH: "FOR", NAM: "AGAINST"},
        "segments": tuple(
            TranscriptSegment(
                segment_id=line_id(number),
                debate_id="debate-1",
                speaker_id=speaker,
                text=text,
                is_final=True,
            )
            for number, (speaker, text) in enumerate(lines, 1)
        ),
    }
    return AnalysisRequest(**{**values, **changes})


def judge_answer(role=None, payload=None):
    """What a judge returns when it copies the ids it was given."""
    result = scores()
    quotes = {"A": ("s2", "sleep."), "B": ("s3", "No.")}
    for score in result:
        segment_id, quote = quotes[score["speaker_id"]]
        score["citations"] = [{"segment_id": segment_id, "quote": quote}]
    return {"scores": result}


def drafted(speaker, segment_id, quote):
    answer = judge_answer()
    answer["scores"][0]["speaker_id"] = speaker
    answer["scores"][0]["citations"] = [{"segment_id": segment_id, "quote": quote}]
    return JudgeDraft.model_validate(answer)


def test_neighbouring_lines_of_one_speaker_form_one_turn():
    turns, ids = prompt_turns(debate())
    assert turns == [
        {
            "speaker": "A",
            "side": "FOR",
            "lines": [
                {"id": "s1", "text": "We need eight hour"},
                {"id": "s2", "text": "sleep."},
            ],
        },
        {"speaker": "B", "side": "AGAINST", "lines": [{"id": "s3", "text": "No."}]},
    ]
    assert ids["A"] == LINH
    assert ids["s3"] == line_id(3)


def test_a_turn_has_no_side_when_the_side_is_unknown():
    turns, _ = prompt_turns(debate(sides={}))
    assert all("side" not in turn for turn in turns)


def test_sides_name_only_the_two_debaters():
    with pytest.raises(ValidationError):
        debate(sides={LINH: "FOR", "someone else": "AGAINST"})


def test_citations_come_back_with_real_line_ids():
    request = debate()
    _, ids = prompt_turns(request)
    score = restore_ids(drafted("A", "s2", "sleep."), ids, request).scores[0]
    assert score.speaker_id == LINH
    assert score.citations[0].segment_id == request.segments[1].segment_id


@pytest.mark.parametrize("wrong", ["s1", "s3", "s99"])
def test_a_quote_with_the_wrong_line_id_moves_to_its_only_match(wrong):
    request = debate()
    _, ids = prompt_turns(request)
    score = restore_ids(drafted("A", wrong, "sleep."), ids, request).scores[0]
    assert score.citations == [Evidence(segment_id=line_id(2), quote="sleep.")]


def test_a_speaker_named_in_words_is_still_found():
    request = debate()
    _, ids = prompt_turns(request)
    score = restore_ids(drafted("Speaker A", "s2", "sleep."), ids, request).scores[0]
    assert score.speaker_id == LINH


@pytest.mark.parametrize("quote", ["sleep well", "No.", "e"])
def test_a_quote_is_not_moved_without_one_match_of_that_speaker(quote):
    # Never said, said by the other person, and said in two lines.
    request = debate()
    _, ids = prompt_turns(request)
    score = restore_ids(drafted("A", "s3", quote), ids, request).scores[0]
    assert score.citations[0].segment_id == line_id(3)


@pytest.mark.asyncio
async def test_judges_get_sides_and_no_long_ids():
    request = debate(unclear_spans={line_id(2): [(0, 5)]})
    llm = ScriptedLLM(judge_answer)
    report = await judge_debate(request, llm)
    for call in llm.calls:
        prompt = call["user"]
        assert '"side": "AGAINST"' in prompt
        for long_id in (LINH, NAM, *(line_id(n) for n in (1, 2, 3))):
            assert long_id not in prompt
        assert call["payload"]["cefr_levels"] == {"A": "A2", "B": "C1"}
        assert call["payload"]["unclear_segment_ids"] == ["s2"]
    assert {s.speaker_id for s in report.speakers} == {LINH, NAM}
    kept = report.assessments[0].scores[0].citations
    assert kept == [Evidence(segment_id=line_id(2), quote="sleep.")]


@pytest.mark.asyncio
async def test_the_second_judge_reads_the_speakers_in_the_other_order():
    llm = ScriptedLLM(judge_answer)
    await judge_debate(debate(), llm)
    calls = {call["role"]: call["payload"] for call in llm.calls}

    def participants_sent_to(judge):
        return calls[f"DEBATE_JUDGE_{judge}"]["participants"]

    assert participants_sent_to(judge=1) == participants_sent_to(judge=3) == ["A", "B"]
    assert participants_sent_to(judge=2) == list(reversed(participants_sent_to(1)))
    assert calls["DEBATE_JUDGE_2"]["turns"] == calls["DEBATE_JUDGE_1"]["turns"]


@pytest.mark.asyncio
async def test_claims_come_back_with_real_ids():
    answer = {
        "claims": [
            {
                "speaker_id": "A",
                "segment_id": "s1",
                "quote": "We need eight hour",
                "normalized_text": "People need eight hours of sleep.",
                "claim_type": "factual",
                "checkworthiness": 0.9,
            }
        ]
    }
    llm = ScriptedLLM(lambda *_: answer)
    report = await detect_claims(debate(), llm)
    assert LINH not in llm.calls[0]["user"]
    assert [(c.speaker_id, c.segment_id) for c in report.claims] == [(LINH, line_id(1))]


@pytest.mark.asyncio
async def test_the_learning_coach_sees_one_kind_of_id_everywhere():
    request = debate()

    def notes(role, payload):
        if role == "LEARNING_COACH":
            note = payload["language"]["feedback"][0]
            assert note["speaker_id"] == "A"
            assert note["citations"][0]["segment_id"] == "s1"
            return {
                "speakers": [
                    {
                        "speaker_id": speaker,
                        "summary": "Your position is clear.",
                        "citations": [{"segment_id": line, "quote": quote}],
                        "key_issues": [],
                        "recommendations": [
                            {
                                "text": "Say the plural form aloud.",
                                "citations": [{"segment_id": line, "quote": quote}],
                                "note_id": note["feedback_id"]
                                if speaker == "A"
                                else None,
                            }
                        ],
                    }
                    for speaker, line, quote in (
                        ("A", "s1", "eight hour"),
                        ("B", "s3", "No."),
                    )
                ]
            }
        if payload["speaker_id"] == NAM:
            return {"items": []}
        return {
            "items": [
                {
                    "speaker_id": LINH,
                    "explanation": "A plural noun is needed.",
                    "remediation": "Say: eight hours.",
                    "citations": [{"segment_id": line_id(1), "quote": "eight hour"}],
                }
            ]
        }

    llm = ScriptedLLM(notes)
    language = await coach(request, llm, "language")
    report = await synthesize_report(
        request,
        llm,
        language,
        CoachReport(feedback=[], rejected_count=0),
        ClaimReport(claims=[], rejected_count=0),
        {"results": [{"speaker_id": LINH, "segment_id": line_id(1)}]},
        await judge_debate(request, ScriptedLLM(judge_answer)),
    )
    prompt = llm.calls[-1]["user"]
    for long_id in (LINH, NAM, *(line_id(n) for n in (1, 2, 3))):
        assert long_id not in prompt
    first = report.speakers[0]
    assert first.speaker_id == LINH
    assert first.citations[0].segment_id == line_id(1)
    assert first.recommendations[0].citations[0].segment_id == line_id(1)


@pytest.mark.asyncio
async def test_only_judges_and_the_argument_coach_skip_talk_before_the_debate():
    llm = ScriptedLLM(lambda *_: {"items": []})
    await coach(debate(), llm, "argument")
    for call in llm.calls:
        assert call["payload"]["sides"] == {LINH: "FOR", NAM: "AGAINST"}
        assert SKIP in " ".join(call["system"].split())
    assert SKIP in " ".join(RUBRIC.split())

    llm = ScriptedLLM(lambda *_: {"items": []})
    await coach(debate(), llm, "language")
    assert all("sides" not in call["payload"] for call in llm.calls)
