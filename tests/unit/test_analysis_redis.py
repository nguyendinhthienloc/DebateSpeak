"""Redis protocol/Lua tests using fakeredis; not a deployed Redis acceptance run."""

import asyncio

import fakeredis.aioredis
import pytest
import pytest_asyncio
from arq import Retry as ArqRetry
from arq import Worker
from arq.connections import ArqRedis

from tests.unit.test_analysis_pipeline import FaultInjectedPipeline, valid_request
from workers.analysis.store import JobBusyError, LeaseLostError, RedisStore
from workers.analysis.worker import analyze_debate, shutdown, startup


@pytest_asyncio.fixture
async def redis():
    client = fakeredis.aioredis.FakeRedis()
    try:
        yield client
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_redis_snapshots_round_trip_across_store_instances(redis):
    first, second = RedisStore(redis), RedisStore(redis)
    record = {
        "job_id": "round-trip",
        "request": {"text": "Tôi muốn luyện nói."},
        "stages": {"language": {"status": "succeeded", "attempts": 1}},
    }
    assert await first.create("round-trip", record)
    assert await second.get("round-trip") == record
    changed = await second.get("round-trip")
    changed["stages"]["language"]["attempts"] = 2
    assert (await first.get("round-trip"))["stages"]["language"]["attempts"] == 1
    async with second.lock("round-trip"):
        await second.save("round-trip", changed)
    assert await first.get("round-trip") == changed


@pytest.mark.asyncio
async def test_redis_create_is_atomic_and_never_overwrites_snapshot(redis):
    first, second = RedisStore(redis), RedisStore(redis)
    accepted = await asyncio.gather(
        first.create("same-job", {"value": 1}), second.create("same-job", {"value": 2})
    )
    assert sorted(accepted) == [False, True]
    stored = await first.get("same-job")
    assert stored["value"] == (1 if accepted[0] else 2)


@pytest.mark.asyncio
async def test_redis_delete_removes_private_job_and_missing_read_returns_none(redis):
    store = RedisStore(redis)
    assert await store.get("absent") is None
    await store.create("deleted", {"request": {"private_text": "speaker evidence"}})
    async with store.lock("deleted"):
        await store.delete("deleted")
    assert await store.get("deleted") is None
    async with store.lock("deleted"):
        await store.delete("deleted")


@pytest.mark.asyncio
async def test_redis_lease_excludes_other_workers_and_is_released_after_exit(redis):
    first, second = RedisStore(redis), RedisStore(redis)
    async with first.lock("locked-job"):
        with pytest.raises(JobBusyError):
            async with second.lock("locked-job"):
                pytest.fail("a second worker acquired an active lease")
    async with second.lock("locked-job"):
        assert await redis.exists("analysis:lock:locked-job")
    assert not await redis.exists("analysis:lock:locked-job")


@pytest.mark.asyncio
async def test_redis_lease_release_never_deletes_another_owners_token(redis):
    store = RedisStore(redis)
    key = "analysis:lock:ownership-job"
    async with store.lock("ownership-job"):
        await redis.set(key, "replacement-owner", ex=90)
    assert await redis.get(key) == b"replacement-owner"


@pytest.mark.asyncio
async def test_redis_lease_is_renewed_during_long_stage(redis):
    first = RedisStore(redis, lease_seconds=1)
    second = RedisStore(redis, lease_seconds=1)
    async with first.lock("long-job"):
        await asyncio.sleep(1.15)
        assert await redis.exists("analysis:lock:long-job")
        with pytest.raises(JobBusyError):
            async with second.lock("long-job"):
                pytest.fail("a long stage lost its renewed lease")


@pytest.mark.asyncio
async def test_redis_lease_loss_cancels_owner_and_keeps_replacement_lease(redis):
    store = RedisStore(redis, lease_seconds=1)
    key = "analysis:lock:lost-job"
    with pytest.raises(asyncio.CancelledError):
        async with store.lock("lost-job"):
            await redis.set(key, "replacement-owner", ex=30)
            await asyncio.sleep(0.6)
    assert await redis.get(key) == b"replacement-owner"


@pytest.mark.asyncio
async def test_cancelled_worker_releases_only_its_own_redis_lease(redis):
    store = RedisStore(redis)
    started = asyncio.Event()

    async def worker():
        async with store.lock("cancelled-job"):
            started.set()
            await asyncio.Future()

    task = asyncio.create_task(worker())
    await started.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert not await redis.exists("analysis:lock:cancelled-job")


@pytest.mark.asyncio
async def test_redis_save_rejects_non_finite_json_before_replacing_valid_record(redis):
    store = RedisStore(redis)
    await store.create("finite-job", {"score": 50})
    async with store.lock("finite-job"):
        with pytest.raises(ValueError):
            await store.save("finite-job", {"score": float("nan")})
    assert await store.get("finite-job") == {"score": 50}


