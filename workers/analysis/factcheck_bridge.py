"""Integration with Lộc's SCRUM-77 stage; no implicit fake configuration."""

import os

from .fact_check import ClaimInput, check_claims
from .fact_check.search import TavilySearchAdapter, UnavailableSearchAdapter
from .telemetry import TrackedLLM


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
        unavailable = {"search unavailable", "evaluator unavailable"}
        payload["available"] = not any(
            item.reason in unavailable for item in report.results
        )
        return payload

    return fact_check
