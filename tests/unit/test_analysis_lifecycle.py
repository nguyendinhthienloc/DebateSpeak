"""Consent revocation, retention, pinned retries and crash recovery contracts."""

import asyncio
import json
import time

import fakeredis.aioredis
import httpx
import pytest
import pytest_asyncio
from app.adapters.llm import LLMResult
from arq.connections import ArqRedis

from tests.unit.test_analysis_pipeline import FaultInjectedPipeline, valid_request
from workers.analysis.lifecycle import RuntimeSettings, execution_identity
from workers.analysis.models import CoachDraft
from workers.analysis.service import create_app
from workers.analysis.store import (
    JobCancelledError,
    JobExpiredError,
    LeaseLostError,
    MemoryStore,
    RedisStore,
)
from workers.analysis.usage_audit import summarize_usage
from workers.analysis.worker import analyze_debate, reconcile_jobs


@pytest_asyncio.fixture
async def redis_client():
    redis = fakeredis.aioredis.FakeRedis()
    try:
        yield redis
    finally:
        await redis.aclose()


class BlockingPipeline(FaultInjectedPipeline):
    def __init__(self, store):
        super().__init__(store=store, cancel_poll_seconds=0.005)
        self.entered, self.cancelled = [], []
        self.started = asyncio.Event()

    async def _execute(self, name, request, record):
        self.calls[name] += 1
        self.entered.append(name)
        if len(self.entered) == 2:
            self.started.set()
        try:
            await asyncio.Future()
        except asyncio.CancelledError:
            self.cancelled.append(name)
            raise


@pytest.mark.asyncio
@pytest.mark.parametrize("delete", [False, True])
async def test_revocation_stops_active_provider_tasks_and_blocks_checkpoint_resurrection(
    redis_client,
    delete,
):
    worker_store, api_store = RedisStore(redis_client), RedisStore(redis_client)
    pipeline = BlockingPipeline(worker_store)
    await pipeline.submit("revoked", valid_request())
    task = asyncio.create_task(pipeline.run("revoked"))
    await asyncio.wait_for(pipeline.started.wait(), timeout=1)
    marker = await api_store.request_cancel(
        "revoked", reason="consent_revoked", delete=delete
    )
    result = await asyncio.wait_for(task, timeout=1)
    assert result["status"] == "cancelled"
    assert set(pipeline.cancelled) == set(pipeline.entered)
    assert len(pipeline.entered) == 2
    assert pipeline.calls["report"] == 0
    assert marker["reason"] == "consent_revoked"
    if delete:
        assert await worker_store.get("revoked") is None
    else:
        assert all(
            stage["status"] != "running"
            for stage in (await worker_store.get("revoked"))["stages"].values()
        )
    async with worker_store.lock("revoked"):
        with pytest.raises(JobCancelledError):
            await worker_store.save("revoked", {"private": "resurrection"})
    with pytest.raises(JobCancelledError):
        await pipeline.submit("revoked", valid_request())
    assert (await pipeline.run("revoked", retry=True))["status"] == "cancelled"
    assert len(pipeline.entered) == 2


@pytest.mark.asyncio
async def test_pending_cancel_is_idempotent_and_never_starts_provider_work():
    pipeline = FaultInjectedPipeline()
    await pipeline.submit("pending", valid_request())
    first = await pipeline.store.request_cancel("pending", reason="consent_revoked")
    second = await pipeline.store.request_cancel("pending")
    assert second == first
    assert (await analyze_debate({"pipeline": pipeline}, "pending"))[
        "status"
    ] == "cancelled"
    assert not pipeline.calls