@pytest.mark.asyncio
@pytest.mark.parametrize("mutation", ["save", "delete"])
async def test_redis_checkpoint_mutations_require_the_callers_lease(redis, mutation):
    store = RedisStore(redis)
    await store.create("owned-job", {"value": "current"})
    with pytest.raises(LeaseLostError, match="active lease"):
        if mutation == "save":
            await store.save("owned-job", {"value": "unsafe"})
        else:
            await store.delete("owned-job")
    assert await store.get("owned-job") == {"value": "current"}


@pytest.mark.asyncio
@pytest.mark.parametrize("mutation", ["save", "delete"])
async def test_stale_worker_cannot_overwrite_or_delete_new_owners_record(
    redis, mutation
):
    store = RedisStore(redis)
    await store.create("stolen-job", {"value": "original"})
    async with store.lock("stolen-job"):
        # Simulate lease expiration/takeover before the old heartbeat next runs.
        await redis.set("analysis:lock:stolen-job", "replacement-owner", ex=90)
        await redis.set(store.key("stolen-job"), '{"value":"new-owner-result"}')
        with pytest.raises(LeaseLostError, match="lease lost"):
            if mutation == "save":
                await store.save("stolen-job", {"value": "stale-owner-result"})
            else:
                await store.delete("stolen-job")
        assert await store.get("stolen-job") == {"value": "new-owner-result"}
    assert await redis.get("analysis:lock:stolen-job") == b"replacement-owner"


@pytest.mark.asyncio
async def test_stage_child_task_inherits_lease_but_unrelated_task_does_not(redis):
    store = RedisStore(redis)
    await store.create("task-job", {"value": "initial"})
    proceed = asyncio.Event()

    async def unrelated():
        await proceed.wait()
        with pytest.raises(LeaseLostError, match="active lease"):
            await store.save("task-job", {"value": "unrelated"})

    unrelated_task = asyncio.create_task(unrelated())
    async with store.lock("task-job"):
        await asyncio.create_task(store.save("task-job", {"value": "stage-result"}))
        proceed.set()
        await unrelated_task
        assert await store.get("task-job") == {"value": "stage-result"}
    with pytest.raises(LeaseLostError):
        await store.save("task-job", {"value": "after-release"})


@pytest.mark.asyncio
async def test_checkpoint_save_never_resurrects_an_absent_job(redis):
    store = RedisStore(redis)
    async with store.lock("deleted-job"):
        with pytest.raises(LeaseLostError, match="job removed"):
            await store.save("deleted-job", {"value": "resurrected"})
    assert await store.get("deleted-job") is None


@pytest.mark.asyncio
async def test_worker_lease_loss_requests_safe_retry_without_exception_text():
    class LostLeasePipeline:
        async def run(self, job_id, retry, *, retry_incomplete=False):
            raise LeaseLostError("private lease failure details")

    with pytest.raises(ArqRetry) as failure:
        await analyze_debate({"pipeline": LostLeasePipeline()}, "lease-job")
    assert failure.value.defer_score == 10000
    assert "private" not in str(failure.value)


@pytest.mark.asyncio
async def test_queued_job_deleted_before_execution_returns_not_found():
    pipeline = FaultInjectedPipeline()
    await pipeline.submit("gone-job", valid_request())
    await pipeline.store.delete("gone-job")
    result = await analyze_debate({"pipeline": pipeline}, "gone-job")
    assert result == {"job_id": "gone-job", "status": "not_found"}
    assert not pipeline.calls


@pytest.mark.asyncio
async def test_worker_does_not_disguise_checkpoint_schema_bug_as_deleted_job():
    class CorruptCheckpointPipeline:
        async def run(self, job_id, retry, *, retry_incomplete=False):
            raise KeyError("stages")

    with pytest.raises(KeyError, match="stages"):
        await analyze_debate({"pipeline": CorruptCheckpointPipeline()}, "corrupt-job")


@pytest.mark.asyncio
async def test_worker_owns_one_reusable_http_client_and_closes_on_shutdown(
    redis, monkeypatch
):
    clients = []
    adapter = object()

    def configured_adapter(*, client):
        clients.append(client)
        return adapter

    monkeypatch.setattr("workers.analysis.worker.from_env", configured_adapter)
    monkeypatch.setattr(
        "workers.analysis.worker.build_fact_checker", lambda llm: object()
    )
    ctx = {"redis": redis}
    await startup(ctx)
    client = ctx["analysis_http_client"]
    assert clients == [client]
    assert ctx["pipeline"].llm.inner is adapter
    assert not client.is_closed
    await shutdown(ctx)
    assert client.is_closed
    assert "analysis_http_client" not in ctx
    await shutdown(ctx)  # repeated shutdown is safe


