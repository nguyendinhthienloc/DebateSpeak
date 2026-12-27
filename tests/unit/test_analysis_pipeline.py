"""Scheduler fault injection, immutable snapshots and checkpoint round trips."""

import asyncio
import json
from collections import Counter

import pytest
from arq import Retry
from pydantic import ValidationError

from workers.analysis.models import AnalysisRequest
from workers.analysis.pipeline import STAGES, AnalysisPipeline
from workers.analysis.projection import project_feedback
from workers.analysis.store import MemoryStore
from workers.analysis.worker import analyze_debate


def request_data():
    return {
        "debate_id": "debate-1",
        "participants": ["learner-a", "learner-b"],
        "consent": {"learner-a": True, "learner-b": True},
        "cefr_levels": {"learner-a": "A2", "learner-b": "C1"},
        "segments": [
            {
                "segment_id": "a1",
                "debate_id": "debate-1",
                "speaker_id": "learner-a",
                "text": "He go to school every day.",
                "is_final": True,
            },
            {
                "segment_id": "b1",
                "debate_id": "debate-1",
                "speaker_id": "learner-b",
                "text": "Frequent buses can reduce traffic.",
                "is_final": True,
            },
        ],
    }


def valid_request(**changes):
    data = request_data()
    data.update(changes)
    return AnalysisRequest.model_validate_json(json.dumps(data))


class FaultInjectedPipeline(AnalysisPipeline):
    """Exercise real scheduler/store while injecting stage-only behavior."""

    def __init__(
        self, *, failures=None, outputs=None, delays=None, store=None, **kwargs
    ):
        super().__init__(store or MemoryStore(), object(), None, **kwargs)
        self.calls = Counter()
        self.failures = failures or {}
        self.outputs = outputs or {}
        self.delays = delays or {}

    async def _execute(self, name, request, record):
        self.calls[name] += 1
        if name in self.delays:
            await asyncio.sleep(self.delays[name])
        if self.calls[name] <= self.failures.get(name, 0):
            raise RuntimeError("private-provider-token MUST NOT appear in checkpoints")
        return self.outputs.get(name, {"stage": name})


@pytest.mark.asyncio
async def test_full_pipeline_checkpoints_every_stage_and_explicit_demo_flag():
    pipeline = FaultInjectedPipeline(demo=True)
    submitted = await pipeline.submit("golden-job", valid_request())
    assert submitted["status"] == "queued"
    assert submitted["demo"] is True
    assert all(stage["attempts"] == 0 for stage in submitted["stages"].values())
    completed = await pipeline.run("golden-job")
    assert completed["status"] == "completed"
    assert all(stage["status"] == "succeeded" for stage in completed["stages"].values())
    assert all(stage["attempts"] == 1 for stage in completed["stages"].values())
    persisted = await pipeline.store.get("golden-job")
    assert persisted == completed
    assert completed["request"]["segments"][0]["text"] == "He go to school every day."


@pytest.mark.asyncio
async def test_failed_stage_preserves_independent_success_and_retry_only_failed_work():
    pipeline = FaultInjectedPipeline(failures={"language": 1})
    await pipeline.submit("retry-job", valid_request())
    first = await pipeline.run("retry-job")
    assert first["status"] == "partial"
    assert first["stages"]["language"]["status"] == "failed"
    assert first["stages"]["language"]["error"] == "stage_failed"
    assert first["stages"]["report"]["status"] == "blocked"
    assert pipeline.calls["report"] == 0
    assert first["stages"]["argument"]["status"] == "succeeded"
    unchanged = await pipeline.run("retry-job")
    assert unchanged == first
    assert pipeline.calls["language"] == 1
    second = await pipeline.run("retry-job", retry=True)
    assert second["status"] == "completed"
    assert pipeline.calls == Counter(
        {
            "language": 2,
            "argument": 1,
            "claims": 1,
            "fact_check": 1,
            "judge": 1,
            "report": 1,
        }
    )
    assert second["stages"]["language"]["error"] is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "job_try, status, part",
    [(1, "queued", "PROCESSING"), (3, "partial", "UNAVAILABLE")],
)
async def test_report_is_not_finished_while_an_automatic_retry_is_waiting(
    job_try, status, part
):
    saved_statuses = []

    class ObservedStore(MemoryStore):
        async def save(self, job_id, record):
            saved_statuses.append(record["status"])
            await super().save(job_id, record)

    pipeline = FaultInjectedPipeline(failures={"judge": 1}, store=ObservedStore())
    await pipeline.submit("waiting-job", valid_request())
    try:
        await analyze_debate({"pipeline": pipeline, "job_try": job_try}, "waiting-job")
        retried = False
    except Retry:
        retried = True
    record = await pipeline.store.get("waiting-job")
    assert retried == (job_try == 1)
    assert record["status"] == status
    if retried:
        assert not {"partial", "failed"}.intersection(saved_statuses)
    else:
        assert saved_statuses[-1] == "partial"
    for name in ("language", "argument"):  # Fake outputs are not real coach reports.
        record["stages"][name]["status"] = "failed"
    record["stages"]["fact_check"]["status"] = "failed"
    record["stages"]["judge"]["status"] = "failed"
    assert project_feedback(record, "learner-a")["summary"] == {"status": part}


