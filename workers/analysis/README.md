# PA5 grounded analysis worker

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058) / Nguyễn Đình Thiên Lộc (24125093) — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-75/76 implementation; specifications are SCRUM-71 and the separate correctness campaign follows in SCRUM-84. Specs: `specs/010-fg07-arguments/` through `specs/013-fg10-reports/`. This module performs post-debate analysis; it never captures audio or blocks the live room.

## Run and configure

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Use Python 3.11+ from the repository root, and a private Redis 7 instance. Create a virtual environment and install the existing package and development dependencies:

```powershell
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -e 'api/[dev]'
```

Linux/macOS use `.venv/bin/python` and `.venv/bin/arq` instead of `Scripts`. Configuration is supplied through process environment. The standalone worker/service do not implicitly read a `.env` file: use a trusted environment loader or your deployment manager. `.env.example` lists every setting; never commit local credentials.

| Setting | Requirement |
|---|---|
| `REDIS_URL` | Private Redis connection (defaults to loopback port 6379, DB 0) |
| `ANALYSIS_SERVICE_TOKEN` | Required nonempty high-entropy shared secret for the private service; never send to the browser |
| `LLM_PROVIDER` | `gemini`, `openai` or `openai-compatible`; unknown/missing configuration fails startup |
| `LLM_MODEL` | Explicit provider model identifier |
| `LLM_THINKING_MODE` | Optional `enabled`/`disabled` for compatible chat endpoints supporting this field; empty omits it. DeepSeek low-budget profile uses `disabled`. Mode changes invalidate checkpoint reuse. |
| `LLM_BASE_URL` | Optional provider endpoint; HTTPS or loopback HTTP only, no embedded credentials/query/fragment |
| `LLM_API_KEY` | Required for remote LLM providers; optional for a loopback compatible server |
| `SEARCH_PROVIDER` | `tavily` for factual claims |
| `SEARCH_API_KEY` | Required for Tavily; missing search never silently becomes fake evidence |

Start the worker and the private integration service in separate terminals with the same environment:

```powershell
./.venv/Scripts/arq.exe workers.analysis.worker.WorkerSettings
./.venv/Scripts/python.exe -m uvicorn workers.analysis.service:app --host 127.0.0.1 --port 8001
```

The queue entry point is `analyze_debate(job_id, snapshot_hash=None)`. The worker shares one HTTP connection pool (8 connections, 4 keepalive) and bounds LLM requests to four at once, closing the pool on shutdown/startup failure. Checkpoint save/delete are fenced atomically against the active Redis lease owner, so a stale worker cannot overwrite another worker. Runtime uses `RedisStore`, never the process-local `MemoryStore` used in tests. Private records expire after a bounded configured retention (default seven days); saves preserve the original deadline. Cancellation/deletion markers have a separate bounded retention (default one day). The owning backend must still enforce its cross-service retention/deletion policy. Redis stores private transcript snapshots; restrict network access and configure its persistence/backup/security in deployment.

## Backend integration contract

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

All endpoints require `Authorization: Bearer <ANALYSIS_SERVICE_TOKEN>`. This is a **trusted backend service credential**, not end-user authentication. The room backend must verify participant access, finalized transcript ownership, both participants' consent and allowed analysis timing before submitting. A caller holding this secret is authorized to access all jobs; do not publish this service or proxy it without those user checks. The service does not replace the current room backend or issue LiveKit tokens.

| Endpoint | Behavior |
|---|---|
| `PUT /internal/analysis/{job_id}` | Validate/freeze snapshot and enqueue; 202; reuse ID+same snapshot idempotently; changed snapshot 409 |
| `GET /internal/analysis/{job_id}` | Return private request, per-stage status, validated outputs and demo marker; 404 absent |
| `POST /internal/analysis/{job_id}/retry` | Requeue pending/partial/failed job; completed job does not dispatch again |
| `DELETE /internal/analysis/{job_id}` | Atomically tombstone and delete private data, including active jobs; idempotent 204, also for an unknown job, so that one that arrives later is refused; worker cancels outstanding calls and cannot recreate the record |
| `POST /internal/analysis/{job_id}/cancel` | Cancel pending/active work, optionally `{"reason":"consent_revoked"}`; retries are rejected |
| `GET /internal/analysis/{job_id}/feedback?viewer_id=...` | Project only the authenticated upstream caller's sections; outsiders denied; upstream derives viewer_id from its session |
| `GET /health`, `GET /ready` | Public liveness; authenticated Redis readiness |