@pytest.mark.asyncio
async def test_worker_configuration_error_closes_http_client_before_reraising(
    redis, monkeypatch
):
    clients = []

    def invalid_configuration(*, client):
        clients.append(client)
        raise ValueError("invalid provider configuration")

    monkeypatch.setattr("workers.analysis.worker.from_env", invalid_configuration)
    ctx = {"redis": redis}
    with pytest.raises(ValueError, match="invalid provider configuration"):
        await startup(ctx)
    assert len(clients) == 1
    assert clients[0].is_closed
    assert "analysis_http_client" not in ctx
    assert "pipeline" not in ctx


@pytest.mark.asyncio
async def test_real_worker_startup_factory_accepts_configured_shared_client(
    redis, monkeypatch
):
    # Exercise the actual environment adapter factory, without making a network
    # call or requiring a remote credential.
    monkeypatch.setenv("LLM_PROVIDER", "openai-compatible")
    monkeypatch.setenv("LLM_MODEL", "local-test-model")
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:1234/v1")
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    ctx = {"redis": redis}
    try:
        await startup(ctx)
        assert ctx["pipeline"].llm._client is ctx["analysis_http_client"]
        assert ctx["pipeline"].llm.model == "local-test-model"
    finally:
        await shutdown(ctx)


@pytest.mark.asyncio
async def test_arq_queue_deduplicates_pending_job_and_worker_runs_checkpoint_pipeline(
    redis, monkeypatch
):
    async def no_server_metadata(*args):
        # fakeredis does not implement INFO. Only the startup metadata log is
        # replaced; enqueue, polling, execution, Redis locks and cleanup are real.
        return None

    monkeypatch.setattr("arq.worker.log_redis_info", no_server_metadata)
    queue = ArqRedis(connection_pool=redis.connection_pool)
    pipeline = FaultInjectedPipeline(store=RedisStore(queue), demo=True)
    await pipeline.submit("queued-job", valid_request())
    job = await queue.enqueue_job(
        "analyze_debate", "queued-job", _job_id="analysis-queued-job"
    )
    duplicate = await queue.enqueue_job(
        "analyze_debate", "queued-job", _job_id="analysis-queued-job"
    )
    assert job is not None
    assert duplicate is None
    worker = Worker(
        [analyze_debate],
        redis_pool=queue,
        burst=True,
        poll_delay=0.01,
        keep_result=0,
        max_tries=3,
        ctx={"pipeline": pipeline},
        log_results=False,
    )
    try:
        await asyncio.wait_for(worker.async_run(), timeout=5)
        record = await pipeline.store.get("queued-job")
        assert record["status"] == "completed"
        assert worker.jobs_complete == 1
        assert worker.jobs_failed == 0
        assert pipeline.calls["language"] == 1
        assert not await queue.exists("arq:result:analysis-queued-job")
    finally:
        await worker.close()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "failures, expected_status", [(2, "completed"), (99, "partial")]
)
async def test_arq_automatic_retries_are_bounded_and_preserve_successful_checkpoints(
    redis, monkeypatch, failures, expected_status
):
    async def no_server_metadata(*args):
        return None

    requested_delays = []

    def immediate_retry(*, defer):
        # Preserve real ARQ retry processing, but skip the production 10/20s
        # waiting period. Assert those requested delays independently below.
        requested_delays.append(defer)
        return ArqRetry(defer=0)

    monkeypatch.setattr("arq.worker.log_redis_info", no_server_metadata)
    monkeypatch.setattr("workers.analysis.worker.Retry", immediate_retry)
    queue = ArqRedis(connection_pool=redis.connection_pool)
    pipeline = FaultInjectedPipeline(
        store=RedisStore(queue), failures={"language": failures}
    )
    await pipeline.submit("auto-retry-job", valid_request())
    await queue.enqueue_job(
        "analyze_debate", "auto-retry-job", _job_id="analysis-auto-retry-job"
    )
    worker = Worker(
        [analyze_debate],
        redis_pool=queue,
        burst=True,
        poll_delay=0.01,
        keep_result=0,
        max_tries=3,
        ctx={"pipeline": pipeline},
        log_results=False,
    )
    try:
        await asyncio.wait_for(worker.async_run(), timeout=5)
        record = await pipeline.store.get("auto-retry-job")
        assert record["status"] == expected_status
        assert record["stages"]["language"]["attempts"] == 3
        assert pipeline.calls["argument"] == 1
        assert pipeline.calls["judge"] == 1
        assert worker.jobs_retried == 2
        assert requested_delays == [10, 20]
        if expected_status == "partial":
            assert record["stages"]["report"]["status"] == "blocked"
    finally:
        await worker.close()
