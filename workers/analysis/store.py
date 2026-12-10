"""Checkpoint storage. Redis is runtime storage; MemoryStore is for tests only."""

import asyncio
import copy
import json
import secrets
import time
from contextlib import asynccontextmanager, suppress
from contextvars import ContextVar

from .lifecycle import RuntimeSettings
from .usage_audit import USAGE_STAGES, summarize_usage


def _cancelled_view(record):
    record["status"] = "cancelled"
    for stage in record.get("stages", {}).values():
        if stage.get("status") in {"pending", "running", "blocked"}:
            stage.update(status="cancelled", error="analysis_cancelled", output=None)
    return record


class MemoryStore:
    """Process-local store for deterministic tests; never the worker default."""

    def __init__(self, *, retention_seconds=604800, tombstone_seconds=86400):
        self.records = {}
        self.locks = {}
        self.identities, self.cancellations, self.registry = {}, {}, {}
        self.usage_audit = {}
        self.retention_seconds, self.tombstone_seconds = (
            retention_seconds,
            tombstone_seconds,
        )

    async def cancellation(self, job_id):
        marker = self.cancellations.get(job_id)
        if marker and marker[0] > time.time():
            return copy.deepcopy(marker[1])
        self.cancellations.pop(job_id, None)
        return None

    async def expired(self, job_id):
        deadline = self.identities.get(job_id)
        return bool(
            deadline and deadline <= time.time() < deadline + self.tombstone_seconds
        )

    async def create(self, job_id, record):
        if await self.cancellation(job_id):
            raise JobCancelledError("analysis was cancelled or deleted")
        if await self.get(job_id) is not None:
            return False
        if await self.expired(job_id):
            raise JobExpiredError("analysis retention expired")
        self.identities[job_id] = time.time() + self.retention_seconds
        self.registry[job_id] = time.time()
        self.records[job_id] = copy.deepcopy(record)
        return True

    async def get(self, job_id):
        if self.identities.get(job_id, float("inf")) <= time.time():
            await self.delete(job_id)
        record = copy.deepcopy(self.records.get(job_id))
        if record is not None:
            for name in USAGE_STAGES:
                audit = self.usage_audit.get((job_id, name))
                if audit and name in record.get("stages", {}):
                    record["stages"][name].update(copy.deepcopy(audit))
        if record and await self.cancellation(job_id):
            return _cancelled_view(record)
        return record

    async def save(self, job_id, record):
        if await self.cancellation(job_id):
            raise JobCancelledError("analysis was cancelled or deleted")
        if await self.expired(job_id):
            raise JobExpiredError("analysis retention expired")
        self.records[job_id] = copy.deepcopy(record)
        if record.get("status") in {"queued", "running"}:
            self.registry[job_id] = time.time()
        else:
            self.registry.pop(job_id, None)

    async def delete(self, job_id):
        self.records.pop(job_id, None)
        self.registry.pop(job_id, None)
        for name in USAGE_STAGES:
            self.usage_audit.pop((job_id, name), None)

    async def record_usage(self, job_id, stage, attempt, calls, outcome):
        if stage not in USAGE_STAGES:
            raise ValueError("invalid analysis stage")
        marker = await self.cancellation(job_id)
        if await self.get(job_id) is None or marker and marker.get("deleted"):
            return None
        key = (job_id, stage)
        audit = summarize_usage(self.usage_audit.get(key), attempt, calls, outcome)
        self.usage_audit[key] = audit
        return copy.deepcopy(audit)

    async def request_cancel(self, job_id, *, reason="cancelled", delete=False):
        existing = await self.cancellation(job_id)
        marker = {
            "job_id": job_id,
            "status": "cancelled",
            "reason": reason,
            "deleted": delete,
        }
        if existing:
            marker["deleted"] = existing.get("deleted", False) or delete
            if not delete:
                marker["reason"] = existing.get("reason", reason)
        stamp = time.time()
        deadline = stamp + self.tombstone_seconds
        if not marker["deleted"]:
            deadline = max(
                deadline, self.identities.get(job_id, stamp) + self.tombstone_seconds
            )
        self.cancellations[job_id] = (deadline, marker)
        self.registry.pop(job_id, None)
        if marker["deleted"]:
            await self.delete(job_id)
            self.identities[job_id] = stamp
        elif job_id in self.records:
            self.records[job_id]["status"] = "cancelled"
        return copy.deepcopy(marker)

    async def stale_jobs(self, before, limit=100):
        return [
            job
            for job, stamp in sorted(self.registry.items(), key=lambda item: item[1])
            if stamp <= before
        ][:limit]

    async def note_dispatch_present(self, job_id):
        record = await self.get(job_id)
        if (
            record
            and record.get("status") in {"queued", "running"}
            and not await self.cancellation(job_id)
        ):
            self.registry[job_id] = time.time()

    async def claim_recovery(self, job_id, before, max_recoveries=3):
        if (
            await self.cancellation(job_id)
            or self.locks.get(job_id, asyncio.Lock()).locked()
        ):
            return False
        record = await self.get(job_id)
        if record is None:
            self.registry.pop(job_id, None)
            return False
        if self.registry.get(job_id, float("inf")) > before or record.get(
            "status"
        ) not in {"queued", "running"}:
            return False
        recoveries = record.get("recoveries", 0)
        if recoveries >= max_recoveries:
            record.update(status="failed", error="recovery_exhausted")
            await self.save(job_id, record)
            return False
        record.update(status="queued", recoveries=recoveries + 1)
        await self.save(job_id, record)
        return True

    @asynccontextmanager
    async def lock(self, job_id):
        lock = self.locks.setdefault(job_id, asyncio.Lock())
        async with lock:
            yield


