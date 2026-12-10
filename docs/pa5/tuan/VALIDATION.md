# PA5 AI implementation and verification record

Historical December6 record. See [December8 completion](COMPLETION_2026-12-08.md) for implemented resolutions and current evidence.

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead / Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Historical record: this document preserves the earlier preparation/audit/bundled implementation and its dated receipts. It is not verification of the current rebased PR head. Current PR verification belongs in [PR_VERIFICATION_2026-12-10.md](PR_VERIFICATION_2026-12-10.md). SCRUM-88 is deferred by the user; its local unpublished material and provider-setup note are excluded from these PRs.

Initial implementation record, superseded for current audit status by [AUDIT_GAPS.md](AUDIT_GAPS.md). The original test receipt is preserved below. Date: 2026-12-06 (Asia/Bangkok). Branch: `prep/pa5-tuan`, based on `origin/pa5` commit `7fcd0a9894adce7b820e73f8f1add3399384cb5d`. Changes remain local and uncommitted. The original checkout's modifications were preserved. The user's screenshots define the four requested Jira task deliverables; no live Jira transition or teammate approval is claimed.

## Implemented scope

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

| Ticket | Local implementation | Remaining acceptance |
|---|---|---|
| SCRUM-71 | Twelve `spec.md`, `plan.md`, `tasks.md` artifacts for FG-07/08/09/10; architecture/proposal updated before code | Khoa's review; reconcile final teammate integration |
| SCRUM-75 | Redis-checkpointed ARQ pipeline; bounded retries/timeouts; language and argument coaches; CEFR-aware prompts; schema/quote/speaker checks; prompt data boundaries and score clamping | Real-provider language/argument quality and injection run; real service deployment and upstream integration; Khoa's review |
| SCRUM-76 | Ranked unique top-N claims, fact-check contract bridge, three judge perspectives, median/spread/strict `>15` contested rule, grounded reports with at least three distinct recommendations per speaker | Real-provider judge/report quality; authorized backend/database/UI integration; Lộc's review |
| SCRUM-84 | 29 documented cases (19 under UC-06-01), refinement history, exact test mappings, 17-case golden oracle and execution logs | The real-provider manual case, semantic human review, peer review and final frozen-build execution |
| SCRUM-88 | Deferred by the user; local material is excluded from this PR | Separate member declarations/confirmation remain a future task |

The analysis API is a private FastAPI backend-to-worker surface, not public learner authentication. Existing room backend/UI work belongs to other members. No existing backend stack was migrated. Request validation requires explicit consent and finalized attributable evidence, while the trusted upstream backend remains responsible for authoritative room membership and consent lifecycle.

## Measured verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Environment: Windows, local Python **3.12.16**, pytest **9.2.0**. Dependencies installed in ignored local `.venv`; downloaded tool/runtime caches are ignored. The original default Python 3.10 lacked pytest; it was not used for the passing run. The shell's unrelated `DEBUG=release` value broke initial health-test collection; verification explicitly uses `DEBUG=false`, a supported project setting. No production application code was changed to hide that environment issue.

Final aggregate command from this worktree:

```powershell
$env:DEBUG = 'false'
./.venv/Scripts/python.exe -m pytest tests/ -q --junitxml=docs/pa5/tuan/TEST_RESULTS.xml
```

**Observed result: 278 passed, 1 skipped, 4 upstream deprecation warnings in 4.16 seconds.** Raw receipt: [TEST_RESULTS.xml](TEST_RESULTS.xml). The skipped test explicitly requires `ANALYSIS_REAL_PROVIDER=1`; no real-provider success is implied.

| Suite group | Passing cases | What it establishes |
|---|---:|---|
| New engine | 42 | Validated snapshots; exact quote attribution; CEFR routing; escaped injection boundaries; malformed/empty output handling; claim ranking/deduplication/cap; score bounds and consensus boundaries; report issue provenance; provider HTTP contracts and sibling cancellation |
| New golden oracle | 2 | Seventeen authored source/quote attribution outcomes with independent expected reasons; live-provider test is the one skip |
| New pipeline | 20 | Checkpoints, immutable snapshot IDs, duplicate/idempotent submissions, independent-stage preservation, timeout/failure redaction, partial blocking, interrupted work and retry |
| New Redis/ARQ | 12 | Shared-store atomic create/roundtrip/delete, Lua owner-checked locks, lease renewal/loss/cancellation, actual ARQ enqueue deduplication, worker execution and bounded automatic retries |
| New private HTTP + full engine wiring | 10 | Bearer authorization, closed unconfigured service, consent rejection before enqueue, queue recovery/conflict, HTTP → store → actual engine → report → deletion, opinion-only no-search handling, and detector → bundled evaluator/skeptic → sourced result → report |
| Imported SCRUM-77 dependency tests | 26 | Lộc's existing fact-check behavior; dependency evidence, not newly authored Tuấn cases |
| Pre-existing repository suites | 166 | Regression coverage for adapters, grounding, auth/room domain, audio pipeline, health and architecture invariants |

