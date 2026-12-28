"""Checkpointed dependency graph; no audio work or implicit fake providers."""

import asyncio
import hashlib
import json
import re
from datetime import UTC, datetime

from .claims import detect_claims
from .coaches import coach, gather_cancel_on_error
from .factcheck_bridge import check_unfinished, has_evidence_outcome
from .judging import judge_debate
from .learning import synthesize_report
from .lifecycle import execution_identity
from .models import AnalysisRequest, ClaimReport, CoachReport, ConsensusReport
from .store import JobCancelledError, JobExpiredError
from .telemetry import TrackedLLM, capture_usage

STAGES = ("language", "argument", "claims", "fact_check", "judge", "report")
DEPENDENCIES = {
    "language": (),
    "argument": (),
    "claims": (),
    "fact_check": ("claims",),
    "judge": (),
    "report": ("language", "argument", "claims", "fact_check", "judge"),
}


def now():
    return datetime.now(UTC).isoformat()


def speakers_without_items(payload) -> set[str] | None:
    """The speakers whose notes or points were all rejected. None: not known whose.

    An empty section would wrongly read as "nothing found" for them.
    """
    if payload.get("rejected_count", 0) <= 0:
        return set()
    rejections = payload.get("rejections") or []
    if len(rejections) != payload["rejected_count"]:
        return None
    accepted = {("feedback", i["speaker_id"]) for i in payload.get("feedback", [])}
    accepted |= {("point", i["speaker_id"]) for i in payload.get("points", [])}
    return {
        r["expected_speaker_id"]
        for r in rejections
        if (r["component"], r["expected_speaker_id"]) not in accepted
    }


def with_kept_notes(kept, new):
    """The new notes, and the kept ones of a speaker whom only the new try lost."""
    lost = (speakers_without_items(new) or set()) - speakers_without_items(kept)
    if not lost:
        return new
    merged = {
        **new,
        "note_kinds": {**kept.get("note_kinds", {}), **new.get("note_kinds", {})},
    }
    for key, owner in (
        ("feedback", "speaker_id"),
        ("points", "speaker_id"),
        ("rejections", "expected_speaker_id"),
    ):
        merged[key] = [i for i in new.get(key) or [] if i[owner] not in lost]
        merged[key] += [i for i in kept.get(key) or [] if i[owner] in lost]
    rejected = [i["component"] for i in merged["rejections"]]
    merged["rejected_count"] = len(rejected)
    merged["rejected_feedback_count"] = rejected.count("feedback")
    merged["rejected_point_count"] = rejected.count("point")
    return merged


def incomplete(name, output):
    return (
        # A rejected claim is only not checked.
        (name != "claims" and speakers_without_items(output) != set())
        or output.get("truncated_count", 0) > 0
        or output.get("available") is False
    )


def usable_part(name, output):
    """True when an unfinished stage still holds results to keep and pass on."""
    if not output:
        return False
    if name == "fact_check":
        # Claims that failed are passed on as not checked.
        return has_evidence_outcome(output)
    if name in {"language", "argument"}:
        lost = speakers_without_items(output)
        return lost is not None and len(lost) == 1 and not output.get("truncated_count")
    return False


def dependency_ready(name, stage):
    return stage["status"] == "succeeded" or (
        stage["status"] == "partial" and usable_part(name, stage["output"])
    )


def validate_job_id(job_id):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", job_id):
        raise ValueError("job_id must be 1–100 letters, digits, hyphens or underscores")


