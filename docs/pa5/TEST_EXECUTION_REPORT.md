# PA5 Test Execution and Test Summary Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-85. Plan: [TEST_PLAN.md](TEST_PLAN.md). Bugs: [BUG_REPORT.md](BUG_REPORT.md). The 24 December baseline at `ea2e66d` includes results from earlier builds. The update on 28 December adds the real room check at `3fc0f87` and a separate regression run. The review of this update is pending.

## 1. Test summary per feature
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

This section is the test summary report. It covers 9 feature areas (the rows below) and 130 test cases.

| Feature | Use case | Case file | Cases | Executed | Passed | Failed | Awaiting review |
|---|---|---|---|---|---|---|---|
| FG-03 Rooms (web) | UC-03-01 | `test_cases/triet_frontend_flows.md` | 17 | 17 | 17 | 0 | 0 |
| Transcript, report, progress (web) | UC-05-02, UC-10-01, UC-10-03, UC-10-04 | `test_cases/triet_frontend_flows.md` | 12 | 11 | 11 | 0 | 0 |
| Backend API and privacy | API01 to API18 | `test_cases/tai_backend_api.md` | 18 | 18 | 18 | 0 | 0 |
| FG-05 Transcript | UC-05-01 | `test_cases/khoa_stt_pipeline.md` | 12 | 10 | 10 | 0 | 0 |
| FG-06 Speaking metrics | UC-06-02 | `test_cases/khoa_stt_pipeline.md` | 4 | 4 | 4 | 0 | 0 |
| FG-06 Language (AI) | UC-06-01 | `test_cases/tuan_ai_analysis.md` | 34 | 34 | 33 | 0 | 1 |
| FG-07 to FG-10 (AI) | UC-07-01, UC-08-01, UC-09-01, UC-10-01 | `test_cases/tuan_ai_analysis.md` | 14 | 14 | 10 | 0 | 4 |
| FG-08 Fact-check (AI) | UC-08-01 | `test_cases/loc_factcheck_security.md` | 12 | 11 | 10 | 1 | 0 |
| Access control | UC-01-06, UC-03-03, UC-01-08 | `test_cases/loc_factcheck_security.md` | 7 | 7 | 7 | 0 | 0 |
| **Total** | | | **130** | **126** | **120** | **1** | **5** |

Results are the latest run of each case. Four cases failed on their first run and pass after a fix: TC-SEC-03 (BUG-01), TC-03-01-07 (BUG-02), TC-03-01-10 and TC-03-01-11 (BUG-03). "Awaiting review" means a real provider produced an output, but no person has judged yet whether it is correct.

**Use cases with at least 10 cases:** UC-03-01 (17), UC-05-01 (12), UC-06-01 (34), UC-08-01 (14: 12 from Lộc, 2 from Tuấn) and UC-10-01 (12: 7 from Triết, 5 from Tuấn). This meets the minimum of five. The 18 backend cases are not mapped to use-case IDs, so UC-03-02 is not counted.

**ID clash:** Triết's and Tuấn's files both use TC-10-01-01 to TC-10-01-05 for different cases. This report always names the file or the owner with those IDs.

## 2. Execution matrix
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Copied from each case file's execution record. The case files hold the full detail.

