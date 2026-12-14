"""Real-provider regression: bound reasoning without mixing cached executions."""

import json
from typing import Literal

import httpx
import pytest
from pydantic import BaseModel

from workers.analysis.lifecycle import execution_identity
from workers.analysis.provider import HTTPJSONAdapter, ProviderError, from_env


class Reply(BaseModel):
    answer: Literal["ok"]


def adapter(**kwargs):
    return HTTPJSONAdapter(
        provider="openai",
        api_key="synthetic-test-key",
        model="synthetic-model",
        base_url="https://provider.example",
        **kwargs,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", [None, "enabled", "disabled"])
async def test_optional_thinking_mode_preserves_json_contract_and_token_cap(mode):
    def respond(request):
        body = json.loads(request.content)
        assert body["response_format"] == {"type": "json_object"}
        assert body["max_tokens"] == 64
        if mode is None:
            assert "thinking" not in body
        else:
            assert body["thinking"] == {"type": mode}
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"answer":"ok"}'}}]},
        )

    result = await adapter(
        thinking_mode=mode, transport=httpx.MockTransport(respond)
    ).complete_json(
        system="Return JSON", user="Check", schema=Reply, temperature=0, max_tokens=64
    )
    assert result.parsed == {"answer": "ok"}


@pytest.mark.parametrize("mode", ["automatic", "", False])
def test_invalid_thinking_modes_fail_before_a_provider_call(mode):
    with pytest.raises(ProviderError, match="LLM_THINKING_MODE"):
        adapter(thinking_mode=mode)


def test_thinking_setting_rejects_unsupported_adapter():
    with pytest.raises(ProviderError, match="compatible chat endpoint"):
        HTTPJSONAdapter(
            provider="gemini",
            api_key="synthetic-test-key",
            model="synthetic-model",
            base_url="https://provider.example",
            thinking_mode="disabled",
        )


def test_changed_thinking_configuration_invalidates_execution_fingerprint():
    disabled = execution_identity(adapter(thinking_mode="disabled"), {})
    enabled = execution_identity(adapter(thinking_mode="enabled"), {})
    default = execution_identity(adapter(), {})
    assert len({x["fingerprint"] for x in (disabled, enabled, default)}) == 3
    assert disabled["provenance"]["thinking_mode"] == "disabled"
    assert "synthetic-test-key" not in json.dumps(disabled)


@pytest.mark.parametrize("value,expected", [("", None), (" DISABLED ", "disabled")])
def test_environment_thinking_mode_is_explicit_and_normalized(
    monkeypatch, value, expected
):
    for name, setting in {
        "LLM_PROVIDER": "openai-compatible",
        "LLM_MODEL": "synthetic-model",
        "LLM_BASE_URL": "https://provider.example",
        "LLM_API_KEY": "synthetic-test-key",
        "LLM_THINKING_MODE": value,
    }.items():
        monkeypatch.setenv(name, setting)
    assert from_env().thinking_mode == expected
