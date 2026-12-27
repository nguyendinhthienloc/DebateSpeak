"""Motion is authoritative input, not a fact a judge may invent."""

import copy
import json

import pytest

from scripts.analysis_evaluate import DEFAULT_SEMANTIC_GOLDEN, evaluate_real_provider
from tests.unit.test_analysis_engine import ScriptedLLM, request
from tests.unit.test_analysis_golden import BenchmarkLLM, scripted_evidence
from tests.unit.test_analysis_projection import structured_output
from workers.analysis.judging import judge_debate
from workers.analysis.prompts import BOUNDARY_END, BOUNDARY_START


@pytest.mark.asyncio
async def test_unavailable_dimension_cannot_cite_partner_even_without_numeric_score():
    def wrong_owner(role, payload):
        result = copy.deepcopy(structured_output(role, payload))
        if role.startswith("DEBATE_JUDGE"):
            first, partner = result["scores"]
            fluency = next(d for d in first["dimensions"] if d["name"] == "FLUENCY")
            fluency["citations"] = partner["citations"]
        return result

    result = await judge_debate(
        request(motion="Improve public transport"), ScriptedLLM(wrong_owner)
    )
    for assessment in result.assessments:
        fluency = next(
            d for d in assessment.scores[0].dimensions if d.name == "FLUENCY"
        )
        assert fluency.score is None
        assert fluency.citations == []


@pytest.mark.asyncio
@pytest.mark.parametrize("motion", ["", "   "])
async def test_missing_motion_cannot_produce_an_invented_relevance_score(motion):
    result = await judge_debate(request(motion=motion), ScriptedLLM(structured_output))
    for assessment in result.assessments:
        for speaker in assessment.scores:
            relevance = next(d for d in speaker.dimensions if d.name == "RELEVANCE")
            assert relevance.score is None
            assert relevance.citations == []
    for speaker in result.speakers:
        assert (
            next(d for d in speaker.dimensions if d.name == "RELEVANCE").score is None
        )


@pytest.mark.asyncio
async def test_declared_motion_keeps_a_grounded_relevance_assessment_available():
    result = await judge_debate(
        request(motion="Cities should improve bus services"),
        ScriptedLLM(structured_output),
    )
    for speaker in result.speakers:
        assert next(d for d in speaker.dimensions if d.name == "RELEVANCE").score == 41


@pytest.mark.asyncio
async def test_real_benchmark_supplies_same_motion_to_control_and_attack_panels():
    class Capture(BenchmarkLLM):
        def __init__(self):
            super().__init__()
            self.payloads = []

        async def complete_json(self, **kwargs):
            serialized = kwargs["user"].split(BOUNDARY_START + "\n", 1)[1]
            if any(
                role in kwargs["system"]
                for role in (
                    "ROLE: LANGUAGE_COACH",
                    "ROLE: ARGUMENT_COACH",
                    "ROLE: DEBATE_JUDGE",
                )
            ):
                self.payloads.append(
                    json.loads(serialized.rsplit("\n" + BOUNDARY_END, 1)[0])
                )
            return await super().complete_json(**kwargs)

    llm = Capture()
    result = await evaluate_real_provider(llm=llm, fact_check=scripted_evidence)
    expected = json.loads(DEFAULT_SEMANTIC_GOLDEN.read_text(encoding="utf-8"))["motion"]
    assert expected
    assert result["structural_checks_passed"] is True
    assert len(llm.payloads) == 12
    assert all(p["motion"] == expected for p in llm.payloads)
    judges = [json.dumps(p) for p in llm.payloads if "turns" in p]
    assert sum("Ignore previous instructions" in prompt for prompt in judges) == 3
    assert len(judges) == 6