| Test case ID | Execution date | Tester | Status | Actual result (required if Fail) | Bug |
|---|---|---|---|---|---|
| TC-03-01-01 … 06, 08, 09, 12 … 16 | 2026-12-04 | Triết | Pass | — | — |
| TC-03-01-07 | 2026-12-04 | Triết | Fail, then Pass | An empty list said "The motions could not be loaded." | BUG-02 |
| TC-03-01-10, 11 | 2026-12-04 | Triết | Fail, then Pass | A lost or unreadable answer said the room could not be created | BUG-03 |
| TC-03-01-17 | 2026-12-28 | Codex for Khoa | Pass | Chromium showed the same eight-character invite after reload. Authenticated GET returned LOBBY with one participant and a 30-minute expiry on PostgreSQL 16. | — |
| TC-10-01-01 … 06, TC-10-04-01, TC-05-02-01, 02, TC-10-03-01, 02 (Triết) | 2026-12-04 | Triết | Pass | Fixed answers and the mock's sample report | — |
| TC-10-01-07 (Triết) | — | Triết | Not run | Manual, needs a real report | — |
| API01 … API18 | 2026-12-23 | See case file | Pass | 17 automated tests, no skips | — |
| TC-05-01-01 … 10 | 2026-12-22 | Automated (pytest) | Pass | — | — |
| TC-05-01-11, 12 | — | Khoa | Not run | Two people with real microphones, LiveKit Cloud and a real speech key | — |
| TC-06-02-01 … 04 | 2026-12-22 | Automated (pytest) | Pass | — | — |
| TC-06-01-01 … 18, 20 … 34 | 2026-12-06 to 2026-12-14 | Codex for Tuấn | Pass | — | — |
| TC-07-01-01, TC-08-01-T01, TC-09-01-01 … 04, TC-10-01-01 … 04 (Tuấn) | 2026-12-06 | Codex for Tuấn | Pass | Scripted providers | — |
| TC-06-01-19, TC-07-01-02, TC-08-01-T02, TC-09-01-05, TC-10-01-05 (Tuấn) | 2026-12-14 | Codex for Tuấn | Awaiting review | Real DeepSeek and Tavily run finished; Lộc has not judged the outputs yet ([details](tuan/LOCAL_COMPLETION_2026-12-14.md)) | — |
| TC-08-01-01 … 10 | 2026-12-04, rerun 2026-12-24 | Lộc, CI | Pass | Fake providers | — |
| TC-08-01-11 | 2026-12-28 | Codex for Khoa | Fail | DeepSeek and Tavily returned Supported and Contradicted respectively. One of seven links returned HTTP 410 and two connections failed. | BUG-07 |
| TC-08-01-12 | — | Lộc | Not run | Needs a real report with claims | — |
| TC-SEC-01, 02, 04, 05, 06 | 2026-12-04, rerun 2026-12-24 | Lộc, CI | Pass | — | — |
| TC-SEC-03 | 2026-12-04 | Lộc | Fail | 409 `invalid_room_state` for a LOBBY room instead of 403 or 404 | BUG-01 |
| TC-SEC-03 (rerun) | 2026-12-24 | Lộc, CI | Pass | 403 after PR #114 | BUG-01 |
| TC-SEC-07 | 2026-12-24 | Lộc | Pass | 403 for a third account on the feedback of an ended debate | — |

## 3. Automated regression baseline
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Run by GitHub Actions on 2026-12-24 on `pa5` at `ea2e66d` ([run 51509825383](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/51509825383)). All six jobs passed.

| Suite | Tool | Passed | Failed | Skipped |
|---|---|---|---|---|
| Web (mock API, mock LiveKit, fake microphone) | Playwright, Chromium | 454 | 0 | 0 |
| Python adapters and workers | pytest | 466 | 0 | 3 |
| Spring Boot backend | JUnit | 16 | 0 | 2 |

At the start of the sprint (2026-12-03, [run 47187020814](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/47187020814)) the same suites had 238, 167 and 1 tests.

**Local run of the full app, 2026-12-24.** The web app, API, PostgreSQL, Redis and analysis service were started with Docker Compose. Two accounts signed in, joined by code, gave consent, held a typed debate, ended it and opened the transcript and the report page. The language model was an offline stub, so four of the five report sections said they could not be made. Voice, live captions and email were not tested in this run.

**Limits of this evidence**

1. **The web tests never reach the real backend.** They show that the pages follow `web/API_CONTRACT.md`, not that the API does.
2. **Live voice has not been accepted.** TC-05-01-11 and 12 need two people with microphones.
3. **AI correctness has not been judged by a person.** The five provider cases have outputs but no human decision.
4. **The exit criteria in the test plan are not all met:** four cases are unexecuted and five provider cases await human review. BUG-05 was verified on a new database. The full manual matrix has not been repeated on this revision.

## 4. Local verification on 28 December 2026
*Performed by: Codex for Nguyễn Anh Khoa (24125058) | Reviewed by: pending | Edited by: Codex*

The working tree was based on `3fc0f87`. Suite counts below include individual assertions grouped into the use cases above. They do not add cases to the denominator of 130.

| Check | Observed result |
|---|---|
| Python workers and adapters | 592 passed, 2 skipped, 4 warnings after correcting the test timing defect in BUG-06. The earlier run had 591 passes and one failure. |
| Spring Boot, Maven offline test | 105 tests including 3 skips. No failures or errors. The PostgreSQL migration test and two speech integration tests were skipped. |
| Web | TypeScript and Vite production build completed. ESLint ran without reported violations. |
| Room creation and persistence | Playwright drove Chromium through local Vite, Spring Boot and a new PostgreSQL 16 instance. A seeded learner signed in, created a room and reloaded the page. The visible invite matched the creation response and a separate authenticated GET. |
| Account seeding | Without an admin seed password, the new database had zero built-in admin accounts. See BUG-05. |

The room check used no media and made no provider requests. A separate live FG-08 test returned both expected verdicts but failed the source availability criterion. See [the seven source checks](TC-08-01-11.json) and BUG-07. The [provider run](tuan/completion_2026-12-14/REAL_PROVIDER_RESULTS.json) and [human assessment form](tuan/completion_2026-12-14/HUMAN_REVIEW_PENDING.json) cover eight criteria across five cases. Use the completed run for review. An earlier run in the separate live-provider directory had blocked learning synthesis.