class JobBusyError(RuntimeError):
    """Another worker owns this analysis; retry through the queue."""


class LeaseLostError(RuntimeError):
    """A checkpoint writer no longer owns the job's current Redis lease."""


class JobCancelledError(RuntimeError):
    """Cancellation/deletion forbids new provider work or checkpoint writes."""


class JobExpiredError(RuntimeError):
    """Retained snapshot expired and its ID is temporarily reserved."""


class RedisStore:
    """Durable JSON snapshots with a renewable, owner-checked Redis lease.

    No automatic expiry: losing reports silently is worse than explicit deletion.
    Only a trusted service can access this store; Redis must be private.
    """

    def __init__(
        self,
        redis,
        prefix="analysis:",
        lease_seconds=90,
        *,
        retention_seconds=None,
        tombstone_seconds=None,
    ):
        settings = RuntimeSettings.from_env()
        self.redis = redis
        self.prefix = prefix
        self.lease_seconds = lease_seconds
        self.retention_seconds = (
            settings.retention_seconds
            if retention_seconds is None
            else retention_seconds
        )
        self.tombstone_seconds = (
            settings.tombstone_seconds
            if tombstone_seconds is None
            else tombstone_seconds
        )
        if (
            type(self.retention_seconds) is not int
            or type(self.tombstone_seconds) is not int
            or not 1 <= self.retention_seconds <= 2592000
            or not 1 <= self.tombstone_seconds <= 2592000
        ):
            raise ValueError(
                "retention/tombstone seconds must be bounded positive integers"
            )
        # Context is copied into child stage tasks, while unrelated request/worker
        # tasks cannot borrow another task's lease just by sharing this instance.
        self._leases = ContextVar(f"analysis_leases_{id(self)}", default=None)

    def key(self, job_id):
        return f"{self.prefix}job:{job_id}"

    def _key(self, kind, job_id):
        return f"{self.prefix}{kind}:{job_id}"

    @property
    def registry_key(self):
        return f"{self.prefix}registry"

    async def cancellation(self, job_id):
        marker = await self.redis.get(self._key("cancel", job_id))
        return json.loads(marker) if marker else None

    async def expired(self, job_id):
        identity = await self.redis.get(self._key("identity", job_id))
        return bool(identity and json.loads(identity)["expires_at"] <= time.time())

    async def create(self, job_id, record):
        stamp = time.time()
        created = await self.redis.eval(
            "if redis.call('exists',KEYS[2]) == 1 then return -1 end; "
            "if redis.call('exists',KEYS[1]) == 1 then return 0 end; "
            "if redis.call('exists',KEYS[3]) == 1 then return -2 end; "
            "redis.call('set',KEYS[1],ARGV[1],'EX',ARGV[2]); "
            "redis.call('set',KEYS[3],ARGV[3],'EX',ARGV[4]); "
            "redis.call('zadd',KEYS[4],ARGV[5],ARGV[6]); return 1",
            4,
            self.key(job_id),
            self._key("cancel", job_id),
            self._key("identity", job_id),
            self.registry_key,
            json.dumps(record, allow_nan=False),
            self.retention_seconds,
            json.dumps({"expires_at": stamp + self.retention_seconds}),
            self.retention_seconds + self.tombstone_seconds,
            stamp,
            job_id,
        )
        if created == -1:
            raise JobCancelledError("analysis was cancelled or deleted")
        if created == -2:
            raise JobExpiredError("analysis retention expired")
        return bool(created)

    async def get(self, job_id):
        raw = await self.redis.get(self.key(job_id))
        if not raw:
            return None
        record = json.loads(raw)
        audits = await self.redis.mget(
            [self._key(f"usage:{name}", job_id) for name in USAGE_STAGES]
        )
        for name, audit in zip(USAGE_STAGES, audits, strict=True):
            if audit and name in record.get("stages", {}):
                record["stages"][name].update(json.loads(audit))
        count = await self.redis.get(self._key("recoveries", job_id))
        if count is not None:
            record["recoveries"] = int(count)
        if await self.redis.exists(self._key("recovery_exhausted", job_id)):
            record.update(status="failed", error="recovery_exhausted")
        if await self.cancellation(job_id):
            _cancelled_view(record)
        return record

    async def save(self, job_id, record):
        token = self._lease_token(job_id)
        saved = await self.redis.eval(
            "if redis.call('exists',KEYS[3]) == 1 then return -1 end; "
            "if redis.call('get',KEYS[1]) ~= ARGV[1] then return 0 end; "
            "if redis.call('exists',KEYS[2]) == 0 then return -2 end; "
            "redis.call('set',KEYS[2],ARGV[2],'KEEPTTL'); "
            "if ARGV[5] == '1' then redis.call('zadd',KEYS[4],ARGV[3],ARGV[4]) "
            "else redis.call('zrem',KEYS[4],ARGV[4]) end; return 1",
            4,
            f"{self.prefix}lock:{job_id}",
            self.key(job_id),
            self._key("cancel", job_id),
            self.registry_key,
            token,
            json.dumps(record, allow_nan=False),
            time.time(),
            job_id,
            "1" if record.get("status") in {"queued", "running"} else "0",
        )
        if saved == -1:
            raise JobCancelledError("analysis was cancelled or deleted")
        if saved in (0, -2):
            raise LeaseLostError("checkpoint lease lost or job removed")

    async def delete(self, job_id):
        token = self._lease_token(job_id)
        deleted = await self.redis.eval(
            "if redis.call('get',KEYS[1]) == ARGV[1] then "
            "redis.call('del',KEYS[2],KEYS[4],KEYS[5],KEYS[6],KEYS[7],KEYS[8],KEYS[9]); "
            "redis.call('zrem',KEYS[3],ARGV[2]); return 1 else return 0 end",
            9,
            f"{self.prefix}lock:{job_id}",
            self.key(job_id),
            self.registry_key,
            *[self._key(f"usage:{name}", job_id) for name in USAGE_STAGES],
            token,
            job_id,
        )
        if not deleted:
            raise LeaseLostError("checkpoint lease lost")

    async def record_usage(self, job_id, stage, attempt, calls, outcome):
        if stage not in USAGE_STAGES:
            raise ValueError("invalid analysis stage")
        token = self._lease_token(job_id)
        key = self._key(f"usage:{stage}", job_id)
        raw = await self.redis.get(key)
        audit = summarize_usage(
            json.loads(raw) if raw else None, attempt, calls, outcome
        )
        written = await self.redis.eval(
            "if redis.call('get',KEYS[1]) ~= ARGV[1] then return 0 end; "
            "local ttl=redis.call('pttl',KEYS[2]); if ttl<=0 then return -1 end; "
            "local marker=redis.call('get',KEYS[3]); "
            "if marker and cjson.decode(marker).deleted then return -1 end; "
            "redis.call('set',KEYS[4],ARGV[2],'PX',ttl); return 1",
            4,
            self._key("lock", job_id),
            self.key(job_id),
            self._key("cancel", job_id),
            key,
            token,
            json.dumps(audit, allow_nan=False),
        )
        if written == 0:
            raise LeaseLostError("usage audit lease lost")
        return audit if written == 1 else None

    async def request_cancel(self, job_id, *, reason="cancelled", delete=False):
        marker = {
            "job_id": job_id,
            "status": "cancelled",
            "reason": reason,
            "deleted": delete,
        }
        raw = await self.redis.eval(
            "local marker=cjson.decode(ARGV[1]); local old=redis.call('get',KEYS[2]); "
            "if old then local previous=cjson.decode(old); "
            "if not marker.deleted then marker.reason=previous.reason end; "
            "if previous.deleted then marker.deleted=true end end; "
            "local seconds=tonumber(ARGV[2]); local ttl=redis.call('pttl',KEYS[1]); "
            "if not marker.deleted and ttl>0 then seconds=seconds+math.ceil(ttl/1000) end; "
            "local encoded=cjson.encode(marker); redis.call('set',KEYS[2],encoded,'EX',seconds); "
            "if marker.deleted then redis.call('del',KEYS[1],KEYS[5],KEYS[6],KEYS[7],KEYS[8],KEYS[9],KEYS[10]); "
            "redis.call('set',KEYS[4],ARGV[4],'EX',ARGV[2]) end; "
            "redis.call('zrem',KEYS[3],ARGV[3]); return encoded",
            10,
            self.key(job_id),
            self._key("cancel", job_id),
            self.registry_key,
            self._key("identity", job_id),
            *[self._key(f"usage:{name}", job_id) for name in USAGE_STAGES],
            json.dumps(marker),
            self.tombstone_seconds,
            job_id,
            json.dumps({"expires_at": time.time()}),
        )
        return json.loads(raw)

    async def stale_jobs(self, before, limit=100):
        jobs = await self.redis.zrangebyscore(
            self.registry_key, "-inf", before, start=0, num=limit
        )
        return [job.decode() if isinstance(job, bytes) else job for job in jobs]

    async def note_dispatch_present(self, job_id):
        await self.redis.eval(
            "if redis.call('exists',KEYS[2]) == 1 then return 0 end; "
            "local raw=redis.call('get',KEYS[1]); if not raw then return 0 end; "
            "local record=cjson.decode(raw); "
            "if record.status=='queued' or record.status=='running' then "
            "redis.call('zadd',KEYS[3],ARGV[1],ARGV[2]); return 1 end; return 0",
            3,
            self.key(job_id),
            self._key("cancel", job_id),
            self.registry_key,
            time.time(),
            job_id,
        )

    async def claim_recovery(self, job_id, before, max_recoveries=3):
        result = await self.redis.eval(
            "if redis.call('exists',KEYS[2]) == 1 or redis.call('exists',KEYS[3]) == 1 then return 0 end; "
            "local score=redis.call('zscore',KEYS[4],ARGV[1]); "
            "if not score or tonumber(score)>tonumber(ARGV[2]) then return 0 end; "
            "local raw=redis.call('get',KEYS[1]); "
            "if not raw then redis.call('zrem',KEYS[4],ARGV[1]); return 0 end; "
            "local record=cjson.decode(raw); "
            "if record.status~='queued' and record.status~='running' then "
            "redis.call('zrem',KEYS[4],ARGV[1]); return 0 end; "
            "local count=tonumber(redis.call('get',KEYS[5]) or '0'); "
            "local ttl=redis.call('pttl',KEYS[1]); if ttl<=0 then return 0 end; "
            "if count>=tonumber(ARGV[3]) then "
            "redis.call('set',KEYS[6],'1','PX',ttl); "
            "redis.call('zrem',KEYS[4],ARGV[1]); return 0 end; "
            "redis.call('set',KEYS[5],count+1,'PX',ttl); "
            "redis.call('zadd',KEYS[4],ARGV[4],ARGV[1]); return 1",
            6,
            self.key(job_id),
            self._key("lock", job_id),
            self._key("cancel", job_id),
            self.registry_key,
            self._key("recoveries", job_id),
            self._key("recovery_exhausted", job_id),
            job_id,
            before,
            max_recoveries,
            time.time(),
        )
        return bool(result)

    def _lease_token(self, job_id):
        token = (self._leases.get() or {}).get(job_id)
        if token is None:
            raise LeaseLostError("checkpoint mutation requires an active lease")
        return token

    @asynccontextmanager
    async def lock(self, job_id):
        key = f"{self.prefix}lock:{job_id}"
        token = secrets.token_hex(24)
        acquired = await self.redis.set(key, token, nx=True, ex=self.lease_seconds)
        if not acquired:
            raise JobBusyError("analysis is already running")
        context_token = self._leases.set({**(self._leases.get() or {}), job_id: token})
        owner = asyncio.current_task()

        async def renew():
            try:
                while True:
                    await asyncio.sleep(self.lease_seconds / 3)
                    updated = await self.redis.eval(
                        "if redis.call('get',KEYS[1]) == ARGV[1] then "
                        "return redis.call('expire',KEYS[1],ARGV[2]) else return 0 end",
                        1,
                        key,
                        token,
                        self.lease_seconds,
                    )
                    if not updated:
                        owner.cancel()
                        return
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001 - loss of lease must cancel work on any Redis error
                owner.cancel()

        renewal = asyncio.create_task(renew())
        try:
            yield
        finally:
            self._leases.reset(context_token)
            renewal.cancel()
            with suppress(asyncio.CancelledError):
                await renewal
            await self.redis.eval(
                "if redis.call('get',KEYS[1]) == ARGV[1] then "
                "return redis.call('del',KEYS[1]) else return 0 end",
                1,
                key,
                token,
            )
