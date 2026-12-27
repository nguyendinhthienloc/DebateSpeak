# PA5 — Local technical reviews by Tuấn

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Human confirmation pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Review date: 2026-12-08 (Asia/Bangkok). These are substantive local technical reviews of the five items assigned to Tuấn. Each source is pinned to an inspected Git commit, not an inferred live Jira state. No external review, comment, approval, Jira transition or message to a teammate was posted. “Needs changes/completion” below is a local assessment; Tuấn must confirm it before using it as a formal peer decision.

## Source inventory and owners

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

| Ticket | Inspected immutable revision | Main source | Owner and official role |
|---|---|---|---|
| SCRUM-70 | [09c7a3c](https://github.com/nguyendinhthienloc/DebateSpeak/tree/09c7a3c56c3289545c4261b5005193546d42bd84) | `specs/008-fg05-transcription/` and `specs/009-fg06-language/` | Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead |
| SCRUM-77 | [2591475](https://github.com/nguyendinhthienloc/DebateSpeak/tree/259147598c9f1742ab5a05c6852f64b38b551b5e) | `workers/analysis/fact_check/` and `tests/unit/test_fact_check.py` | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |
| SCRUM-85 | [e7ab71f](https://github.com/nguyendinhthienloc/DebateSpeak/tree/e7ab71f1d68e7de23b882e23ed05b764ff18c879) | `docs/pa5/TEST_EXECUTION_REPORT.md`, `BUG_REPORT.md` | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |
| SCRUM-87 | [ec7d6d1](https://github.com/nguyendinhthienloc/DebateSpeak/tree/ec7d6d1e29843a79d1fd0376c4bec3c4046c2404) | `docs/pa5/REFLECTIVE_REPORT.md` | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |
| SCRUM-89 | [c340ba3](https://github.com/nguyendinhthienloc/DebateSpeak/tree/c340ba3adc4717b535c5cebbedd233973f688ff1) | `docs/pa5/WEEKLY_REPORT.md`, `MEETINGS/SPRINT_PLANNING.md` | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |

The downstream room/report implementation is owned by Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead; the consumer UI is owned by Nguyễn Bảo Minh Triết (24125047), Frontend & WebRTC/Audio Lead. Their contracts remain relevant to these findings.

## SCRUM-70 — FG-05/FG-06 Spec Kit review

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Source: [FG-06 spec](https://github.com/nguyendinhthienloc/DebateSpeak/blob/09c7a3c56c3289545c4261b5005193546d42bd84/specs/009-fg06-language/spec.md) and [FG-05 spec](https://github.com/nguyendinhthienloc/DebateSpeak/blob/09c7a3c56c3289545c4261b5005193546d42bd84/specs/008-fg05-transcription/spec.md).

**Local assessment: useful draft; contract alignment and acceptance evidence still needed.**

1. **Concrete requirements absent from the earlier local worker contract:** FG-06 AC-2.2/T006 require excluding flagged lines and uncertain character spans; AC-2.3 caps notes at A2:3, B1:5, B2:7, C1:10; AC-2.5 requires one schema-repair attempt before unavailable; FR-06-02 mentions approximately 300-word speaker chunks; four named language dimensions and caller-only UI shape are mandatory. These are real requirements, not satisfied merely by CEFR being present in a prompt. The completion implementation must map and test them; separate report/projection/metrics dependencies must not be filled with invented numbers.
2. **Privacy lifecycle needs one authoritative agreement:** FG-05 says consent withdrawal immediately stops STT, while analysis receives finalized snapshots and has a separate cancellation/deletion lifecycle. Agree room/session/line IDs, authority, revocation and retry semantics across SCRUM-72/73/75. A `true` boolean copied from a request is not proof of current authorization.
3. **Metrics and null handling are correctly stated as deterministic:** do not derive pronunciation or timing-only values from STT confidence/plain text. Test missing timing, typed-only speech, flagged lines, overlap and the 50-word MATTR boundary against the actual metrics implementation before exposing READY metrics.
4. **Spec generation/refinement source is now identifiable:** §4 contains BL-06-03/05, used for Tuấn's new source-traced repeated-text refinement. The review can verify that declared artifact and commit; it cannot infer actual AI prompt history or human approval from the heading alone.
5. **Credit headers name Tuấn as “Reviewed by” without a pending marker.** This local review establishes technical findings only; it is not evidence that Tuấn had approved the source revision before it was written. The owner should distinguish an assigned reviewer from an approval state.

Closure: align implementation/schema and tests with these acceptance cases, confirm ownership with Khoa/Tài/Triết, run provider and consumer contract checks, then record Tuấn's actual review decision. No source file owned by Khoa was edited by this review.

## SCRUM-77 — Fact-check pipeline review

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Source: [stage.py](https://github.com/nguyendinhthienloc/DebateSpeak/blob/259147598c9f1742ab5a05c6852f64b38b551b5e/workers/analysis/fact_check/stage.py), [config.py](https://github.com/nguyendinhthienloc/DebateSpeak/blob/259147598c9f1742ab5a05c6852f64b38b551b5e/workers/analysis/fact_check/config.py), and its README/contract/tests.

**Local assessment: contract and deterministic tests are substantive; inspected source needs the hardening already applied in Tuấn's integration branch, plus real-provider verification.**

1. **Provider exception logging can leak sensitive bodies:** `_check_safely` uses `logger.exception`, and search/evaluator handlers interpolate the exception. Provider exceptions may include requests, transcript data or credentials. Local integrated source was changed to redacted categories with regression coverage; Lộc must review and reconcile that patch into the owned feature before merge.
2. **Orphan request risk:** parallel evaluator/Skeptic calls use `asyncio.gather`; one failure does not automatically cancel/await the sibling. Local integration adds cleanup tests and cancellation handling. Confirm both individual-claim and overall-stage cancellation release resources.
3. **Empty configuration selects fakes:** `adapters_from_env()` returns fake search/LLM for empty names and correctly marks demo. That is acceptable for explicit offline tooling, but a production caller must not hide the demo flag or treat it as actual verification. Tuấn's real-only bridge avoids invoking the implicit defaults. Preserve that distinction when integrating UI and deployment.
4. **Source provenance needs detector join:** `ClaimInput` carries claim/speaker/quote but no transcript line ID. The local bridge preserves detector `segment_id`/normalized text by claim-ID join for report projection. Confirm this mapping with the UI/backend; do not locate evidence merely by ambiguous quote text.
5. **Fake-provider tests do not verify factual truth:** sourced verdict rules, cautious disagreement and budgets can pass deterministic tests while real retrieval or semantic evaluation is wrong. Run actual search/model with a condition-sensitive empirical claim, verify retrieved URLs/snippets and uncertainty, and record the exact provider/model/date.

Closure: review local hardening/provenance diff, retain fixture/demo flags, perform a real evidence run and confirm schema/storage mapping with Tài. No formal approve/merge was issued.

## SCRUM-85 — Test execution and bug report review

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Source: [test report](https://github.com/nguyendinhthienloc/DebateSpeak/blob/e7ab71f1d68e7de23b882e23ed05b764ff18c879/docs/pa5/TEST_EXECUTION_REPORT.md) and [bug report](https://github.com/nguyendinhthienloc/DebateSpeak/blob/e7ab71f1d68e7de23b882e23ed05b764ff18c879/docs/pa5/BUG_REPORT.md).

**Local assessment: honest in-progress baseline; final acceptance incomplete.**

1. Section 1 has four feature rows with missing counts; total 19/16/15/1 covers only the shown Lộc case files. The arithmetic of populated rows is consistent, but the PA5 minimum and all planned features are not established. Consolidate current case-file IDs/date/tester/status and run receipts, not total pytest test counts as substitutes for named use-case cases.
2. The report explicitly distinguishes mocked browser/LiveKit/provider suites from real backend/media tests; preserve those limitations in the final version. Add Tuấn's latest evidence without relabeling scripted semantic tests as real-provider correctness.
3. BUG-01 correctly links SCRUM-99 and TC-SEC-03, but remains Open and its automated test is disabled in the referenced backend branch. A skipped test is not a fixed/verified bug. Record a fix revision/PR, enable it and re-run stranger ready/unready calls in multiple room states before changing status.
4. The plan's severity wording includes security holes under Critical, while BUG-01 is classified Low for room-state enumeration. Have the test lead explicitly document the risk/severity rationale rather than silently assuming the broad rule has been reconciled. This review does not assert a different severity without assessing deployment exposure.
5. Date/provider/commit-specific baselines are useful but cannot serve as final frozen-build evidence. Add final commit, actual service environment, real-provider cases, open-limitations disposition and counts that match every current case file.

Closure: Lộc consolidates sources and defects, confirms severity and final run. This review does not edit or approve the shared report, and does not claim BUG-01 was reproduced or fixed in this session.

## SCRUM-87 — Reflective report review

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Source: [reflective report draft](https://github.com/nguyendinhthienloc/DebateSpeak/blob/ec7d6d1e29843a79d1fd0376c4bec3c4046c2404/docs/pa5/REFLECTIVE_REPORT.md).

**Local assessment: substantial sections 1–4; cannot approve final report while contributions and final-sprint evidence are pending.**

1. All five individual contributions are `_Pending._`; obtain each member's own confirmed 3–5 sentences and copy them without inventing an interview or signature. Tuấn must personally confirm his reflection rather than treating AI-assisted prose as his testimony.
2. Claims about contribution counts (133/120/19/about 5), submission completeness and prior reviews need a dated, reproducible source set: immutable Git refs/export and PR evidence. Raw commit count is not effort, authorship or quality; the draft already notes one merge attribution limitation and should apply that caveat consistently.
3. Distinguish track-label determinism from measured STT correctness and live media reliability. The paragraph saying speaker labels are “exact” should be qualified with the actual fixture/live evidence and failure cases; one-track-per-speaker does not establish correct word recognition.
4. The draft describes planned specs008–013 and a December4 state. Update after final integration/demo, preserving dated historical observations and the actual pending/fixed items instead of retroactively claiming they were complete earlier.
5. SCRUM-88 is deferred by the user. Its local unpublished declarations are excluded from these PRs and are not substantiated or approved by this review. Reconcile genuine member-confirmed tool usage separately before final submission.

Closure: confirm contribution/source evidence, collect reflections, update final outcomes, then obtain Tuấn's actual final review. No member confirmation was supplied by this session.

## SCRUM-89 — Weekly report and meeting evidence review

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Source: [weekly report draft](https://github.com/nguyendinhthienloc/DebateSpeak/blob/c340ba3adc4717b535c5cebbedd233973f688ff1/docs/pa5/WEEKLY_REPORT.md) and the sprint-planning file at the same revision.

**Local assessment: dated draft, not final weekly evidence.**

1. The report is explicitly dated December4 and has `[check Jira]` for four members. Replace those fields using actual current Jira/Git evidence, retaining the date/version. A new local implementation is not automatically In Review/Done without the corresponding PR/acceptance record.
2. “A merged PR is Done” conflates repository state with accepted task state. Use separate observed Git state, Jira status and acceptance evidence; a merged PR can still lack real-provider tests or required review.
3. Sprint Review date and Jira screenshot are placeholders. Obtain actual meeting details/attendance/decisions and the genuine board screenshot; do not fabricate minutes, venue or participant agreement. The review meeting record is not established by the inspected draft.
4. “All 6 CI jobs green,” test totals and current blockers need the exact run/commit/date for reproducibility. Earlier all-green status does not establish CI on the new completion work or live compose startup.
5. New FG05/06 specs and STT cases now exist on feature branches; reconcile the “no PR yet” December4 historical risk with actual current refs, rather than marking other members' work complete from file existence.

Closure: Lộc updates the owned report and meeting evidence after collecting actual member/Jira/CI sources; Tuấn confirms the review. No shared document, board or external comment was changed by this local review.

## Recorded execution and review status

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The technical review work for all five assigned items is documented here with concrete findings and closure conditions. This completes a local review artifact, not a peer approval or communication event. Test receipts for the implementation belong in the current completion/validation record; only the new source-refinement regression was run by this reviewer task (`2 passed`, local Python3.12). Current full-suite, live-service, provider and PDF results must use the coordinator's actual receipts instead of extrapolation.