Thus **86 passing tests are newly added analysis tests**, 26 were brought with the dependency and 166 were existing regression tests. The Redis tests use `fakeredis[lua]` with actual ARQ serialization/queue/worker code; they do not prove a deployed Redis 7 server or process restart configuration. HTTP provider tests use MockTransport or explicitly scripted adapters, not external LLM calls. The full claim integration test uses synthetic search snippets; it proves contract wiring and provenance, not a real factual verdict.

Four warnings are from upstream libraries: one FastAPI/TestClient HTTPX transition warning and three ARQ calls to Redis's deprecated `close()` API. There are no failing assertions.

Additional checks, all passing:

```powershell
./.venv/Scripts/ruff.exe check api/ workers/ tests/ scripts/analysis_evaluate.py
./.venv/Scripts/ruff.exe format --check api/ workers/ tests/ scripts/analysis_evaluate.py
git diff --check
```

Format check reported 53 files already formatted. Root `ruff.toml` extends the existing API configuration, preserving worker/test 88-column formatting and the API's local 100-column configuration. Ignore checks cover `.env*` (except `.env.example`), virtual environments, tooling/runtime caches, dependencies, Python caches and build outputs. No `.env`, `.env.local` or `.env.production` is tracked or staged by this work.

## Golden set and limitations

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

```powershell
./.venv/Scripts/python.exe -m scripts.analysis_evaluate --output docs/pa5/tuan/GOLDEN_SET.json
```

Observed **17/17** expected attribution outcomes; quote/speaker/debate validation contract accuracy **100%**. Receipt: [GOLDEN_SET.json](GOLDEN_SET.json). The receipt explicitly states `real_provider: false` and `semantic_accuracy_evaluated: false`. A valid quote does not prove that an AI diagnosis, normalized claim, recommendation or reasoning judgement is semantically correct. Injection-boundary tests prove encoding and downstream schema/grounding enforcement; general real-model attack resistance still requires evaluation.

No LLM API key was configured in the current process, and neither this worktree nor the original workspace had a local `.env` file. Configuration checks exposed only existence/boolean presence, never secret values. A follow-up request asks the user to configure the provider locally if a real run is desired; credentials must not be pasted into chat or committed.

Real-provider runner and operating instructions: [worker README](../../../workers/analysis/README.md). After configuring `LLM_PROVIDER`, `LLM_MODEL` and `LLM_API_KEY` (or an authorized loopback model), run the `--real-provider` evaluation and have a human review actual diagnoses at A2/C1, fallacy detection, remediation and hostile-input behavior. Configure Tavily separately for actual factual claim verification.

The runtime service does not implement immediate consent-withdrawal cancellation during an active provider call. Upstream must prevent unauthorized dispatch/retries and retry authenticated deletion after a running worker releases its lock; this is a known integration limitation, not completed live revocation acceptance. Redis records have explicit deletion rather than automatic retention expiry. The owner backend must apply retention/deletion policy and durable Redis deployment settings.

No public API/UI/PostgreSQL integration test, deployed Redis/process smoke test, real-provider semantic pass, teammate review, PDF build, final demo or frozen submission build was performed. Those requirements are outstanding and the Jira tickets must not be represented as fully accepted solely on these local tests.

## Dependency provenance and review entry points

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

- Core source/runbook: `workers/analysis/README.md`, `models.py`, `coaches.py`, `claims.py`, `judging.py`, `learning.py`, `provider.py`, `pipeline.py`, `store.py`, `worker.py`, `service.py`, `factcheck_bridge.py`.
- SCRUM-77's ten `workers/analysis/fact_check/` files and `tests/unit/test_fact_check.py` were imported from commit `259147598c9f1742ab5a05c6852f64b38b551b5e`, then formatted to the repository convention. The branch itself was not merged, and no Lộc/Tuấn peer approval is inferred.
- [Case matrix](../test_cases/tuan_ai_analysis.md), [task status](TODO.md), and the four `specs/010`–`013` artifact sets accompany the source.
