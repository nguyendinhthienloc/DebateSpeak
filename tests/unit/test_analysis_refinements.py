"""Source-traced refinement of SCRUM-70 BL-06-03/05.

The baseline covers exact quote and opponent line identity separately. The
refinement makes both speakers say identical words: global text membership can
no longer substitute for speaker/segment authorization. A repaired/refactored
coach must still reject the opponent's line ID even though its words match.
"""

import json

import pytest
from app.adapters.llm import LLMResult
from pydantic import ValidationError

from scripts.analysis_review import prepare_review, validate_review
from tests.unit.test_analysis_engine import ScriptedLLM
from tests.unit.test_analysis_turns import LINH, NAM, debate, line_id
from workers.analysis.claims import claim_was_said, detect_claims
from workers.analysis.coaches import coach
from workers.analysis.models import AnalysisRequest, ClaimCandidate
from workers.analysis.prompts import BOUNDARY_END, BOUNDARY_START


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "citation_owner,accepted", [("learner-a", True), ("learner-b", False)]
)
async def test_identical_words_do_not_override_source_speaker_identity(
    citation_owner, accepted
):
    text = "He go to school every day."
    request = AnalysisRequest.model_validate(
        {
            "debate_id": "refined-source-identity",
            "participants": ["learner-a", "learner-b"],
            "consent": {"learner-a": True, "learner-b": True},
            "cefr_levels": {"learner-a": "A2", "learner-b": "C1"},
            "segments": [
                {
                    "segment_id": f"line-{speaker}",
                    "debate_id": "refined-source-identity",
                    "speaker_id": speaker,
                    "text": text,
                    "is_final": True,
                }
                for speaker in ("learner-a", "learner-b")
            ],
        }
    )

    class IdenticalTextProvider:
        async def complete_json(self, *, user, **kwargs):
            data = json.loads(
                user.split(BOUNDARY_START + "\n", 1)[1].rsplit("\n" + BOUNDARY_END, 1)[
                    0
                ]
            )
            items = []
            if data["speaker_id"] == "learner-a":
                items.append(
                    {
                        "speaker_id": "learner-a",
                        "explanation": "The third-person singular subject needs 'goes'.",
                        "remediation": "Say 'He goes to school every day.'",
                        "citations": [
                            {"segment_id": f"line-{citation_owner}", "quote": text}
                        ],
                    }
                )
            return LLMResult(
                parsed={"items": items},
                prompt_tokens=1,
                completion_tokens=1,
                model="source-refinement-test-only",
                latency_ms=0,
            )

    result = await coach(request, IdenticalTextProvider(), "language")
    assert len(result.feedback) == int(accepted)
    assert result.rejected_count == int(not accepted)
    if accepted:
        assert result.feedback[0].speaker_id == "learner-a"
        assert result.feedback[0].citations[0].segment_id == "line-learner-a"
        assert result.feedback[0].citations[0].quote == text


def said_and_claimed(said, claim, quote=None, **changes):
    """Whether the claim counts as said, when `quote` is its cited line."""
    lines = said if isinstance(said, tuple) else (said,)
    request = debate(*((LINH, line) for line in lines), (NAM, "No."), **changes)
    quote = quote or lines[0]
    item = ClaimCandidate(
        speaker_id=LINH,
        segment_id=line_id(1 + next(i for i, x in enumerate(lines) if quote in x)),
        quote=quote,
        normalized_text=claim,
        claim_type="factual",
        checkworthiness=0.9,
    )
    return claim_was_said(request, item)


def test_a_claim_on_unclear_words_is_rejected():
    said = "about fifteen percent"
    claim = "About 15 percent agree."
    unclear = {line_id(1): [(6, 13)]}
    assert said_and_claimed(said, claim)
    assert not said_and_claimed(said, claim, unclear_spans=unclear)
    # The quote is clear, but the number is only in the unclear words.
    assert not said_and_claimed(said, claim, quote="percent", unclear_spans=unclear)


def test_a_number_the_speaker_did_not_say_is_rejected():
    assert not said_and_claimed("eight hours", "Students need 15 hours.")
    assert not said_and_claimed("eight million people", "8 billion people live there.")


@pytest.mark.parametrize(
    "said, claim",
    [
        ("fifteen percent agree", "15% of students agree"),
        ("in twenty twenty four", "In 2024"),
        ("nineteen ninety", "In 1990"),
        ("one point five million people", "1.5 million people"),
        ("one point five million people", "1,500,000 people"),
        ("two thousand five hundred cars", "2,500 cars"),
        ("a hundred and twenty buses", "120 buses"),
        ("twenty-four hours", "24 hours"),
        ("ten to fifteen hours", "10-15 hours"),
        ("2024, 15 people", "15 people in 2024"),
        ("a bus carries fifty", "One bus carries 50"),
        ("fifty square metres, or 50 m²", "50 m²"),
    ],
)
def test_number_words_and_digits_are_equal(said, claim):
    assert said_and_claimed(said, claim)


def test_a_claim_mostly_not_in_the_turn_is_rejected():
    claim = "Teenagers who sleep under seven hours become ill more often."
    assert not said_and_claimed("sleep.", claim)
    # The whole turn counts, and so does the motion.
    turn = ("Teenagers who sleep under seven hours", "become ill more often.")
    assert said_and_claimed(turn, claim, quote="become ill more often.")
    assert said_and_claimed(
        "it helps them", "Later schools help", motion="Later schools"
    )


