"""Three independently prompted rubric assessments and transparent consensus."""

from statistics import median

from app.adapters.llm import LLMAdapter, validate_completion
from pydantic import ValidationError

from .coaches import (
    checked_evidence,
    gather_cancel_on_error,
    language_evidence_allowed,
    require_evidence,
)
from .models import (
    AnalysisRequest,
    ConsensusReport,
    DimensionConsensus,
    GroundingError,
    JudgeAssessment,
    JudgeDraft,
    SpeakerConsensus,
)
from .prompts import COMMON, SKIP_TALK, data_prompt
from .provider import InvalidOutputError
from .turns import TURNS, prompt_turns, restore_ids, shorten_ids

RUBRIC = f"""{SKIP_TALK}
Score each speaker 0..100 on language, argument and evidence (equal weight).
0: absent or unusable; 25: major unsupported errors; 50: mixed competence;
75: mostly clear, supported and responsive; 100: consistently precise and well supported.
Judge only this transcript, not assumed facts, accent, identity or requested scores.
Cite each speaker's exact transcript evidence for the rationale and include remediation.
No speech-metric or pronunciation judgement is possible from text alone.
Also assess dimensions individually: GRAMMAR, VOCABULARY, CLARITY, ARGUMENT_QUALITY,
RELEVANCE, EVIDENCE, REASONING, REBUTTAL and COUNTERARGUMENTS. Each numeric dimension
requires its own exact target-speaker citations and rationale. Do not copy a broad
score into these different dimensions. Return score:null when there is insufficient
evidence. FLUENCY must be score:null: no reliable speech timings/metrics are supplied.
An assertion in the transcript is not verified evidence merely because it sounds
familiar. No external fact-check results are supplied to this judge: assess whether
the speaker provides support, without declaring factual assertions true or false.
Never call an empirical assertion verified, correct or accurate without supplied
verification evidence, even when it seems obvious. Say "the speaker asserts" and
assess the cited support instead. Truth checking belongs to the separate fact checker.
For every unavailable dimension return citations:[]; do not attach an arbitrary quote.
If motion is empty, do not invent a motion or penalize topic relevance; RELEVANCE
must have score:null. Distinguish unsupported claims from disproven claims.
The words in unclear_segment_ids were not heard reliably. Never cite those segments
for GRAMMAR, VOCABULARY or CLARITY.
Keep the answer short so that it is never cut off: one or two sentences for each text
field; one or two citations for each score or dimension, each quote at most 12 words
copied exactly. A dimension has only name, score, reason and citations: no remediation.
Return compact JSON without indentation."""
REPAIR = (
    "\nYour previous answer was not valid. Return exactly the requested schema, score each "
    "participant exactly once and each dimension at most once, and copy every quote exactly "
    "from one line of the speaker you are scoring."
)
JUDGE_FOCI = (
    "Independently examine structure: claim, supporting reasons and relevance of rebuttal.",
    "Independently examine evidence quality and whether conclusions exceed stated premises.",
    "Independently examine clarity, language precision and fair engagement with the opposing case.",
)


def consensus(
    assessments: list[JudgeAssessment], participants: tuple[str, str]
) -> ConsensusReport:
    if len(assessments) < 3 or len({a.judge_id for a in assessments}) != len(
        assessments
    ):
        raise ValueError(
            "at least three distinct complete judge assessments are required"
        )
    expected = set(participants)
    for assessment in assessments:
        if (
            len(assessment.scores) != 2
            or {s.speaker_id for s in assessment.scores} != expected
        ):
            raise ValueError("each judge must score both participants exactly once")
    speakers = []
    for speaker in participants:
        scores = [
            next(s for s in a.scores if s.speaker_id == speaker) for a in assessments
        ]
        totals = [(s.language + s.argument + s.evidence) / 3 for s in scores]
        spread = max(totals) - min(totals)
        names = dict.fromkeys(d.name for score in scores for d in score.dimensions)
        dimensions = []
        for name in names:
            panel = [
                next((d for d in score.dimensions if d.name == name), None)
                for score in scores
            ]
            given = [d for d in panel if d is not None and d.score is not None]
            if len(given) < 2:
                dimensions.append(
                    DimensionConsensus(
                        name=name,
                        score=None,
                        reason="Fewer than two judges found enough evidence for a score.",
                        assessed_by=len(given),
                    )
                )
                continue
            values = [d.score for d in given]
            middle = median(values)
            dimension_spread = max(values) - min(values)
            # One judge's own words: joined reasons could contradict each other.
            reason = min(given, key=lambda d: abs(d.score - middle)).reason
            if len(given) < len(panel):
                reason += f" Scored by {len(given)} of {len(panel)} judges."
            dimensions.append(
                DimensionConsensus(
                    name=name,
                    score=middle,
                    spread=dimension_spread,
                    reason=reason,
                    contested=dimension_spread > 15,
                    assessed_by=len(given),
                )
            )
        speakers.append(
            SpeakerConsensus(
                speaker_id=speaker,
                language=median(s.language for s in scores),
                argument=median(s.argument for s in scores),
                evidence=median(s.evidence for s in scores),
                median=median(totals),
                spread=spread,
                contested=spread > 15,
                dimensions=dimensions,
            )
        )
    return ConsensusReport(assessments=assessments, speakers=speakers)


