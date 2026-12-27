"""HTTP -> durable snapshot -> real engine -> report, using a scripted LLM.

This proves wiring/schema/safety, not real-provider judgement quality.
"""

import asyncio
import json
from collections import Counter

import httpx
import pytest
from app.adapters.llm import LLMResult
from arq import Retry

from tests.fixtures.analysis_prompts import prompt_lines
from workers.analysis.factcheck_bridge import build_fact_checker
from workers.analysis.models import AnalysisRequest, ClaimReport, CoachReport
from workers.analysis.pipeline import AnalysisPipeline
from workers.analysis.prompts import BOUNDARY_END, BOUNDARY_START
from workers.analysis.service import create_app
from workers.analysis.store import MemoryStore
from workers.analysis.worker import analyze_debate


def snapshot():
    return {
        "debate_id": "d1",
        "participants": ["a", "b"],
        "consent": {"a": True, "b": True},
        "cefr_levels": {"a": "A2", "b": "C1"},
        "segments": [
            {
                "segment_id": "s-a",
                "debate_id": "d1",
                "speaker_id": "a",
                "text": "He go to school by bus.",
                "is_final": True,
            },
            {
                "segment_id": "s-b",
                "debate_id": "d1",
                "speaker_id": "b",
                "text": "Buses can replace cars when service is frequent.",
                "is_final": True,
            },
        ],
    }


class ScriptedLLM:
    """Explicit test double; no network request or semantic AI evaluation."""

    def __init__(self):
        self.calls = Counter()

    async def complete_json(self, *, system, user, schema, **kwargs):
        self.calls[schema.__name__] += 1
        data = json.loads(
            user.split(BOUNDARY_START + "\n")[1].split("\n" + BOUNDARY_END)[0]
        )

        def citations(speaker):
            segment = next(s for s in prompt_lines(data) if s["speaker_id"] == speaker)
            return [{"segment_id": segment["segment_id"], "quote": segment["text"]}]

        if schema.__name__ in {"LanguageCoachDraft", "ArgumentCoachDraft"}:
            speaker = data["speaker_id"]
            parsed = {
                "items": [
                    {
                        "speaker_id": speaker,
                        "explanation": "Explain the quoted sentence's structure explicitly.",
                        "remediation": "Rewrite this sentence with a clear subject and matching verb.",
                        "citations": citations(speaker),
                    }
                ]
            }
        elif schema.__name__ == "ClaimDraft":
            parsed = {"claims": []}
        elif schema.__name__ == "JudgeDraft":
            parsed = {
                "scores": [
                    {
                        "speaker_id": s,
                        "language": 60,
                        "argument": 65,
                        "evidence": 50,
                        "rationale": "The cited turn states a position; its support can be made explicit.",
                        "remediation": "Add an explicit reason to the cited position.",
                        "citations": citations(s),
                    }
                    for s in data["participants"]
                ]
            }
        else:
            parsed = {
                "speakers": [
                    {
                        "speaker_id": s,
                        "summary": "Review the cited position and its supporting reasoning.",
                        "citations": citations(s),
                        "key_issues": [],
                        "recommendations": [
                            {"text": text, "citations": citations(s)}
                            for text in (
                                "Rewrite your cited sentence with a matching subject and verb.",
                                "Extend your cited position with one explicit because-clause.",
                                "Write a counterexample to your cited claim and explain its limits.",
                            )
                        ],
                    }
                    for s in data["participants"]
                ]
            }
        return LLMResult(
            parsed=parsed,
            prompt_tokens=1,
            completion_tokens=1,
            model="scripted-test-only",
            latency_ms=0,
        )