Missing service token returns 503; missing/wrong bearer token returns 401. Queue outage returns redacted 503 but preserves the queued snapshot, allowing resubmission. Invalid request returns 422. Snapshot IDs contain 1–100 letters, digits, hyphens or underscores. Never put secrets in IDs or URLs. Consent withdrawal must be propagated by the room backend to the cancel endpoint. The worker checks the cancellation marker during execution (poll interval 0.25 seconds), cancels and awaits local provider tasks, and blocks checkpoint writes/retries. Closing a request cannot guarantee a remote provider stops already-started computation. Expired records return 410; canceled jobs, and jobs that used up their recoveries, need a new job ID rather than reusing earlier results.

Example submission body (example consent represents an already authorized upstream decision):

```json
{
  "debate_id": "debate-1",
  "motion": "Cities should ban private cars from the centre",
  "participants": ["learner-a", "learner-b"],
  "consent": {"learner-a": true, "learner-b": true},
  "cefr_levels": {"learner-a": "A2", "learner-b": "B2"},
  "sides": {"learner-a": "FOR", "learner-b": "AGAINST"},
  "top_n": 8,
  "segments": [
    {"segment_id": "s1", "debate_id": "debate-1", "speaker_id": "learner-a", "text": "He go to school by bus.", "is_final": true},
    {"segment_id": "s2", "debate_id": "debate-1", "speaker_id": "learner-b", "text": "Frequent buses can reduce traffic.", "is_final": true}
  ]
}
```

`motion`, `sides`, `unclear_spans` (`{segment_id: [[start, end]]}`, the characters that were not heard clearly), `flagged_segment_ids` and `top_n` are optional. The service refuses unknown fields, so build and start the analysis service and the analysis worker together, before or at the same time as an API that sends a new field.

Exactly two distinct participants, explicit boolean consent, one valid CEFR level each, unique nonempty final segments and evidence from both speakers are mandatory. Limits: 2,000 segments, 20,000 characters per segment, 200,000 characters total, and claim budget 1–8. Analyze small finalized snapshots to fit provider context limits.

## Processing and failure semantics

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The checkpointed graph runs language, argument, claims, fact-check, three judge perspectives and report synthesis. Coach calls are per-speaker and level-aware. The scheduler overlaps at most two ready stages, serializes checkpoint writes and bounds each executing stage to 60 seconds; ARQ bounds jobs to 600 seconds, two concurrent jobs and three tries. Successful checkpoints are reused on retry. Failure of a stage does not prevent independent stages from completing. Rejected ungrounded output yields `partial`. Final synthesis still runs when a coach lost the notes of one speaker only, or when the fact check has at least one verdict; otherwise it is `blocked`. Provider exception bodies/keys are never written to checkpoints. No empty failure result is labeled a successful evaluation.

Three separately prompted rubric perspectives use the configured model; this is not three independent external sources/models. Equal-weight language/argument/evidence totals are combined using median; max-minus-min spread strictly greater than 15 sets `contested`. An incomplete panel fails instead of producing an invented consensus. One dimension may lack a judge's score: its median then needs at least two judges, and the reason says so. Judges only assess evidence stated in the transcript; factual verification remains the separate fact-check output.

