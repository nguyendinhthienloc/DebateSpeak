# PA5 Test Plan — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-80. Companion: [TESTING_PLAN.md](../testing/TESTING_PLAN.md) (project-wide strategy). This plan covers the Sprint 5 functional test run for PA5 Part A.

## 1. Objectives and scope
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

**Objectives**

1. Show that each selected use case works as its specification says, including alternative and exception flows.
2. Show that the AI features give the expected output for a given input: verdicts, quotes and scores that are grounded in the transcript, with no invented errors or invented sources.
3. Review, correct and extend the test cases Spec Kit generated in PA3 and PA4, and record what changed and why.
4. Find defects before the final demo and track each one to a fix or a known limitation.

**In scope:** functional behaviour of FG-01, FG-03 and FG-04 (built in PA3–PA4) and FG-05 to FG-10 (Build 4), access control between users, and the AI correctness of FG-06 to FG-09.

**Out of scope:** load and soak testing, real classroom user studies, browsers other than Chromium, and native mobile apps. These are described in TESTING_PLAN.md §2.5–2.6 but are not run in PA5.

## 2. Features to be tested
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Each anchor use case gets at least 10 cases (the PA5 minimum is 5 use cases × 10). Members may add cases for other use cases in the same file.

| Feature | Anchor use case | Test case file | Owner | Min. cases |
|---|---|---|---|---|
| FG-03 Rooms | UC-03-01 Create debate room | `test_cases/triet_frontend_flows.md` | Triết | 15 |
| FG-03 Rooms (API) | UC-03-02 Join invited room | `test_cases/tai_backend_api.md` | Tài | 10 |
| FG-05 Transcript | UC-05-01 View speaker-attributed live transcript | `test_cases/khoa_stt_pipeline.md` | Khoa | 10 |
| FG-06 Language (AI) | UC-06-01 Review language corrections | `test_cases/tuan_ai_analysis.md` | Tuấn | 15 |
| FG-08 Fact-check (AI) | UC-08-01 Inspect claim verdicts and evidence | `test_cases/loc_factcheck_security.md` | Lộc | 10 |
| Access control | UC-01-06, UC-03-03, UC-01-08 | `test_cases/loc_factcheck_security.md` | Lộc | 6 |

Total planned: at least 66 cases across at least 5 use cases, two of them AI features.

Final result: the 18 backend cases (API01 to API18) cover several use cases and are not counted for UC-03-02. UC-10-01 (12 cases) is the fifth use case with at least 10 cases.

## 3. Test environment and tools
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Layer | Environment | Tool |
|---|---|---|
| Web (SPA) | Vite dev server on `127.0.0.1:5173`, Chromium, desktop 1280×800 and phone 375×812 | Playwright (`web/tests/`, `npm run test:e2e`), with `web/tests/helpers` mocking the API, LiveKit and the microphone |
| Backend | Spring Boot 4 on Java 17, PostgreSQL 16 | JUnit (`./mvnw test` in `api/authify`), and manual calls with curl or a REST client |
| Python workers | Python 3.11 or later | pytest (`pytest` at the repo root, `pytest.ini`), ruff |
| AI providers | Real keys in a local `.env` (never committed); deterministic fakes when keys are absent | Fakes make AI cases repeatable; at least one real-provider run per AI use case |
| Live audio | Two browser profiles or two machines on LiveKit Cloud, real microphones | Manual, two testers |
| Full stack | `docker compose --profile full up` | Docker Compose |
| CI | GitHub Actions on every PR into `pa5` | `.github/workflows/ci.yml` |

**Execution types.** *Auto* means a Playwright, JUnit or pytest test runs the case and its name is listed in the case. *Manual* means a person follows the steps and records the result. Cases that need two people, a real microphone or a real AI provider are Manual.

## 4. Test case format and IDs
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

ID: `TC-<FG>-<UC>-<nn>`, for example `TC-08-01-03` is the third case of UC-08-01. Access-control cases use `TC-SEC-<nn>`.

| ID | Title | Preconditions | Steps | Test data | Expected result | Type | Origin |
|---|---|---|---|---|---|---|---|

*Origin* is one of: **Generated** (taken from Spec Kit as is), **Refined** (taken from Spec Kit and changed), or **New** (added in PA5). Each file ends with a **Refinement log**: for every Refined case, what the generated version said, what was wrong or missing, and what changed. This log is the evidence for the "reviewed, understood and refined" criterion.

Execution is recorded in each file in a table: ID, execution date, tester, status (**Pass** / **Fail**), actual result (required when it fails), bug ID. Lộc copies these into `TEST_EXECUTION_REPORT.md`.

## 5. Schedule and responsibilities
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Date (2026) | Activity | Who |
|---|---|---|
| 04–06 Dec | Review the generated cases; write each test case file | Each owner |
| 06 Dec | Cross-review of test case files (Lộc reviews A3–A6; Tài reviews A1–A2) | Reviewers |
| 07–09 Dec | First execution run; log bugs in `BUG_REPORT.md` and Jira | Each owner |
| 09–10 Dec | Fix bugs; re-run failed cases | Feature owners |
| 10 Dec | Final run on the frozen `pa5` build; Lộc consolidates the report | All; Lộc |
| 11 Dec | Freeze and submission | Lộc |

Roles: Lộc is the test lead (plan, consolidation, bug triage). Each feature owner writes and runs the cases for their feature and fixes the bugs found in it.

## 6. Entry and exit criteria
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

**Entry** (before a feature's run starts)

1. The feature's PR is merged into `pa5` and CI is green.
2. The feature's spec in `specs/` is merged.
3. Its test case file is reviewed.
4. The environment in §3 starts from a clean database (`docker compose down -v`).

**Exit** (before the freeze)

1. Every planned case has been executed at least once on the final build.
2. No open Critical or High bug. Medium and Low bugs are either fixed or listed as known limitations with a reason.
3. Every failed case links to at least one bug report.
4. Every AI use case has at least one passing run with a real provider, not only with the fakes.
5. The summary counts in `TEST_EXECUTION_REPORT.md` match the case files.

## 7. Defect management
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Bugs are logged in `docs/pa5/BUG_REPORT.md` as `BUG-<nn>` and in Jira as a Bug, with: description, steps to reproduce, expected vs actual result, severity, status, and linked test case IDs.

| Severity | Meaning |
|---|---|
| Critical | Data loss, a security hole, audio or transcription starting without both consents, or the demo flow blocked |
| High | A main flow of a use case fails with no workaround, or AI output is not grounded in the transcript (invented error or source) |
| Medium | An alternative flow fails, or a workaround exists |
| Low | Text, layout or cosmetic issue |

Status: Open → Fixed (with PR link) → Verified (case re-run and passed), or Won't fix (with reason).
