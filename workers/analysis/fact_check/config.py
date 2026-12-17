"""Picks the adapters from SEARCH_* and LLM_* environment variables. See README.md, Configuration."""

import os
from collections.abc import Mapping

from app.adapters.llm import LLMAdapter

from .llm import (
    DEFAULT_GEMINI_URL,
    DEFAULT_MODEL,
    FakeLLMAdapter,
    GeminiLLMAdapter,
    UnavailableLLMAdapter,
)
from .search import (
    FakeSearchAdapter,
    SearchAdapter,
    TavilySearchAdapter,
    UnavailableSearchAdapter,
)


def adapters_from_env(
    env: Mapping[str, str] | None = None,
) -> tuple[SearchAdapter, LLMAdapter, bool]:
    """Returns (search, llm, demo). A fake provider sets demo; a real one without a key always fails."""
    env = os.environ if env is None else env

    def value(name: str) -> str:
        return (env.get(name) or "").strip()

    demo = False
    search_name = value("SEARCH_PROVIDER").lower()
    search: SearchAdapter
    if search_name in ("", "fake"):
        search, demo = FakeSearchAdapter(), True
    elif search_name == "tavily" and value("SEARCH_API_KEY"):
        search = TavilySearchAdapter(value("SEARCH_API_KEY"))
    else:
        search = UnavailableSearchAdapter(
            "SEARCH_API_KEY is empty"
            if search_name == "tavily"
            else f"unknown SEARCH_PROVIDER {search_name}"
        )

    llm_name = value("LLM_PROVIDER").lower()
    llm: LLMAdapter
    if llm_name in ("", "fake"):
        llm, demo = FakeLLMAdapter(), True
    elif llm_name == "gemini" and value("LLM_API_KEY"):
        llm = GeminiLLMAdapter(
            value("LLM_API_KEY"),
            model=value("LLM_MODEL") or DEFAULT_MODEL,
            base_url=value("LLM_BASE_URL") or DEFAULT_GEMINI_URL,
        )
    else:
        llm = UnavailableLLMAdapter(
            "LLM_API_KEY is empty"
            if llm_name == "gemini"
            else f"unknown LLM_PROVIDER {llm_name}"
        )
    return search, llm, demo
