# Room API contract (FG-03, FG-04)

What the backend needs to build next. The room screens are finished and call
every endpoint below; their tests mock them. `api/authify` has none of them yet.

- Shapes the UI accepts: `src/rooms/contracts.ts`. Calls: `src/rooms/api.ts`.
- Behaviour and wording: [room flow spec](../docs/superpowers/specs/2026-11-19-room-flow-design.md).
- Auth and accounts are built; their contract moved to [docs/api/](../docs/api/fg01-auth-contract.md).

## Connect

Same as auth: prefix `/api/v1`, JSON, `credentials: include`,
`X-DebateSpeak-Client: web`, and `Authorization: Bearer <access token>` on every
room call. **Add `PUT` to the CORS methods** (Ready uses it).

A **401 signs the user out**, so use it only for a missing or bad token. The UI
has its own message for 404 and 409 on lookup and join, and for 403/404 on
`GET /rooms/{id}`; other errors get a generic "try again". Error bodies are
optional (`{"code":"room_full"}` is fine); the UI reads only the status.

## Endpoints

"Snapshot" is the room object below. Success may be 200 or 201.

| Method and path | Who, when | Body | Success | Errors | Ticket |
| --- | --- | --- | --- | --- | --- |
| `GET /topics` | signed in | | `{"topics":[Topic]}` | | SCRUM-60 |
| `POST /rooms` | signed in | `topic_id`, `format`, `duration_minutes`, `side` | Snapshot (`LOBBY`) | | SCRUM-60 |
| `POST /rooms/lookup` | signed in | `code` | Preview | 404 wrong/expired/closed, 409 full | SCRUM-60 |
| `POST /rooms/join` | signed in | `code` | Snapshot (`READY`) | 404, 409 | SCRUM-60 |
| `GET /rooms/{id}` | participants | | Snapshot | 403/404: "not available" | SCRUM-60 |
| `POST /rooms/{id}/cancel` | creator, `LOBBY`/`READY` | `{}` | Snapshot (`CANCELLED`) | 409 | SCRUM-60 |
| `POST /rooms/{id}/leave` | participant, `READY` | `{}` | Snapshot | 409 | SCRUM-60 |
| `PUT /rooms/{id}/ready` | participant, `READY` | `{"consent":true,"input":"VOICE"\|"TYPE"}` | Snapshot | 422 no consent, 409 | SCRUM-60 |
| `DELETE /rooms/{id}/ready` | participant, `READY` | | Snapshot | 409 | SCRUM-60 |
| `POST /rooms/{id}/end` | participant, `LIVE` | `{"reason":"MANUAL"\|"DISCONNECT"}` | Snapshot (`ENDED`) | 409 | SCRUM-60 |
| `POST /rooms/{id}/token` | participant, `LIVE` | `{}` | `{"token","url"}` | 409 not live | SCRUM-62 |
| `POST /rooms/{id}/turns` | participant, `LIVE` | `{"text"}`, 1–500 chars | TypedTurn | 422, 409 | typed turns |
| `GET /rooms/{id}/turns?after={seq}` | participants | | `{"turns":[TypedTurn]}`, `seq > after`, ascending | | typed turns |

`side` is `FOR`, `AGAINST` or `RANDOM`. `format` is `FREE_FLOW` or
`TIMED_TURNS`. `duration_minutes` is 5, 10, 15 or 20; for `TIMED_TURNS` ignore it
and use 390 seconds.

## Shapes

Snapshot (all ids are strings, times UTC ISO-8601):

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
- `server_now`: on **every** snapshot; the clock is corrected with it.
- `end_reason`: `MANUAL`, `TIMER`, `DISCONNECT`, `CANCELLED` or `EXPIRED`.
  `ended_by` is the user id for `MANUAL`, otherwise `null`.

Topic: `{"id":"topic-1","motion":"…","category":"Society","cefr_level":"B1"}`.

Preview: `{"room_id":null,"motion":"…","creator_name":"Linh","format":"FREE_FLOW","duration_seconds":600,"stance_mode":"CREATOR_PICKS"}`.
`room_id` is set only when the caller already has a seat; the UI then opens the
room instead of offering the seat. `stance_mode` is `RANDOM` or `CREATOR_PICKS`.

TypedTurn: `{"seq":1,"user_id":"d817…","text":"Buses can replace cars.","at_ms":5000}`.
`seq` counts up from 1 per room; `at_ms` is milliseconds since `started_at`.

## Rules

