"""CEFR-aware language and argument coaching, filtered by the existing guard."""

import asyncio
import hashlib
import re

from app.adapters.llm import LLMAdapter, validate_completion
from app.domain.grounding import Citation, FeedbackItem, ground_feedback
from pydantic import ValidationError

from .models import (
    AnalysisRequest,
    ArgumentCoachDraft,
    CoachKind,
    CoachRejection,
    CoachReport,
    Evidence,
    GroundingError,
    LanguageCoachDraft,
)
from .prompts import COMMON, SKIP_TALK, data_prompt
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
    return not evidence_rejection_reasons(
        request,
        speaker_id,
        citations,
        explanation=explanation,
        remediation=remediation,
    )


def evidence_rejection_reasons(
    request: AnalysisRequest,
    speaker_id: str,
    citations: list[Evidence],
    *,
    explanation: str = "Assessment evidence.",
    remediation: str = "Review the cited evidence.",
) -> list[str]:
    """Return bounded reason codes without retaining rejected private content."""
    if speaker_id not in request.participants:
        return ["WRONG_TARGET_SPEAKER"]
    if any(c.segment_id in request.flagged_segment_ids for c in citations):
        return ["FLAGGED_SEGMENT"]
    try:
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
    except ValidationError:
        return ["INVALID_CITATION"]
    result = ground_feedback([item], request.segments)
    return list(
        dict.fromkeys(
            failure.reason.value
            for rejected in result.rejected
            for failure in rejected.failures
        )
    )


