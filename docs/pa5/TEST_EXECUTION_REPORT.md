# PA5 Test Execution Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-85. Plan: [TEST_PLAN.md](TEST_PLAN.md). Bugs: [BUG_REPORT.md](BUG_REPORT.md). Status: **in progress**. The functional run (sections 2–3) is filled in as each member records results in their case file.

## 1. Test summary per feature
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Feature | Use case | Case file | Cases | Executed | Passed | Failed |
|---|---|---|---|---|---|---|
| FG-03 Rooms (web) | UC-03-01 | `test_cases/triet_frontend_flows.md` | — | — | — | — |
| FG-03 Rooms (API) | UC-03-02 | `test_cases/tai_backend_api.md` | — | — | — | — |
| FG-05 Transcript | UC-05-01 | `test_cases/khoa_stt_pipeline.md` | — | — | — | — |
| FG-06 Language (AI) | UC-06-01 | `test_cases/tuan_ai_analysis.md` | — | — | — | — |
| FG-08 Fact-check (AI) | UC-08-01 | `test_cases/loc_factcheck_security.md` | 12 | 0 | 0 | 0 |
| Access control | UC-01-06, UC-03-03, UC-01-08 | `test_cases/loc_factcheck_security.md` | 7 | 0 | 0 | 0 |
| **Total** | | | **19** | **0** | **0** | **0** |

Features tested: — of 6 planned. The PA5 minimum is 50 cases across 5 use cases with at least 10 each.

## 2. Execution matrix
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Copied from each case file's execution record. Failed cases link to a bug.

| Test case ID | Execution date | Tester | Status | Actual result (required if Fail) | Bug |
|---|---|---|---|---|---|

## 3. Automated regression baseline
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Run by GitHub Actions on 2026-12-03 ([run 47187020814](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/47187020814), commit `0c869e0`, `pa5` plus the CI change in PR #92). These suites protect features built in PA3 and PA4; they are evidence for the functional cases above, not a replacement for them.

| Suite | Tool | Tests | Passed | Failed |
|---|---|---|---|---|
| Web (mock API, mock LiveKit, fake microphone) | Playwright, Chromium | 238 | 238 | 0 |
| Python adapters and workers | pytest | 167 | 167 | 0 |
| Spring Boot backend | JUnit | 1 | 1 | 0 |

Playwright tests per file: auth 52, room-audio-settings 19, room-agree 14, room-live 14, account-management 13, room-type 13, home 11, room-invite 11, register-steps 10, room-audio 10, room-routes 9, auth-stage 8, room-page 8, account-refinement 7, room-create 7, room-rules 7, room-wrap 7, scaffold 7, welcome 5, recovery 4, room-session 2.

With FG-08 (PR #94) the pytest suite has 192 tests, all passing (run locally on 2026-12-04 in a clean virtual environment).

**Gaps found in the baseline**

1. **The backend has one automated test**, which only checks that the application starts. Authentication, rooms, readiness, LiveKit tokens and admin actions have no API-level tests, so a backend regression would pass CI. The access-control cases (TC-SEC-01 to 07) and Tài's cases (SCRUM-82) are manual for this reason.
2. **The web tests never reach the real backend.** All 238 run against `web/tests/helpers` mocks, so they show the UI follows `web/API_CONTRACT.md`, not that the API does.
3. **Live audio is only tested with fakes.** Two-person runs on LiveKit Cloud are manual cases.