@pytest.mark.asyncio
async def test_http_submission_worker_engine_report_roundtrip_and_delete():
    store, llm = MemoryStore(), ScriptedLLM()
    queue = []

    async def enqueue(*args, **kwargs):
        queue.append((args, kwargs))

    app = create_app(store, enqueue, token="unit-test-service-token")
    headers = {"Authorization": "Bearer unit-test-service-token"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.put(
            "/internal/analysis/job1", json=snapshot(), headers=headers
        )
        assert response.status_code == 202
        assert queue[0][0] == (
            "analyze_debate",
            "job1",
            (await store.get("job1"))["snapshot_hash"],
        )
        assert (await store.get("job1"))["status"] == "queued"
        pipeline = AnalysisPipeline(store, llm, build_fact_checker(llm), demo=True)
        outcome = await analyze_debate({"pipeline": pipeline, "job_try": 1}, "job1")
        assert outcome == {"job_id": "job1", "status": "completed"}
        result = (await client.get("/internal/analysis/job1", headers=headers)).json()
        # Service submission default is non-demo, so the actual adapter provenance
        # must be copied by the worker when it takes ownership.
        assert result["demo"] is True
        assert result["stages"]["report"]["status"] == "succeeded"
        for speaker in result["stages"]["report"]["output"]["speakers"]:
            assert len(speaker["recommendations"]) >= 3
            segment = next(
                s
                for s in snapshot()["segments"]
                if s["speaker_id"] == speaker["speaker_id"]
            )
            assert speaker["citations"][0]["quote"] == segment["text"]
        assert llm.calls == Counter(
            LanguageCoachDraft=2,
            ArgumentCoachDraft=2,
            ClaimDraft=1,
            JudgeDraft=3,
            LearningReport=1,
        )
        await client.post("/internal/analysis/job1/retry", headers=headers)
        assert len(queue) == 1  # completed jobs never dispatch again
        assert (
            await client.delete("/internal/analysis/job1", headers=headers)
        ).status_code == 204
        assert (
            await client.get("/internal/analysis/job1", headers=headers)
        ).status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "authorization", [None, "unit-test-service-token", "Bearer wrong"]
)
async def test_unauthorized_cannot_submit_read_retry_or_delete(authorization):
    app = create_app(MemoryStore(), None, token="unit-test-service-token")
    headers = {"Authorization": authorization} if authorization else {}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        for method, path, kwargs in [
            ("PUT", "/internal/analysis/private", {"json": snapshot()}),
            ("GET", "/internal/analysis/private", {}),
            ("POST", "/internal/analysis/private/retry", {}),
            ("DELETE", "/internal/analysis/private", {}),
        ]:
            assert (
                await client.request(method, path, headers=headers, **kwargs)
            ).status_code == 401


@pytest.mark.asyncio
async def test_unconfigured_service_fails_closed(monkeypatch):
    monkeypatch.delenv("ANALYSIS_SERVICE_TOKEN", raising=False)
    app = create_app(MemoryStore(), None)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        assert (await client.get("/internal/analysis/private")).status_code == 503


@pytest.mark.asyncio
async def test_queue_failure_is_recoverable_by_idempotent_resubmission():
    store, calls = MemoryStore(), []

    async def enqueue(*args, **kwargs):
        calls.append(args)
        if len(calls) == 1:
            raise RuntimeError("redis://private-credential")

    app = create_app(store, enqueue, token="test")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        headers = {"Authorization": "Bearer test"}
        failed = await client.put(
            "/internal/analysis/recovery", json=snapshot(), headers=headers
        )
        assert failed.status_code == 503
        assert "private-credential" not in failed.text
        assert (await store.get("recovery"))["status"] == "queued"
        assert (
            await client.put(
                "/internal/analysis/recovery", json=snapshot(), headers=headers
            )
        ).status_code == 202
        changed = snapshot()
        changed["segments"][0]["text"] = "Different immutable content."
        assert (
            await client.put(
                "/internal/analysis/recovery", json=changed, headers=headers
            )
        ).status_code == 409


@pytest.mark.asyncio
async def test_revoked_consent_rejected_before_queue_or_provider():
    store, queued = MemoryStore(), []

    async def enqueue(*args, **kwargs):
        queued.append(args)

    app = create_app(store, enqueue, token="test")
    data = snapshot()
    data["consent"]["b"] = False
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        result = await client.put(
            "/internal/analysis/consent",
            json=data,
            headers={"Authorization": "Bearer test"},
        )
        assert result.status_code == 422
        assert queued == []
        assert await store.get("consent") is None


@pytest.mark.asyncio
async def test_checkpoint_feedback_roundtrip_real_engine_and_missing_search(
    monkeypatch,
):
    monkeypatch.delenv("SEARCH_API_KEY", raising=False)
    llm = ScriptedLLM()
    request = AnalysisRequest.model_validate(snapshot())
    pipeline = AnalysisPipeline(MemoryStore(), llm, build_fact_checker(llm), demo=True)
    await pipeline.submit("roundtrip", request)
    result = await pipeline.run("roundtrip")
    assert result["status"] == "completed"
    restored = CoachReport.model_validate_json(
        json.dumps(result["stages"]["language"]["output"])
    )
    assert len(restored.feedback) == 2
    from workers.analysis.models import DetectedClaim

    claims = ClaimReport(
        claims=[
            DetectedClaim(
                claim_id="c1",
                speaker_id="a",
                segment_id="s-a",
                quote="He go to school by bus.",
                normalized_text="He goes to school by bus.",
                claim_type="factual",
                checkworthiness=0.5,
            )
        ],
        rejected_count=0,
    )
    unavailable = await build_fact_checker(llm)(claims)
    assert unavailable["available"] is False
    assert unavailable["results"] == []


