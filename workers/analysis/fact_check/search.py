"""Search behind a provider-agnostic protocol (AGENTS.md §5.2): Tavily and an offline fake."""

from collections.abc import Callable
from typing import Protocol, runtime_checkable
from urllib.parse import quote_plus

import httpx
from pydantic import BaseModel

SEARCH_TIMEOUT_S = 10.0
TAVILY_URL = "https://api.tavily.com/search"


class RawResult(BaseModel):
    """A result as the provider gave it; cleaned later by sanitize.clean_source."""

    url: str
    title: str = ""
    snippet: str = ""


class SearchUnavailable(Exception):
    """The provider is missing, failed, timed out or answered with something unreadable."""


@runtime_checkable
class SearchAdapter(Protocol):
    async def search(self, query: str, *, max_results: int) -> list[RawResult]: ...


class TavilySearchAdapter:
    """SEARCH_PROVIDER=tavily. Errors never include the request, so the key is never logged."""

    def __init__(
        self, api_key: str, *, transport: httpx.AsyncBaseTransport | None = None
    ):
        self._api_key = api_key
        self._transport = transport

    async def search(self, query: str, *, max_results: int) -> list[RawResult]:
        try:
            async with httpx.AsyncClient(
                timeout=SEARCH_TIMEOUT_S, transport=self._transport
            ) as client:
                response = await client.post(
                    TAVILY_URL,
                    headers={"Authorization": f"Bearer {self._api_key}"},
                    json={
                        "query": query,
                        "max_results": max_results,
                        "search_depth": "basic",
                    },
                )
            response.raise_for_status()
            items = response.json().get("results") or []
            return [
                RawResult(
                    url=str(i.get("url") or ""),
                    title=str(i.get("title") or ""),
                    snippet=str(i.get("content") or ""),
                )
                for i in items
                if isinstance(i, dict)
            ]
        except httpx.HTTPStatusError as error:
            raise SearchUnavailable(
                f"Tavily returned HTTP {error.response.status_code}"
            ) from None
        except (httpx.HTTPError, ValueError, AttributeError) as error:
            raise SearchUnavailable(
                f"Tavily request failed: {type(error).__name__}"
            ) from None


class FakeSearchAdapter:
    """Offline, deterministic search (SEARCH_PROVIDER empty or "fake").

    By default it returns two example.org results that restate the query. Tests pass
    `results` (a list, or a function of the query) or `error` to script it.
    """

    def __init__(
        self,
        results: list[RawResult] | Callable[[str], list[RawResult]] | None = None,
        error: Exception | Callable[[str], Exception | None] | None = None,
    ):
        self._results = results
        self._error = error
        self.queries: list[str] = []

    async def search(self, query: str, *, max_results: int) -> list[RawResult]:
        self.queries.append(query)
        error = self._error(query) if callable(self._error) else self._error
        if error is not None:
            raise error
        if self._results is None:
            return [
                RawResult(
                    url=f"https://example.org/debatespeak-demo/{n}?q={quote_plus(query)}",
                    title=f"Demo source {n} (offline fake)",
                    snippet=f"Offline demo text that repeats the claim: {query}",
                )
                for n in range(1, 3)
            ][:max_results]
        return list(self._results(query) if callable(self._results) else self._results)


class UnavailableSearchAdapter:
    """A real provider without a key, or an unknown provider name."""

    def __init__(self, reason: str):
        self._reason = reason

    async def search(self, query: str, *, max_results: int) -> list[RawResult]:
        raise SearchUnavailable(self._reason)
