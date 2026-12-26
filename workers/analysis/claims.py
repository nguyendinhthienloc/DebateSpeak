"""Rank a bounded set of attributable claims for the separate fact-check stage."""

import hashlib

from app.adapters.llm import LLMAdapter, validate_completion

from .coaches import checked_evidence
from .models import AnalysisRequest, ClaimDraft, ClaimReport, DetectedClaim, Evidence
from .prompts import COMMON, data_prompt
from .turns import TURNS, prompt_turns, restore_ids


async def detect_claims(request: AnalysisRequest, llm: LLMAdapter) -> ClaimReport:
    turns, ids = prompt_turns(request)
    result = await llm.complete_json(
        system=(
            f"ROLE: CLAIM_DETECTOR\n{COMMON}\n{TURNS}\nSelect check-worthy externally verifiable assertions. "
            "Normalize each into a self-contained statement without changing its meaning. "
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
        if not item.normalized_text.strip() or not checked_evidence(
            request,
            item.speaker_id,
            [Evidence(segment_id=item.segment_id, quote=item.quote)],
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