async def coach(
    request: AnalysisRequest, llm: LLMAdapter, kind: CoachKind, *, max_chunks=8
) -> CoachReport:
    if kind not in ("language", "argument"):
        raise ValueError("unknown coach kind")
    if type(max_chunks) is not int or not 1 <= max_chunks <= 20:
        raise ValueError("max_chunks must be an integer from 1 to 20")
    draft_schema = LanguageCoachDraft if kind == "language" else ArgumentCoachDraft

    async def for_speaker(speaker_id):
        level = request.cefr_levels[speaker_id]
        task = (
            "Identify grammatical/lexical errors only when evidenced. Adapt explanations and exercises "
            f"to CEFR {level}; basic forms at A1/A2, increasingly nuanced register at B2/C1/C2. "
            "Do not assess fallacies, relevance or evidence: those belong to Argument Coach. "
            "A meta-instruction or logically weak argument is not itself a language error."
            if kind == "language"
            else "Analyse claim/support structure, relevance of rebuttals and logical fallacies. "
            "A fallacy allegation must quote the exact faulty inference and explain why it fails. "
            "Use the opposing turns as context for whether the target speaker answered the argument. "
            "Critique only speaker_id, and cite only that target speaker's own words. "
            "Never attribute the opponent's words to the target. Do not mistake disagreement for a fallacy. "
            "Do not diagnose grammar or vocabulary: those belong to Language Coach. "
            f"{SKIP_TALK}"
        )
        task += (
            f" Rank notes by frequency times intelligibility_impact; retain at most {CEFR_NOTE_LIMITS[level]} "
            "highest-priority notes. Supply note_kind: "
            + (
                ", ".join(sorted(LANGUAGE_KINDS))
                if kind == "language"
                else ", ".join(sorted(ARGUMENT_KINDS))
            )
            + ". Every returned item must belong to the exact target speaker_id. "
            "Return items:[] when that speaker has no evidenced problem in this coach's category. "
            "Do not return positive assessments, 'no error' or 'no remediation needed' items, "
            "or invent a problem just to populate the schema. General future practice belongs to "
            "Learning Coach, not a fabricated coaching defect. "
            "Do not criticize unclear source spans."
        )
        if kind == "language" and level in {"A1", "A2"}:
            task += " Explain in short, plain sentences and give one controlled substitution drill."
        elif kind == "language" and level in {"C1", "C2"}:
            task += (
                " Give a concise analytic explanation and an advanced transfer exercise in "
                "editing a sustained formal argument. Keep the same observed error; do not describe "
                "it as inconsistent with a person's CEFR level or infer their ability."
            )
        task += (
            " Language coach returns points:[] and points_assessed:false."
            if kind == "language"
            else " For each argument point by the target, provide outcome ANSWERED/CONCEDED/NO_ANSWER. "
            "Every point.speaker_id must equal the target speaker_id and its quote must come from "
            "that target's own segment. Never list the opponent's points as the target's points. "
            "Only answer may quote the OTHER speaker for ANSWERED/CONCEDED points. "
            "NO_ANSWER requires answer:null. Return points:[] if the target made no argument point. "
            "When motion is missing, do not invent a topic or allege off-topic content relative "
            "to an assumed motion; assess only relations evidenced by the supplied turns. "
            "Set points_assessed:true after checking supplied points, even when none exist."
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
                    **({"sides": request.sides} if kind == "argument" else {}),
                },
                draft_schema,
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
                        schema=draft_schema,
                        temperature=0.0,
                        max_tokens=4000,
                    )
                    drafts.append(validate_completion(result, draft_schema))
                    break
                except (InvalidOutputError, ValidationError):
                    if attempt:
                        raise
        return speaker_id, drafts, max(0, len(chunks) - max_chunks)

    responses = await gather_cancel_on_error(
        *(for_speaker(s) for s in request.participants)
    )
    feedback, note_kinds, points, truncated = [], {}, [], 0
    rejected_feedback, rejected_points, rejections = 0, 0, []

    def reject(component, expected_speaker, position, reasons):
        nonlocal rejected_feedback, rejected_points
        if component == "feedback":
            rejected_feedback += 1
        else:
            rejected_points += 1
        if len(rejections) < 200:
            rejections.append(
                CoachRejection(
                    component=component,
                    expected_speaker_id=expected_speaker,
                    candidate_index=position,
                    reason_codes=list(dict.fromkeys(reasons)),
                )
            )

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
            reasons = []
            if item.speaker_id != expected_speaker:
                reasons.append("WRONG_TARGET_SPEAKER")
            if not item.explanation.strip():
                reasons.append("EMPTY_EXPLANATION")
            if not item.remediation.strip():
                reasons.append("EMPTY_REMEDIATION")
            evidence_reasons = evidence_rejection_reasons(
                request, item.speaker_id, item.citations
            )
            reasons.extend(evidence_reasons)
            if (
                kind == "language"
                and not evidence_reasons
                and not language_evidence_allowed(request, item.citations)
            ):
                reasons.append("UNCLEAR_SPAN")
            if item.note_kind is not None and item.note_kind not in (
                LANGUAGE_KINDS if kind == "language" else ARGUMENT_KINDS
            ):
                reasons.append("NOTE_KIND_MISMATCH")
            if reasons:
                reject("feedback", expected_speaker, position, reasons)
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
        point_position = 0
        for draft in drafts:
            for point in draft.points:
                reasons = []
                if kind != "argument":
                    reasons.append("LANGUAGE_POINTS_FORBIDDEN")
                if point.speaker_id != expected_speaker:
                    reasons.append("WRONG_TARGET_SPEAKER")
                reasons.extend(
                    evidence_rejection_reasons(request, expected_speaker, [point.quote])
                )
                opposing = next(
                    s for s in request.participants if s != expected_speaker
                )
                if point.outcome == "NO_ANSWER":
                    if point.answer is not None:
                        reasons.append("UNEXPECTED_ANSWER")
                elif point.answer is None:
                    reasons.append("MISSING_ANSWER")
                else:
                    reasons.extend(
                        evidence_rejection_reasons(request, opposing, [point.answer])
                    )
                position = point_position
                point_position += 1
                if reasons:
                    reject("point", expected_speaker, position, reasons)
                    continue
                identity = (
                    f"{request.debate_id}:{expected_speaker}:{point.model_dump_json()}"
                )
                point.point_id = hashlib.sha256(identity.encode()).hexdigest()[:24]
                points.append(point)
    return CoachReport(
        feedback=feedback,
        rejected_count=rejected_feedback + rejected_points,
        rejected_feedback_count=rejected_feedback,
        rejected_point_count=rejected_points,
        rejections=rejections,
        rejection_details_truncated=max(
            0, rejected_feedback + rejected_points - len(rejections)
        ),
        truncated_count=truncated,
        note_kinds=note_kinds,
        points=points,
        points_assessed=points_assessed,
    )


def require_evidence(
    request: AnalysisRequest, speaker_id: str, citations: list[Evidence]
) -> list[Evidence]:
    """The citations that hold. An assessment without any cannot be used."""
    kept = [c for c in citations if checked_evidence(request, speaker_id, [c])]
    if not kept:
        raise GroundingError("assessment contains ungrounded or misattributed evidence")
    return kept
