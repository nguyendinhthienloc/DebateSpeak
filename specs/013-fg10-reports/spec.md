# FG-10 — Evidence-grounded learning reports

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71 specification; SCRUM-76 learning synthesis; SCRUM-75 orchestration; SCRUM-84 testing. Created 2026-12-06 before implementation.

## User outcome and contract

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Each participant receives a report summarizing the observed debate, key issues supported by exact own-speaker transcript quotes, judge disagreement and at least three concrete practice recommendations. Processing status and partial failure remain visible. The report cannot claim an unavailable analysis ran, or disguise demo data as a real learner assessment.

Report identity includes debate and speaker IDs, schema/provenance, stage states and demo marker. It contains accepted language and argument feedback, qualified factual findings, panel/consensus data, a summary and recommendations. Only authorized participants may retrieve reports; possession of an opaque debate/report ID alone is not authorization. Snapshot/consent verification and database ownership remain enforced at the service boundary.

## Acceptance requirements

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. FG10-01: Preserve the exact source quote, segment and speaker for every learner-specific critique. Synthesized text cannot introduce a new unsupported error, fabricated claim verdict, source, CEFR diagnosis or score.
2. FG10-02: Provide a concise summary, grounded key issues and at least three specific practice recommendations. General practice may be labeled as general when evidence is sparse; it cannot imply an observed deficiency without evidence. A recommendation that is blank, repeated, wrongly quoted or linked to another person's note is dropped, and the rest of the report stays.
3. FG10-03: Summaries remain constructive and direct: describe the observed error and repair, not personal traits or unsupported praise. Do not overload the live debate with analysis notifications; this is post-debate work.
4. FG10-04: Retain unavailable/error/partial/demo states for all relevant stages. No verified finding or panel agreement is inferred from a missing stage or empty data. Rejected feedback never reappears in a report. When a coach's notes for one person were all rejected, only that person's section is unavailable and can be tried again; the other person's section and both summaries stay.
5. FG10-05: Persist stage/report state durably with explicit deletion and retries. Concurrent duplicate jobs must not create duplicate results; retries reuse the immutable snapshot and replace only eligible stage outputs. Automated retention policy belongs to the upstream data lifecycle integration; this worker must not silently claim automatic expiry. *Status: the worker deletes its own records after `ANALYSIS_RETENTION_SECONDS` (7 days by default). The API deletes a saved report with its debate or account.*
6. FG10-06: Environment settings and provider credentials remain outside source; examples use placeholders. Unknown/misconfigured real providers fail explicitly. Report/error logs do not disclose API keys or raw private provider exception bodies.
7. FG10-07: Data access follows authorization/dual-consent checks; deletion/cancellation/consent revocation invalidate pending work through the upstream contract. Transcripts and generated reports must not be exposed as unauthenticated public artifacts.

## Integration and acceptance boundary

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Tuấn owns learning synthesis and analysis worker output. Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead, owns room/report persistence, history/retry/deletion/moderation APIs under SCRUM-73/74. Nguyễn Bảo Minh Triết (24125047), Frontend & WebRTC/Audio Lead, owns report/history/evidence UI under SCRUM-79. PostgreSQL/report integration and real participant UI must be proven separately from worker-local serialization and test adapters. A complete worker is not a claim that the whole FG-10 product is deployed.

## PA5 audit corrections (2026-12-06)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-75/76/84 audit requirements: Argument Coach sees the complete authorized ordered debate for opponent context while every retained critique still cites only its target speaker. Language Coach remains target-only. Redis checkpoint updates/deletion require an atomic match against the current lease owner, not heartbeat cancellation alone; a stale owner cannot overwrite/delete a newer owner's data. Runtime retries lease loss explicitly. LLM HTTP calls share a worker-owned connection pool and have a bounded semaphore to limit provider fanout; shutdown/cancellation must close resources without orphan requests. Fact-check evaluator/Skeptic calls must also cancel/await sibling work when one fails. This is an isolated integration correction, not a claim of original SCRUM-77 authorship.

Real-provider evaluation records coach accepted/rejected counts, non-vacuous benchmark requirements and all analysis outputs including claims/learning report, plus optional real fact-check when configured. Missing search or human semantic review stays explicit and cannot be called a full quality pass. Add authored semantic expectations for grammatical correction, clean text, fallacy/non-fallacy, CEFR appropriateness, meaning-preserving claim normalization, learning recommendations and malicious-input comparison. Exact quote matches alone remain insufficient. Runner success only means requested structural checks completed; human review is a separate pending gate. Golden-set failures/missing required structural checks must produce a failing CLI result. Explicitly document that automatic crash/queue-expiry reconciliation, live consent revocation, retention/deletion integration and real deployment/participant UI remain outstanding unless implemented and proven.

### Audit performance contract: bounded independent-stage scheduling

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The post-debate scheduler may overlap ready independent stages with at most two stages executing at once. The stage timeout begins when its execution slot is acquired, not while waiting for a dependency/slot. Serialize checkpoint writes, preserve completed stages on retries, await dependencies before report synthesis, and cancel/await every sibling on worker cancellation or storage failure. Shared provider concurrency remains independently bounded. Tests must demonstrate overlap with barriers and maximum concurrency, rather than claim real-network latency improvements from fixture timing.

## PA5 completion increment (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Complete remaining local engineering gaps with tests: cooperative cancellation/revocation invalidates pending/active provider work and blocks retries; authenticated deletion must not resurrect data. Redis job registry/reconciliation recovers stale queued/running jobs without duplicating active leases, bounded recovery attempts and explicit expired/cancelled states. Pin an execution fingerprint (schema/prompt implementation revision, provider/model/search configuration excluding secrets) before stage calls; reject mixed-version checkpoint reuse or explicitly reset all outputs. Retention is configurable and bounded, includes registry cleanup and tombstone behavior, and does not expose transcript data in logs. Add health/readiness and isolated Docker/Compose execution without credentials in images.

Produce a caller-specific frontend report projection matching the inspected web handoff: statuses READY/PROCESSING/UNAVAILABLE, quote line_id/text, language problem/repair, argument rebuttal outcomes/linked opponent evidence, evidence sources, practice linked to accepted notes and explicit unavailable metrics/scores. Never manufacture unavailable speech metrics or invent a conversion between incompatible rubric dimensions. Validate all projected quotes against the authorized unflagged finalized snapshot, and never return partner-private notes. API/backend integration must preserve existing room-user authorization and authoritative consent; no shared service token enters the SPA. Record unagreed upstream contract choices as assumptions pending owner review.

Finish reproducible fixtures/evaluation and real-process verification where the environment supports it; add genuine traceable refinements without inventing Spec Kit history or human approvals. Prepare local peer review findings from actual referenced branch sources, completion evidence and reproducible PDF outputs with latexmk pipeline. External member confirmations, real provider semantic review and approval/merge remain human gates and cannot be auto-certified by tests.


## SCRUM-74 and SCRUM-82 integration

Expose the authenticated viewer’s feedback projection and retry, history, progress, export, and speaker-only flagging. The private analysis service owns judging. Never expose a raw analysis record, another participant’s coaching, or sample results. Keep an ended room available while work is pending. A flag invalidates prior analysis and schedules a fresh snapshot excluding that line. On deletion remove shared content and prevent access to obsolete jobs even during an outage.

Moderators manage versioned topics and review reports with bounded context. Prevent self-adjudication and end moderated rooms. Preserve the original motion on each debate. Test authorization, stale updates, duplicate writes, dispatch and deletion using isolated services without cloud keys.