class AnalysisPipeline:
    def __init__(
        self,
        store,
        llm,
        fact_check,
        *,
        stage_timeout=60,
        demo=False,
        max_parallel_stages=2,
        identity=None,
        cancel_poll_seconds=0.25,
    ):
        if not 0 < stage_timeout <= 300:
            raise ValueError("stage timeout must be in (0, 300]")
        if type(max_parallel_stages) is not int or not 1 <= max_parallel_stages <= 2:
            raise ValueError("max_parallel_stages must be 1 or 2")
        self.store = store
        self.llm = llm if isinstance(llm, TrackedLLM) else TrackedLLM(llm)
        self.fact_check = fact_check
        self.stage_timeout = stage_timeout
        self.demo = demo
        self.max_parallel_stages = max_parallel_stages
        if not 0.001 <= cancel_poll_seconds <= 1:
            raise ValueError("cancellation poll must be between 0.001 and 1 second")
        self.identity = identity
        self.cancel_poll_seconds = cancel_poll_seconds

    async def submit(self, job_id, request):
        validate_job_id(job_id)
        request = AnalysisRequest.model_validate(request)
        payload = request.model_dump(mode="json")
        digest = hashlib.sha256(
            json.dumps(payload, sort_keys=True).encode()
        ).hexdigest()
        record = {
            "job_id": job_id,
            "snapshot_hash": digest,
            "request": payload,
            "status": "queued",
            "demo": self.demo,
            "execution": None,
            "created_at": now(),
            "updated_at": now(),
            "stages": {
                name: {
                    "status": "pending",
                    "attempts": 0,
                    "output": None,
                    "error": None,
                }
                for name in STAGES
            },
        }
        if not await self.store.create(job_id, record):
            record = await self.store.get(job_id)
            if record is None or record["snapshot_hash"] != digest:
                raise ValueError("job_id already belongs to a different snapshot")
        return record

    async def run(
        self,
        job_id,
        retry=False,
        *,
        expected_snapshot_hash=None,
        retry_incomplete=False,
    ):
        try:
            return await self._run(
                job_id,
                retry=retry,
                expected_snapshot_hash=expected_snapshot_hash,
                retry_incomplete=retry_incomplete,
            )
        except (JobCancelledError, JobExpiredError):
            return await self._stopped_result(job_id)

    async def _run(
        self,
        job_id,
        retry=False,
        *,
        expected_snapshot_hash=None,
        retry_incomplete=False,
    ):
        validate_job_id(job_id)
        if await self.store.cancellation(job_id):
            return await self._stopped_result(job_id)
        async with self.store.lock(job_id):
            record = await self.store.get(job_id)
            if record is None:
                if await self.store.expired(job_id):
                    return {"job_id": job_id, "status": "expired"}
                raise KeyError("analysis job not found")
            if (
                expected_snapshot_hash is not None
                and record["snapshot_hash"] != expected_snapshot_hash
            ):
                return {"job_id": job_id, "status": "stale_dispatch"}
            if record["status"] in {"completed", "cancelled", "execution_conflict"}:
                return record
            if record.get("error") == "recovery_exhausted":
                return record
            if record["status"] in {"partial", "failed"} and not retry:
                return record
            request = AnalysisRequest.model_validate(record["request"])
            current_identity = self.identity or execution_identity(self.llm)
            if (
                record.get("execution")
                and record["execution"]["fingerprint"]
                != current_identity["fingerprint"]
            ):
                # The code or the model changed: old parts do not fit the new ones.
                for stage in record["stages"].values():
                    stage.update(status="pending", output=None, error=None)
            record["execution"] = current_identity
            record["demo"] = record["demo"] or self.demo
            record["status"] = "running"
            await self._save(record)
            finished = {name: asyncio.Event() for name in STAGES}
            slots = asyncio.Semaphore(self.max_parallel_stages)
            checkpoint_lock = asyncio.Lock()

            async def checkpoint():
                # Redis writes must not arrive out of order when independent
                # stages finish together. Runtime writes are also lease-fenced.
                async with checkpoint_lock:
                    await self._save(record)

            async def run_stage(name):
                try:
                    for dependency in DEPENDENCIES[name]:
                        await finished[dependency].wait()
                    await execute_ready_stage(name)
                finally:
                    finished[name].set()

            async def execute_ready_stage(name):
                stage = record["stages"][name]
                if stage["status"] == "succeeded":
                    return
                if any(
                    not dependency_ready(dep, record["stages"][dep])
                    for dep in DEPENDENCIES[name]
                ):
                    stage.update(
                        status="blocked", error="dependency_unavailable", output=None
                    )
                    await checkpoint()
                    return
                # Kept in the checkpoint during a retry, so that neither a failed
                # retry nor a crash loses finished verdicts or one speaker's notes.
                kept = stage["output"] if usable_part(name, stage["output"]) else None
                async with slots:
                    await self._raise_if_stopped(job_id)
                    stage.update(
                        status="running",
                        attempts=stage["attempts"] + 1,
                        error=None,
                        output=kept,
                    )
                    await checkpoint()
                    calls = []
                    try:
                        with capture_usage() as calls:
                            stage["usage"] = calls
                            output = await asyncio.wait_for(
                                self._execute(name, request, record), self.stage_timeout
                            )
                        payload = (
                            output.model_dump(mode="json")
                            if hasattr(output, "model_dump")
                            else output
                        )
                        json.dumps(payload, allow_nan=False)
                        if payload.get("demo") is True:
                            record["demo"] = True
                        if kept and incomplete(name, payload):
                            payload = (
                                with_kept_notes(kept, payload)
                                if usable_part(name, payload)
                                else kept  # The new try is worse.
                            )
                        stage.update(
                            status="partial"
                            if incomplete(name, payload)
                            else "succeeded",
                            output=payload,
                        )
                        if kept and any(
                            payload.get(key) != kept.get(key)
                            for key in ("results", "feedback", "points")
                        ):
                            # The report was written from the old results.
                            record["stages"]["report"].update(
                                status="pending", output=None
                            )
                    except asyncio.CancelledError:
                        stage.update(
                            status="cancelled", error="analysis_cancelled", output=None
                        )
                        raise
                    except TimeoutError:
                        stage.update(
                            status="partial" if kept else "failed",
                            error="stage_timeout",
                            output=kept,
                        )
                    except Exception:  # noqa: BLE001 - redact all private provider exceptions
                        stage.update(
                            status="partial" if kept else "failed",
                            error="stage_failed",
                            output=kept,
                        )
                    finally:
                        audit_task = asyncio.create_task(
                            asyncio.wait_for(
                                self.store.record_usage(
                                    job_id,
                                    name,
                                    stage["attempts"],
                                    calls,
                                    stage["status"],
                                ),
                                timeout=5,
                            )
                        )
                        interrupted = False
                        while not audit_task.done():
                            try:
                                await asyncio.shield(audit_task)
                            except asyncio.CancelledError:
                                # Cancellation may be propagated twice by nested
                                # gather cleanup. Finish metadata-only I/O without
                                # losing cancellation or leaving detached tasks.
                                interrupted = True
                        audit = audit_task.result()
                        if audit is not None:
                            stage.update(audit)
                        if interrupted:
                            raise asyncio.CancelledError
                    await checkpoint()

            group = asyncio.create_task(
                gather_cancel_on_error(*(run_stage(name) for name in STAGES))
            )
            monitor = asyncio.create_task(self._monitor_stop(job_id))
            stopped = False
            try:
                done, _ = await asyncio.wait(
                    {group, monitor}, return_when=asyncio.FIRST_COMPLETED
                )
                if monitor in done:
                    await monitor
                await group
            except (JobCancelledError, JobExpiredError):
                stopped = True
            finally:
                for task in (group, monitor):
                    if not task.done():
                        task.cancel()
                await asyncio.gather(group, monitor, return_exceptions=True)
            if stopped:
                return await self._stopped_result(job_id)
            statuses = {stage["status"] for stage in record["stages"].values()}
            record["status"] = (
                "completed"
                if statuses == {"succeeded"}
                else (
                    "partial"
                    if "succeeded" in statuses or "partial" in statuses
                    else "failed"
                )
            )
            if retry_incomplete and record["status"] in {"partial", "failed"}:
                # Publish the retry decision under the current lease; there is
                # no terminal checkpoint for readers to save before requeueing.
                record["status"] = "queued"
            await self._save(record)
            return record

    async def _save(self, record):
        await self._raise_if_stopped(record["job_id"])
        record["updated_at"] = now()
        await self.store.save(record["job_id"], record)

    async def _raise_if_stopped(self, job_id):
        if await self.store.cancellation(job_id):
            raise JobCancelledError("analysis was cancelled or deleted")
        if await self.store.expired(job_id):
            raise JobExpiredError("analysis retention expired")

    async def _monitor_stop(self, job_id):
        while True:
            await self._raise_if_stopped(job_id)
            await asyncio.sleep(self.cancel_poll_seconds)

    async def _stopped_result(self, job_id):
        record = await self.store.get(job_id)
        marker = await self.store.cancellation(job_id)
        return record or {
            "job_id": job_id,
            "status": "cancelled" if marker else "expired",
        }

    async def _execute(self, name, request, record):
        outputs = {key: value["output"] for key, value in record["stages"].items()}
        if name in {"language", "argument"}:
            return await coach(request, self.llm, name)
        if name == "claims":
            return await detect_claims(request, self.llm)
        if name == "fact_check":
            return await check_unfinished(
                ClaimReport.model_validate(outputs["claims"]),
                outputs["fact_check"],
                self.fact_check,
            )
        if name == "judge":
            return await judge_debate(request, self.llm)
        return await synthesize_report(
            request,
            self.llm,
            language=CoachReport.model_validate_json(json.dumps(outputs["language"])),
            argument=CoachReport.model_validate_json(json.dumps(outputs["argument"])),
            claims=ClaimReport.model_validate(outputs["claims"]),
            fact_check=outputs["fact_check"],
            consensus=ConsensusReport.model_validate(outputs["judge"]),
        )
