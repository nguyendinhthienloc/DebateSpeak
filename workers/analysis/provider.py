"""Real-only, environment-configured LLM adapters. No silent fake fallback."""

import asyncio
import json
import os
import time
from urllib.parse import urlparse

import httpx
from app.adapters.llm import LLMResult
from pydantic import BaseModel


class ProviderError(RuntimeError):
    """Safe failure text excludes credentials, request contents and provider bodies."""


class InvalidOutputError(ProviderError):
    """The provider answered, but its JSON/schema could not be validated."""


class HTTPJSONAdapter:
    def __init__(
        self,
        *,
        provider: str,
        api_key: str,
        model: str,
        base_url: str,
        timeout: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
        client: httpx.AsyncClient | None = None,
        max_concurrency: int = 4,
        thinking_mode: str | None = None,
    ):
        parsed = urlparse(base_url)
        local = parsed.hostname in ("localhost", "127.0.0.1", "::1")
        if parsed.scheme != "https" and not (parsed.scheme == "http" and local):
            raise ProviderError("LLM_BASE_URL must use HTTPS or loopback HTTP")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ProviderError(
                "LLM_BASE_URL must not contain credentials, query or fragment"
            )
        if (
            not parsed.hostname
            or not model.strip()
            or provider not in ("gemini", "openai")
        ):
            raise ProviderError("invalid LLM provider configuration")
        if not api_key and not local:
            raise ProviderError("LLM_API_KEY is required for a remote provider")
        if thinking_mode not in (None, "enabled", "disabled"):
            raise ProviderError("LLM_THINKING_MODE must be enabled, disabled or empty")
        if thinking_mode is not None and provider != "openai":
            raise ProviderError("LLM_THINKING_MODE requires a compatible chat endpoint")
        self.thinking_mode = thinking_mode
        if type(max_concurrency) is not int or not 1 <= max_concurrency <= 32:
            raise ProviderError("LLM max_concurrency must be an integer from 1 to 32")
        if client is not None and transport is not None:
            raise ProviderError("configure either a shared client or a transport")
        self.provider, self._api_key, self.model = provider, api_key, model
        self._base_url, self._timeout, self._transport = (
            base_url.rstrip("/"),
            timeout,
            transport,
        )
        # The worker owns and closes an injected client. Standalone callers can
        # still use short-lived clients without creating hidden lifetime state.
        self._client = client
        self._semaphore = asyncio.Semaphore(max_concurrency)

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
        name = model or self.model
        if self.provider == "gemini":
            url = f"{self._base_url}/models/{name}:generateContent"
            headers = {"x-goog-api-key": self._api_key}
            body = {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": user}]}],
                "generationConfig": {
                    "temperature": temperature,
                    "maxOutputTokens": max_tokens,
                    "responseMimeType": "application/json",
                },
            }
        else:
            url = f"{self._base_url}/chat/completions"
            headers = (
                {"Authorization": f"Bearer {self._api_key}"} if self._api_key else {}
            )
            body = {
                "model": name,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "temperature": temperature,
                "max_tokens": max_tokens,
                "response_format": {"type": "json_object"},
            }
            if self.thinking_mode is not None:
                body["thinking"] = {"type": self.thinking_mode}
        try:
            async with self._semaphore:
                if self._client is not None:
                    response = await self._client.post(
                        url,
                        headers=headers,
                        json=body,
                        timeout=self._timeout,
                        follow_redirects=False,
                    )
                else:
                    async with httpx.AsyncClient(
                        timeout=self._timeout, transport=self._transport
                    ) as client:
                        response = await client.post(url, headers=headers, json=body)
            response.raise_for_status()
            data = response.json()
            if self.provider == "gemini":
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                usage = data.get("usageMetadata") or {}
                prompt_tokens = usage.get("promptTokenCount", 0)
                completion_tokens = usage.get("candidatesTokenCount", 0)
            else:
                content = data["choices"][0]["message"]["content"]
                usage = data.get("usage") or {}
                prompt_tokens = usage.get("prompt_tokens", 0)
                completion_tokens = usage.get("completion_tokens", 0)
            parsed = json.loads(content)
            validated = schema.model_validate(parsed)
            return LLMResult(
                parsed=validated.model_dump(mode="json"),
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                model=name,
                latency_ms=int((time.monotonic() - started) * 1000),
            )
        except (httpx.HTTPError, httpx.InvalidURL):
            # Request headers, response bodies and parser errors may contain learner
            # data or credentials. Never propagate them to durable job error fields.
            raise ProviderError(
                "LLM request failed or returned invalid structured output"
            ) from None
        except (KeyError, IndexError, TypeError, ValueError):
            raise InvalidOutputError("LLM returned invalid structured output") from None


def from_env(*, client: httpx.AsyncClient | None = None) -> HTTPJSONAdapter:
    provider = os.environ.get("LLM_PROVIDER", "").strip().lower()
    if provider == "openai-compatible":
        provider = "openai"
    if provider not in ("gemini", "openai"):
        raise ProviderError(
            "configure LLM_PROVIDER as gemini, openai or openai-compatible"
        )
    default_url = (
        "https://generativelanguage.googleapis.com/v1beta"
        if provider == "gemini"
        else "https://api.openai.com/v1"
    )
    model = os.environ.get("LLM_MODEL", "").strip()
    if not model:
        raise ProviderError("LLM_MODEL must be configured explicitly")
    return HTTPJSONAdapter(
        provider=provider,
        api_key=os.environ.get("LLM_API_KEY", ""),
        model=model,
        base_url=os.environ.get("LLM_BASE_URL", "").strip() or default_url,
        client=client,
        timeout=50.0,  # below the 60 s stage limit; long judge answers need over 30 s
        thinking_mode=os.environ.get("LLM_THINKING_MODE", "").strip().lower() or None,
    )
