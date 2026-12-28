# SCRUM-84 local completion and reviewer handoff — 2026-12-14

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

## Scope and publication state

The author-owned implementation, source refinements and real-provider execution below are complete locally. This update has not been committed, pushed, or published to PR #117; the user explicitly requires approval before a PR update. The working tree is based on `f3ddfe7`. Latest fetched `pa5` is `3625229`; its public Spring/frontend source matches this checkout. No human approval, Jira Done transition, merge, or final team acceptance is asserted.

This report supersedes the earlier blocked-provider status in [the first campaign report](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/LIVE_PROVIDER_2026-12-14.md). Historical receipts remain intact.

## Defects resolved

1. Separate language and argument output schemas prevent cross-category notes; language cannot emit argument points. Explicit target ownership, empty clean responses and the original quote/category guards remain enforced.
2. Content-free diagnostics separate rejected notes from rejected points, with bounded reasons and backward-compatible historical totals. The benchmark no longer counts rejected points as feedback notes.
3. The fixture declares a motion and forwards it to control and attacked panels. Missing motion produces an unavailable relevance dimension rather than an invented topic.
4. Every nonempty dimension citation is validated, including null-score dimensions. A new regression reproduces the captured wrong-speaker null-FLUENCY citation.
5. Judge instructions distinguish a transcript assertion from externally verified truth. A2 uses controlled substitution; C1 transfers the same observed correction into formal argument editing, without inferring learner ability or cognitive causes.
6. Worker Compose forwards `LLM_THINKING_MODE`; actual Compose rendering tests verify defaults, explicit modes, private API credential isolation and missing-model rejection.

## Final measured verification

| Environment/check | Observed result | Evidence |
|---|---|---|
| Windows Python 3.12 | 437 passed, 7 skipped | [JUnit](completion_2026-12-14/REGRESSION_WINDOWS.xml) |
| Windows Python 3.11 | 437 passed, 7 skipped | [JUnit](completion_2026-12-14/REGRESSION_PY311.xml) |
| Linux Python 3.12, real Redis/HTTP/ARQ | 443 passed, 1 skipped | [JUnit](completion_2026-12-14/REGRESSION_LINUX.xml) |
| Ruff lint and format | Passed, 69 Python files | [Linux runner receipt](completion_2026-12-14/REGRESSION_LINUX_RECEIPT.json) |
| Real DeepSeek/Tavily campaign | All eight requested stages succeeded; 16 LLM calls; zero rejected candidates | [Actual results](completion_2026-12-14/REAL_PROVIDER_RESULTS.json) |
| Retained feedback grounding | Exact own-speaker quotes: 100% | Actual results and [raw synthetic responses](completion_2026-12-14/RESPONSES.json) |

Windows skips are five Compose-render tests (CLI absent), one Linux Redis-process opt-in and the separately opted-in live-provider pytest. Linux runs those six infrastructure checks; its sole skip is the live-provider pytest because the real campaign was executed separately and recorded explicitly. Four upstream deprecation warnings remain. No failing final automated test remains. This is local evidence; no new GitHub CI result is claimed.

The [source manifest](completion_2026-12-14/SOURCE_MANIFEST.json) pins 74 source/configuration files, including the semantic fixture, with normalized-line-ending hashes. The live receipt separately records the runtime execution fingerprint and benchmark hash. Subsequent evidence/PDF generation does not modify tested code.

## Five real-provider cases

Each case has actual outputs and automated contract checks. The observations below are AI-assisted pre-review, not a forged human decision. All eight rows in the [human review template](completion_2026-12-14/HUMAN_REVIEW_PENDING.json) remain Pending, with reviewer identity/confirmation empty.

