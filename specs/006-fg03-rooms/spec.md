# Feature Specification: FG-03 Room & Live Session Management (PA4 Part E)
*Performed: Nguyễn Anh Khoa (24125058) | Reviewed: Trần Lê Anh Tuấn (24125107) | Edited: Nguyễn Anh Khoa (24125058)*

Created: 2026-11-24. Feature: `006-fg03-rooms`. Status: In Progress.
Target Build: Build 2 / Build 3 Integration (PA4 Increment 2).
Companion Docs: [SOFTWARE_ARCHITECTURE_SPEC.md](../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md) (§6), [G1_SPEC_BUILD1.md](../../docs/architecture/G1_SPEC_BUILD1.md).

---

## 1. Executive Summary & Problem Formulation

In spoken educational debate, unstructured voice rooms or ad-hoc video conferences create chaotic turn-taking, lack role accountability, and fail to enforce competitive debate formats.

**FG-03 (Room & Live Session Management)** provides the deterministic lifecycle controller for debate matches. It enables authenticated learners to create private debate rooms with an 8-character uppercase invite code, select debate motions and sides (Affirmative vs. Negative), match with an opponent, coordinate mutual readiness in a lobby, and transition cleanly into live debate sessions while strictly rejecting unauthorized third-party interlopers with HTTP 409 Conflict.

---

## 2. User Scenarios & Acceptance Criteria

### US1 — Create Debate Room as Host (P1)
**User Story:** As an authenticated debater, I want to create a debate room with a chosen motion and stance so that I can invite an opponent to practice with me.

* **Acceptance Criteria (AC-1.1):** Send `POST /api/v1/rooms` with `topic_id` from the topic list, `format` (FREE_FLOW or TIMED_TURNS), `duration_minutes` (5, 10, 15 or 20) and `side` (FOR, AGAINST or RANDOM). The response contains an eight-character `code`.
* **AC-1.2:** A new LOBBY has one creator seat. RANDOM resolves when a guest joins.
* **AC-1.3:** Response returns `201 Created` with room ID, invite code, host identity, topic metadata, and initial state.

### US2 — Join Debate Room via Invite Code (P1)
**User Story:** As an invited debater, I want to join an existing room using an 8-character invite code so that I can enter the lobby and take the opposing stance.

* **Acceptance Criteria (AC-2.1):** Submit `{"code":"ABCD2345"}` to `POST /api/v1/rooms/join` using an actual room code.
* **AC-2.2:** A guest joining an open LOBBY takes the opposite side (FOR or AGAINST).
* **AC-2.3:** The second seat moves the room to READY. Each participant still needs to consent and choose an input.
* **AC-2.4:** Response returns `200 OK` with full room details and participant identities.

### US3 — Mutual Readiness & Debate Trigger in Lobby (P1)
**User Story:** As a debater in the lobby, I want to review the selected motion, see my opponent's status, and toggle my "Ready" status so that the debate starts only when both sides are prepared.

* **Acceptance Criteria (AC-3.1):** Each seat sends `PUT /api/v1/rooms/{id}/ready` with `{"consent":true,"input":"VOICE"}` or input TYPE. Missing consent returns 422.
* **AC-3.2:** With one ready seat the room stays READY. Withdraw with `DELETE /api/v1/rooms/{id}/ready`.
* **AC-3.3:** Two ready seats move the room to LIVE and create the session.
* **AC-3.4:** The snapshot provides `started_at` three seconds ahead for the countdown. No separate start request is needed.

### US4 — Room Closure & Lifecycle Termination (P2)
**User Story:** As a debater or system administrator, I want completed or abandoned rooms to terminate cleanly so that system resources are released.

* **Acceptance Criteria (AC-4.1):** When the debate timer elapses or both debaters conclude their speeches, the room transitions from `LIVE` to `ENDED`.
* **AC-4.2:** A departing guest before LIVE returns the room to LOBBY. Creator cancellation or expiry of an empty guest slot ends the room as CANCELLED.
* **AC-4.3:** Tokens and new turns require LIVE.
* **AC-4.4:** The server closes expired lobbies and debates whose time is up by itself, within 15 seconds, also when nobody has the room open. Its report then starts as usual. If the time ran out more than a day ago, the report starts only when a debater asks for it.
* **AC-4.5:** Ending a room never waits for LiveKit. The calls that remove people from the audio start after the change is saved.

## 3. Edge cases

1. Join requires LOBBY. A subsequent attempt after the second seat joins returns 409 `room_unavailable`. An existing creator joining their own open lobby receives the existing snapshot.
2. A missing room code returns 404. An expired lobby is unavailable. Verify persistence across requests separately.
3. Readiness requires membership before the READY state check. A stranger must not learn whether a room is READY.
4. The usual sequence is LOBBY → READY → LIVE → ENDED. A guest departure can reverse READY to LOBBY before the session begins.

---

## 4. REST API Contract & Data Schema

### 4.1. Endpoints

| Method | Endpoint | Auth | Success | Errors | Description |
|---|---|---|---|---|---|
| `POST` | `/api/v1/rooms` | Bearer JWT | `201 Created` | 400, 401 | Create room, generate 8-char invite code |
| `POST` | `/api/v1/rooms/join` | Bearer JWT | `200 OK` | 400, 401, 404, 409 | Join room with invite code |
| `POST` | `/api/v1/rooms/lookup` | Bearer JWT | 200 | 401, 404, 409 | Preview by code |
| `PUT` | `/api/v1/rooms/{id}/ready` | Bearer JWT | 200 | 401, 403, 404, 409, 422 | Consent and choose input |
| `DELETE` | `/api/v1/rooms/{id}/ready` | Bearer JWT | 200 | 401, 403, 404, 409 | Withdraw readiness |
| `GET` | `/api/v1/rooms/{id}` | Bearer JWT | `200 OK` | 401, 403, 404 | Poll or fetch current room & debater status |
| `POST` | `/api/v1/rooms/{id}/leave` | Bearer JWT | `200 OK` | 401, 404 | Leave before LIVE |
| `POST` | `/api/v1/rooms/{id}/cancel` | Bearer JWT | 200 | 401, 403, 404, 409 | Cancel before LIVE |
| `POST` | `/api/v1/rooms/{id}/end` | Bearer JWT | 200 | 401, 403, 404, 409 | End live debate |
| `POST` | `/api/v1/rooms/{id}/token` | Bearer JWT | 200 | 401, 403, 404, 409, 503 | LiveKit access |
| `GET` | `/api/v1/rooms/{id}/turns` | Bearer JWT | 200 | 401, 403, 404 | Read turns |
| `POST` | `/api/v1/rooms/{id}/turns` | Bearer JWT | 200 | 401, 403, 404, 409, 422 | Submit text |

### 4.2. Persistence

Spring JPA maps room code, status and timing in `RoomEntity`. Each `RoomParticipantEntity` stores one seat, including its side, readiness and input. `DebateSessionEntity` identifies the session. See [the entity mappings](../../api/authify/src/main/java/org/debatespeak/authify/entity/) for field definitions.
