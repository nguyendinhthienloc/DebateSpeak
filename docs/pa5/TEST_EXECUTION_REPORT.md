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
| FG-08 Fact-check (AI) | UC-08-01 | `test_cases/loc_factcheck_security.md` | 12 | 10 | 10 | 0 |
| Access control | UC-01-06, UC-03-03, UC-01-08 | `test_cases/loc_factcheck_security.md` | 7 | 6 | 5 | 1 |
| **Total** | | | **19** | **16** | **15** | **1** |

Features tested: — of 6 planned. The PA5 minimum is 50 cases across 5 use cases with at least 10 each.

## 2. Execution matrix
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Copied from each case file's execution record. Failed cases link to a bug.

| Test case ID | Execution date | Tester | Status | Actual result (required if Fail) | Bug |
|---|---|---|---|---|---|
| TC-08-01-01 … 10 | 2026-12-04 | Lộc | Pass | Fake providers, `tests/unit/test_fact_check.py` on PR #94 | — |
| TC-SEC-01 | 2026-12-04 | Lộc | Pass | 403, no room details | — |
| TC-SEC-02 | 2026-12-04 | Lộc | Pass | 403, no token | — |
| TC-SEC-03 | 2026-12-04 | Lộc | Fail | 409 `invalid_room_state` for a LOBBY room instead of 403/404 | BUG-01 |
| TC-SEC-04 | 2026-12-04 | Lộc | Pass | 403 on both admin calls | — |
| TC-SEC-05 | 2026-12-04 | Lộc | Pass | 404; B's session kept | — |
| TC-SEC-06 | 2026-12-04 | Lộc | Pass | 401 without token and with a tampered token | — |

## 3. Automated regression baseline
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Run by GitHub Actions on 2026-12-03 ([run 47187020814](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/47187020814), commit `0c869e0`, `pa5` plus the CI change in PR #92). These suites protect features built in PA3 and PA4; they are evidence for the functional cases above, not a replacement for them.

| Suite | Tool | Tests | Passed | Failed |
|---|---|---|---|---|
| Web (mock API, mock LiveKit, fake microphone) | Playwright, Chromium | 238 | 238 | 0 |
| Python adapters and workers | pytest | 167 | 167 | 0 |
| Spring Boot backend | JUnit | 1 | 1 | 0 |
| Spring Boot access control (PR #96, local run 2026-12-04) | JUnit + MockMvc, H2 | 7 | 6 | 0 (1 skipped: BUG-01) |

Playwright tests per file: auth 52, room-audio-settings 19, room-agree 14, room-live 14, account-management 13, room-type 13, home 11, room-invite 11, register-steps 10, room-audio 10, room-routes 9, auth-stage 8, room-page 8, account-refinement 7, room-create 7, room-rules 7, room-wrap 7, scaffold 7, welcome 5, recovery 4, room-session 2.

With FG-08 (PR #94) the pytest suite has 192 tests, all passing (run locally on 2026-12-04 in a clean virtual environment).

**Gaps found in the baseline**

1. **The backend had one automated test**, which only checks that the application starts. PR #96 adds the first API-level tests (access control, TC-SEC-01 to 06), and the first run found BUG-01. Room lifecycle, readiness and token success paths are still untested at the API level; Tài's cases (SCRUM-82) cover them by hand.
2. **The web tests never reach the real backend.** All 238 run against `web/tests/helpers` mocks, so they show the UI follows `web/API_CONTRACT.md`, not that the API does.
3. **Live audio is only tested with fakes.** Two-person runs on LiveKit Cloud are manual cases.
