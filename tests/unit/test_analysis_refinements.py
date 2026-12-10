"""Source-traced refinement of SCRUM-70 BL-06-03/05.

The baseline covers exact quote and opponent line identity separately. The
refinement makes both speakers say identical words: global text membership can
no longer substitute for speaker/segment authorization. A repaired/refactored
coach must still reject the opponent's line ID even though its words match.
"""

import json

import pytest
from app.adapters.llm import LLMResult

from scripts.analysis_review import prepare_review, validate_review
from workers.analysis.coaches import coach
from workers.analysis.models import AnalysisRequest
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