@pytest.mark.asyncio
async def test_provider_exception_text_is_not_exposed_or_saved():
    pipeline = FaultInjectedPipeline(failures={"judge": 1})
    await pipeline.submit("redacted-job", valid_request())
    result = await pipeline.run("redacted-job")
    assert result["stages"]["judge"]["error"] == "stage_failed"
    assert "private-provider-token" not in json.dumps(result)
    assert "private-provider-token" not in json.dumps(
        await pipeline.store.get("redacted-job")
    )


@pytest.mark.asyncio
async def test_stage_timeout_is_explicit_and_does_not_block_independent_stages():
    pipeline = FaultInjectedPipeline(stage_timeout=0.005, delays={"claims": 0.1})
    await pipeline.submit("timeout-job", valid_request())
    result = await pipeline.run("timeout-job")
    assert result["stages"]["claims"]["error"] == "stage_timeout"
    assert result["stages"]["fact_check"]["status"] == "blocked"
    assert result["stages"]["judge"]["status"] == "succeeded"
    assert result["stages"]["report"]["status"] == "blocked"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "partial_output", [{"rejected_count": 1}, {"available": False}]
)
async def test_partial_output_cannot_be_promoted_to_successful_final_report(
    partial_output,
):
    pipeline = FaultInjectedPipeline(outputs={"language": partial_output})
    await pipeline.submit("partial-job", valid_request())
    result = await pipeline.run("partial-job")
    assert result["status"] == "partial"
    assert result["stages"]["language"]["status"] == "partial"
    assert result["stages"]["report"]["status"] == "blocked"
    assert pipeline.calls["report"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "rejected_speaker, expected",
    [("learner-a", "succeeded"), ("learner-b", "partial")],
)
async def test_rejected_notes_only_hide_a_speaker_with_no_accepted_note(
    rejected_speaker, expected
):
    output = coach_output(accepted=["learner-a"], rejected=[rejected_speaker])
    pipeline = FaultInjectedPipeline(outputs={"language": output})
    await pipeline.submit("rejected-job", valid_request())
    result = await pipeline.run("rejected-job")
    assert result["stages"]["language"]["status"] == expected
    assert pipeline.calls["report"] == 1


def coach_output(accepted=(), rejected=(), **changes):
    return {
        "feedback": [{"speaker_id": speaker} for speaker in accepted],
        "rejected_count": len(rejected),
        "rejections": [
            {"component": "feedback", "expected_speaker_id": speaker}
            for speaker in rejected
        ],
        **changes,
    }


ONE_LOST = coach_output(accepted=["learner-a"], rejected=["learner-b"])
BOTH_LOST = coach_output(rejected=["learner-a", "learner-b"])


@pytest.mark.asyncio
@pytest.mark.parametrize("output", [BOTH_LOST, {**ONE_LOST, "truncated_count": 1}])
async def test_a_coach_with_nobody_left_or_a_cut_transcript_still_blocks(output):
    pipeline = FaultInjectedPipeline(outputs={"argument": output})
    await pipeline.submit("blocked-job", valid_request())
    result = await pipeline.run("blocked-job")
    assert result["stages"]["argument"]["status"] == "partial"
    assert result["stages"]["report"]["status"] == "blocked"


