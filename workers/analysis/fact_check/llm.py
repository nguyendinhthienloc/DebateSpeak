"""Implementations of the shared LLMAdapter (api/app/adapters/llm.py): Gemini and an offline fake."""

import json
import re
import time
from collections.abc import Callable

import httpx
from app.adapters.llm import LLMResult
from pydantic import BaseModel, ValidationError

from .prompts import SKEPTIC_ROLE

LLM_TIMEOUT_S = 30.0
DEFAULT_MODEL = "gemini-2.5-flash"
DEFAULT_GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta"


class LLMUnavailable(Exception):
    """The provider is missing, failed, timed out or returned JSON that does not fit the schema."""


def _result(
    parsed: dict,
    model: str,
    started: float,
    prompt_tokens: int = 0,
    completion_tokens: int = 0,
) -> LLMResult:
    return LLMResult(
        parsed=parsed,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        model=model,
        latency_ms=int((time.monotonic() - started) * 1000),
    )


def _checked(parsed: object, schema: type[BaseModel]) -> dict:
    if not isinstance(parsed, dict):
        raise LLMUnavailable("LLM output is not a JSON object")
    try:
        schema.model_validate(parsed)
    except ValidationError:
        raise LLMUnavailable("LLM output does not fit the schema") from None
    return parsed


class GeminiLLMAdapter:
    """LLM_PROVIDER=gemini: generateContent in JSON mode. The key goes in a header, never in logs or URLs."""

    def __init__(
        self,
        api_key: str,
        *,
        model: str = DEFAULT_MODEL,
        base_url: str = DEFAULT_GEMINI_URL,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self._api_key = api_key
        self._model = model
        self._base_url = base_url.rstrip("/")
        self._transport = transport

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
        model: str | None = None,
    ) -> LLMResult:
        name = model or self._model
        started = time.monotonic()
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
                "responseMimeType": "application/json",
            },
        }
        try:
            async with httpx.AsyncClient(
                timeout=LLM_TIMEOUT_S, transport=self._transport
            ) as client:
                response = await client.post(
                    f"{self._base_url}/models/{name}:generateContent",
                    headers={"x-goog-api-key": self._api_key},
                    json=body,
                )
            response.raise_for_status()
            data = response.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip()))
        except httpx.HTTPStatusError as error:
            raise LLMUnavailable(
                f"Gemini returned HTTP {error.response.status_code}"
            ) from None
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as error:
            raise LLMUnavailable(
                f"Gemini request failed: {type(error).__name__}"
            ) from None
        usage = data.get("usageMetadata") or {}
        return _result(
            _checked(parsed, schema),
            name,
            started,
            int(usage.get("promptTokenCount") or 0),
            int(usage.get("candidatesTokenCount") or 0),
        )


_URL_LINE = re.compile(r"^URL: (\S+)$", re.MULTILINE)
_CONTRA = re.compile(
    r"\b(false|myth|not true|incorrect|cannot|no evidence)\b", re.IGNORECASE
)


def _demo_answer(role: str, user: str) -> dict:
    """Demo heuristic, not a judgement: negative words in the sources mean Contradicted."""
    urls = _URL_LINE.findall(user)
    sources = user.split("SOURCES:", 1)[-1]
    verdict = "Contradicted" if _CONTRA.search(sources) else "Supported"
    if role == SKEPTIC_ROLE and len(urls) < 2:
        verdict = "Partially Supported"
    return {
        "verdict": verdict,
        "rationale": "Offline demo: no real evaluation was made.",
        "cited_urls": urls[:1],
    }


class FakeLLMAdapter:
    """Offline, deterministic LLM (LLM_PROVIDER empty or "fake").

    `script(role, user_prompt)` may return a dict or raise; the role is EVIDENCE_EVALUATOR or SKEPTIC.
    """

    def __init__(self, script: Callable[[str, str], dict] | None = None):
        self._script = script or _demo_answer
        self.calls: list[tuple[str, str]] = []

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
        model: str | None = None,
    ) -> LLMResult:
        started = time.monotonic()
        role = system.split("\n", 1)[0].removeprefix("ROLE: ").strip()
        self.calls.append((role, user))
        return _result(_checked(self._script(role, user), schema), "fake", started)


class UnavailableLLMAdapter:
    """A real provider without a key, or an unknown provider name."""

    def __init__(self, reason: str):
        self._reason = reason

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
        model: str | None = None,
    ) -> LLMResult:
        raise LLMUnavailable(self._reason)