@pytest.mark.asyncio
async def test_opinion_only_claims_need_no_search_configuration(monkeypatch):
    from workers.analysis.models import DetectedClaim

    monkeypatch.delenv("SEARCH_PROVIDER", raising=False)
    monkeypatch.delenv("SEARCH_API_KEY", raising=False)
    llm = ScriptedLLM()
    claims = ClaimReport(
        claims=[
            DetectedClaim(
                claim_id="opinion",
                speaker_id="a",
                segment_id="s-a",
                quote="He go to school by bus.",
                normalized_text="Bus travel is preferable.",
                claim_type="opinion",
                checkworthiness=0.1,
            )
        ],
        rejected_count=0,
    )
    result = await build_fact_checker(llm)(claims)
    assert result["available"] is True
    assert result["results"][0]["verdict"] == "Not Verifiable"
    assert result["results"][0]["sources"] == []
    assert not llm.calls


@pytest.mark.asyncio
async def test_detector_bridge_evidence_skeptic_report_full_integration(monkeypatch):
    from workers.analysis import factcheck_bridge
    from workers.analysis.fact_check.search import FakeSearchAdapter, RawResult

    source = "https://example.org/synthetic-test-evidence"
    search = FakeSearchAdapter(
        [
            RawResult(
                url=source,
                title="Synthetic fixture",
                snippet="The learner travels to school by bus.",
            )
        ]
    )
    monkeypatch.setenv("SEARCH_PROVIDER", "tavily")
    monkeypatch.setenv("SEARCH_API_KEY", "test-only-placeholder")
    monkeypatch.setattr(factcheck_bridge, "TavilySearchAdapter", lambda key: search)

    class ClaimAndEvidenceLLM(ScriptedLLM):
        async def complete_json(self, *, schema, **kwargs):
            if schema.__name__ == "ClaimDraft":
                self.calls[schema.__name__] += 1
                parsed = {
                    "claims": [
                        {
                            "speaker_id": "a",
                            "segment_id": "s-a",
                            "quote": "He go to school by bus.",
                            "normalized_text": "The learner goes to school by bus.",
                            "claim_type": "factual",
                            "checkworthiness": 0.8,
                        }
                    ]
                }
            elif schema.__name__ == "Assessment":
                self.calls[schema.__name__] += 1
                parsed = {
                    "verdict": "Supported",
                    "rationale": "Synthetic fixture supports the claim.",
                    "cited_urls": [source],
                }
            else:
                return await super().complete_json(schema=schema, **kwargs)
            return LLMResult(
                parsed=parsed,
                prompt_tokens=1,
                completion_tokens=1,
                model="scripted-test-only",
                latency_ms=0,
            )

    llm = ClaimAndEvidenceLLM()
    pipeline = AnalysisPipeline(MemoryStore(), llm, build_fact_checker(llm), demo=True)
    await pipeline.submit("full-claim", AnalysisRequest.model_validate(snapshot()))
    record = await pipeline.run("full-claim")
    assert record["status"] == "completed"
    claim = record["stages"]["claims"]["output"]["claims"][0]
    result = record["stages"]["fact_check"]["output"]["results"][0]
    assert result["claim_id"] == claim["claim_id"]
    assert result["speaker_id"] == claim["speaker_id"]
    assert result["quote"] == claim["quote"]
    assert result["segment_id"] == claim["segment_id"]
    assert result["normalized_text"] == claim["normalized_text"]
    assert result["verdict"] == "Supported"
    assert result["sources"][0]["url"] == source
    assert llm.calls["Assessment"] == 2  # evaluator and skeptic both ran
    assert search.queries == [claim["normalized_text"]]
    assert record["stages"]["report"]["status"] == "succeeded"


GOOD_CLAIM = "The learner goes to school by bus."
FAILING_CLAIM = "The learner goes to school."
EVIDENCE_URL = "https://example.org/synthetic-test-evidence"


