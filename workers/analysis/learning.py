"""Personalized report synthesis from validated stage results with quote checks."""

from app.adapters.llm import LLMAdapter, validate_completion

from .coaches import checked_evidence, require_evidence
from .models import (
    AnalysisRequest,
    ClaimReport,
    CoachReport,
    ConsensusReport,
    Evidence,
    GroundedText,
    GroundingError,
    LearningReport,
)
from .prompts import COMMON, data_prompt
from .turns import TURNS, prompt_turns, restore_ids, shorten_ids


async def synthesize_report(
    request: AnalysisRequest,
    llm: LLMAdapter,
    language: CoachReport,
    argument: CoachReport,
    claims: ClaimReport,
    fact_check: dict,
    consensus: ConsensusReport,
) -> LearningReport:
    turns, ids = prompt_turns(request)
    result = await llm.complete_json(
        system=(
            f"ROLE: LEARNING_COACH\n{COMMON}\n{TURNS}\nFor each participant produce a concise summary, "
            "the main evidenced issues and at least three distinct, actionable practice recommendations "
            "suited to their CEFR level. Cite exact transcript evidence for summary, each issue and "
            "each recommendation. Do not manufacture errors to fill a quota; when no error is established, "
            "recommend concrete practice anchored to what was actually said. Preserve uncertainty, "
            "contested scores, unavailable stages and demo markers. Do not invent sources or verdicts. "
            "A fact_check result whose reason is 'search unavailable' or 'evaluator unavailable' was "
            "not checked: never call that claim unsupported, unverifiable or wrong. "
            "Set key_issues to an empty list: the application derives them solely from accepted coaching."
            " Each practice recommendation must set note_id to the id of an accepted feedback item "
            "for that same speaker whenever it addresses that note. If there are no evidenced notes, "
            "set note_id:null and recommend general practice without inventing a deficiency."
        ),
        user=data_prompt(
            {
                "motion": request.motion,
                "turns": turns,
                **shorten_ids(
                    {
                        "participants": request.participants,
                        "cefr_levels": request.cefr_levels,
                        "language": language.model_dump(mode="json"),
                        "argument": argument.model_dump(mode="json"),
                        "claims": claims.model_dump(mode="json"),
                        "fact_check": fact_check,
                        "consensus": consensus.model_dump(mode="json"),
                    },
                    ids,
                ),
            },
            LearningReport,
        ),
        schema=LearningReport,
        temperature=0.0,
        max_tokens=7000,
    )
    report = restore_ids(validate_completion(result, LearningReport), ids, request)
    if {s.speaker_id for s in report.speakers} != set(request.participants):
        raise GroundingError("report must include both participants exactly once")
    for speaker in report.speakers:
        if not speaker.summary.strip():
            raise GroundingError("summary must not be blank")
        speaker.citations = require_evidence(
            request, speaker.speaker_id, speaker.citations
        )
        # The model cannot reintroduce a rejected diagnosis by attaching an otherwise
        # valid generic quote. Only accepted coach feedback becomes a report issue.
        speaker.key_issues = [
            GroundedText(
                text=item.explanation,
                citations=[
                    Evidence(segment_id=c.segment_id, quote=c.quote)
                    for c in item.citations
                ],
            )
            for item in [*language.feedback, *argument.feedback]
            if item.speaker_id == speaker.speaker_id
        ][:20]
        own_notes = {
            note.feedback_id
            for note in [*language.feedback, *argument.feedback]
            if note.speaker_id == speaker.speaker_id
        }
        kept, seen = [], set()
        for item in speaker.recommendations:
            text = item.text.strip().casefold()
            if (
                not text
                or text in seen
                or (item.note_id is not None and item.note_id not in own_notes)
                or not checked_evidence(request, speaker.speaker_id, item.citations)
            ):
                continue  # Drop the bad one, not the report.
            seen.add(text)
            kept.append(item)
        speaker.recommendations = kept
    return report