Claims retain segment/speaker/quote provenance, stable IDs and ranked checkworthiness; only the highest-ranked unique claims up to the budget are sent to fact-check. The bundled SCRUM-77 package was imported from `259147598c9f1742ab5a05c6852f64b38b551b5e`, formatted to repository conventions, then corrected during audit to cancel/await sibling requests and redact private exception logs. These are local integration changes requiring review by its owner. Its behavior is Lộc's dependency, not a claim of Tuấn's authorship or peer approval. The bridge preserves detector `segment_id` and `normalized_text` on results by exact claim ID. It uses real configured providers only, never that package's implicit demo defaults. Opinions/predictions are not searched. Missing factual search config is an explicit unavailable stage, not evidence that a claim is false.

All retained critique must match exact finalized source text and speaker. Reports derive key issues only from accepted coaching, and ask for at least three distinct grounded practice recommendations per speaker. Bad ones are dropped, so a report can have fewer. The API keeps accepted coaching, all fact-check outputs, panel scores and summary as separate stage outputs so a consumer can render uncertainty and evidence without trusting a free-text summary as the source of truth.

## Reproduce runtime verification

Run from the repository root with Python 3.11+ and the development dependencies:

```powershell
$env:DEBUG = 'false'
python -m pytest tests/ -q
python -m ruff check api/ workers/ tests/
python -m ruff format --check workers/analysis tests/unit/test_analysis* tests/unit/test_fact_check.py
```

Runtime tests use synthetic adapters and mocked HTTP responses. The opt-in process test sets `ANALYSIS_REDIS_BINARY` to a local Redis 7 executable and runs separate Redis, service, ARQ worker and synthetic HTTP-provider processes, including cancellation, deletion and AOF restart persistence. These tests establish lifecycle and contract behavior; they do not establish real-model diagnosis accuracy or general prompt-injection resistance.

SCRUM-84 supplies the separate golden/semantic evaluation scripts, named cases and execution records in its dependent PR. Real-provider/search runs and human semantic review remain pending. The Spring Boot API checks the users, saves finished reports in PostgreSQL and serves them to the web app.

## Lifecycle, provenance and deployment update (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Set ANALYSIS_RETENTION_SECONDS (default604800,max2592000), ANALYSIS_TOMBSTONE_SECONDS (default86400,max2592000), ANALYSIS_STALE_SECONDS (default900,max86400), ANALYSIS_MAX_RECOVERIES (default3,max10). Empty template values use defaults. ARQ reconciles up to100 stale registry entries every30 seconds, skips active leases/queued generations and bounds recovery attempts. It never reconstructs expired/deleted transcripts. Generation-specific queue IDs prevent an old dispatch from processing a newly reused job ID.

The first execution pins a secret-free fingerprint over source/prompt/schema, model/provider and search configuration. A different execution cannot reuse earlier stage results: a retry then runs every stage again. Per-stage usage includes latest calls, bounded ten-attempt history and cumulative known tokens/unknown usage. This is not a complete billing total; unknown failed calls are not zero-cost calls. Audit metadata expires/is deleted with the job.

`Dockerfile.analysis` and isolated `compose.analysis.yml` package the private API/worker/Redis7 with healthchecks and AOF. The Redis port is internal; the service port binds loopback. Compose validation passed with placeholders. Image build/container deployment has not been run on this machine; actual Linux subprocess/AOF tests are separate evidence. `compose.pa5.yml` runs this service together with the Spring Boot API: the API finds it through `ANALYSIS_SERVICE_URL`, asks for each caller's own view and saves it in PostgreSQL.

The worker Compose environment forwards `LLM_THINKING_MODE`, including an empty value when unset, so the local non-thinking DeepSeek profile is preserved in deployment. The private HTTP service receives neither the LLM/search credentials nor this provider option. `tests/unit/test_analysis_deployment.py` renders the actual Compose file with synthetic values and an empty env file; it requires only a Compose CLI, not a Docker daemon.

Supply the provider/model/search settings through a trusted process environment or deployment secret manager. Keep keys and the private service token in ignored local configuration. No usable account, API key, provider success or peer approval is supplied by this repository. The standalone entry points do not implicitly load `.env`.
