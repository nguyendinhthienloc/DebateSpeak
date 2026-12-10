"""CEFR-aware language and argument coaching, filtered by the existing guard."""

import asyncio
import hashlib
import re

from app.adapters.llm import LLMAdapter, validate_completion
from app.domain.grounding import Citation, FeedbackItem, ground_feedback
from pydantic import ValidationError

from .models import (
    AnalysisRequest,
    CoachDraft,
    CoachKind,
    CoachReport,
    Evidence,
    GroundingError,
)
from .prompts import COMMON, data_prompt
from .provider import InvalidOutputError

LANGUAGE_KINDS = {"GRAMMAR", "VOCABULARY", "CLARITY", "SENTENCE_STRUCTURE"}
ARGUMENT_KINDS = {"STRUCTURE", "REBUTTAL", "EVIDENCE", "RELEVANCE", "FALLACY"}
CEFR_NOTE_LIMITS = {"A1": 3, "A2": 3, "B1": 5, "B2": 7, "C1": 10, "C2": 10}


def language_chunks(segments, word_budget=300):
    """Keep exact source substrings/IDs while packing bounded ordered chunks."""
    chunks, current, count = [], [], 0
    for segment in segments:
        words = list(re.finditer(r"\S+", segment.text))
        for offset in range(0, len(words), word_budget):
            selected = words[offset : offset + word_budget]
            if current and count + len(selected) > word_budget:
                chunks.append(current)
                current, count = [], 0
            item = segment.model_dump()
            item["text"] = segment.text[selected[0].start() : selected[-1].end()]
            current.append(item)
            count += len(selected)
    if current:
        chunks.append(current)
    return chunks


def language_evidence_allowed(request, citations):
    index = {segment.segment_id: segment for segment in request.segments}
    for citation in citations:
        source = index.get(citation.segment_id)
        if source is None:
            return False
        start = source.text.find(citation.quote)
        while start >= 0:
            end = start + len(citation.quote)
            if any(
                start < unclear_end and end > unclear_start
                for unclear_start, unclear_end in request.unclear_spans.get(
                    citation.segment_id, []
                )
            ):
                return False
            start = source.text.find(citation.quote, start + 1)
    return True


async def gather_cancel_on_error(*coroutines):
    """Finish or cancel every request before a failed stage can be retried."""
    tasks = [asyncio.create_task(coroutine) for coroutine in coroutines]
    try:
        return await asyncio.gather(*tasks)
    finally:
        # gather propagates the first provider failure without cancelling siblings.
        # Explicit cleanup also runs on an enclosing stage timeout/cancellation.
        for task in tasks:
            if not task.done() and not task.cancelling():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


def checked_evidence(
    request: AnalysisRequest,
    speaker_id: str,
    citations: list[Evidence],
    *,
    explanation: str = "Assessment evidence.",
    remediation: str = "Review the cited evidence.",
) -> bool:
    if speaker_id not in request.participants:
        return False
    if any(c.segment_id in request.flagged_segment_ids for c in citations):
        return False
    item = FeedbackItem(
        feedback_id="evidence-check",
        debate_id=request.debate_id,
        speaker_id=speaker_id,
        kind="argument",
        explanation=explanation,
        remediation=remediation,
        citations=tuple(
            Citation(segment_id=c.segment_id, quote=c.quote) for c in citations
        ),
    )
    return bool(ground_feedback([item], request.segments).accepted)