@pytest.mark.asyncio
async def test_a_retry_that_finds_the_lost_notes_writes_the_report_again():
    pipeline = FaultInjectedPipeline(outputs={"language": ONE_LOST})
    await pipeline.submit("found-job", valid_request())
    await pipeline.run("found-job")
    both = coach_output(accepted=["learner-a", "learner-b"])
    pipeline.outputs["language"] = both
    result = await pipeline.run("found-job", retry=True)
    assert result["status"] == "completed"
    assert result["stages"]["language"]["output"] == both
    assert pipeline.calls["report"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("retry", ["both lost", "error"])
async def test_a_worse_retry_keeps_the_part_that_was_good(retry):
    pipeline = FaultInjectedPipeline(outputs={"language": ONE_LOST})
    await pipeline.submit("worse-job", valid_request())
    first = await pipeline.run("worse-job")
    pipeline.outputs["language"] = BOTH_LOST
    if retry == "error":
        pipeline.failures["language"] = 99
    result = await pipeline.run("worse-job", retry=True)
    assert result["stages"]["language"]["status"] == "partial"
    assert result["stages"]["language"]["output"] == ONE_LOST
    assert result["stages"]["report"]["output"] == first["stages"]["report"]["output"]
    assert pipeline.calls["report"] == 1


@pytest.mark.asyncio
async def test_a_retry_that_loses_the_other_speaker_keeps_both():
    pipeline = FaultInjectedPipeline(outputs={"language": ONE_LOST})
    await pipeline.submit("swapped-job", valid_request())
    await pipeline.run("swapped-job")
    pipeline.outputs["language"] = coach_output(
        accepted=["learner-b"], rejected=["learner-a"]
    )
    result = await pipeline.run("swapped-job", retry=True)
    output = result["stages"]["language"]["output"]
    assert sorted(i["speaker_id"] for i in output["feedback"]) == [
        "learner-a",
        "learner-b",
    ]
    assert output["rejected_count"] == 0
    assert result["status"] == "completed"
    assert pipeline.calls["report"] == 2


@pytest.mark.asyncio
async def test_a_rejected_claim_blocks_neither_the_check_nor_the_report():
    pipeline = FaultInjectedPipeline(
        outputs={"claims": {"claims": [], "rejected_count": 1}}
    )
    await pipeline.submit("claims-job", valid_request())
    result = await pipeline.run("claims-job")
    assert result["status"] == "completed"


@pytest.mark.asyncio
async def test_unavailable_fact_check_blocks_report_instead_of_inventing_evidence():
    pipeline = FaultInjectedPipeline(
        outputs={"fact_check": {"available": False, "results": []}}
    )
    await pipeline.submit("evidence-job", valid_request())
    result = await pipeline.run("evidence-job")
    assert result["stages"]["fact_check"]["status"] == "partial"
    assert result["stages"]["report"]["output"] is None


@pytest.mark.asyncio
async def test_same_job_snapshot_is_idempotent_but_changed_transcript_is_rejected():
    pipeline = FaultInjectedPipeline()
    first = await pipeline.submit("immutable-job", valid_request())
    again = await pipeline.submit("immutable-job", valid_request())
    assert first == again
    changed = request_data()
    changed["segments"][0]["text"] = "A different statement."
    with pytest.raises(ValueError, match="different snapshot"):
        await pipeline.submit(
            "immutable-job", AnalysisRequest.model_validate_json(json.dumps(changed))
        )
    assert await pipeline.store.get("immutable-job") == first


@pytest.mark.asyncio
async def test_concurrent_workers_do_not_execute_same_stage_twice():
    store = MemoryStore()
    pipeline = FaultInjectedPipeline(store=store, delays={"language": 0.005})
    await pipeline.submit("concurrent-job", valid_request())
    results = await asyncio.gather(
        pipeline.run("concurrent-job"), pipeline.run("concurrent-job")
    )
    assert all(result["status"] == "completed" for result in results)
    assert pipeline.calls == Counter({name: 1 for name in STAGES})


@pytest.mark.asyncio
async def test_interrupted_running_stage_is_recovered_without_repeating_completed_stages():
    pipeline = FaultInjectedPipeline()
    record = await pipeline.submit("interrupted-job", valid_request())
    record["status"] = "running"
    record["stages"]["language"].update(
        status="succeeded", attempts=1, output={"stage": "language"}
    )
    record["stages"]["argument"].update(status="running", attempts=1)
    await pipeline.store.save("interrupted-job", record)
    result = await pipeline.run("interrupted-job", retry=True)
    assert result["status"] == "completed"
    assert pipeline.calls["language"] == 0
    assert result["stages"]["argument"]["attempts"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("bad_number", [float("nan"), float("inf"), -float("inf")])
async def test_non_finite_stage_output_cannot_enter_persisted_report(bad_number):
    pipeline = FaultInjectedPipeline(outputs={"judge": {"score": bad_number}})
    await pipeline.submit("finite-job", valid_request())
    result = await pipeline.run("finite-job")
    assert result["stages"]["judge"]["status"] == "failed"
    assert result["stages"]["judge"]["output"] is None
    json.dumps(result, allow_nan=False)


@pytest.mark.asyncio
async def test_missing_job_and_invalid_job_identifier_fail_without_provider_work():
    pipeline = FaultInjectedPipeline()
    with pytest.raises(KeyError):
        await pipeline.run("unknown")
    for invalid in ["", "../../other", "job with spaces", "a" * 101]:
        with pytest.raises(ValueError):
            await pipeline.submit(invalid, valid_request())
    assert not pipeline.calls


@pytest.mark.asyncio
async def test_memory_store_readers_cannot_mutate_persisted_snapshot():
    pipeline = FaultInjectedPipeline()
    record = await pipeline.submit("copy-job", valid_request())
    record["request"]["segments"][0]["text"] = "mutated outside store"
    saved = await pipeline.store.get("copy-job")
    assert saved["request"]["segments"][0]["text"] == "He go to school every day."


@pytest.mark.parametrize(
    "consent",
    [
        {"learner-a": True},
        {"learner-a": True, "learner-b": False},
        {"learner-a": True, "learner-b": "true"},
    ],
)
def test_dual_consent_is_explicit_strict_and_complete(consent):
    with pytest.raises(ValidationError):
        valid_request(consent=consent)


@pytest.mark.parametrize(
    "bad_segments",
    [
        [],
        [
            {
                "segment_id": "blank",
                "debate_id": "debate-1",
                "speaker_id": "learner-a",
                "text": "   ",
                "is_final": True,
            }
        ],
    ],
)
def test_empty_or_whitespace_transcript_cannot_generate_feedback(bad_segments):
    with pytest.raises(ValidationError):
        valid_request(segments=bad_segments)


@pytest.mark.asyncio
async def test_ready_stages_overlap_with_bounded_concurrency_and_dependencies():
    rendezvous = asyncio.Event()
    arrived = set()

    class ObservedPipeline(FaultInjectedPipeline):
        active = 0
        peak = 0

        async def _execute(self, name, request, record):
            self.active += 1
            self.peak = max(self.peak, self.active)
            try:
                if name in {"language", "argument"}:
                    arrived.add(name)
                    if len(arrived) == 2:
                        rendezvous.set()
                    # A sequential implementation deadlocks this barrier.
                    await asyncio.wait_for(rendezvous.wait(), timeout=1)
                if name == "fact_check":
                    assert record["stages"]["claims"]["status"] == "succeeded"
                if name == "report":
                    assert all(
                        record["stages"][stage]["status"] == "succeeded"
                        for stage in STAGES[:-1]
                    )
                await asyncio.sleep(0)
                return await super()._execute(name, request, record)
            finally:
                self.active -= 1

    pipeline = ObservedPipeline()
    await pipeline.submit("parallel", valid_request())
    result = await pipeline.run("parallel")
    assert result["status"] == "completed"
    assert pipeline.peak == 2


@pytest.mark.asyncio
async def test_parent_cancellation_stops_and_awaits_every_active_stage():
    started = set()
    stopped = set()
    both_started = asyncio.Event()

    class WaitingPipeline(FaultInjectedPipeline):
        async def _execute(self, name, request, record):
            started.add(name)
            if len(started) == 2:
                both_started.set()
            try:
                await asyncio.Event().wait()
            finally:
                stopped.add(name)

    pipeline = WaitingPipeline()
    await pipeline.submit("cancel", valid_request())
    task = asyncio.create_task(pipeline.run("cancel"))
    await asyncio.wait_for(both_started.wait(), timeout=1)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert stopped == started
    assert len(stopped) == 2


@pytest.mark.parametrize("limit", [0, 3, True, 1.5])
def test_parallel_stage_limit_must_be_small_explicit_integer(limit):
    with pytest.raises(ValueError, match="max_parallel_stages"):
        FaultInjectedPipeline(max_parallel_stages=limit)
