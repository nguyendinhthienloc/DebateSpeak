"""Integration with Lộc's SCRUM-77 stage; no implicit fake configuration."""

import os

from .fact_check import ClaimInput, check_claims
from .fact_check.search import TavilySearchAdapter, UnavailableSearchAdapter
from .telemetry import TrackedLLM

# The check itself failed, so the claim has no outcome and may be tried again.
CHECK_FAILED = {"search unavailable", "evaluator unavailable"}


def has_evidence_outcome(payload):
    """True when at least one factual claim was really checked (FG08-08)."""
    return any(
        item.get("status") == "checked" and item.get("reason") in (None, "no sources")
        for item in (payload or {}).get("results", [])
    )


async def check_unfinished(claim_report, previous, fact_check):
    """Check only claims without an outcome; earlier outcomes are kept (FG08-09)."""
    results = {r["claim_id"]: r for r in (previous or {}).get("results", [])}
    done = {key for key, r in results.items() if r["reason"] not in CHECK_FAILED}
    if not done:
        return await fact_check(claim_report)
    unfinished = [c for c in claim_report.claims if c.claim_id not in done]
    payload = await fact_check(claim_report.model_copy(update={"claims": unfinished}))
    results.update((r["claim_id"], r) for r in payload["results"])
    ordered = [results[c.claim_id] for c in claim_report.claims]
    return {**payload, "results": ordered}


def build_fact_checker(llm):
    llm = llm if isinstance(llm, TrackedLLM) else TrackedLLM(llm)
    provider = os.environ.get("SEARCH_PROVIDER", "").strip().lower()
    key = os.environ.get("SEARCH_API_KEY", "").strip()
    search = TavilySearchAdapter(key) if provider == "tavily" and key else None

    async def fact_check(claim_report):
        if not claim_report.claims:
            return {"available": True, "demo": False, "results": []}
        if search is None and any(
            c.claim_type == "factual" for c in claim_report.claims
        ):
            return {
                "available": False,
                "demo": False,
                "results": [],
                "reason": "search_unconfigured",
            }
        report = await check_claims(
            [
                ClaimInput(
                    claim_id=c.claim_id,
                    speaker_id=c.speaker_id,
                    quote=c.quote,
                    normalized_text=c.normalized_text,
                    claim_type=c.claim_type,
                )
                for c in claim_report.claims
            ],
            search=search or UnavailableSearchAdapter("search_unconfigured"),
            llm=llm,
            demo=False,
        )
        payload = report.model_dump(mode="json")
        originals = {claim.claim_id: claim for claim in claim_report.claims}
        for result in payload["results"]:
            original = originals[result["claim_id"]]
            result["segment_id"] = original.segment_id
            result["normalized_text"] = original.normalized_text
        payload["available"] = not any(
            item.reason in CHECK_FAILED for item in report.results
        )
        return payload

    return fact_check
