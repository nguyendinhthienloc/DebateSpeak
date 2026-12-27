# Backend API contract

This guide combines account, room and report contracts for the PA5 web client.
See the [auth contract](fg01-auth-contract.md), [account guide](fg01-accounts-guide.md),
[room API](../../web/API_CONTRACT.md) and [AI handoff](../../web/AI_HANDOFF.md) for details.

## 1. PA5 implementation status

| Area | Public interface | Implementation |
| --- | --- | --- |
| Accounts | Sign-in, verification, profile, sessions and moderation | Spring, section 3 |
| Rooms | Motions, invitation, readiness, media tokens and typed turns | Spring and LiveKit, section 4 |
| Debate controls | Concession and free-flow extension | Spring, section 5.1 |
| Moderation | Participant reports and administrator decisions | Spring, section 5.2 |
| History and reports | Transcript, flags, feedback, retry and progress | Spring, section 5.4 |
| Captions | LiveKit data and persisted speech | Requires a configured transcription worker |
| Fact checks | Evidence in participant feedback | Private analysis service, section 6 |
| Audience | Listener invitations and consent | Spring and LiveKit, section 7 |

The room API and AI workers have separate responsibilities. A working call or typed
debate does not guarantee a report. For runtime settings see the [PA5 setup guide](../../README.md#pa5-web-test-with-private-analysis).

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
- Repeated sign-in failures and verification or recovery code requests can return 429.
- Keep JWT signing keys, mail credentials and database passwords in local configuration.
  The server uses BCrypt for password storage.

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
| `APP_JWT_SECRET`, `JWT_SECRET` | Never committed |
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
- `end_reason`: `MANUAL`, `TIMER`, `DISCONNECT`, `CONCEDED`, `MODERATED`, `CANCELLED` or `EXPIRED`.
  `ended_by` identifies the participant for `MANUAL` and `CONCEDED`. Otherwise it is `null`.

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
  The server also checks time limits when neither participant is polling.
- **Disconnect:** the page calls end with `DISCONNECT` after the partner has been gone
  from LiveKit for 60 s.
- **Polling:** each open room polls `GET /rooms/{id}` every 2 s before the debate and
  every 5 s during it. Keep it cheap.

### 4.4 LiveKit token

- Room name = room id (never the code). Identity = user id. Name = display name.
- Debaters can subscribe and publish data. They can publish microphone audio only when
  their `input` is `VOICE`. Listeners have subscribe-only grants.
- Short-lived (a few minutes); the page asks for a new token each time it connects.
- `url` is the LiveKit server the browser connects to (`LIVEKIT_URL`). Key and secret
  come from the environment only.

### 4.5 Typed turns

Trim the text; refuse empty or over 500 characters with 422. Store it as plain text in
`transcript_segments` with `source = 'TYPED'`: it is debate content and is analysed like
speech. After saving, the page sends a LiveKit data message `{"seq":n}` on topic `turn`,
so the partner fetches it at once; it also polls every 5 s.

## 5. Debate controls, moderation and reports

See the [debate controls design](../superpowers/specs/2026-11-29-debate-controls-design.md)
and [additional routes](../../web/API_CONTRACT.md#additional-backend-routes) for
history aliases, exports and deletion.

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
  Either participant can request more time once per free-flow debate. Requests
  are unavailable during the countdown and the last 15 seconds. Only the other
  participant may respond before expiry. Acceptance adds 120 seconds to
  `duration_seconds`. After 20 seconds an unanswered request reads as `DECLINED`.
  The initial value is `null`.

- `can_report: true` for a participant of a `LIVE` or `ENDED` room; Report a problem
  shows only then. Nothing about a report may appear in the other person's snapshot.
- `captions`: `"ON"` while speech-to-text runs in a `LIVE` room, `"UNAVAILABLE"` when it
  broke, missing when there is none.
- An ended room exposes `has_transcript` and `report_status`. Open feedback on
  `READY` or `PROCESSING`. A room without saved contributions from both debaters
  cannot produce a grounded assessment.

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

### 6.1 Data sources

The transcription worker submits finalized speech. Spring persists those lines
and typed turns and exposes the participant transcript. The analysis worker runs
coaching, judging and claim checking. Spring serves each participant their own
feedback and derives progress from saved reports.
See the [web contract examples](../../web/contract/).

### 6.2 Order

1. **Transcript first.** Every quote points at a transcript line by `id`.
2. **The report, one part at a time.** Send a part that is not built as
   `{"status":"UNAVAILABLE"}` and switch it to `READY` only when all of it is real. Never
   send an empty list to fill a gap: the page would tell the learner "No claims were
   checked" about analysis that never ran.
3. **Progress**, once reports exist. It reuses each report's `metrics`.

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

### 6.5 Private analysis service

Spring sends an authorized transcript snapshot to `PUT /internal/analysis/{job_id}`.
It obtains feedback through `GET /internal/analysis/{job_id}/feedback?viewer_id=…`.
The authenticated account determines the viewer. Keep service tokens out of the
browser. The projected `quote.line_id` must equal the original transcript line ID.
Unavailable measurements remain null. During automatic retries the summary and
practice sections can remain in processing while finished work is retained.
See the [analysis service guide](../../workers/analysis/README.md).

## 7. Live audience

| Method and path | Request | Result |
| --- | --- | --- |
| PUT /rooms/{id}/audience | Creator sets `allowed` before the debate | Updated snapshot |
| PUT /rooms/{id}/audience/consent | Debater sets `consent` | Updated snapshot |
| POST /rooms/watch/lookup | Separate audience `code` | Listener preview |
| POST /rooms/watch | Separate audience `code` | Listener snapshot |

Both debaters must consent. Up to five listeners may join. Listener tokens allow
subscription only. Listener access does not confer transcript or report access.
See [backend contract status](../../web/API_CONTRACT.md#backend-contract-status) for
the audience lifecycle and remaining integration checks.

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
5. For the answers read after a debate, `npm run check:contract` runs the page's own checks against a server:
   `npm run check:contract -- --api http://localhost:8000/api/v1 --email <learner> --room-id <room id>`
   with `CHECK_PASSWORD` set. `!` is something the page would hide or get wrong (exit
   code 1). Investigate 404 responses for expected PA5 endpoints separately.

Record results in the [frontend quickstart](../../specs/001-frontend-baseline/quickstart.md).
