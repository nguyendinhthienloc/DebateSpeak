"""Private backend-to-worker integration, never exposed directly to browsers.

Run uvicorn workers.analysis.service:app --host 127.0.0.1 --port 8001.
The room backend owns user authorization and authoritative consent snapshots.
"""

import os
import secrets
from contextlib import asynccontextmanager
from typing import Literal

from arq import create_pool
from arq.connections import RedisSettings
from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel

from .models import AnalysisRequest
from .pipeline import AnalysisPipeline, validate_job_id
from .store import JobBusyError, JobCancelledError, JobExpiredError, RedisStore


class CancellationRequest(BaseModel):
    reason: Literal["cancelled", "consent_revoked"] = "cancelled"


def create_app(store=None, enqueue=None, token=None):
    @asynccontextmanager
    async def lifespan(app):
        if store is None:
            redis = await create_pool(
                RedisSettings.from_dsn(
                    os.environ.get("REDIS_URL", "redis://localhost:6379/0")
                )
            )
            app.state.store = RedisStore(redis)
            app.state.enqueue = redis.enqueue_job
            try:
                yield
            finally:
                await redis.aclose()
        else:
            app.state.store, app.state.enqueue = store, enqueue
            yield

    app = FastAPI(title="DebateSpeak private analysis", lifespan=lifespan)
    if store is not None:
        app.state.store, app.state.enqueue = store, enqueue

    async def authorized(authorization: str | None = Header(default=None)):
        expected = (
            token if token is not None else os.environ.get("ANALYSIS_SERVICE_TOKEN", "")
        )
        if not expected:
            raise HTTPException(503, "analysis_service_unconfigured")
        actual = (
            authorization[7:]
            if authorization and authorization.startswith("Bearer ")
            else ""
        )
        if not secrets.compare_digest(actual.encode(), expected.encode()):
            raise HTTPException(401, "unauthorized")

    def pipeline():
        # Submission never invokes providers. The ARQ process supplies real adapters.
        return AnalysisPipeline(app.state.store, None, None)

    async def lookup(job_id):
        try:
            validate_job_id(job_id)
        except ValueError:
            raise HTTPException(422, "invalid_job_id") from None
        record = await app.state.store.get(job_id)
        if record is None:
            marker = await app.state.store.cancellation(job_id)
            if marker and marker.get("deleted"):
                raise HTTPException(404, "analysis_not_found")
            if await app.state.store.expired(job_id):
                raise HTTPException(410, "analysis_expired")
            raise HTTPException(404, "analysis_not_found")
        return record

    async def dispatch(job_id, snapshot_hash):
        try:
            # Queue de-duplicates currently pending/running jobs. Failed jobs can be
            # enqueued again after ARQ releases its in-progress key.
            await app.state.enqueue(
                "analyze_debate",
                job_id,
                snapshot_hash,
                _job_id=f"analysis-{job_id}-{snapshot_hash}",
            )
        except Exception:  # noqa: BLE001 - queue errors must not disclose connection credentials
            raise HTTPException(503, "analysis_queue_unavailable") from None

    @app.put(
        "/internal/analysis/{job_id}",
        status_code=202,
        dependencies=[Depends(authorized)],
    )
    async def submit(job_id: str, request: AnalysisRequest):
        try:
            validate_job_id(job_id)
        except ValueError:
            raise HTTPException(422, "invalid_job_id") from None
        try:
            record = await pipeline().submit(job_id, request)
        except JobCancelledError:
            raise HTTPException(409, "analysis_cancelled") from None
        except JobExpiredError:
            raise HTTPException(410, "analysis_expired") from None
        except ValueError:
            raise HTTPException(409, "analysis_snapshot_conflict") from None
        if record["status"] == "queued":
            await dispatch(job_id, record["snapshot_hash"])
        return {"job_id": job_id, "status": record["status"], "demo": record["demo"]}

    @app.get("/internal/analysis/{job_id}", dependencies=[Depends(authorized)])
    async def get(job_id: str):
        return await lookup(job_id)

    @app.get("/internal/analysis/{job_id}/feedback", dependencies=[Depends(authorized)])
    async def feedback(job_id: str, viewer_id: str):
        from .projection import project_feedback

        record = await lookup(job_id)
        try:
            return project_feedback(record, viewer_id)
        except PermissionError:
            raise HTTPException(403, "not_a_participant") from None

    @app.post(
        "/internal/analysis/{job_id}/retry",
        status_code=202,
        dependencies=[Depends(authorized)],
    )
    async def retry(job_id: str):
        if await app.state.store.cancellation(job_id):
            raise HTTPException(409, "analysis_cancelled")
        record = await lookup(job_id)
        if (
            record["status"] in {"cancelled", "execution_conflict"}
            or record.get("error") == "recovery_exhausted"
        ):
            raise HTTPException(409, "analysis_requires_new_snapshot")
        if record["status"] != "completed":
            try:
                async with app.state.store.lock(job_id):
                    record = await lookup(job_id)
                    record["status"] = "queued"
                    await app.state.store.save(job_id, record)
            except JobBusyError:
                pass  # existing active dispatch already owns this job
            except JobCancelledError:
                raise HTTPException(409, "analysis_cancelled") from None
            await dispatch(job_id, record["snapshot_hash"])
        return {"job_id": job_id, "status": record["status"]}

    @app.post("/internal/analysis/{job_id}/cancel", dependencies=[Depends(authorized)])
    async def cancel(job_id: str, request: CancellationRequest | None = None):
        if await app.state.store.cancellation(job_id) is None:
            await lookup(job_id)
        return await app.state.store.request_cancel(
            job_id,
            reason=request.reason if request else "cancelled",
        )

    @app.delete(
        "/internal/analysis/{job_id}",
        status_code=204,
        dependencies=[Depends(authorized)],
    )
    async def delete(job_id: str) -> Response:
        try:
            validate_job_id(job_id)
        except ValueError:
            raise HTTPException(422, "invalid_job_id") from None
        # Also for an unknown job: it may still be on its way here.
        # Marker+deletion are atomic and fence even the current lease holder.
        # Active provider tasks are cancelled by the worker poll within 0.25s.
        await app.state.store.request_cancel(job_id, reason="deleted", delete=True)
        return Response(status_code=204)

    @app.get("/health")
    async def health():
        return {"status": "alive", "service": "debatespeak-analysis"}

    @app.get("/ready", dependencies=[Depends(authorized)])
    async def ready():
        redis = getattr(app.state.store, "redis", None)
        if redis is not None:
            try:
                if not await redis.ping():
                    raise HTTPException(503, "analysis_store_unavailable")
            except Exception:
                raise HTTPException(503, "analysis_store_unavailable") from None
        return {
            "status": "ready",
            "store": "redis" if redis is not None else "test-only-memory",
        }

    return app


app = create_app()