@pytest.mark.asyncio
async def test_http_cancel_delete_retry_and_resubmission_lifecycle():
    store, queue = MemoryStore(), []

    async def enqueue(*args, **kwargs):
        queue.append(args)

    pipeline = BlockingPipeline(store)
    await pipeline.submit("http-revoked", valid_request())
    task = asyncio.create_task(pipeline.run("http-revoked"))
    await asyncio.wait_for(pipeline.started.wait(), timeout=1)
    app = create_app(store, enqueue, token="test-only-token")
    headers = {"Authorization": "Bearer test-only-token"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        path = "/internal/analysis/http-revoked"
        revoked = await client.post(
            path + "/cancel", json={"reason": "consent_revoked"}, headers=headers
        )
        assert revoked.status_code == 200
        assert (
            await client.post(path + "/cancel", headers=headers)
        ).json() == revoked.json()
        assert (await client.post(path + "/retry", headers=headers)).status_code == 409
        assert (
            await client.put(
                path, json=valid_request().model_dump(mode="json"), headers=headers
            )
        ).status_code == 409
        assert (await client.delete(path, headers=headers)).status_code == 204
        assert (await client.delete(path, headers=headers)).status_code == 204
        assert (await client.get(path, headers=headers)).status_code == 404
        assert (await client.post(path + "/retry", headers=headers)).status_code == 409
    assert (await asyncio.wait_for(task, timeout=1))["status"] == "cancelled"
    assert not queue


@pytest.mark.asyncio
async def test_mixed_execution_fingerprint_never_reuses_old_checkpoints_or_calls_provider():
    store = MemoryStore()
    first = FaultInjectedPipeline(
        store=store,
        failures={"language": 1},
        identity={"fingerprint": "old", "provenance": {"model": "old"}},
    )
    await first.submit("pinned", valid_request())
    partial = await first.run("pinned")
    assert partial["status"] == "partial"
    replacement = FaultInjectedPipeline(
        store=store, identity={"fingerprint": "new", "provenance": {"model": "new"}}
    )
    result = await replacement.run("pinned", retry=True)
    assert result["status"] == "execution_conflict"
    assert result["error"] == "execution_fingerprint_conflict"
    assert result["stages"] == partial["stages"]
    assert result["execution"]["fingerprint"] == "old"
    assert not replacement.calls
    assert (await analyze_debate({"pipeline": replacement}, "pinned"))[
        "status"
    ] == "execution_conflict"


def test_execution_identity_tracks_model_and_source_revision_but_never_credentials():
    class Adapter:
        provider = "openai"
        model = "model-a"
        _base_url = "https://example.org/v1"

    adapter = Adapter()
    first = execution_identity(
        adapter, {"LLM_API_KEY": "secret-a", "SEARCH_API_KEY": "search-a"}
    )
    rotated = execution_identity(
        adapter, {"LLM_API_KEY": "secret-b", "SEARCH_API_KEY": "search-b"}
    )
    assert rotated == first
    assert "secret" not in json.dumps(first)
    assert len(first["provenance"]["implementation_digest"]) == 64
    adapter.model = "model-b"
    assert execution_identity(adapter)["fingerprint"] != first["fingerprint"]
    assert (
        execution_identity(adapter, {"SEARCH_PROVIDER": "tavily"})["fingerprint"]
        != execution_identity(adapter)["fingerprint"]
    )


@pytest.mark.asyncio
async def test_retention_expiry_stops_active_work_and_reports_expired(monkeypatch):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    store = MemoryStore(retention_seconds=1, tombstone_seconds=2)
    pipeline = BlockingPipeline(store)
    await pipeline.submit("expires-active", valid_request())
    task = asyncio.create_task(pipeline.run("expires-active"))
    await asyncio.wait_for(pipeline.started.wait(), timeout=1)
    clock[0] += 1.1
    result = await asyncio.wait_for(task, timeout=1)
    assert result["status"] == "expired"
    assert set(pipeline.cancelled) == set(pipeline.entered)
    assert await store.get("expires-active") is None
    with pytest.raises(JobExpiredError):
        await pipeline.submit("expires-active", valid_request())


@pytest.mark.asyncio
async def test_redis_retention_is_not_extended_by_checkpoints_and_expiry_reserves_id(
    redis_client, monkeypatch
):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    store = RedisStore(redis_client, retention_seconds=10, tombstone_seconds=2)
    await store.create("retained", {"status": "queued", "text": "private fixture"})
    clock[0] += 3
    async with store.lock("retained"):
        await store.save("retained", {"status": "running", "text": "private fixture"})
    assert 0 < await redis_client.ttl(store.key("retained")) <= 7
    clock[0] += 7.1
    assert await store.get("retained") is None
    assert await store.expired("retained")
    with pytest.raises(JobExpiredError):
        await store.create("retained", {"new": True})
    clock[0] += 2.1
    assert await store.create("retained", {"new": True})


@pytest.mark.asyncio
async def test_cancel_marker_cannot_expire_while_private_record_still_exists(
    redis_client, monkeypatch
):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    store = RedisStore(redis_client, retention_seconds=10, tombstone_seconds=2)
    await store.create(
        "never-uncancel", {"status": "running", "stages": {}, "text": "fixture"}
    )
    await store.request_cancel("never-uncancel", reason="consent_revoked")
    clock[0] += 3
    assert (await store.get("never-uncancel"))["status"] == "cancelled"
    with pytest.raises(JobCancelledError):
        await store.create("never-uncancel", {"status": "queued"})
    assert await store.cancellation("never-uncancel")


@pytest.mark.asyncio
async def test_deleted_id_tombstone_expires_and_old_dispatch_cannot_run_new_snapshot(
    redis_client, monkeypatch
):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    store = RedisStore(redis_client, retention_seconds=60, tombstone_seconds=2)
    old = FaultInjectedPipeline(store=store)
    old_record = await old.submit("reused", valid_request())
    await store.request_cancel("reused", delete=True)
    with pytest.raises(JobCancelledError):
        await old.submit("reused", valid_request())
    clock[0] += 2.1
    changed = valid_request()
    changed.top_n = 1
    new = FaultInjectedPipeline(store=store)
    await new.submit("reused", changed)
    result = await analyze_debate(
        {"pipeline": new}, "reused", old_record["snapshot_hash"]
    )
    assert result["status"] == "stale_dispatch"
    assert not new.calls
    assert (await store.get("reused"))["status"] == "queued"


@pytest.mark.asyncio
async def test_registry_recovery_is_atomic_bounded_and_preserves_empty_array_checkpoints(
    redis_client,
):
    first, second = RedisStore(redis_client), RedisStore(redis_client)
    record = {
        "status": "running",
        "stages": {"language": {"status": "succeeded", "output": {"feedback": []}}},
    }
    await first.create("recover", record)
    before = time.time() - 1
    await redis_client.zadd(first.registry_key, {"recover": before - 1})
    outcomes = await asyncio.gather(
        first.claim_recovery("recover", before, 1),
        second.claim_recovery("recover", before, 1),
    )
    assert sorted(outcomes) == [False, True]
    recovered = await first.get("recover")
    assert recovered["recoveries"] == 1
    assert recovered["stages"]["language"]["output"]["feedback"] == []
    await redis_client.zadd(first.registry_key, {"recover": before - 1})
    assert not await first.claim_recovery("recover", before, 1)
    assert (await first.get("recover"))["error"] == "recovery_exhausted"
    assert await first.stale_jobs(time.time()) == []


@pytest.mark.asyncio
async def test_registry_skips_active_leases_cancelled_and_fresh_jobs(redis_client):
    store = RedisStore(redis_client)
    before = time.time() - 1
    for job in ("active", "cancelled", "fresh"):
        await store.create(job, {"status": "queued"})
    await redis_client.zadd(
        store.registry_key, {"active": before - 1, "cancelled": before - 1}
    )
    await store.request_cancel("cancelled")
    async with store.lock("active"):
        assert not await store.claim_recovery("active", before)
    assert not await store.claim_recovery("cancelled", before)
    assert not await store.claim_recovery("fresh", before)


@pytest.mark.asyncio
async def test_reconciler_requeues_stranded_snapshot_with_generation_identity(
    redis_client,
):
    queue = ArqRedis(connection_pool=redis_client.connection_pool)
    store = RedisStore(queue)
    pipeline = FaultInjectedPipeline(store=store)
    record = await pipeline.submit("stranded", valid_request())
    await queue.zadd(store.registry_key, {"stranded": time.time() - 2})
    result = await reconcile_jobs(
        {
            "pipeline": pipeline,
            "redis": queue,
            "runtime_settings": RuntimeSettings(stale_seconds=1),
        }
    )
    assert result["requeued"] == 1
    jobs = await queue.queued_jobs()
    assert jobs[0].args == ("stranded", record["snapshot_hash"])
    assert "private" not in json.dumps(result)
    assert (await store.get("stranded"))["recoveries"] == 1


@pytest.mark.asyncio
async def test_reconciler_cleans_registry_of_expired_records(redis_client, monkeypatch):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    queue = ArqRedis(connection_pool=redis_client.connection_pool)
    store = RedisStore(queue, retention_seconds=1)
    pipeline = FaultInjectedPipeline(store=store)
    await pipeline.submit("expired-queue", valid_request())
    clock[0] += 3
    result = await reconcile_jobs(
        {
            "pipeline": pipeline,
            "redis": queue,
            "runtime_settings": RuntimeSettings(stale_seconds=1),
        }
    )
    assert result["expired"] == 1
    assert result["requeued"] == 0
    assert await store.stale_jobs(time.time()) == []


@pytest.mark.asyncio
async def test_health_readiness_and_expired_http_statuses(redis_client, monkeypatch):
    clock = [time.time()]
    monkeypatch.setattr("workers.analysis.store.time.time", lambda: clock[0])
    store = RedisStore(redis_client, retention_seconds=1)
    await store.create("gone", {"status": "queued"})
    app = create_app(store, None, token="test-token")
    headers = {"Authorization": "Bearer test-token"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        assert (await client.get("/health")).status_code == 200
        assert (await client.get("/ready")).status_code == 401
        assert (await client.get("/ready", headers=headers)).json()["store"] == "redis"
        clock[0] += 2
        assert (
            await client.get("/internal/analysis/gone", headers=headers)
        ).status_code == 410
        assert (
            await client.post("/internal/analysis/gone/retry", headers=headers)
        ).status_code == 410


@pytest.mark.parametrize(
    "name",
    [
        "ANALYSIS_RETENTION_SECONDS",
        "ANALYSIS_TOMBSTONE_SECONDS",
        "ANALYSIS_STALE_SECONDS",
        "ANALYSIS_MAX_RECOVERIES",
    ],
)
@pytest.mark.parametrize("value", ["0", "-1", "invalid", "999999999999"])
def test_runtime_settings_reject_unbounded_or_invalid_lifecycle_configuration(
    name, value
):
    with pytest.raises(ValueError, match=name):
        RuntimeSettings.from_env({name: value})


@pytest.mark.parametrize("blank", ["", "   ", None])
def test_blank_environment_template_settings_use_documented_defaults(blank):
    settings = RuntimeSettings.from_env(
        {
            name: blank
            for name in (
                "ANALYSIS_RETENTION_SECONDS",
                "ANALYSIS_TOMBSTONE_SECONDS",
                "ANALYSIS_STALE_SECONDS",
                "ANALYSIS_MAX_RECOVERIES",
            )
        }
    )
    assert settings == RuntimeSettings()


@pytest.mark.asyncio
@pytest.mark.parametrize("registered_key", ["job", "in-progress"])
async def test_existing_arq_dispatch_does_not_consume_crash_recovery_budget(
    redis_client, registered_key
):
    queue = ArqRedis(connection_pool=redis_client.connection_pool)
    store = RedisStore(queue)
    pipeline = FaultInjectedPipeline(store=store)
    record = await pipeline.submit("already-registered", valid_request())
    await queue.zadd(store.registry_key, {"already-registered": time.time() - 2})
    dispatch_id = f"analysis-already-registered-{record['snapshot_hash']}"
    await queue.set(f"arq:{registered_key}:{dispatch_id}", "existing-dispatch", ex=60)
    result = await reconcile_jobs(
        {
            "pipeline": pipeline,
            "redis": queue,
            "runtime_settings": RuntimeSettings(stale_seconds=1),
        }
    )
    assert result["requeued"] == 0
    assert result["skipped"] == 1
    assert (await store.get("already-registered")).get("recoveries", 0) == 0
    assert await store.stale_jobs(time.time() - 1) == []


def test_usage_history_is_bounded_and_totals_are_idempotent_observed_not_billing():
    audit = None
    calls = [
        {
            "status": "succeeded",
            "prompt_tokens": 5,
            "completion_tokens": 3,
            "model": "test",
        },
        {
            "status": "failed",
            "prompt_tokens": None,
            "completion_tokens": None,
            "model": "test",
        },
    ]
    for attempt in range(1, 13):
        audit = summarize_usage(audit, attempt, calls, "failed")
    assert len(audit["usage_history"]) == 10
    assert audit["usage_history"][0]["attempt"] == 3
    assert audit["usage_totals"] == {
        "call_count": 24,
        "known_prompt_tokens": 60,
        "known_completion_tokens": 36,
        "unknown_usage_count": 12,
        "complete_cost": False,
    }
    assert summarize_usage(audit, 12, calls, "failed") == audit


@pytest.mark.asyncio
async def test_truncated_coach_output_is_partial_and_cannot_publish_complete_report():
    pipeline = FaultInjectedPipeline(
        outputs={"language": {"rejected_count": 0, "truncated_count": 1}}
    )
    await pipeline.submit("truncated", valid_request())
    result = await pipeline.run("truncated")
    assert result["status"] == "partial"
    assert result["stages"]["language"]["status"] == "partial"
    assert result["stages"]["report"]["status"] == "blocked"
    assert not pipeline.calls["report"]


class MeteredLLM:
    model = "test-usage-model"

    def __init__(self, *, block=False):
        self.block = block
        self.calls = {}
        self.started = asyncio.Event()

    async def complete_json(self, *, system, **kwargs):
        self.calls[system] = self.calls.get(system, 0) + 1
        if self.block:
            if sum(self.calls.values()) == 2:
                self.started.set()
            await asyncio.Future()
        if system == "language" and self.calls[system] == 1:
            raise RuntimeError("private fixture error")
        return LLMResult(
            parsed={"items": []},
            prompt_tokens=7,
            completion_tokens=2,
            model=self.model,
            latency_ms=1,
        )


class MeteredPipeline(FaultInjectedPipeline):
    async def _execute(self, name, request, record):
        self.calls[name] += 1
        await self.llm.complete_json(
            system=name,
            user="synthetic fixture",
            schema=CoachDraft,
            temperature=0.0,
            max_tokens=100,
        )
        return {"stage": name}


@pytest.mark.asyncio
async def test_retry_usage_adds_only_new_attempt_and_never_recounts_successful_checkpoint():
    from workers.analysis.telemetry import TrackedLLM

    pipeline = MeteredPipeline()
    adapter = MeteredLLM()
    pipeline.llm = TrackedLLM(adapter)
    await pipeline.submit("metered-retry", valid_request())
    first = await pipeline.run("metered-retry")
    assert first["status"] == "partial"
    result = await pipeline.run("metered-retry", retry=True)
    language = result["stages"]["language"]
    assert result["status"] == "completed"
    assert language["usage_totals"] == {
        "call_count": 2,
        "known_prompt_tokens": 7,
        "known_completion_tokens": 2,
        "unknown_usage_count": 1,
        "complete_cost": False,
    }
    assert [entry["outcome"] for entry in language["usage_history"]] == [
        "failed",
        "succeeded",
    ]
    assert result["stages"]["argument"]["usage_totals"]["call_count"] == 1
    assert await pipeline.run("metered-retry", retry=True) == result
    assert adapter.calls["language"] == 2
    assert adapter.calls["argument"] == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("delete", [False, True])
async def test_cancelled_usage_is_unknown_metadata_only_and_deleted_audit_never_resurrects(
    redis_client, delete
):
    from workers.analysis.telemetry import TrackedLLM

    store = RedisStore(redis_client)
    adapter = MeteredLLM(block=True)
    pipeline = MeteredPipeline(store=store, cancel_poll_seconds=0.005)
    pipeline.llm = TrackedLLM(adapter)
    await pipeline.submit("metered-cancel", valid_request())
    task = asyncio.create_task(pipeline.run("metered-cancel"))
    await asyncio.wait_for(adapter.started.wait(), timeout=1)
    await store.request_cancel("metered-cancel", delete=delete)
    result = await asyncio.wait_for(task, timeout=1)
    assert result["status"] == "cancelled"
    if delete:
        assert await store.get("metered-cancel") is None
        assert await redis_client.keys("analysis:usage:*:metered-cancel") == []
    else:
        for stage in ("language", "argument"):
            audit = result["stages"][stage]
            assert audit["usage_totals"]["unknown_usage_count"] == 1
            assert audit["usage_totals"]["known_prompt_tokens"] == 0
            assert audit["usage_history"][-1]["outcome"] == "cancelled"
            assert "private fixture" not in json.dumps(audit["usage_history"])


@pytest.mark.asyncio
async def test_usage_audit_cannot_be_written_by_stale_lease_owner(redis_client):
    store = RedisStore(redis_client)
    await store.create("audit-fence", {"status": "running"})
    async with store.lock("audit-fence"):
        await redis_client.set("analysis:lock:audit-fence", "new-owner", ex=90)
        with pytest.raises(LeaseLostError):
            await store.record_usage("audit-fence", "language", 1, [], "failed")
    assert await redis_client.keys("analysis:usage:*:audit-fence") == []