- **Invalid moves return 409.** Join and Ready run under a row lock on the room.
- **Join:** the second person moves the room to `READY` and sides are assigned
  (the opposite of the creator's choice, or random). A third account gets 409.
  Nobody ever gets a second seat; lookup gives a seated caller their `room_id`.
- **Ready:** needs `consent: true`. The second Ready moves the room to `LIVE`
  with `started_at` = now + 3 s, creating exactly one debate session.
- **Leave:** a guest leaving `READY` reopens the seat, clears both ready flags and
  restarts the 30-minute expiry (`LOBBY`). The creator leaving cancels the room.
- **Expiry:** a `LOBBY` room past `expires_at` becomes `CANCELLED`, `EXPIRED`.
- **Time limit:** the server ends the room at `started_at + duration_seconds`
  (`TIMER`). Applying expiry and the time limit on every read is enough.
- **Disconnect:** the UI calls end with `DISCONNECT` after the partner has been
  gone from LiveKit for 60 s.
- **Polling:** each open room polls `GET /rooms/{id}` every 2 s before the debate
  and every 5 s during it. Keep it cheap.

## LiveKit token

- Room name = room id (never the code). Identity = user id. Name = display name.
- Grants: subscribe and publish data for everyone; publish microphone audio
  only when the person's `input` is `VOICE`.
- Short-lived (a few minutes); the UI asks for a new token each time it connects.
- `url` is the LiveKit server address the browser connects to (`LIVEKIT_URL`).
  Key and secret come from the environment only.

## Typed turns

Trim the text; refuse empty or over 500 characters with 422. Store it as plain
text in `transcript_segments` with `source = 'TYPED'`: it is debate content and
is analysed like speech. After saving, the UI sends a LiveKit data message
`{"seq":n}` on topic `turn`, so the partner fetches it at once; it also polls
every 5 s.

## Proposed: debate controls (2026-11-29, not built)

Not called by the UI yet, except `CONCEDED` (built on `feature/SCRUM-xx-concede`),
`extension` (built on `feature/SCRUM-xx-extend-time`) and `GET /me/debates` (built on `feature/SCRUM-xx-debate-history`). Design: [debate controls](../docs/superpowers/specs/2026-11-29-debate-controls-design.md).
Change log: `docs/pa4/Changes.md` §5. Backend owner: Tài; nothing here is agreed until Tài confirms.

| Method and path | Who, when | Body | Success | Errors | Requirement |
| --- | --- | --- | --- | --- | --- |
| `POST /rooms/{id}/end` | participant, `LIVE` | `{"reason":"CONCEDED"}` | Snapshot (`ENDED`) | 409 | FR-64 |
| `POST /rooms/{id}/extension` | participant, `LIVE`, `FREE_FLOW` | `{"action":"REQUEST"\|"ACCEPT"\|"DECLINE"}` | Snapshot | 409 used, expired or own request | FR-63 |
| `POST /rooms/{id}/reports` | participant, `LIVE`/`ENDED` | `{"reason","note","end_now"}` | `{"id"}` | 422 | FR-16, UC-03-08 |
| `GET /admin/reports` | admin | | `{"reports":[Report]}` | 403 | FR-17, UC-03-09 |
| `POST /admin/reports/{id}/resolve` | admin | `{"action":"DISMISS"\|"SUSPEND"}` | Report | 403, 409 | FR-17 |
| `GET /me/debates?page={n}` | signed in | | `{"debates":[DebateRow],"next_page"}` | | FR-50 |

- `end_reason` gains `CONCEDED`; `ended_by` is the user who conceded.
- Snapshot gains `extension`: `null` or `{"requested_by","status":"PENDING"|"ACCEPTED"|"DECLINED","expires_at"}`.
  A request expires after 20 s; from then on every read returns it as `DECLINED`. One request per room,
  whatever the answer. Accepting adds 120 to `duration_seconds`, which moves the end time.
  The field must be present (`null` before any request): the UI offers more time only when it is.
- `reason` for reports: `HARASSMENT`, `HATE`, `SEXUAL`, `OTHER`; `note` up to 500 characters.
- `DebateRow`: `room_id`, `motion`, `partner_name`, `side`, `started_at`, `ended_at`,
  `end_reason`, `report_status` (`READY`, `PROCESSING`, `UNAVAILABLE`). No score or result field.
  `partner_name` is `null` when that account is gone. Only the caller's `ENDED` rooms, newest `ended_at`
  first, 20 per page, `page` from 1; `next_page` is a number or `null`.
- No server change: soft turn mute (FR-61), Point of information (FR-62, LiveKit data
  messages) and the speaking indicator (FR-20) are client-side.

### Questions for Tài

Open until Tài answers here or in the PR. Nothing below is agreed yet.

1. **Can `POST /rooms/{id}/end` accept `CONCEDED`?** (asked 2026-12-03, FR-64)
   - **Why:** a debater who is persuaded can only press End today, which is stored
     the same as walking out. The wrap-up cannot tell the partner what happened, and
     the argument feedback (FG-07), which tracks concessions, loses this one.
   - **Change:** in `RoomService.end`, add `"CONCEDED"` to the accepted reasons, and
     set `ended_by` for it as for `MANUAL`. `end_reason` is `varchar(16)`, so there is
     no migration. Please add a test for both sides' snapshot.
   - **Until then:** the server refuses the reason. The UI says "Conceding did not work.
     The debate is still on, and you can still end it." Merge the frontend with or
     after the backend change, so the button never ships broken.

2. **Can free flow get `POST /rooms/{id}/extension`?** (asked 2026-12-03, FR-63)
   - **Why:** a good argument is cut off at 00:00. The server owns the clock, so two
     debaters who both want to finish have no way to add time, and the browser must not
     do it alone.
   - **Change:** three nullable columns on `RoomEntity` (who asked, status, expiry; `ddl-auto=update` adds them);
     the `extension` field in the snapshot; and the endpoint, under the same row lock and
     `applyTime` as `end`. `REQUEST`: `LIVE`, `FREE_FLOW`, countdown over, more than 15 s left,
     no earlier request. `ACCEPT` and `DECLINE`: the other debater, before the expiry.
     Anything else is 409. `ACCEPT` adds 120 to `durationSeconds`; `applyTime` already ends
     the room from it, so the timer needs no change. Please test a late accept and a second request.
   - **Until then:** the snapshot has no `extension` field, so the UI never offers it.
     This frontend can merge first.

3. **Can the backend add `GET /me/debates`?** (asked 2026-12-03, FR-50, a Must)
   - **Why:** learners have no way back to anything they did. The rooms are already stored;
     only a read is missing.
   - **Change:** the caller's seats joined to `ENDED` rooms, paged as above. Take the user from
     the token only, never from a parameter. Send `report_status: "UNAVAILABLE"` until reports exist.
   - **Two things in `RoomService.applyTime` would make history wrong:**
     a room is only ended by time when someone reads it, so if both people close the tab it stays
     `LIVE` and never appears (apply the time limit to the caller's `LIVE` rooms first); and a `TIMER`
     end stores `ended_at = now`, so a room read the next day looks a day long (store
     `started_at + duration_seconds`).
   - **Until then:** the path returns 404 and the UI keeps the "later release" text. This
     frontend can merge first.

## Check against the frontend

Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in the repo-root `.env`, run
`npm run dev` in `web/`, and play one full debate in two browsers (create, join,
Ready, talk or type, end). The exact request bodies the UI sends are in
`tests/helpers/rooms.ts` and `tests/room-*.spec.ts`. Those tests mock the API, so
passing them does not prove the backend works.


## SCRUM-73 audio integration

All paths below use the configured `/api/v1` prefix. Public calls use the participant's bearer token. A room snapshot exposes `has_transcript` when an ended room contains stored lines. `GET /rooms/{id}/turns?after=0` returns only typed turns. Treat sequence numbers as cursors, since spoken rows can create gaps.

`GET /rooms/{id}/transcript` requires an ENDED room and a seat. A nonparticipant receives 403 and a participant before ENDED receives 409. Results are ordered by time then insertion sequence. Voice transcripts conservatively return PARTIAL until a final-drain acknowledgement exists.

```json
{
  "status":"PARTIAL",
  "motion":"Should cities expand public transport?",
  "started_at":"2026-12-22T04:00:00Z",
  "participants":[
    {"user_id":"11111111-1111-4111-8111-111111111111","display_name":"A","side":"FOR"},
    {"user_id":"22222222-2222-4222-8222-222222222222","display_name":"B","side":"AGAINST"}
  ],
  "lines":[{"id":"33333333-3333-4333-8333-333333333333","user_id":"11111111-1111-4111-8111-111111111111","at_ms":200,"source":"SPOKEN","text":"More buses.","unclear":[[0,4]]}]
}
```

The [assignment and ingestion endpoints](../workers/transcription/README.md) are worker-only. Never put their secret in frontend configuration.

A LIVE snapshot can include `captions: "ON"` once the worker has polled for the room. A stale assignment becomes `UNAVAILABLE`. A missing field leaves the control hidden. This signal describes worker polling, not a guarantee of provider delivery. Display starts off.