@pytest.mark.parametrize(
    "said, claim, motion",
    [
        ("sleep.", "Kids who play get sick.", ""),
        ("i like dogs", "Cars kill many kids.", ""),
        ("fast food is good", "Fast food is not safe for kids.", ""),
        # The motion names the topic. It does not show what was said about it.
        ("sleep.", "Homework makes students lose sleep.", "Homework should be banned"),
        ("sleep.", "Kids need more play.", "Kids need to play more"),
    ],
)
def test_an_invented_claim_in_short_or_motion_words_is_rejected(said, claim, motion):
    assert not said_and_claimed(said, claim, motion=motion)


@pytest.mark.parametrize(
    "said, claim, motion",
    [
        ("cars kill kids", "Cars kill kids.", ""),
        ("bus is good for the air", "Buses are good for the air.", ""),
        ("it is bad for kids", "Homework is bad for kids.", "No more homework"),
    ],
)
def test_a_real_claim_in_short_words_is_kept(said, claim, motion):
    assert said_and_claimed(said, claim, motion=motion)


def test_a_corrected_plural_still_counts_as_said():
    said = ("We need eight hour", "sleep.")
    assert said_and_claimed(said, "People need eight hours of sleep.")


@pytest.mark.asyncio
async def test_the_detector_keeps_only_claims_that_were_said():
    def claims(*_):
        return {
            "claims": [
                {
                    "speaker_id": "A",
                    "segment_id": "s1",
                    "quote": "Buses carry fifty people.",
                    "normalized_text": text,
                    "claim_type": "factual",
                    "checkworthiness": 0.9,
                }
                for text in ("Buses carry 50 people.", "Buses carry 90 people.")
            ]
        }

    request = debate((LINH, "Buses carry fifty people."), (NAM, "No."))
    report = await detect_claims(request, ScriptedLLM(claims))
    assert [c.normalized_text for c in report.claims] == ["Buses carry 50 people."]
    assert report.rejected_count == 1


@pytest.mark.asyncio
async def test_one_malformed_claim_does_not_lose_the_others():
    good = {
        "speaker_id": "A",
        "segment_id": "s1",
        "quote": "Buses carry fifty people.",
        "normalized_text": "Buses carry 50 people.",
        "claim_type": "factual",
        "checkworthiness": 0.9,
    }
    bad = [{**good, "claim_type": "guess"}, {**good, "checkworthiness": 1.2}, "text"]
    request = debate((LINH, "Buses carry fifty people."), (NAM, "No."))
    report = await detect_claims(
        request, ScriptedLLM(lambda *_: {"claims": [*bad, good]})
    )
    assert [c.normalized_text for c in report.claims] == ["Buses carry 50 people."]
    # An answer with nothing readable is a failure, not "no claims".
    with pytest.raises(ValidationError):
        await detect_claims(request, ScriptedLLM(lambda *_: {"claims": bad}))


def provider_receipt(tmp_path, *, real=True, structural=True):
    path = tmp_path / "provider.json"
    path.write_text(
        json.dumps(
            {
                "provider": "test-transport",
                "model": "test-model",
                "real_provider": real,
                "structural_checks_passed": structural,
                "expectations": [
                    {
                        "id": "SEM-ERROR",
                        "feature": "FG-06",
                        "expected": "Check grammar diagnosis.",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    return path


def confirmed_matrix(path):
    matrix = prepare_review(path)
    matrix.update(
        reviewer_name="Trần Lê Anh Tuấn",
        reviewer_student_id="24125107",
        review_date="2026-12-08",
        reviewer_confirmation=True,
    )
    matrix["rows"][0].update(
        decision="Pass",
        reason="Synthetic test declaration only.",
        evidence_reference="outputs.language_A2.feedback[0]",
    )
    return matrix


def test_semantic_review_template_never_fabricates_human_decision(tmp_path):
    path = provider_receipt(tmp_path)
    matrix = prepare_review(path)
    assert matrix["rows"][0]["decision"] == "Pending"
    assert matrix["reviewer_confirmation"] is False
    assert validate_review(matrix, path)["matrix_complete"] is False


def test_semantic_review_rejects_scripted_or_failed_provider_receipt(tmp_path):
    path = provider_receipt(tmp_path, real=False, structural=False)
    outcome = validate_review(confirmed_matrix(path), path)
    assert "real_provider_evidence_required" in outcome["errors"]
    assert "provider_structural_checks_not_passed" in outcome["errors"]


def test_semantic_review_receipt_cannot_be_swapped_after_human_declaration(tmp_path):
    path = provider_receipt(tmp_path)
    matrix = confirmed_matrix(path)
    path.write_text(path.read_text(encoding="utf-8") + "\n", encoding="utf-8")
    outcome = validate_review(matrix, path)
    assert outcome["declared_all_pass"] is False
    assert "provider_receipt_hash_mismatch" in outcome["errors"]


def test_semantic_review_complete_matrix_preserves_fail_and_identity_limits(tmp_path):
    path = provider_receipt(tmp_path)
    matrix = confirmed_matrix(path)
    outcome = validate_review(matrix, path)
    assert outcome["declared_all_pass"] is True
    assert outcome["human_identity_authenticated"] is False
    assert outcome["semantic_truth_verified_by_tool"] is False
    matrix["rows"][0]["decision"] = "Fail"
    outcome = validate_review(matrix, path)
    assert outcome["matrix_complete"] is True
    assert outcome["declared_all_pass"] is False
    assert outcome["failed_expectations"] == ["SEM-ERROR"]


def test_semantic_review_cannot_replace_expected_rubric_with_an_easier_one(tmp_path):
    path = provider_receipt(tmp_path)
    matrix = confirmed_matrix(path)
    matrix["rows"][0]["expected"] = "Any output is acceptable."
    outcome = validate_review(matrix, path)
    assert outcome["declared_all_pass"] is False
    assert "SEM-ERROR:benchmark_expectation_changed" in outcome["errors"]
