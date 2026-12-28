# PA5 Bug Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-85. Severity and status rules: [TEST_PLAN.md §7](TEST_PLAN.md#7-defect-management). Every failed test case links to at least one bug here. Bugs found and fixed during testing stay listed, with status Verified.

## Bug list
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Bug ID | Title | Severity | Status | Linked test cases | Found by | Fix |
|---|---|---|---|---|---|---|
| BUG-01 | A stranger learns a LOBBY room's state from the ready endpoint | Low | Verified | TC-SEC-03 | Lộc, 2026-12-04 | PR #114 (Jira SCRUM-99) |
| BUG-02 | An empty motion list says the motions could not be loaded | Low | Verified | TC-03-01-07 | Triết, 2026-12-04 | Commit `dda9ff4` (PR #112) |
| BUG-03 | A lost answer to Create room says the room was not created | Medium | Verified | TC-03-01-10, TC-03-01-11 | Triết, 2026-12-04 | Commit `dda9ff4` (PR #112) |
| BUG-04 | The end-debate choices overflow a 320 × 700 screen | Low | Verified | Automated check `web/tests/room-extend.spec.ts` | CI on `pa5`, 2026-12-19 | Merge `e5fbb0b` |
| BUG-05 | The API creates an admin account with a password written in the source code | Critical | Verified on fresh database | Seed check | Lộc, 2026-12-24 | [339b219](https://github.com/nguyendinhthienloc/DebateSpeak/commit/339b219) |
| BUG-06 | Outage test depends on host timer resolution | Low | Verified | Worker outage regression | Codex, 2026-12-28 | Controlled stream retry |
| BUG-07 | Evidence includes an unavailable citation | Medium | Open | TC-08-01-11 | Codex, 2026-12-28 | External source limitation |

## Bug details
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Each bug uses this form:

```
### BUG-nn — <title>
- Severity / Status:
- Linked test cases:
- Environment: branch and commit, browser, provider (fake or real)
- Description:
- Steps to reproduce: 1. … 2. … 3. …
- Expected result:
- Actual result:
- Fix: PR link, or reason for Won't fix
```

### BUG-01 — A stranger learns a LOBBY room's state from the ready endpoint
- Severity / Status: Low / Verified on 2026-12-24.
- Linked test cases: TC-SEC-03 (automated as `AccessControlTests.tcSec03_strangerLearnsNothingAboutLobbyRoom`, enabled since the fix).
- Environment: `feature/SCRUM-80-backend-access-tests` (PR #96) on `pa5` at `1c81357`; Spring Boot 4.1.2, JDK 21, H2 in PostgreSQL mode.
- Description: `RoomService.ready()` and `unready()` check the room state before they check that the caller has a seat. A signed-in user who is not in the room gets `409 invalid_room_state` instead of 403 or 404, which confirms the room exists and is not yet READY. The room itself is not changed.
- Steps to reproduce:
  1. Learner A creates a room (`POST /api/v1/rooms`); it is in LOBBY.
  2. Learner B, who is not in the room, calls `PUT /api/v1/rooms/{id}/ready` with `{"consent":true,"input":"voice"}`.
- Expected result: 403 (or 404) with "Room is not available", the same as `GET /rooms/{id}` for a stranger.
- Actual result: `409 invalid_room_state`.
- Fix: PR #114. `ready()` and `unready()` call `requireSeat(room, user)` before the state check, and the disabled test is enabled.
- Verification: all 8 `AccessControlTests` pass in [CI](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/51509825383). On the running app, `PUT` and `DELETE /rooms/{id}/ready` from a stranger on a LOBBY room both return `403 not_participant`.

### BUG-02 — An empty motion list says the motions could not be loaded
- Severity / Status: Low / Verified.
- Linked test cases: TC-03-01-07.
- Environment: `feature/SCRUM-81-frontend-test-cases`, Chromium, mocked API.
- Description: Create room treated an empty motion list as a failed request, so the message was untrue.
- Steps to reproduce: 1. Make `GET /topics` return `{"topics":[]}`. 2. Open Create room.
- Expected result: "There are no motions to choose from yet, so a room cannot be created."
- Actual result: "The motions could not be loaded."
- Fix: commit `dda9ff4`. The case failed before it and passes after it.

### BUG-03 — A lost answer to Create room says the room was not created
- Severity / Status: Medium / Verified.
- Linked test cases: TC-03-01-10, TC-03-01-11.
- Environment: `feature/SCRUM-81-frontend-test-cases`, Chromium, mocked API.
- Description: when the answer to `POST /rooms` was lost or unreadable, the page said the room was not created. The room may exist, so the message invited the learner to create a second one.
- Steps to reproduce: 1. Open Create room. 2. Abort the `POST /rooms` answer, or return a body that is not a room. 3. Press Create room.
- Expected result: "We could not confirm the room was created. If it was, it closes by itself in 30 minutes."
- Actual result: "The room could not be created. Try again."
- Fix: commit `dda9ff4`. Both cases failed before it and pass after it.

### BUG-04 — The end-debate choices overflow a 320 × 700 screen
- Severity / Status: Low / Verified.
- Linked test cases: none. Found by the automated check "at 320 × 700 the four end choices and the card fit a phone, even with a long name".
- Environment: `pa5` at `794eef4`, Playwright, Chromium.
- Description: with a long partner name, the live stage was taller than a 320 × 700 screen, so the page scrolled.
- Steps to reproduce: 1. Open a live room at 320 × 700 with a long partner name. 2. Press End debate.
- Expected result: the page fits the screen without scrolling.
- Actual result: the page was higher than the screen ([run 50506822079](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/50506822079): 347 passed, 1 failed).
- Fix: gone after merge `e5fbb0b` ([run 51509825383](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/51509825383): 454 passed). The exact commit that fixed it was not traced.

### BUG-05 — The API creates an admin account with a password written in the source code
- Severity / Status: Critical / Verified on a fresh database. Owner: Tài (`AuthService`).
- Linked test cases: none. Found by code reading.
- Environment: `pa5` at `ea2e66d`.
- Description: `AuthService.initMockData()` runs at every start, in every environment. It creates one learner and one admin account whose passwords are in the public repository. On a public deployment anyone could sign in as admin. Only local stacks have been used so far.
- Steps to reproduce: 1. Start the API on an empty database. 2. Sign in with the seeded admin account.
- Expected result: seed accounts exist only in a development profile, or take their password from an environment variable.
- Actual result: the admin account is always created with the fixed password.
- Fix and retest: commit `339b219` requires a configured seed password. On 2026-12-28 Codex started the Spring API at `3fc0f87` with a temporary learner password and an empty admin seed setting on a fresh PostgreSQL 16 database. The users table contained zero entries for the built-in admin after startup. Existing databases still require a separate check for previously seeded accounts.

### BUG-06 — The long-outage test used elapsed time to estimate lost frames
*Performed by: Codex for Nguyễn Anh Khoa (24125058) | Reviewed by: pending | Edited by: Codex*

- Severity and status: Low, verified on 2026-12-28. Affected file: `tests/unit/test_transcription_worker.py`.
- Reproduction: run `test_a_long_outage_keeps_only_the_newest_sound` on Windows at `3fc0f87`. The fake microphone sleeps for 1 ms between frames and the adapter retries after 50 ms.
- Expected: the outage should last longer than the three-frame buffer. Actual: 117 of 120 frames were delivered on the first run. The original assertion required fewer than 110. The same test failed in isolation and in the second suite run.
- Fix: block the retry until the final frame has arrived, then require exactly the last three frames and their original timestamps. Production code is unchanged.
- Retest: the targeted test passed and the full Python run passed with two skips. This simulated check does not establish live reconnect behavior.

### BUG-07 — A source returned by search is no longer available
*Performed by: Codex for Nguyễn Anh Khoa (24125058) | Reviewed by: pending | Edited by: Codex*

- Severity and status: Medium, open. Test case TC-08-01-11. The user can inspect other sources, but cannot independently verify every citation.
- Reproduction: on 28 December 2026 at `3fc0f87`, run the water boiling point and Great Wall claims from TC-08-01-01 and 02 through the production DeepSeek adapter and Tavily. Request each returned URL with redirects enabled and compare the snippet with the page text. Search rankings can change, so the [original seven URLs and outcomes](TC-08-01-11.json) are preserved.
- Expected: both verdicts match the case definitions and all cited pages open with supporting text.
- Actual: both verdicts matched. Four requests returned HTTP 200, two encountered connection errors and the oreateai.com page returned HTTP 410. Only one successful response contained the full normalized snippet. Formatting or dynamically rendered text could explain the other mismatches. HTTP 410 alone fails the case.
- Known limitation: search results can outlive the source page. The test does not show that the model invented a source. Use an accessible alternative and review the relevant passage before relying on a verdict. Retest both claims after addressing source availability.
