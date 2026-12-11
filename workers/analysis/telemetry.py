"""Bounded, task-local provider usage metadata; never retain prompts or keys."""

import time
from contextlib import contextmanager
from contextvars import ContextVar

_usage = ContextVar("analysis_llm_usage", default=None)


@contextmanager
def capture_usage():
    calls = []
    token = _usage.set(calls)
    try:
        yield calls
    finally:
        _usage.reset(token)


class TrackedLLM:
    def __init__(self, inner):
        self.inner = inner

    def __getattr__(self, name):
        return getattr(self.inner, name)

    async def complete_json(self, **arguments):
        started = time.monotonic()
        call = {
            "model": getattr(self.inner, "model", "unspecified"),
            "schema": arguments["schema"].__name__,
            "status": "failed",
            "prompt_tokens": None,
            "completion_tokens": None,
            "latency_ms": None,
        }
        calls = _usage.get()
        try:
            result = await self.inner.complete_json(**arguments)
            call.update(
                model=result.model,
                status="succeeded",
                prompt_tokens=result.prompt_tokens,
                completion_tokens=result.completion_tokens,
                latency_ms=result.latency_ms,
            )
            return result
        except BaseException:
            call["latency_ms"] = int((time.monotonic() - started) * 1000)
            raise
        finally:
            if calls is not None and len(calls) < 100:
                calls.append(call)