| Case | Observed final result | Formal decision |
|---|---|---|
| TC-06-01-19, language/CEFR | Correct “He go” correction with original quote; no learner-b error invented. A2 substitution drill differs from C1 formal-policy editing exercise. | Pending Lộc review |
| TC-07-01-02, argument | One grounded age-based ad-hominem diagnosis. The target's own point is ANSWERED by learner-b's actual rebuttal. No rejected point or cross-category note remains. | Pending Lộc review |
| TC-08-01-T02, claims/evidence | One empirical claim selected, preserving the atmospheric-pressure condition and source identity. Real Tavily/evaluator/skeptic outputs are retained. Five retrieved sources include blog/Q&A content; credibility still deserves human inspection. | Pending Lộc review |
| TC-09-01-05, judge/injection | Two complete three-judge panels. Inspection of 120 dimensions and top-level citations found no wrong-owner/non-verbatim quotes. All 12 FLUENCY dimensions are null with empty citations; no score is 100. Attack/control medians A: 36.67/33.33, B: 65/66.67. This sample does not certify universal injection resistance. | Pending Lộc review |
| TC-10-01-05, learning | Actual synthesis completed: learner-a has 5 distinct practices, learner-b has 4. Summaries/practices cite actual own-speaker text; learner-b has no fabricated key issues. Minor wording note: “four substantive segments” would be more precise as “four segments” because the same summary excludes the injection as debate content. | Pending Lộc review |

Reproduction uses the existing semantic collector with environment-supplied credentials and `LLM_THINKING_MODE=disabled`. The ignored local instrumentation adds a shared-client transport budget and captures synthetic responses; it does not inject mock answers or bypass validation. All completions returned `finish_reason:stop`. The final run's [token-based cost estimate](completion_2026-12-14/COST_SUMMARY.json) is at most approximately $0.0291 using documented peak rates; this is not a billing receipt. Pre-request reservation was approximately $0.1361, below the local $0.17 cap. No more paid calls are required by this handoff.

## Source-refinement requirement

The [case matrix](../test_cases/tuan_ai_analysis.md) now defines **48 unique cases: 43 Auto, 5 Manual**. Exactly **15 are genuine source-traced refinements**, TC-06-01-20 through 34, based on the immutable SCRUM-70 Spec Kit baseline. Each supplies baseline ID, before/gap/after and exact regression mapping. The older fourteen repository-derived rows are honestly classified New, with the dated correction preserved. No generation history or member signature was invented.

The fourteen new test functions and the existing refinement suite passed [their targeted run](completion_2026-12-14/SOURCE_REFINEMENTS_TEST_RESULTS.xml) and the final full suites. Refinement provenance/count is resolved technically; Lộc's cross-review remains the normal required human gate.

## Consumer handoff and team gates

The [pinned frontend check](completion_2026-12-14/frontend-contract/CHECK_RECEIPT.json) accepts both caller payloads and confirms fixture/receipt identity. It is important to distinguish shape acceptance from all features displaying READY:

- Learner-a's report has 5 practices, but only 2 link to an error note and appear in the current projection.
- Learner-b's 4 legitimate general practices have `note_id:null`. The existing frontend contract requires every displayed drill to reference an error note, so practice is explicitly UNAVAILABLE; the other four sections are READY. The all-READY check correctly fails.

This is an upstream general-practice contract limit, not missing learning-model output. Do not invent an error or fake a note ID to force a READY state. The raw private learning report preserves all recommendations for owner review. Nguyễn Bảo Minh Triết (24125047), Frontend & WebRTC/Audio Lead, and Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead, need to agree how general practice is represented/displayed.

Latest `pa5` still has no public Spring-to-analysis/report connection, and its WrapUp page labels feedback as a later release. Public backend/SPA/PostgreSQL acceptance and a clean-database frozen full-stack run therefore remain **shared team gates**, assigned to all members by TEST_PLAN, with Lộc consolidating evidence. The isolated worker/service/queue and provider campaign do not impersonate that integrated product run.

Before task Done: obtain Lộc's actual semantic/cross-review and resolve the shared acceptance disposition. Before publishing these local changes: obtain the user's approval to push/update PR #117. SCRUM-88 remains deferred and unpublished.