async def two_claim_job(monkeypatch, *failing):
    """Real detector, bridge, stage and pipeline; only the providers are scripted."""
    from workers.analysis import factcheck_bridge
    from workers.analysis.fact_check.search import FakeSearchAdapter, RawResult

    class FlakySearch(FakeSearchAdapter):
        def __init__(self):
            super().__init__(
                [RawResult(url=EVIDENCE_URL, title="Fixture", snippet=GOOD_CLAIM)]
            )
            self.failing = set(failing)
            self.asked = []

        async def search(self, query, *args, **kwargs):
            self.asked.append(query)
            if query in self.failing:
                raise TimeoutError("simulated")
            return await super().search(query, *args, **kwargs)

    class TwoClaimLLM(ScriptedLLM):
        async def complete_json(self, *, schema, **kwargs):
            if schema.__name__ == "ClaimDraft":
                parsed = {
                    "claims": [
                        {
                            "speaker_id": "a",
                            "segment_id": "s-a",
                            "quote": quote,
                            "normalized_text": text,
                            "claim_type": "factual",
                            "checkworthiness": score,
                        }
                        for quote, text, score in (
                            ("He go to school by bus.", GOOD_CLAIM, 0.9),
                            ("He go to school", FAILING_CLAIM, 0.8),
                        )
                    ]
                }
            elif schema.__name__ == "Assessment":
                parsed = {
                    "verdict": "Supported",
                    "rationale": "The fixture supports it.",
                    "cited_urls": [EVIDENCE_URL],
                }
            else:
                return await super().complete_json(schema=schema, **kwargs)
            self.calls[schema.__name__] += 1
            return LLMResult(
                parsed=parsed,
                prompt_tokens=1,
                completion_tokens=1,
                model="scripted-test-only",
                latency_ms=0,
            )

    search, llm = FlakySearch(), TwoClaimLLM()
    monkeypatch.setenv("SEARCH_PROVIDER", "tavily")
    monkeypatch.setenv("SEARCH_API_KEY", "test-only-placeholder")
    monkeypatch.setattr(factcheck_bridge, "TavilySearchAdapter", lambda key: search)
    pipeline = AnalysisPipeline(MemoryStore(), llm, build_fact_checker(llm))
    await pipeline.submit("two-claims", AnalysisRequest.model_validate(snapshot()))
    return pipeline, search, llm, await pipeline.run("two-claims")


@pytest.mark.asyncio
async def test_one_failed_search_keeps_the_other_verdict_and_the_report(monkeypatch):
    from workers.analysis.projection import project_feedback

    _, _, _, record = await two_claim_job(monkeypatch, FAILING_CLAIM)
    assert record["status"] == "partial"
    assert record["stages"]["fact_check"]["status"] == "partial"
    assert record["stages"]["report"]["status"] == "succeeded"
    feedback = project_feedback(record, "a")
    assert feedback["can_retry"] is True
    good, failed = feedback["evidence"]["claims"]
    assert good["verdict"] == "SUPPORTED"
    assert "checked" not in good
    assert failed["checked"] is False
    assert failed["verdict"] == "NOT_VERIFIABLE"
    assert failed["sources"] == []


