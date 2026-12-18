# Backend API contract

Everything the web app calls on the server, in one file: accounts (FG-01), rooms
(FG-03, FG-04), and the calls the frontend already makes that the server has not
built yet (FG-05 to FG-10, moderation, motions, history).

Merged on 2026-12-14 from four files, which still exist:
[fg01-auth-contract.md](fg01-auth-contract.md), [fg01-accounts-guide.md](fg01-accounts-guide.md),
`web/API_CONTRACT.md` and `web/AI_HANDOFF.md` (the last one is on
`feature/SCRUM-xx-ai-handoff`, not yet on `pa5`). Where they disagree, the frontend's
type guards decide: `web/src/auth/contracts.ts` and `web/src/rooms/contracts.ts`.

Backend owner: Tài. Section 5 is a request, not an agreement, until Tài confirms.

## 1. Status on `pa5` (2026-12-14)

"Server" means a route in `api/authify` on `pa5`. "Frontend" means the web code
that calls it is merged into `pa5`; otherwise the branch that carries it is named.

| Area | Endpoints | Server | Frontend |
| --- | --- | --- | --- |
| Accounts | `/auth/*`, `/users/me`, `/admin/users/*` (section 3) | Built | On pa5 |
| Rooms | `/topics`, `/rooms`, lookup, join, ready, leave, cancel, end, token, turns (section 4) | Built | On pa5 |
| Concede | `end` with `CONCEDED` | **Refused** (`RoomService.end` accepts `MANUAL` and `DISCONNECT` only) | **On pa5** (PR #100) |
| More time | `POST /rooms/{id}/extension` | Missing | On pa5 (PR #101) |
| Debate history | `GET /me/debates` | Missing | `feature/SCRUM-xx-debate-history` |
| Abuse reports | `/rooms/{id}/reports`, `/admin/reports*` | Missing | `feature/SCRUM-xx-report-problem` |
| Motions | `/admin/topics`, `POST /topics`, `PATCH /topics/{id}` | Missing | `feature/SCRUM-xx-topics` |
| Captions, transcript | `captions` field, `GET /rooms/{id}/transcript` | Missing | `feature/SCRUM-xx-transcript` |
| Report | `/rooms/{id}/feedback`, `…/retry`, `…/transcript/{line_id}/flag` | Missing in `api/authify`; the analysis service exists (section 6.5) | `feature/SCRUM-xx-feedback-report` |
| Progress | `GET /me/progress` | Missing | `feature/SCRUM-xx-progress-trends` |
| Fact-check panel | `/rooms/{id}/fact-check` | Missing (PR #93, not merged) | PR #93 |

Until the server has a row, the page hides or explains it (a missing field or a 404),
so each backend change can merge before or after its frontend. **The exception is
Concede:** it is on `pa5` and the server refuses it, so today the button always
answers "Conceding did not work" (question 1).

## 2. Connect

- Prefix `/api/v1`. The frontend reads `VITE_API_BASE_URL` from the repo-root `.env`
  (for example `http://localhost:8000/api/v1`); the default is `/api/v1` on the same origin.
- Every request: JSON, `Accept: application/json`, `X-DebateSpeak-Client: web`,
  `credentials: include`. A body adds `Content-Type: application/json`.
  Every signed-in call adds `Authorization: Bearer <access token>`.
- CORS for a separate origin: the exact frontend origin (no `*`), credentials,
  methods `GET, POST, PUT, PATCH, DELETE` (Ready uses `PUT`), and headers
  `Content-Type`, `Authorization`, `X-DebateSpeak-Client`.
  `SecurityConfig.java` allows `http://localhost:5173`; add the deployed origin.
- The frontend gives up after 15 seconds.
- **A 401 on a Bearer request signs the user out.** Use it only for a missing or bad
  token, never for "wrong password" on a signed-in call.
- The UI never shows server message text. It reads the status, and a few `code` values
  named below. `{"code":"room_full"}` is enough as an error body.

## 3. Accounts (FG-01)

Built in `api/authify` and verified end to end on 2026-11-14 (JDK 17, PostgreSQL 16,
real browser; [record](../../specs/002-fg01-accounts/tasks.md)). Frontend calls:
`web/src/auth/api.ts`.

### 3.1 Endpoints

| Method and path | Auth | Body | Success | Errors the UI handles |
| --- | --- | --- | --- | --- |
| `POST /auth/register` | none | `email`, `password`, `cefr_level`, optional `display_name` | **201** User | 409 email taken, 422, 429 |
| `POST /auth/login` | none | `email`, `password` | 200 Login | 401, 403 suspended, 422, 429 |
| `POST /auth/forgot-password` | none | `email` | **202** `{"status":"accepted"}` | 422, 429 |
| `POST /auth/resend-verification` | none | `email` | **202** `{"status":"accepted"}` | 422, 429 |
| `POST /auth/verify-email` | none | `email`, `code` | 200 `{"status":"verified"}` | 400/401/410, 422, 429 |
| `POST /auth/reset-password` | none | `email`, `code`, `password` (the new one) | 200 `{"status":"reset"}` | 400/401/410, 422, 429 |
| `POST /auth/refresh` | refresh cookie | none | 200 Login, new cookie | 401 no or bad cookie |
| `POST /auth/logout` | refresh cookie | none | **204**, cookie cleared | 204 even with no cookie |
| `GET /users/me` | Bearer | none | 200 Profile | 401 |
| `PATCH /users/me` | Bearer | any of `display_name`, `native_language`, `goals`, `cefr_level` | 200 Profile | 401, 422 |
| `DELETE /users/me` | Bearer | `{"password"}` | **202** `{"status":"scheduled"}` | **403** wrong password, 401, 429 |
| `GET /auth/sessions` | Bearer + refresh cookie | none | 200 `{"sessions":[Session]}` | 401 |
| `DELETE /auth/sessions/{id}` | Bearer | none | **204** | 401, 404 already ended |
| `GET /admin/users?email=` | Bearer, admin | none | 200 AdminUser | 401, 403, 404 |
| `POST /admin/users/{id}/suspend` | Bearer, admin | `{"reason"}` | 200 AdminUser | 401, 403, 404, 422 |
| `POST /admin/users/{id}/reactivate` | Bearer, admin | none | 200 AdminUser | 401, 403, 404 |

The frontend checks the **exact** success status: a 200 where 201, 202 or 204 is
expected shows as "unexpected response", and so does any body that fails the type
guards in `web/src/auth/contracts.ts` (`isUserResponse`, `isTokenResponse`,
`isProfileResponse`, `isSessionList`, `isAdminUser`).

### 3.2 Shapes

Login (also the answer to `/auth/refresh`). Register returns only the `user` object.

```json
{
  "access_token": "eyJ...",
  "token_type": "bearer",
  "expires_in": 900,
  "user": {
    "id": "d817b684-08e9-49c0-806a-a045fb7f060c",
    "email": "learner@example.com",
    "display_name": "Linh",
    "cefr_level": "B1",
    "created_at": "2026-11-14T08:00:00Z",
    "role": "LEARNER"
  }
}
```

- `role`: `LEARNER` or `ADMIN`. Optional (missing means learner), but send it: only
  `ADMIN` sees Manage accounts.
- Profile: the User plus `native_language` (`null` or 1–64 characters) and `goals`
  (0–5 strings of 1–120 characters, never `null`). The UI sends all four editable
  fields, trimmed; treat PATCH as partial anyway. Reject `email` and `role` with 422.
- Session: `{"id","created_at","last_used_at","device","current"}`. `id` is the refresh
  family id. `device` is `null` or up to 120 characters derived from the User-Agent;
  never return the raw User-Agent or IP. `current` is true for this request's cookie.
- AdminUser: `{"id","email","display_name","role","is_suspended","created_at"}`.

### 3.3 Field rules

- **Email:** a valid address, up to 254 characters.
- **Password:** 12–128 Unicode characters; keep spaces exactly as typed.
- **Display name:** not blank, up to 80 characters; `Learner` when omitted.
- **Level:** `A2`, `B1`, `B2` or `C1`. The frontend defaults to `B1`.
- **Code:** 6–128 characters. The server controls expiry and single use.
- **User:** UUID `id`; UTC `created_at` ending in `Z` or `+00:00`.
- **Token:** not empty, no whitespace; `expires_in` in seconds, above 0 and at most 2,147,483.

### 3.4 Errors

| Status | Meaning |
| --- | --- |
| 401 | Wrong sign-in details, or a missing or bad token |
| 403 | `{"code":"account_suspended"}` on login; anything on a wrong delete password |
| 409 | Email already registered |
| 400 / 401 / 410 | Bad or expired verification or reset code |
| 422 | Invalid fields |
| 429 | Too many attempts |
| 5xx | Service failure |

422 body (a `detail[].loc` list also works):

```json
{ "code": "validation_error", "detail": "Invalid input",
  "errors": [{ "field": "email", "message": "Invalid email" }] }
```

Field names the UI maps: `email`, `password`, `display_name`, `cefr_level`, `code`,
`native_language`, `goals`, `reason`.

### 3.5 Tokens and sessions

| Token | Where it lives | Lifetime |
| --- | --- | --- |
| Access JWT | Response body only; the frontend keeps it in memory | `expires_in` (spec: 15 minutes) |
| Refresh token | `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` cookie, never read by the frontend | server's choice (for example 14 days) |

- Page load calls `/auth/refresh` exactly once: 200 restores the session, anything else
  means signed out. The frontend refreshes a minute before expiry, one call at a time,
  and refreshes first when a token has already expired (a computer that slept).
- **Rotation:** each refresh consumes the old token. Allow about 10 s of reuse before
  treating it as theft, or two tabs reloading together sign the user out.
- **CSRF:** `/auth/refresh` and `/auth/logout` reject a request without
  `X-DebateSpeak-Client: web` or from an unexpected `Origin`.
- One session in the UI is one refresh-token family.

### 3.6 Required server behaviour

- **Code requests** return the same 202 for known and unknown emails.
- **Reset password** revokes every refresh family of that user. A verification code
  never passes as a reset code. Neither verification nor reset signs the user in.
- **Logout** revokes the current family and clears the cookie (`Max-Age=0`, same `Path`).
- **Delete account:** check the password, set `users.deleted_at`, revoke all families,
  return 202. Hard-delete the user and their transcripts, analyses and reports within
  7 days (FR-04). Deleted users cannot sign in.
- **Suspend:** check `role = ADMIN` on the server, set `is_suspended`, revoke all
  families, write an audit row. Login then answers 403 `account_suspended`, refresh 401.
  An admin cannot suspend themselves. **Reactivate** clears it and audits it; no
  sessions come back.
- **Rate limits (429):** login, register, code requests, reset, verify, delete.
- **Secrets** (JWT secret, mail and database passwords) come from the environment;
  `.env.example` holds placeholders only.

Still missing on 2026-11-14 and not re-checked since: rate limiting, the 7-day
hard-delete job, and Argon2id (the build uses BCrypt). Agree on the unverified-login
flow before enforcing verification: the frontend has no screen for it.

### 3.7 Data and configuration

| Table | Columns |
| --- | --- |
| `users` | id, email, password_hash, display_name, cefr_level, role, email_verified, is_suspended, native_language, goals, created_at, deleted_at |
| `auth_sessions` | family_id, user_id, current_token, previous_token, rotated_at, device, created_at, last_used_at, expires_at, revoked |
| `auth_codes` | id, email, purpose (`verify` or `reset`), code_hash, expires_at, consumed_at |
| `account_suspensions` | id, user_id, admin_id, reason, created_at, lifted_at |

| Variable | Note |
| --- | --- |
| `VITE_API_BASE_URL` | Repo-root `.env`, read by `web/`; restart Vite after a change |
| `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | JDBC URL, for example `jdbc:postgresql://localhost:5432/debatespeak` |
| `FRONTEND_URL` | Exact web origin for CORS and the Origin check; default `http://localhost:5173` |
| `APP_JWT_SECRET`, `APP_JWT_EXPIRATION_SECONDS` | Never committed |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | SMTP sender for codes; never committed |

Run the service with `.\mvnw spring-boot:run` from `api/authify` (JDK 17 or newer); see
the [002 quickstart](../../specs/002-fg01-accounts/quickstart.md).

## 4. Rooms (FG-03, FG-04)

Built in `api/authify` on `pa5`. Frontend calls: `web/src/rooms/api.ts`. Behaviour and
wording: [room flow spec](../superpowers/specs/2026-11-19-room-flow-design.md).

### 4.1 Endpoints

"Snapshot" is the room object in 4.2. Success may be 200 or 201. The UI has its own
message for 404 and 409 on lookup and join, and for 403/404 on `GET /rooms/{id}`;
other errors get a generic "try again".

| Method and path | Who, when | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /topics` | signed in | | `{"topics":[Topic]}` | |
| `POST /rooms` | signed in | `topic_id`, `format`, `duration_minutes`, `side` | Snapshot (`LOBBY`) | |
| `POST /rooms/lookup` | signed in | `code` | Preview | 404 wrong, expired or closed; 409 full |
| `POST /rooms/join` | signed in | `code` | Snapshot (`READY`) | 404, 409 |
| `GET /rooms/{id}` | participants | | Snapshot | 403/404 "not available" |
| `POST /rooms/{id}/cancel` | creator, `LOBBY`/`READY` | `{}` | Snapshot (`CANCELLED`) | 409 |
| `POST /rooms/{id}/leave` | participant, `READY` | `{}` | Snapshot | 409 |
| `PUT /rooms/{id}/ready` | participant, `READY` | `{"consent":true,"input":"VOICE"\|"TYPE"}` | Snapshot | 422 no consent, 409 |
| `DELETE /rooms/{id}/ready` | participant, `READY` | | Snapshot | 409 |
| `POST /rooms/{id}/end` | participant, `LIVE` | `{"reason":"MANUAL"\|"DISCONNECT"}` | Snapshot (`ENDED`) | 409 |
| `POST /rooms/{id}/token` | participant, `LIVE` | `{}` | `{"token","url"}` | 409 not live |
| `POST /rooms/{id}/turns` | participant, `LIVE` | `{"text"}`, 1–500 characters | TypedTurn | 422, 409 |
| `GET /rooms/{id}/turns?after={seq}` | participants | | `{"turns":[TypedTurn]}`, `seq > after`, ascending | |

`side` is `FOR`, `AGAINST` or `RANDOM`. `format` is `FREE_FLOW` or `TIMED_TURNS`.
`duration_minutes` is 5, 10, 15 or 20; for `TIMED_TURNS` ignore it and use 390 seconds.

### 4.2 Shapes

Snapshot (ids are strings, times UTC ISO-8601):

```json
{
  "id": "9b2f…", "code": "K7Q2M9XA", "status": "READY",
  "motion": "Cities should ban private cars from the centre",
  "format": "FREE_FLOW", "duration_seconds": 600,
  "expires_at": "2026-11-19T10:30:00Z", "started_at": null, "ended_at": null,
  "end_reason": null, "ended_by": null, "server_now": "2026-11-19T10:00:00Z",
  "participants": [
    { "user_id": "d817…", "display_name": "Linh", "side": "FOR", "is_creator": true, "ready": false, "input": null }
  ]
}
```

- `status`: `LOBBY`, `READY`, `LIVE`, `ENDED`, `CANCELLED`.
- `code`: 8 characters (shown as `K7Q2 M9XA`); `null` once the room is cancelled or ended.
- `side`: `null` until `READY`. `input`: `null` until that person presses Ready.
- `server_now`: on **every** snapshot; the page corrects its clock with it.
- `end_reason`: `MANUAL`, `TIMER`, `DISCONNECT`, `CANCELLED` or `EXPIRED`.
  `ended_by` is the user id for `MANUAL`, otherwise `null`.

Topic: `{"id":"topic-1","motion":"…","category":"Society","cefr_level":"B1"}`.

Preview: `{"room_id":null,"motion":"…","creator_name":"Linh","format":"FREE_FLOW","duration_seconds":600,"stance_mode":"CREATOR_PICKS"}`.
`room_id` is set only when the caller already has a seat; the page then opens the room
instead of offering the seat. `stance_mode` is `RANDOM` or `CREATOR_PICKS`.

TypedTurn: `{"seq":1,"user_id":"d817…","text":"Buses can replace cars.","at_ms":5000}`.
`seq` counts up from 1 per room; `at_ms` is milliseconds since `started_at`.

### 4.3 Rules

- **Invalid moves return 409.** Join and Ready run under a row lock on the room.
- **Join:** the second person moves the room to `READY` and sides are assigned (the
  opposite of the creator's choice, or random). A third account gets 409. Nobody ever
  gets a second seat; lookup gives a seated caller their `room_id`.
- **Ready:** needs `consent: true`. The second Ready moves the room to `LIVE` with
  `started_at` = now + 3 s, creating exactly one debate session.
- **Leave:** a guest leaving `READY` reopens the seat, clears both ready flags and
  restarts the 30-minute expiry (`LOBBY`). The creator leaving cancels the room.
- **Expiry:** a `LOBBY` room past `expires_at` becomes `CANCELLED`, `EXPIRED`.
- **Time limit:** the server ends the room at `started_at + duration_seconds` (`TIMER`).
  Applying expiry and the time limit on every read is enough (but see question 3).
- **Disconnect:** the page calls end with `DISCONNECT` after the partner has been gone
  from LiveKit for 60 s.
- **Polling:** each open room polls `GET /rooms/{id}` every 2 s before the debate and
  every 5 s during it. Keep it cheap.

### 4.4 LiveKit token

- Room name = room id (never the code). Identity = user id. Name = display name.
- Grants: subscribe and publish data for everyone; publish microphone audio only when
  the person's `input` is `VOICE`.
- Short-lived (a few minutes); the page asks for a new token each time it connects.
- `url` is the LiveKit server the browser connects to (`LIVEKIT_URL`). Key and secret
  come from the environment only.

### 4.5 Typed turns

Trim the text; refuse empty or over 500 characters with 422. Store it as plain text in
`transcript_segments` with `source = 'TYPED'`: it is debate content and is analysed like
speech. After saving, the page sends a LiveKit data message `{"seq":n}` on topic `turn`,
so the partner fetches it at once; it also polls every 5 s.

## 5. Called by the web, not on the server yet

Design: [debate controls](../superpowers/specs/2026-11-29-debate-controls-design.md).
Change log: [docs/pa4/Changes.md](../pa4/Changes.md) section 5. Which frontend branch
carries each row: section 1.

| Method and path | Who, when | Body | Success | Errors | Requirement |
| --- | --- | --- | --- | --- | --- |
| `POST /rooms/{id}/end` | participant, `LIVE` | `{"reason":"CONCEDED"}` | Snapshot (`ENDED`) | 409 | FR-64 |
| `POST /rooms/{id}/extension` | participant, `LIVE`, `FREE_FLOW` | `{"action":"REQUEST"\|"ACCEPT"\|"DECLINE"}` | Snapshot | 409 used, expired or own request | FR-63 |
| `POST /rooms/{id}/reports` | participant, `LIVE`/`ENDED` | `{"reason","note"}` | `{"id"}` | 422, 429 | FR-16, UC-03-08 |
| `GET /admin/reports` | admin | | `{"reports":[ReportRow]}` | 403 | FR-17, UC-03-09 |
| `GET /admin/reports/{id}` | admin | | Report | 403, 404 | FR-17, UC-03-09 |
| `POST /admin/reports/{id}/resolve` | admin | `{"action":"DISMISS"\|"END_DEBATE"\|"SUSPEND","reason"}` | `{"status":"resolved"}` | 403 own debate, 409 already decided or debate over, 422 | FR-17 |
| `GET /admin/topics` | admin | | `{"topics":[AdminTopic]}` | 403 | FR-07, UC-02-02 |
| `POST /topics` | admin | `motion`, `category`, `cefr_level`, `vocabulary` | AdminTopic | 403, 422 | FR-07 |
| `PATCH /topics/{id}` | admin | `version` and any of the fields above or `is_active` | AdminTopic | 403, 404, 409 old `version`, 422 | FR-07 |
| `GET /rooms/{id}/transcript` | participant, `ENDED` | | Transcript | 403, 404 | FR-27, UC-05-02 |
| `PUT /rooms/{id}/transcript/{line_id}/flag` | the speaker of a `SPOKEN` line | | the line, `flagged: true` | 403, 404 | Architecture §7.5 |
| `DELETE /rooms/{id}/transcript/{line_id}/flag` | the same person | | the line, `flagged: false` | 403, 404 | Architecture §7.5 |
| `GET /rooms/{id}/feedback` | participant, `ENDED` | | Feedback, the caller's own | 403, 404 | FG-06 to FG-10 |
| `POST /rooms/{id}/feedback/retry` | participant, `can_retry` | `{}` | Feedback | 409, 429 | UC-10-01 |
| `GET /me/debates?page={n}` | signed in | | `{"debates":[DebateRow],"next_page"}` | | FR-50 |
| `GET /me/progress` | signed in | | Progress, the caller's own | | FR-51 |

No server change: browsing and filtering motions (FR-06), soft turn mute (FR-61),
Point of information (FR-62, LiveKit data messages) and the speaking indicator (FR-20)
are client-side.

### 5.1 Room fields

- `end_reason` gains `CONCEDED` (`ended_by` is the user who conceded) and `MODERATED`
  (`ended_by: null`).
- `extension`: `null` or `{"requested_by","status":"PENDING"|"ACCEPTED"|"DECLINED","expires_at"}`.
  A request expires after 20 s; from then on every read returns it as `DECLINED`. One
  request per room, whatever the answer. Accepting adds 120 to `duration_seconds`. The
  field must be present (`null` before any request): the page offers more time only then.
- `can_report: true` for a participant of a `LIVE` or `ENDED` room; Report a problem
  shows only then. Nothing about a report may appear in the other person's snapshot.
- `captions`: `"ON"` while speech-to-text runs in a `LIVE` room, `"UNAVAILABLE"` when it
  broke, missing when there is none.
- An `ENDED` room gains `has_transcript: true` and `report_status` (`READY`,
  `PROCESSING`, `UNAVAILABLE`). The wrap-up opens the report on `READY` or `PROCESSING`;
  missing means "coming in a later release". A room with a report must have a transcript.

### 5.2 Moderation

- Report `reason`: `HARASSMENT`, `HATE`, `SEXUAL`, `OTHER`; `note` up to 500 characters,
  may be empty. A report is always about the other participant. The same reason and note
  sent again return the first `id` (UC-03-08 A2). To end the debate as well, the page
  calls `end` with `MANUAL` afterwards.
- `ReportRow`: `id`, `created_at`, `reason`, `motion`, `room_live`, `reported_name`,
  `reporter_name`. Undecided only, live debates first, then oldest first, at most 50.
- `Report`: a ReportRow plus `note`, `own_debate` (the caller took part) and `context`
  `[{"name","text"}]`, at most the last 10 transcript lines before the report.
- `END_DEBATE` ends a `LIVE` room as `MODERATED`. `SUSPEND` uses the existing suspension
  and also ends the room if it is `LIVE`. Both must stop the audio on the server (delete
  the LiveKit room). `reason` is 1 to 500 characters, kept with the admin who decided.

### 5.3 Motions

`AdminTopic`: a Topic plus `is_active`, `version` (a number that rises with every save)
and `vocabulary` (up to 10 strings of up to 60 characters). `motion` 1 to 200 characters,
`category` 1 to 80. `GET /topics` returns only active topics and may carry `vocabulary`;
Create room shows it. `POST /rooms` with a retired topic is 422, as for an unknown one.

### 5.4 History, transcript, report, progress

- `DebateRow`: `room_id`, `motion`, `partner_name`, `side`, `started_at`, `ended_at`,
  `end_reason`, `report_status`, `has_transcript`. No score or result field.
  `partner_name` is `null` when that account is gone. Only the caller's `ENDED` rooms,
  newest `ended_at` first, 20 per page, `page` from 1; `next_page` is a number or `null`.
- `Transcript`: `status` (`COMPLETE`, `PARTIAL`, `PROCESSING`), `motion`, `started_at`,
  `participants` `[{"user_id","display_name","side"}]` (`display_name` is `null` for a
  deleted account) and `lines` `[{"id","user_id","at_ms","source":"TYPED"|"SPOKEN","text","unclear"}]`
  in time order. `unclear` lists `[start, end]` character positions the recogniser was
  unsure of; leave it out when there are none. Spoken lines gain `flagged` (`true` or
  `false`): the page offers "Not what I said" only when it is there.
- Captions are LiveKit data messages on topic `caption`: `{"user_id","segment","text","final"}`.
  `segment` counts up per person; a partial is replaced by the next message with the same
  number. Send them from the server (`RoomService.SendData`) or a **hidden** participant:
  the page ignores a caption from a debater, and a worker that is not hidden would be
  taken for the partner.
- `Feedback`: `motion`, `can_retry` and five parts. Each part is `{"status":"PROCESSING"}`,
  `{"status":"UNAVAILABLE"}`, or `"READY"` with every field below. `Quote` is `{"line_id","text"}`.
  - `summary`: `text`, `judge` (name and version), `evaluators` (number), `scores`.
  - `language`: `metrics`, `notes`, `scores`. `metrics`: `words`, `words_per_minute`,
    `fillers_per_100_words`, `pauses`, `longest_pause_ms`, `talk_share` (0 to 1),
    `lexical_diversity` (0 to 1), `words_per_sentence`. Each is a number, or `null` for
    "not enough data", never 0 in its place.
  - `argument`: `points`, `notes`. Point: `id`, `quote`, `outcome` (`ANSWERED`,
    `CONCEDED`, `NO_ANSWER`), `answer` (a Quote from the other person, or `null`),
    `comment` (may be empty).
  - `evidence`: `claims`. Claim: `id`, `quote`, `claim`, `verdict` (`SUPPORTED`,
    `PARTIALLY_SUPPORTED`, `CONTRADICTED`, `INSUFFICIENT_EVIDENCE`, `NOT_VERIFIABLE`;
    architecture §9.2), `contested`, `assessments`
    `[{"by":"EVALUATOR"|"SKEPTIC","verdict","confidence","reason"}]`, `sources`
    `[{"title","publisher","url","snippet"}]`. `confidence` may be a number from 0 to 1,
    `LOW`, `MEDIUM`, `HIGH`, or left out; `publisher` may be left out and `snippet` empty.
  - `practice`: `drills` `[{"id","title","task","note_id"}]`.
  - Note: `id`, `kind`, `quote`, `problem`, `repair`. Language kinds: `GRAMMAR`,
    `VOCABULARY`, `CLARITY`, `SENTENCE_STRUCTURE`. Argument kinds: `STRUCTURE`,
    `REBUTTAL`, `EVIDENCE`, `RELEVANCE`, `FALLACY`. Ids are unique in one report.
  - Score: `name`, `score` (0 to 100), `reason`, `contested`. Names in `language`:
    `GRAMMAR`, `VOCABULARY`, `FLUENCY`, `CLARITY`. Names in `summary`:
    `ARGUMENT_QUALITY`, `RELEVANCE`, `EVIDENCE`, `REASONING`, `REBUTTAL`,
    `COUNTERARGUMENTS`. The caller's only.
- `Progress`: `reports`, `metrics`, `recurring`. `reports` is `[{"room_id","ended_at"}]`,
  the caller's last 5 `READY` reports at most, **oldest first**. `metrics` has
  `words_per_minute`, `fillers_per_100_words`, `longest_pause_ms` and
  `lexical_diversity`, each a list with one number or `null` per report in the same
  order. `recurring` is `[{"kind","label","room_ids"}]`: a note kind that came back in 2
  or more of those reports, most frequent first, at most 3; `label` is one plain sentence
  with no level, grade or score. Fewer than 3 reports is not an error.

## 6. AI features: who sends what

The page computes nothing: every number, note, verdict and quote comes from the server.
It checks each quote against the transcript and hides what does not match, so a wrong
answer shows up as missing feedback, not as an error.

### 6.1 Owners

| Piece | Owner | What the page reads | Question |
| --- | --- | --- | --- |
| Captions while speaking | Khoa, SCRUM-72 | `caption` data messages from a hidden participant; `captions` in the room | 6 |
| Transcript of a finished debate | Khoa saves the lines (SCRUM-72); Tài serves them (SCRUM-73, 74) | `GET /rooms/{id}/transcript`; `has_transcript` | 6 |
| Speech numbers | Khoa, SCRUM-72 | `language.metrics` | 7 |
| Summary, notes, scores, drills | Tuấn, SCRUM-75, 76 | `summary`, `language`, `argument`, `practice` | 7 |
| Fact-check | Lộc, SCRUM-77 | `evidence` | 7, 9 |
| Report endpoints, status, retry, flags | Tài, SCRUM-74 | `/feedback`, `/retry`, `/flag`; `report_status` | 7 |
| Progress | Tài, SCRUM-74 | `GET /me/progress` | 8 |

Complete example answers for one short debate (Linh speaking, Sam typing) are in
`web/contract/` on `feature/SCRUM-xx-ai-handoff`: `room-ended.json`, `transcript.json`,
`captions.json`, `feedback.json`, `feedback-processing.json`, `progress.json`.

### 6.2 Order

1. **Transcript first (question 6).** Every quote points at a transcript line by `id`.
2. **The report (question 7), one part at a time.** Send a part that is not built as
   `{"status":"UNAVAILABLE"}` and switch it to `READY` only when all of it is real. Never
   send an empty list to fill a gap: the page would tell the learner "No claims were
   checked" about analysis that never ran.
3. **Progress (question 8)**, once reports exist. It reuses each report's `metrics`.

### 6.3 What makes the page hide something

| Rule | Otherwise |
| --- | --- |
| A quote is copied from its line **letter for letter**: same case, spaces and punctuation (architecture §20.3) | Left out; the page says how many were |
| `quote.line_id` is the `id` of a line in the same debate's transcript | Left out |
| A language or argument note quotes the reader's own line; a point's `answer` quotes the other person | Left out |
| A drill's `note_id` names a note that is shown | The drill is left out with its note |
| A line its speaker flagged "Not what I said" | Everything quoting it is hidden. Leave flagged lines out of the next analysis or retry |
| A number the analysis could not work out is `null` | `0` is shown as a real zero |
| A verdict other than `NOT_VERIFIABLE` has at least one source | Shown as "Insufficient evidence" |
| Source links start with `http://` or `https://` | The title shows without a link |
| `progress.reports` is oldest first | Every trend reads backwards |
| A report holds only the caller's own notes and scores | The partner's would be on screen; the page cannot tell |

### 6.4 From FG-08's output to `evidence`

| `evidence.claims[]` | From the Python stage (`ClaimResult`) | From PR #93's `FactCheck` |
| --- | --- | --- |
| `id` | `claim_id` | any unique text, for example `seq` |
| `quote.line_id` | `segment_id` (the bridge on `pa5` passes it through) | `seq`, if transcript line ids are segment numbers |
| `quote.text` | `quote` | `quote` |
| `claim` | `normalized_text` | `claim` |
| `verdict` | `verdict`, capitals with underscores | `verdict` |
| `contested` | `contested` | `false` (no second checker) |
| `assessments` | one `EVALUATOR` and one `SKEPTIC`, each only when set | one `EVALUATOR`, `explanation` as `reason` |
| `sources` | `title`, `url`, `snippet` | `title`, `url`, `snippet: ""` |
| a result with `status: "not_selected"` | left out | — |

### 6.5 What `pa5` already has (PR #116, 2026-12-10)

Tuấn's analysis service (`workers/analysis/`, [README](../../workers/analysis/README.md))
is merged. It is a **private** service: `PUT /internal/analysis/{job_id}` takes a
transcript snapshot, and `GET /internal/analysis/{job_id}/feedback?viewer_id=…` returns
the `Feedback` shape above for one viewer (`projection.py`). It is not called by
`api/authify` yet, and the browser must never reach it. What is left for
`GET /rooms/{id}/feedback`:

- `api/authify` checks the caller is a participant, submits the snapshot when the room
  ends (only with both consents), and forwards the projection with `viewer_id` from the
  token, never from a parameter.
- The projection uses `segment_id` as `quote.line_id`, so the transcript line `id`
  served by `GET /rooms/{id}/transcript` must be that same `segment_id`.
- `language.metrics` are all `null` and `language.scores` is empty: the page accepts
  that and shows "not enough data" for every speech number until Khoa's metrics arrive.
- The projection adds `demo`; the page ignores fields it does not know.

## 7. Questions for Tài

Open until Tài answers here or in the PR.

1. **Can `POST /rooms/{id}/end` accept `CONCEDED`?** (asked 2026-12-03, FR-64)
   In `RoomService.end`, add `"CONCEDED"` to the accepted reasons and set `ended_by` as
   for `MANUAL`. `end_reason` is `varchar(16)`, so no migration. Test both sides'
   snapshot. **The frontend is already on `pa5`**, so until this lands Concede always
   fails with "Conceding did not work. The debate is still on, and you can still end it."
2. **Can free flow get `POST /rooms/{id}/extension`?** (2026-12-03, FR-63) Three nullable
   columns on `RoomEntity` (who asked, status, expiry), the `extension` field, and the
   endpoint under the same row lock and `applyTime` as `end`. `REQUEST`: `LIVE`,
   `FREE_FLOW`, countdown over, more than 15 s left, no earlier request. `ACCEPT` and
   `DECLINE`: the other debater, before the expiry. Anything else is 409. Test a late
   accept and a second request. Until then there is no `extension` field, so no offer.
3. **Can the backend add `GET /me/debates`?** (2026-12-03, FR-50, a Must) The caller's
   seats joined to `ENDED` rooms, the user from the token only. Two things in
   `RoomService.applyTime` would make history wrong: a room is only ended by time when
   someone reads it, so if both people close the tab it stays `LIVE` forever (apply the
   time limit to the caller's `LIVE` rooms first); and a `TIMER` end stores
   `ended_at = now`, so a room read the next day looks a day long (store
   `started_at + duration_seconds`).
4. **Abuse reports and the moderator queue?** (2026-12-03, FR-16, FR-17) One
   `abuse_reports` table, the four rows in section 5, and `can_report`. `requireAdmin` and
   `suspendUser` exist. A suspended person keeps talking today: `suspendUser` blocks API
   calls but not an open LiveKit connection, so delete the LiveKit room on `END_DEBATE`
   and `SUSPEND`.
5. **Can admins manage the motions?** (2026-12-03, FR-07, a Must) `is_active`,
   `vocabulary` and `@Version` on `TopicEntity`, the three rows behind `requireAdmin`, and
   `listTopics` limited to active topics. **Copy the motion into the room first:**
   `RoomService` reads `topic(room).getMotion()` for every snapshot, so editing a topic
   would reword finished debates, transcripts and reports. Add a `motion` column to
   `RoomEntity`, filled on create, and backfill old rooms.
6. **Captions and a transcript?** (2026-12-03, FR-23 to FR-27, Tài and Khoa) A worker
   that joins each `LIVE` room hidden, one STT stream per microphone track, saving final
   lines as `source = "SPOKEN"`, plus `GET /rooms/{id}/transcript`. Three things in
   today's code: `transcript_segments.text` holds 500 characters, so a long spoken line
   fails; `GET /rooms/{id}/turns` returns every source and must return `TYPED` only; and
   `workers/audio_pipeline.py` falls back to `LocalMockSTTAdapter`, which makes up text
   with a confidence of 0.95. In a real room that would invent a learner's words: on
   failure save nothing and send `captions: "UNAVAILABLE"`.
7. **A feedback report for a finished debate?** (2026-12-03, FG-06 to FG-10, Tài, Khoa,
   Tuấn) Needs question 6 first. The analysis service exists (6.5); the four endpoints
   and the room fields do not. Only the caller's own report. Quotes exact, letter for
   letter: architecture §20.3 says exact, the risk table in §16 says "normalized
   whitespace/case", and a quote accepted that way is dropped on the page. Which is
   right? At most 3 notes for A2, 5 for B1, 7 for B2, 10 for C1 (§10.1), none on unclear
   words. Only the speaker can flag a line (the spec says any participant). Retry only
   the missing parts, a limited number of times, and pressing it twice starts one job.
8. **Progress over the last reports?** (2026-12-04, FR-51) Needs question 7. The numbers
   are each report's `metrics`. Count only notes whose quote passed §20.3 and leave out
   flagged lines. The page says up, down or about the same, never better, worse, a level
   or a grade; keep `label` the same way.
9. **Which fact-check shape goes to the learner?** (2026-12-04, FG-08, Lộc and Tài)
   PR #93 adds `POST /rooms/{id}/fact-check` with its own wrap-up panel; the report has
   an Evidence part. If both ship, a learner sees the same claims checked twice in two
   ways. Proposal: one result per debate, made when the room ends, sent only as
   `evidence` in `GET /rooms/{id}/feedback`. **Since PR #116 the Python stage on `pa5`
   already feeds `evidence`, with `segment_id` as the line id**, which closes the gap
   this question first raised. PR #93 is still open; decide before it merges.

## 8. Check against the frontend

1. Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in the repo-root `.env` and run
   `npm run dev` in `web/`.
2. Accounts: register, verify email, sign in, reload (still signed in), edit the
   profile, sign in from a second browser and revoke it, sign out, delete the account.
   Make an account `ADMIN` in the database, suspend the second one, check it cannot sign
   in, reactivate it. In DevTools: no tokens in storage, URLs or readable cookies.
3. Rooms: one full debate in two browsers (create, join, Ready, talk or type, end).
4. The exact bodies the page sends are in `web/tests/auth.spec.ts`,
   `recovery.spec.ts`, `account-management.spec.ts`, `tests/helpers/rooms.ts` and
   `tests/room-*.spec.ts`. Those tests mock the API, so passing them proves nothing
   about the server.
5. For the answers read after a debate, `npm run check:contract` (on
   `feature/SCRUM-xx-ai-handoff`) runs the page's own checks against a server:
   `npm run check:contract -- --api http://localhost:8000/api/v1 --email <learner> --room-id <room id>`
   with `CHECK_PASSWORD` set. `!` is something the page would hide or get wrong (exit
   code 1); a 404 means "not on this server yet" and is not a problem.

Record results in the [frontend quickstart](../../specs/001-frontend-baseline/quickstart.md).