async def coach(
    request: AnalysisRequest, llm: LLMAdapter, kind: CoachKind, *, max_chunks=8
) -> CoachReport:
    if kind not in ("language", "argument"):
        raise ValueError("unknown coach kind")
    if type(max_chunks) is not int or not 1 <= max_chunks <= 20:
        raise ValueError("max_chunks must be an integer from 1 to 20")

    async def for_speaker(speaker_id):
        level = request.cefr_levels[speaker_id]
        task = (
            "Identify grammatical/lexical errors only when evidenced. Adapt explanations and exercises "
            f"to CEFR {level}; basic forms at A1/A2, increasingly nuanced register at B2/C1/C2."
            if kind == "language"
            else "Analyse claim/support structure, relevance of rebuttals and logical fallacies. "
            "A fallacy allegation must quote the exact faulty inference and explain why it fails. "
            "Use the opposing turns as context for whether the target speaker answered the argument. "
            "Critique only speaker_id, and cite only that target speaker's own words. "
            "Never attribute the opponent's words to the target. Do not mistake disagreement for a fallacy."
        )
        task += (
            f" Rank notes by frequency times intelligibility_impact; retain at most {CEFR_NOTE_LIMITS[level]} "
            "highest-priority notes. Supply note_kind: "
            + (
                ", ".join(sorted(LANGUAGE_KINDS))
                if kind == "language"
                else ", ".join(sorted(ARGUMENT_KINDS))
            )
            + ". For each argument point by the target, provide outcome ANSWERED/CONCEDED/NO_ANSWER; "
            "answered or conceded points require an exact quote from the OTHER speaker as answer. "
            "Argument coach sets points_assessed:true after checking all supplied points, even when "
            "there are none. Language coach returns no points and points_assessed:false. "
            "Do not criticize unclear source spans."
        )
        sources = [
            s
            for s in request.segments
            if s.segment_id not in request.flagged_segment_ids
            and (kind == "argument" or s.speaker_id == speaker_id)
        ]
        chunks = (
            language_chunks(sources)
            if kind == "language"
            else [[s.model_dump() for s in sources]]
        )
        drafts = []
        for chunk in chunks[:max_chunks]:
            prompt = data_prompt(
                {
                    "speaker_id": speaker_id,
                    "cefr_level": level,
                    "motion": request.motion,
                    "unclear_spans": request.unclear_spans,
                    "segments": chunk,
                },
                CoachDraft,
            )
            for attempt in range(2):
                repair = (
                    "\nRepair the previous invalid JSON/schema. Return exactly the requested schema."
                    if attempt
                    else ""
                )
                try:
                    result = await llm.complete_json(
                        system=f"ROLE: {kind.upper()}_COACH\n{COMMON}\n{task}{repair}",
                        user=prompt,
                        schema=CoachDraft,
                        temperature=0.0,
                        max_tokens=4000,
                    )
                    drafts.append(validate_completion(result, CoachDraft))
                    break
                except (InvalidOutputError, ValidationError):
                    if attempt:
                        raise
        return speaker_id, drafts, max(0, len(chunks) - max_chunks)

    responses = await gather_cancel_on_error(
        *(for_speaker(s) for s in request.participants)
    )
    feedback, note_kinds, points, rejected, truncated = [], {}, [], 0, 0
    points_assessed = kind == "argument" and all(
        draft.points_assessed for _, drafts, _ in responses for draft in drafts
    )
    for expected_speaker, drafts, omitted in responses:
        truncated += omitted
        candidates = [item for draft in drafts for item in draft.items]
        candidates.sort(
            key=lambda item: -(item.frequency * item.intelligibility_impact)
        )
        accepted_count = 0
        for position, item in enumerate(candidates):
            if (
                item.speaker_id != expected_speaker
                or not item.explanation.strip()
                or not item.remediation.strip()
                or not checked_evidence(request, item.speaker_id, item.citations)
                or (
                    kind == "language"
                    and not language_evidence_allowed(request, item.citations)
                )
                or (
                    item.note_kind is not None
                    and item.note_kind
                    not in (LANGUAGE_KINDS if kind == "language" else ARGUMENT_KINDS)
                )
            ):
                rejected += 1
                continue
            if (
                accepted_count
                >= CEFR_NOTE_LIMITS[request.cefr_levels[expected_speaker]]
            ):
                continue
            identity = f"{request.debate_id}:{kind}:{expected_speaker}:{position}:{item.model_dump_json()}"
            feedback_id = hashlib.sha256(identity.encode()).hexdigest()[:24]
            feedback.append(
                FeedbackItem(
                    feedback_id=feedback_id,
                    debate_id=request.debate_id,
                    speaker_id=expected_speaker,
                    kind=kind,
                    explanation=item.explanation,
                    remediation=item.remediation,
                    citations=tuple(Citation(**c.model_dump()) for c in item.citations),
                )
            )
            accepted_count += 1
            if item.note_kind is not None:
                note_kinds[feedback_id] = item.note_kind
        for draft in drafts:
            for point in draft.points:
                own_valid = point.speaker_id == expected_speaker and checked_evidence(
                    request, expected_speaker, [point.quote]
                )
                opposing = next(
                    s for s in request.participants if s != expected_speaker
                )
                answer_valid = (
                    point.answer is None
                    if point.outcome == "NO_ANSWER"
                    else point.answer is not None
                    and checked_evidence(request, opposing, [point.answer])
                )
                if kind != "argument" or not own_valid or not answer_valid:
                    rejected += 1
                    continue
                identity = (
                    f"{request.debate_id}:{expected_speaker}:{point.model_dump_json()}"
                )
                point.point_id = hashlib.sha256(identity.encode()).hexdigest()[:24]
                points.append(point)
    return CoachReport(
        feedback=feedback,
        rejected_count=rejected,
        truncated_count=truncated,
        note_kinds=note_kinds,
        points=points,
        points_assessed=points_assessed,
    )


def require_evidence(
    request: AnalysisRequest, speaker_id: str, citations: list[Evidence]
):
    if not checked_evidence(request, speaker_id, citations):
        raise GroundingError("assessment contains ungrounded or misattributed evidence")