@pytest.mark.asyncio
async def test_a_job_that_arrives_after_its_deletion_is_refused():
    """The API sends jobs and deletions on different threads."""
    store, queue = MemoryStore(), []

    async def enqueue(*args, **kwargs):
        queue.append(args)

    app = create_app(store, enqueue, token="unit-test-service-token")
    headers = {"Authorization": "Bearer unit-test-service-token"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        path = "/internal/analysis/late-job"
        assert (await client.delete(path, headers=headers)).status_code == 204
        late = await client.put(path, json=snapshot(), headers=headers)
        assert late.status_code == 409
        assert await store.get("late-job") is None
        assert queue == []


@pytest.mark.asyncio
async def test_an_opinion_says_no_search_was_made(monkeypatch):
    from workers.analysis.projection import project_feedback

    _, _, _, record = await two_claim_job(monkeypatch, None)
    results = record["stages"]["fact_check"]["output"]["results"]
    for reason, why in (
        ("opinion", "OPINION"),
        ("prediction", "PREDICTION"),
        ("no sources", "NO_RESULTS"),
        ("evaluator unavailable", None),
        (None, None),
    ):
        results[0]["reason"] = reason
        assert project_feedback(record, "a")["evidence"]["claims"][0]["why"] == why


@pytest.mark.asyncio
@pytest.mark.parametrize("state", ["queued", "running"])
async def test_a_failed_check_is_not_final_while_another_try_is_coming(
    monkeypatch, state
):
    from workers.analysis.projection import project_feedback

    _, _, _, record = await two_claim_job(monkeypatch, FAILING_CLAIM)
    record["status"] = state
    assert project_feedback(record, "a")["evidence"] == {"status": "PROCESSING"}


@pytest.mark.asyncio
async def test_every_search_failing_still_blocks_evidence_and_report(monkeypatch):
    from workers.analysis.projection import project_feedback

    _, _, _, record = await two_claim_job(monkeypatch, GOOD_CLAIM, FAILING_CLAIM)
    assert record["stages"]["report"]["status"] == "blocked"
    assert project_feedback(record, "a")["evidence"] == {"status": "UNAVAILABLE"}


@pytest.mark.asyncio
async def test_retry_checks_only_the_failed_claim_and_rewrites_the_report(monkeypatch):
    pipeline, search, llm, _ = await two_claim_job(monkeypatch, FAILING_CLAIM)
    search.failing, search.asked = set(), []
    record = await pipeline.run("two-claims", retry=True)
    assert search.asked == [FAILING_CLAIM]
    assert record["status"] == "completed"
    results = record["stages"]["fact_check"]["output"]["results"]
    assert [r["normalized_text"] for r in results] == [GOOD_CLAIM, FAILING_CLAIM]
    assert [r["verdict"] for r in results] == ["Supported", "Supported"]
    assert llm.calls["LearningReport"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("crash", [False, True])
async def test_failed_retry_keeps_finished_verdicts_and_the_report(monkeypatch, crash):
    pipeline, search, llm, first = await two_claim_job(monkeypatch, FAILING_CLAIM)
    before = first["stages"]["fact_check"]["output"]["results"]
    if crash:

        async def broken(claims):
            raise RuntimeError("simulated")

        pipeline.fact_check = broken
    search.failing = {GOOD_CLAIM, FAILING_CLAIM}
    record = await pipeline.run("two-claims", retry=True)
    assert record["stages"]["fact_check"]["status"] == "partial"
    assert record["stages"]["fact_check"]["output"]["results"] == before
    assert record["stages"]["report"]["status"] == "succeeded"
    assert llm.calls["LearningReport"] == 1  # nothing new, so no paid rewrite


@pytest.mark.asyncio
@pytest.mark.parametrize("recovers", [False, True])
async def test_partial_evidence_retry_stays_processing_until_final_attempt(
    monkeypatch, recovers
):
    pipeline, search, llm, first = await two_claim_job(monkeypatch, FAILING_CLAIM)
    kept = first["stages"]["fact_check"]["output"]["results"]
    with pytest.raises(Retry):
        await analyze_debate({"pipeline": pipeline, "job_try": 1}, "two-claims")
    queued = await pipeline.store.get("two-claims")
    assert queued["status"] == "queued"
    assert queued["stages"]["fact_check"]["output"]["results"] == kept

    app = create_app(pipeline.store, token="unit-test-service-token")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": "Bearer unit-test-service-token"},
    ) as client:

        async def check_pending():
            for viewer in ("a", "b"):
                response = await client.get(
                    f"/internal/analysis/two-claims/feedback?viewer_id={viewer}"
                )
                assert response.status_code == 200
                body = response.json()
                assert body["summary"] == {"status": "PROCESSING"}
                assert body["practice"] == {"status": "PROCESSING"}
                # Keep the good verdict in the checkpoint while the other claim retries.
                assert body["evidence"] == {"status": "PROCESSING"}
                assert body["can_retry"] is False
                # The backend's saveIfFinished must reject these projections.
                assert any(
                    body[part]["status"] == "PROCESSING"
                    for part in (
                        "summary",
                        "language",
                        "argument",
                        "evidence",
                        "practice",
                    )
                )

        await check_pending()
        if recovers:
            search.failing = set()
        entered, release = asyncio.Event(), asyncio.Event()
        original = pipeline.fact_check

        async def paused_check(claims):
            entered.set()
            await release.wait()
            return await original(claims)

        pipeline.fact_check = paused_check
        search.asked = []
        task = asyncio.create_task(
            analyze_debate({"pipeline": pipeline, "job_try": 3}, "two-claims")
        )
        try:
            await asyncio.wait_for(entered.wait(), timeout=5)
            running = await pipeline.store.get("two-claims")
            assert running["status"] == "running"
            assert running["stages"]["fact_check"]["output"]["results"] == kept
            await check_pending()
        finally:
            release.set()
            final = await asyncio.wait_for(task, timeout=5)

        assert final["status"] == ("completed" if recovers else "partial")
        assert search.asked == [FAILING_CLAIM]
        assert llm.calls["LearningReport"] == (2 if recovers else 1)
        for viewer in ("a", "b"):
            body = (
                await client.get(
                    f"/internal/analysis/two-claims/feedback?viewer_id={viewer}"
                )
            ).json()
            assert body["can_retry"] is (not recovers)
            assert all(
                body[part]["status"] != "PROCESSING"
                for part in ("summary", "language", "argument", "evidence", "practice")
            )
            assert body["evidence"]["status"] == "READY"
            if viewer == "a":
                claims = body["evidence"]["claims"]
                assert claims[0]["verdict"] == "SUPPORTED"
                assert claims[1].get("checked", True) is recovers
