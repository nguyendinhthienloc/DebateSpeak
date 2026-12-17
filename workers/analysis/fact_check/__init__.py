"""FG-08 fact-check stage (SCRUM-77). Contract and rules: README.md in this package."""

from .config import adapters_from_env
from .contract import ClaimInput, ClaimResult, FactCheckReport, Source, Verdict
from .search import (
    FakeSearchAdapter,
    RawResult,
    SearchAdapter,
    SearchUnavailable,
    TavilySearchAdapter,
)
from .stage import MAX_CLAIMS, MAX_RESULTS, check_claims

__all__ = [
    "MAX_CLAIMS",
    "MAX_RESULTS",
    "ClaimInput",
    "ClaimResult",
    "FactCheckReport",
    "FakeSearchAdapter",
    "RawResult",
    "SearchAdapter",
    "SearchUnavailable",
    "Source",
    "TavilySearchAdapter",
    "Verdict",
    "adapters_from_env",
    "check_claims",
]
