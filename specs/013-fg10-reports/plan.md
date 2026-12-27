# FG-10 implementation plan

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71, SCRUM-75, SCRUM-76, SCRUM-84. Requirements: [spec.md](spec.md). Execution checklist: [tasks.md](tasks.md).

## Pipeline and synthesis

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Compose language, argument, claim, evidence, judge and report stages through a Python ARQ worker. Store typed status, attempts, error categories and outputs in a durable repository boundary. Redis supplies the operational job/state implementation; PostgreSQL room/report integration stays owned by Tài. Idempotency must cover retries and concurrent submissions. The internal authenticated DELETE operation removes stored analysis; automated retention of saved reports remains an upstream integration concern, and the worker's own records expire after `ANALYSIS_RETENTION_SECONDS` (7 days by default). Store no API key in job data.

The worker service exposes internal `PUT /internal/analysis/{job_id}`, `GET /internal/analysis/{job_id}`, `GET /internal/analysis/{job_id}/feedback`, `POST /internal/analysis/{job_id}/retry`, `POST /internal/analysis/{job_id}/cancel` and `DELETE /internal/analysis/{job_id}`, and `GET /health` and `GET /ready`. The bearer credential comes only from `ANALYSIS_SERVICE_TOKEN`; it is a service-to-service boundary, never an end-user or browser credential. The trusted room backend must validate membership, current consent and authoritative transcript content before submission/retrieval. Snapshot hashing protects idempotent submissions from content substitution; the same job ID with different snapshot content must conflict. Redis stores checkpoints and ARQ executes bounded retries. This service does not replace room login, the existing backend or the final participant-facing report API.

Synthesize reports from validated outputs only. Discard model-generated `key_issues` and assemble them directly from accepted language/argument `FeedbackItem` explanations and remediation with their original citations. This structural restriction prevents a rejected issue from reappearing through a second model call. The LLM supplies summaries and at least three distinct useful practice recommendations, which must pass schema and own-speaker quote validation. Grounding proves attribution, not semantic correctness; human/real-provider evaluation must check that these texts do not invent diagnoses. When no error is established, recommend practice anchored to observed text without claiming a deficiency merely to fill a quota.

## Vertical verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Exercise snapshot → async stages → persisted state → participant report retrieval, including no consent, cross-speaker quote, unavailable fact-check, model error, duplicate submission and retry. A repository fake can verify orchestration deterministically but does not establish a live Redis/PostgreSQL deployment. Record actual service-backed runs separately. Use the existing SPA rather than a server-rendered framework for any report UI integration; never put service secrets in browser configuration.
