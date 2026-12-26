"""Run with: arq workers.analysis.worker.WorkerSettings (private Redis)."""

import os
import time
from typing import ClassVar

import httpx
from arq import Retry, cron
from arq.connections import RedisSettings

from .factcheck_bridge import build_fact_checker
from .lifecycle import RuntimeSettings
from .pipeline import AnalysisPipeline
from .provider import from_env
from .store import (
    JobBusyError,
    JobCancelledError,
    JobExpiredError,
    LeaseLostError,
    RedisStore,
)
from .telemetry import TrackedLLM


async def startup(ctx):
    client = httpx.AsyncClient(
        timeout=30.0,
        limits=httpx.Limits(max_connections=8, max_keepalive_connections=4),
    )
    try:
        llm = TrackedLLM(from_env(client=client))
        pipeline = AnalysisPipeline(
            RedisStore(ctx["redis"]), llm, build_fact_checker(llm)
        )
    except BaseException:
        # Configuration/startup cancellation must not strand an HTTP connection
        # pool in a process that cannot run jobs.
        await client.aclose()
        raise
    ctx["analysis_http_client"] = client
    ctx["pipeline"] = pipeline
    ctx["runtime_settings"] = RuntimeSettings.from_env()


async def shutdown(ctx):
    client = ctx.pop("analysis_http_client", None)
    if client is not None:
        await client.aclose()


async def analyze_debate(ctx, job_id, snapshot_hash=None):
    try:
        if snapshot_hash is None:
            record = await ctx["pipeline"].run(job_id, retry=True)
        else:
            record = await ctx["pipeline"].run(
                job_id, retry=True, expected_snapshot_hash=snapshot_hash
            )
    except (JobBusyError, LeaseLostError):
        raise Retry(defer=10) from None
    except KeyError as error:
        if error.args != ("analysis job not found",):
            raise
        # Authenticated deletion may remove a queued snapshot before dispatch.
        # Queue args contain only the ID; do not turn that lifecycle into a noisy
        # provider failure or persist the deleted transcript again.
        return {"job_id": job_id, "status": "not_found"}
    terminal = {
        "completed",
        "cancelled",
        "expired",
        "execution_conflict",
        "stale_dispatch",
    }
    if (
        record["status"] not in terminal
        and record.get("error") != "recovery_exhausted"
        and ctx.get("job_try", 1) < 3
    ):
        # Until the last try, readers must see an unfinished job: the API saves
        # the first finished report and does not read it again.
        store = ctx["pipeline"].store
        try:
            async with store.lock(job_id):
                latest = await store.get(job_id)
                if latest is not None and latest["status"] not in terminal:
                    latest["status"] = "queued"
                    await store.save(job_id, latest)
        except (JobBusyError, LeaseLostError, JobCancelledError, JobExpiredError):
            pass  # Another run or a deletion owns the job now.
        raise Retry(defer=10 * ctx.get("job_try", 1))
    # Redis holds private report data. Queue result contains no transcript.
    return {"job_id": job_id, "status": record["status"]}


async def reconcile_jobs(ctx):
    """Bounded, atomic recovery of jobs stranded before queue dispatch/restart."""
    store = ctx["pipeline"].store
    settings = ctx.get("runtime_settings") or RuntimeSettings.from_env()
    before = time.time() - settings.stale_seconds
    result = {
        "inspected": 0,
        "requeued": 0,
        "expired": 0,
        "skipped": 0,
        "unavailable": 0,
    }
    for job_id in await store.stale_jobs(before, limit=100):
        result["inspected"] += 1
        record = await store.get(job_id)
        if record is None:
            await store.claim_recovery(job_id, before, settings.max_recoveries)
            result["expired"] += 1
            continue
        dispatch_id = f"analysis-{job_id}-{record['snapshot_hash']}"
        if await ctx["redis"].exists(
            f"arq:job:{dispatch_id}", f"arq:in-progress:{dispatch_id}"
        ):
            # A pending/deferred job or unexpired crash lease is already tracked
            # by ARQ. Do not burn the bounded recovery budget on queue dedup.
            await store.note_dispatch_present(job_id)
            result["skipped"] += 1
            continue
        if not await store.claim_recovery(job_id, before, settings.max_recoveries):
            result["skipped"] += 1
            continue
        try:
            record = await store.get(job_id)
            if record is None or record.get("status") == "cancelled":
                result["skipped"] += 1
                continue
            queued = await ctx["redis"].enqueue_job(
                "analyze_debate",
                job_id,
                record["snapshot_hash"],
                _job_id=f"analysis-{job_id}-{record['snapshot_hash']}",
            )
            result["requeued" if queued is not None else "skipped"] += 1
        except Exception:
            # No connection string or transcript leaks into queue results.
            result["unavailable"] += 1
    return result


class WorkerSettings:
    functions: ClassVar = [analyze_debate]
    cron_jobs: ClassVar = [cron(reconcile_jobs, second={0, 30}, run_at_startup=True)]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(
        os.environ.get("REDIS_URL", "redis://localhost:6379/0")
    )
    max_jobs = 2
    max_tries = 3
    job_timeout = 600
    keep_result = 0
