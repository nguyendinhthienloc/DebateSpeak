"""The fact-check stage: search → clean → Evidence Evaluator + Skeptic → grounded, contested verdict."""

import asyncio
import logging

from app.adapters.llm import LLMAdapter, validate_completion

from .contract import (
    Assessment,
    ClaimInput,
    ClaimResult,
    FactCheckReport,
    Source,
    Verdict,
)
from .llm import LLM_TIMEOUT_S
from .prompts import EVALUATOR_SYSTEM, SKEPTIC_SYSTEM, user_prompt
from .sanitize import clean_source
from .search import SEARCH_TIMEOUT_S, SearchAdapter

logger = logging.getLogger(__name__)

MAX_CLAIMS = 8
MAX_RESULTS = 5
NEEDS_SOURCE: set[str] = {"Supported", "Partially Supported", "Contradicted"}
NO_SOURCE = "The checker named no source we could confirm."
_CAUTION: dict[str, int] = {
    "Not Verifiable": 0,
    "Insufficient Evidence": 0,
    "Partially Supported": 1,
    "Supported": 2,
    "Contradicted": 2,
}


async def check_claims(
    claims: list[ClaimInput],
    *,
    search: SearchAdapter,
    llm: LLMAdapter,
    demo: bool = False,
    max_claims: int = MAX_CLAIMS,
) -> FactCheckReport:
    """Checks the first `max_claims` claims concurrently. Provider failures never raise; see README rules."""
    selected = claims[:max_claims]
    checked = await asyncio.gather(*(_check_safely(c, search, llm) for c in selected))
    skipped = [
        _plain(
            c,
            "not_selected",
            "Not Verifiable",
            "not selected",
            "Not checked: only the first 8 claims are fact-checked.",
        )
        for c in claims[max_claims:]
    ]
    return FactCheckReport(demo=demo, results=[*checked, *skipped])


async def _check_safely(
    claim: ClaimInput, search: SearchAdapter, llm: LLMAdapter
) -> ClaimResult:
    try:
        return await _check(claim, search, llm)
    except (
        Exception
    ):  # a bug or provider surprise in one claim must not sink the report
        logger.warning("Fact check failed for claim %s", claim.claim_id)
        return _plain(
            claim,
            "checked",
            "Not Verifiable",
            "evaluator unavailable",
            "The claim could not be checked right now.",
        )


async def _check(
    claim: ClaimInput, search: SearchAdapter, llm: LLMAdapter
) -> ClaimResult:
    if claim.claim_type != "factual":
        return _plain(
            claim,
            "checked",
            "Not Verifiable",
            claim.claim_type,
            f"This is {'an opinion' if claim.claim_type == 'opinion' else 'a prediction'}, "
            "so it cannot be checked against sources.",
        )

    try:
        raw = await asyncio.wait_for(
            search.search(claim.normalized_text, max_results=MAX_RESULTS),
            SEARCH_TIMEOUT_S,
        )
    except Exception:  # noqa: BLE001 - any provider failure stays per claim (README rule 4)
        logger.warning("Search unavailable for claim %s", claim.claim_id)
        return _plain(
            claim,
            "checked",
            "Not Verifiable",
            "search unavailable",
            "The search service was unavailable, so the claim was not checked.",
        )

    sources = _unique(raw)
    if not sources:
        return _plain(
            claim,
            "checked",
            "Insufficient Evidence",
            "no sources",
            "No sources were found for this claim.",
        )

    prompt = user_prompt(claim.normalized_text, sources)
    try:
        # TaskGroup cancels and awaits a sibling when one request fails, including
        # cancellation by the parent stage timeout. No paid provider request is
        # left running after the claim has already been marked unavailable.
        async with asyncio.TaskGroup() as group:
            evaluator_task = group.create_task(_assess(llm, EVALUATOR_SYSTEM, prompt))
            skeptic_task = group.create_task(_assess(llm, SKEPTIC_SYSTEM, prompt))
        evaluator, skeptic = evaluator_task.result(), skeptic_task.result()
    except Exception:  # noqa: BLE001 - any provider failure stays per claim (README rule 4)
        logger.warning("Evaluator unavailable for claim %s", claim.claim_id)
        return _plain(
            claim,
            "checked",
            "Not Verifiable",
            "evaluator unavailable",
            "The evaluation service was unavailable, so the claim was not checked.",
            sources,
        )

    by_url = {s.url: s for s in sources}
    eval_verdict, eval_cited = _ground(evaluator, by_url)
    skep_verdict, skep_cited = _ground(skeptic, by_url)
    eval_text = evaluator.rationale if eval_verdict == evaluator.verdict else NO_SOURCE
    skep_text = skeptic.rationale if skep_verdict == skeptic.verdict else NO_SOURCE
    contested = eval_verdict != skep_verdict
    verdict = _cautious(eval_verdict, skep_verdict) if contested else eval_verdict
    cited = [by_url[u] for u in dict.fromkeys([*eval_cited, *skep_cited])]
    if contested:
        rationale = (
            f"The evaluators disagree: the Evidence Evaluator says {eval_verdict} and the Skeptic says "
            f"{skep_verdict}. {eval_text}"
        )
    elif eval_verdict != evaluator.verdict:
        rationale = "The evaluators cited no valid source, so no verdict is given."
    else:
        rationale = evaluator.rationale
    return ClaimResult(
        claim_id=claim.claim_id,
        speaker_id=claim.speaker_id,
        quote=claim.quote,
        status="checked",
        verdict=verdict,
        contested=contested,
        evaluator_verdict=eval_verdict,
        skeptic_verdict=skep_verdict,
        evaluator_rationale=eval_text,
        skeptic_rationale=skep_text,
        rationale=rationale,
        sources=cited or sources,
    )


async def _assess(llm: LLMAdapter, system: str, prompt: str) -> Assessment:
    result = await asyncio.wait_for(
        llm.complete_json(
            system=system,
            user=prompt,
            schema=Assessment,
            temperature=0.0,
            max_tokens=800,
        ),
        LLM_TIMEOUT_S,
    )
    return validate_completion(result, Assessment)


def _ground(
    assessment: Assessment, by_url: dict[str, Source]
) -> tuple[Verdict, list[str]]:
    """Drops cited URLs that are not search results; a strong verdict with no valid citation is withdrawn."""
    known = {url.rstrip("/"): url for url in by_url}
    named = [url.strip().rstrip("/") for url in assessment.cited_urls]
    cited = [known[url] for url in named if url in known]
    if assessment.verdict in NEEDS_SOURCE and not cited:
        return "Insufficient Evidence", []
    return assessment.verdict, cited


def _cautious(a: Verdict, b: Verdict) -> Verdict:
    if {a, b} == {"Supported", "Contradicted"}:
        return "Insufficient Evidence"
    return a if _CAUTION[a] <= _CAUTION[b] else b


def _unique(raw: list) -> list[Source]:
    sources: list[Source] = []
    for item in raw or []:
        source = clean_source(
            getattr(item, "url", None),
            getattr(item, "title", None),
            getattr(item, "snippet", None),
        )
        if source and source.url not in {s.url for s in sources}:
            sources.append(source)
    return sources[:MAX_RESULTS]


def _plain(
    claim: ClaimInput,
    status: str,
    verdict: Verdict,
    reason: str,
    rationale: str,
    sources: list[Source] | None = None,
) -> ClaimResult:
    return ClaimResult(
        claim_id=claim.claim_id,
        speaker_id=claim.speaker_id,
        quote=claim.quote,
        status=status,
        verdict=verdict,
        rationale=rationale,
        reason=reason,
        sources=sources or [],
    )
