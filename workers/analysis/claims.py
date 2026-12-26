"""Rank a bounded set of attributable claims for the separate fact-check stage."""

import hashlib
import re
from decimal import Decimal
from itertools import groupby

from app.adapters.llm import LLMAdapter, validate_completion

from .coaches import checked_evidence, language_evidence_allowed
from .models import (
    AnalysisRequest,
    ClaimCandidate,
    ClaimDraft,
    ClaimReport,
    DetectedClaim,
    Evidence,
)
from .prompts import COMMON, data_prompt
from .turns import TURNS, prompt_turns, restore_ids

# fmt: off
NUMBERS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}
# fmt: on
SCALES = {"hundred": 100, "thousand": 10**3, "million": 10**6, "billion": 10**9}
# Short words that say nothing about the content. "Not" is not one of them.
# fmt: off
FILLER = {
    "the", "and", "but", "for", "are", "was", "were", "has", "had", "have", "that", "this", "than",
    "then", "they", "them", "their", "who", "you", "can", "will", "with", "from", "get",
}
# fmt: on


def number_runs(text: str) -> list[list[str]]:
    """Neighbouring digits and number words, such as [two, thousand, five, hundred]."""
    tokens = re.findall(r"\d+(?:,\d{3})*(?:\.\d+)?|[^\W\d_]+|[^\w\s-]", text.lower())
    runs, run = [], []
    for token in [*tokens, "."]:
        if (
            token[0].isdecimal()
            or token in NUMBERS
            or token in SCALES
            or (token == "and" and run and run[-1] in SCALES)
            or (token == "point" and run)
        ):
            run.append(token)
        elif run:
            runs.append(run)
            run = []
    return runs


def number_value(run: list[str]) -> Decimal | None:
    """The one number that these tokens say, or None when they are not one number."""
    digits = any(token[0].isdecimal() for token in run)
    total, current, decimals = Decimal(0), None, None
    for token in run:
        if token == "and":
            continue
        if token == "point":
            if current is None or digits:
                return None
            decimals = f"{current}."
        elif token in SCALES:
            current = (1 if current is None else current) * Decimal(SCALES[token])
            decimals = None
            if token != "hundred":
                total, current = total + current, None
        else:
            value = Decimal(NUMBERS.get(token, token.replace(",", "")))
            if current is None:
                current = value
            elif digits:
                return None
            elif decimals is not None and value < 10:
                decimals += str(value)
                current = Decimal(decimals)
            elif value < 10 and current % 100 >= 20 and current % 10 == 0:
                current += value  # twenty four
            elif value < 100 and current >= 100 and current % 100 == 0:
                current += value  # a hundred and twenty
            elif value >= 10 and 10 <= current < 100:
                current = current * 100 + value  # nineteen ninety
            else:
                return None
    return total + (current or 0)


def claimed_numbers(text: str) -> set[Decimal]:
    numbers = set()
    for run in number_runs(text):
        if run == ["one"]:
            continue  # "One bus" and "no one" are no figures.
        value = number_value(run)
        numbers |= (
            {value}
            if value is not None
            else {number_value([t]) for t in run if t not in {"and", "point"}}
        )
    return numbers


def spoken_numbers(text: str) -> set[Decimal | None]:
    """Every number that can be heard: "twenty twenty four" is 2024, but also 20 and 24."""
    return {
        number_value(run[start:end])
        for run in number_runs(text)
        for start in range(len(run))
        for end in range(start + 1, min(start + 8, len(run)) + 1)
    }


def clear_turn(request: AnalysisRequest, segment_id: str) -> str:
    """The whole turn around a line, without the words that were not heard clearly."""
    for _, group in groupby(request.segments, key=lambda s: s.speaker_id):
        lines = {s.segment_id: s.text for s in group}
        if segment_id in lines:
            for key in lines:
                for start, end in request.unclear_spans.get(key, []):
                    text = lines[key]
                    lines[key] = text[:start] + " " * (end - start) + text[end:]
            return " ".join(lines.values())
    return ""


def claim_was_said(request: AnalysisRequest, item: ClaimCandidate) -> bool:
    """The model may rephrase a claim, but not add a number or most of its words."""
    citation = Evidence(segment_id=item.segment_id, quote=item.quote)
    if not language_evidence_allowed(request, [citation]):
        return False
    turn = clear_turn(request, item.segment_id)
    if not claimed_numbers(item.normalized_text) <= spoken_numbers(turn):
        return False

    def words(text):
        found = re.findall(r"[^\W\d_]+", text.lower())
        return [w for w in found if w not in NUMBERS and w not in SCALES]

    said = {word[:5] for word in words(turn)}
    topic = {word[:5] for word in words(request.motion)}
    content = [
        word
        for word in words(item.normalized_text)
        if len(word) >= 3 and word not in FILLER
    ]
    # The motion only names the topic, so its words do not show what was said.
    content = [word for word in content if word[:5] not in topic] or content
    long = [word for word in content if len(word) >= 5]
    claimed = long if len(long) >= 2 else content

    def heard(word):
        # Endings may be corrected: "eight hour" becomes "eight hours", "bus" becomes "buses".
        forms = [word, word[:4], word + "s", word + "es"]
        forms += [word.removesuffix("s"), word.removesuffix("es")]
        return any(form[:5] in said for form in forms)

    return 2 * sum(map(heard, claimed)) >= len(claimed)


async def detect_claims(request: AnalysisRequest, llm: LLMAdapter) -> ClaimReport:
    turns, ids = prompt_turns(request)
    result = await llm.complete_json(
        system=(
            f"ROLE: CLAIM_DETECTOR\n{COMMON}\n{TURNS}\nSelect check-worthy externally verifiable assertions. "
            "Normalize each into a self-contained statement without changing its meaning. "
            "Keep the speaker's own words and numbers, and do not complete an unfinished sentence. "
            "Preserve the exact source quote. Rank checkworthiness from 0 to 1. "
            "Classify factual/opinion/prediction accurately; do not present opinion as fact."
        ),
        user=data_prompt({"turns": turns}, ClaimDraft),
        schema=ClaimDraft,
        temperature=0.0,
        max_tokens=5000,
    )
    draft = restore_ids(validate_completion(result, ClaimDraft), ids, request)
    valid, rejected = [], 0
    for item in draft.claims:
        if (
            not item.normalized_text.strip()
            or not checked_evidence(
                request,
                item.speaker_id,
                [Evidence(segment_id=item.segment_id, quote=item.quote)],
            )
            or not claim_was_said(request, item)
        ):
            rejected += 1
            continue
        valid.append(item)
    ranked = sorted(valid, key=lambda c: -c.checkworthiness)
    selected, seen = [], set()
    for item in ranked:
        key = (item.speaker_id, item.segment_id, item.quote)
        if key in seen:
            continue
        seen.add(key)
        if len(selected) >= request.top_n:
            break
        identity = "\0".join((request.debate_id, *key))
        selected.append(
            DetectedClaim(
                **item.model_dump(),
                claim_id=hashlib.sha256(identity.encode()).hexdigest()[:24],
            )
        )
    return ClaimReport(claims=selected, rejected_count=rejected)
