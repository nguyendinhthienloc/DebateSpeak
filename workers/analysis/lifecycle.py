"""Bounded runtime settings and secret-free execution compatibility identity."""

import hashlib
import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

SCHEMA_REVISION = "pa5-analysis-lifecycle-2"


def _setting(env, name, default, maximum):
    value = env.get(name)
    value = str(default) if value is None or str(value).strip() == "" else value
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a positive bounded integer") from None
    if not 1 <= number <= maximum:
        raise ValueError(f"{name} must be a positive bounded integer")
    return number


@dataclass(frozen=True)
class RuntimeSettings:
    retention_seconds: int = 604800
    tombstone_seconds: int = 86400
    stale_seconds: int = 900
    max_recoveries: int = 3

    @classmethod
    def from_env(cls, env=None):
        env = os.environ if env is None else env
        return cls(
            retention_seconds=_setting(
                env, "ANALYSIS_RETENTION_SECONDS", 604800, 2592000
            ),
            tombstone_seconds=_setting(
                env, "ANALYSIS_TOMBSTONE_SECONDS", 86400, 2592000
            ),
            stale_seconds=_setting(env, "ANALYSIS_STALE_SECONDS", 900, 86400),
            max_recoveries=_setting(env, "ANALYSIS_MAX_RECOVERIES", 3, 10),
        )


@lru_cache(maxsize=1)
def implementation_digest():
    base = Path(__file__).resolve().parent
    names = (
        "models.py",
        "prompts.py",
        "coaches.py",
        "claims.py",
        "judging.py",
        "learning.py",
        "turns.py",
        "pipeline.py",
        "provider.py",
        "factcheck_bridge.py",
        "fact_check/stage.py",
        "fact_check/prompts.py",
        "fact_check/sanitize.py",
        "telemetry.py",
        "usage_audit.py",
    )
    digest = hashlib.sha256()
    for name in names:
        digest.update(name.encode())
        digest.update((base / name).read_bytes())
    return digest.hexdigest()


def execution_identity(llm, env=None):
    env = os.environ if env is None else env
    llm = getattr(llm, "inner", llm)
    provenance = {
        "schema_revision": SCHEMA_REVISION,
        "implementation_digest": implementation_digest(),
        "provider": getattr(llm, "provider", type(llm).__qualname__),
        "model": getattr(llm, "model", "unspecified-test-adapter"),
        "llm_endpoint": getattr(llm, "_base_url", "injected-adapter"),
        "thinking_mode": getattr(llm, "thinking_mode", None),
        "search_provider": env.get("SEARCH_PROVIDER", "").strip().lower(),
    }
    fingerprint = hashlib.sha256(
        json.dumps(provenance, sort_keys=True).encode()
    ).hexdigest()
    return {"fingerprint": fingerprint, "provenance": provenance}
