import asyncio
import json

import pytest
from app.adapters.llm import LLMResult
from pydantic import BaseModel

from workers.analysis.telemetry import TrackedLLM, capture_usage


class Payload(BaseModel):
    value: int


class Adapter:
    provider = "scripted-test-only"
    model = "fixture-model"

    async def complete_json(self, **kwargs):
        await asyncio.sleep(0)
        if kwargs["user"] == "fail":
            raise RuntimeError("private-token-in-exception")
        return LLMResult(
            parsed={"value": 1},
            model=self.model,
            prompt_tokens=13,
            completion_tokens=7,
            latency_ms=2,
        )


@pytest.mark.asyncio
async def test_usage_preserves_actual_metadata_without_prompts_keys_or_exception():
    llm = TrackedLLM(Adapter())
    with capture_usage() as calls:
        await llm.complete_json(
            schema=Payload, user="private-transcript", system="private-secret"
        )
        with pytest.raises(RuntimeError):
            await llm.complete_json(schema=Payload, user="fail")
    assert calls[0] == {
        "model": "fixture-model",
        "schema": "Payload",
        "status": "succeeded",
        "prompt_tokens": 13,
        "completion_tokens": 7,
        "latency_ms": 2,
    }
    assert calls[1]["status"] == "failed"
    assert calls[1]["prompt_tokens"] is None
    assert "private" not in json.dumps(calls)
    assert llm.provider == "scripted-test-only"


@pytest.mark.asyncio
async def test_concurrent_jobs_and_nested_provider_tasks_cannot_mix_usage():
    llm = TrackedLLM(Adapter())

    async def stage(count):
        with capture_usage() as calls:
            await asyncio.gather(
                *(llm.complete_json(schema=Payload, user="ok") for _ in range(count))
            )
        return calls

    one, three = await asyncio.gather(stage(1), stage(3))
    assert len(one) == 1
    assert len(three) == 3
    with capture_usage() as outside:
        pass
    assert outside == []


@pytest.mark.asyncio
async def test_usage_collection_is_bounded_per_stage():
    llm = TrackedLLM(Adapter())
    with capture_usage() as calls:
        for _ in range(110):
            await llm.complete_json(schema=Payload, user="ok")
    assert len(calls) == 100
