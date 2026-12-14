# PA5 Bug Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-85. Severity and status rules: [TEST_PLAN.md §7](TEST_PLAN.md#7-defect-management). Every failed test case links to at least one bug here. Bugs found and fixed during testing stay listed, with status Verified.

## Bug list
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Bug ID | Title | Severity | Status | Linked test cases | Found by | Fix |
|---|---|---|---|---|---|---|
| BUG-01 | A stranger learns a LOBBY room's state from the ready endpoint | Low | Open | TC-SEC-03 | Lộc, 2026-12-04 | Pending (owner: Tài; Jira SCRUM-99) |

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
- Severity / Status: Low / Open. Owner: Tài (`RoomService`).
- Linked test cases: TC-SEC-03 (automated as `AccessControlTests.tcSec03_strangerLearnsNothingAboutLobbyRoom`, disabled until the fix).
- Environment: `feature/SCRUM-80-backend-access-tests` (PR #96) on `pa5` at `1c81357`; Spring Boot 4.1.2, JDK 21, H2 in PostgreSQL mode.
- Description: `RoomService.ready()` and `unready()` check the room state before they check that the caller has a seat. A signed-in user who is not in the room gets `409 invalid_room_state` instead of 403 or 404, which confirms the room exists and is not yet READY. The room itself is not changed.
- Steps to reproduce:
  1. Learner A creates a room (`POST /api/v1/rooms`); it is in LOBBY.
  2. Learner B, who is not in the room, calls `PUT /api/v1/rooms/{id}/ready` with `{"consent":true,"input":"voice"}`.
- Expected result: 403 (or 404) with "Room is not available", the same as `GET /rooms/{id}` for a stranger.
- Actual result: `409 invalid_room_state`.
- Fix: in `ready()` and `unready()` (both check the state first), call `requireSeat(room, user)` before the state check; then enable the disabled test.