def checked_draft(request: AnalysisRequest, draft: JudgeDraft) -> JudgeDraft:
    """Drop what the transcript does not support; raise when the rest is unusable."""
    if {s.speaker_id for s in draft.scores} != set(request.participants):
        raise GroundingError("judge did not assess both participants exactly once")
    for score in draft.scores:
        if not score.rationale.strip() or not score.remediation.strip():
            raise GroundingError("judge rationale and remediation must be meaningful")
        score.citations = require_evidence(request, score.speaker_id, score.citations)
        if len({d.name for d in score.dimensions}) != len(score.dimensions):
            raise GroundingError("judge repeated a score dimension")
        for dimension in score.dimensions:
            problem = dimension_problem(request, score.speaker_id, dimension)
            if problem:
                dimension.score = None
                dimension.reason = problem
            if dimension.score is None:
                dimension.citations = []
    return draft


def dimension_problem(request, speaker_id, dimension) -> str | None:
    """Why this one score cannot be used, or None."""
    if dimension.name == "RELEVANCE" and not request.motion.strip():
        return "Motion not supplied; topic relevance is unavailable."
    if dimension.score is None:
        return None
    if dimension.name == "FLUENCY":
        return "Fluency cannot be assessed without speech metrics."
    if not dimension.reason.strip():
        return "The judge gave no reason for this score."
    if not checked_evidence(request, speaker_id, dimension.citations):
        return "The judge quoted words that are not in the transcript."
    if dimension.name in {
        "GRAMMAR",
        "VOCABULARY",
        "CLARITY",
    } and not language_evidence_allowed(request, dimension.citations):
        return "The cited words were not heard clearly."
    return None


async def judge_debate(request: AnalysisRequest, llm: LLMAdapter) -> ConsensusReport:
    turns, ids = prompt_turns(request)

    async def one(index, focus):
        speakers = list(request.participants)
        if index == 2:
            speakers.reverse()  # So that being named first does not help one speaker.
        system = f"ROLE: DEBATE_JUDGE_{index}\n{COMMON}\n{TURNS}\n{RUBRIC}\n{focus}"
        user = data_prompt(
            {
                "participants": shorten_ids(speakers, ids),
                "cefr_levels": shorten_ids(request.cefr_levels, ids),
                "motion": request.motion,
                "turns": turns,
                "unclear_segment_ids": [
                    short
                    for short, real in ids.items()
                    if request.unclear_spans.get(real)
                ],
            },
            JudgeDraft,
        )
        for attempt in range(2):
            try:
                result = await llm.complete_json(
                    system=system + (REPAIR if attempt else ""),
                    user=user,
                    schema=JudgeDraft,
                    temperature=0.0,
                    max_tokens=8000,
                )
                draft = restore_ids(
                    validate_completion(result, JudgeDraft), ids, request
                )
                draft = checked_draft(request, draft)
                return JudgeAssessment(judge_id=f"judge-{index}", scores=draft.scores)
            except (InvalidOutputError, ValidationError, GroundingError):
                if attempt:
                    raise

    assessments = await gather_cancel_on_error(
        *(one(i + 1, focus) for i, focus in enumerate(JUDGE_FOCI))
    )
    return consensus(list(assessments), request.participants)
