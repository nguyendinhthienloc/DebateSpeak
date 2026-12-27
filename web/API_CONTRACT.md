# Room API contract (FG-03, FG-04)

See the [consolidated backend contract](../docs/api/BACKEND_CONTRACT.md) for accounts, rooms, audience access and report delivery on PA5.

- Shapes the UI accepts: `src/rooms/contracts.ts`, `src/rooms/feedback.ts`, `src/rooms/progress.ts`. Calls: `src/rooms/api.ts`.
- AI parts (captions, transcript, report, progress): who sends what, and how to check an answer:
  [AI_HANDOFF.md](AI_HANDOFF.md). Complete example answers: [contract/](contract/).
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
  Nobody ever gets a second seat; lookup gives a seated caller their `room_id`, also while the debate is `LIVE`.
- **Ready:** needs `consent: true`. The second Ready moves the room to `LIVE`
  with `started_at` = now + 3 s, creating exactly one debate session. It answers 409 when
  one of the two has been suspended in the meantime.
- **Leave:** a guest leaving `READY` reopens the seat, clears both ready flags and
  restarts the 30-minute expiry (`LOBBY`). The creator leaving cancels the room.
- **Expiry:** a `LOBBY` room past `expires_at` becomes `CANCELLED`, `EXPIRED`.
- **Time limit:** the server ends the room at `started_at + duration_seconds`
  (`TIMER`). Expiry and the time limit are applied on every read, and every 15 seconds for rooms that nobody reads.
  When the time ran out more than a day ago, no report starts by itself: `report_can_retry` is `true`.
- **Disconnect:** the UI calls end with `DISCONNECT` after the partner has been
  gone from LiveKit for 60 s. A partner who is not in the call 10 s after our own
  connection came up counts as gone. Nobody counts as gone while our own connection restarts.
  Typing works without LiveKit: a typing partner who never joined it is not gone, and a typed turn stops the wait.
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

## Integrated PA5 endpoints

Spring authenticates the caller. Analysis runs privately on the Compose network.
The browser never receives provider keys or raw job records. Older servers may lack these routes.

| Method and path | Who, when | Body | Success | Errors | Requirement |
| --- | --- | --- | --- | --- | --- |
| `POST /rooms/{id}/end` | participant, `LIVE` | `{"reason":"CONCEDED"}` | Snapshot (`ENDED`) | 409 | FR-64 |
| `POST /rooms/{id}/extension` | participant, `LIVE`, `FREE_FLOW` | `{"action":"REQUEST"\|"ACCEPT"\|"DECLINE"}` | Snapshot | 409 used, expired or own request | FR-63 |
| `POST /rooms/{id}/reports` | participant, `LIVE`/`ENDED` | `{"reason","note"}` | `{"id"}` | 422, 429 | FR-16, UC-03-08 |
| `GET /admin/reports` | admin | | `{"reports":[ReportRow]}` | 403 | FR-17, UC-03-09 |
| `GET /admin/reports/{id}` | admin | | Report | 403, 404 | FR-17, UC-03-09 |
| `POST /admin/reports/{id}/resolve` | admin | `{"action":"DISMISS"\|"END_DEBATE"\|"SUSPEND","reason"}` | `{"status":"resolved"}` | 403 own debate, 409 already decided or debate already over, 422 | FR-17 |
| `GET /admin/topics` | admin | | `{"topics":[AdminTopic]}` | 403 | FR-07, UC-02-02 |
| `POST /topics` | admin | `motion`, `category`, `cefr_level`, `vocabulary` | AdminTopic | 403, 422 | FR-07 |
| `PATCH /topics/{id}` | admin | `version` and any of the fields above or `is_active` | AdminTopic | 403, 404, 409 old `version`, 422 | FR-07 |
| `GET /rooms/{id}/transcript` | participant, `ENDED` | | Transcript | 403, 404 | FR-27, UC-05-02 |
| `GET /rooms/{id}/feedback` | participant, `ENDED` | | Feedback, the caller's own | 403, 404 | FG-06 to FG-10 |
| `POST /rooms/{id}/feedback/retry` | participant, `can_retry` | `{}` | Feedback | 409, 429 | UC-10-01 |
| `PUT /rooms/{id}/transcript/{line_id}/flag` | the speaker of a `SPOKEN` line | | the line, `flagged: true` | 403, 404 | Architecture §7.5 |
| `DELETE /rooms/{id}/transcript/{line_id}/flag` | the same person | | the line, `flagged: false` | 403, 404 | Architecture §7.5 |
| `GET /me/debates?page={n}` | signed in | | `{"debates":[DebateRow],"next_page"}` | | FR-50 |
| `GET /me/progress` | signed in | | Progress, the caller's own | | FR-51 |

- `end_reason` gains `CONCEDED`; `ended_by` is the user who conceded.
- Snapshot gains `extension`: `null` or `{"requested_by","status":"PENDING"|"ACCEPTED"|"DECLINED","expires_at"}`.
  A request expires after 20 s; from then on every read returns it as `DECLINED`. One request per room,
  whatever the answer. Accepting adds 120 to `duration_seconds`, which moves the end time.
  The field must be present (`null` before any request): the UI offers more time only when it is.
- `reason` for reports: `HARASSMENT`, `HATE`, `SEXUAL`, `OTHER`; `note` up to 500 characters, may be empty.
  The snapshot gains `can_report: true` for a participant of a `LIVE` or `ENDED` room; the UI shows
  Report a problem only then. The report is always about the other participant. Sending the same
  reason and note again returns the first `id` (UC-03-08 A2). Nothing about a report may appear in
  the other person's snapshot. To end the debate as well, the UI calls `end` with `MANUAL` afterwards.
- `ReportRow`: `id`, `created_at`, `reason`, `motion`, `room_live`, `reported_name`, `reporter_name`. Undecided
  only, live debates first, then oldest first, at most 50.
- `Report`: a ReportRow plus `note`, `own_debate` (the caller took part in it) and
  `context`: `[{"name","text"}]`, at most the last 10 transcript lines before the report.
- `END_DEBATE` ends a `LIVE` room with the new `end_reason` `MODERATED`, `ended_by: null`. `SUSPEND` uses the
  existing suspension and also ends the room if it is `LIVE`. Both must stop the audio on the server
  (delete the LiveKit room). A debate whose time is already up ends as `TIMER` and keeps its report; `END_DEBATE` then
  answers 409. Suspending an account from the accounts page also ends its `LIVE` debate as `MODERATED`. `reason` is 1 to 500 characters and is kept with the admin who decided.
- `DebateRow`: `room_id`, `motion`, `partner_name`, `side`, `started_at`, `ended_at`,
  `end_reason`, `report_status` (`READY`, `PROCESSING`, `UNAVAILABLE`), `report_can_retry`. No score or result field.
  `partner_name` is `null` when that account is gone. Only the caller's `ENDED` rooms, newest `ended_at`
  first, 20 per page, `page` from 1; `next_page` is a number or `null`.
- `AdminTopic`: a Topic plus `is_active`, `version` (number, rises with every save) and `vocabulary`: up to 10
  strings of up to 60 characters. `motion` 1 to 200, `category` 1 to 80. `GET /topics` returns only active
  topics and may carry `vocabulary` too; Create room shows it. `POST /rooms` with a retired topic is 422, as for an unknown one.
- The snapshot gains `captions`: `"ON"` while speech-to-text runs in a `LIVE` room, `"UNAVAILABLE"` when it broke;
  missing when there is none. An `ENDED` room gains `has_transcript: true`, and so does its `DebateRow`.
- Captions are LiveKit data messages, topic `caption`:
  `{"user_id","segment","text","final"}`. `segment` counts up per person; a partial is replaced by the next message with the same number.
  Send them from the server (`RoomService.SendData`) or a **hidden** participant: the UI ignores a caption
  that comes from a debater. A worker that is not hidden would also be taken for the partner.
- `Transcript`: `status` (`COMPLETE`, `PARTIAL`, `PROCESSING`), `motion`, `started_at`,
  `participants`: `[{"user_id","display_name","side"}]` (`display_name` is `null` for a deleted account) and
  `lines`: `[{"id","user_id","at_ms","source":"TYPED"|"SPOKEN","text","unclear"}]` in time order. `unclear` is a list of
  `[start, end]` character positions in `text` that the recogniser was unsure of; leave it out when there are none.
  Spoken lines gain `flagged` (`true` or `false`): the UI offers "Not what I said" only when it is there.
- An `ENDED` snapshot gains `report_status`, the same values as in `DebateRow`. The wrap-up and the history row open the
  report when it is `READY` or `PROCESSING`. When it is `UNAVAILABLE` and `report_can_retry` is `true`, in the snapshot and
  in the row, they link to it as "Check the report", because the learner can ask for it again there. The wrap-up asks again every
  10 seconds while it is `PROCESSING`. Missing: "coming in a later release". A room with a report must have a transcript.
  When the analysis service cannot be reached, the API tries again for about half an hour before it gives up.
- `Feedback`: `motion`, `can_retry` and five parts. Each part is `{"status":"PROCESSING"}`, `{"status":"UNAVAILABLE"}`, or
  `"READY"` with every field below. `Quote` is `{"line_id","text"}`.
  - `summary`: `text`, `judge` (name and version), `evaluators` (number), `scores`. `scores` holds up to six; one is left out
    when fewer than two judges found enough evidence for it, and the page says that some are missing.
  - `language`: `metrics`, `notes`, `scores`. `metrics`: `words`, `words_per_minute`, `fillers_per_100_words`, `pauses`,
    `longest_pause_ms`, `talk_share` (0 to 1), `lexical_diversity` (0 to 1), `words_per_sentence`. Each is a number, or `null`
    for "not enough data", never 0 in its place.
  - `argument`: `points`, `notes`. Point: `id`, `quote`, `outcome` (`ANSWERED`, `CONCEDED`, `NO_ANSWER`), `answer` (Quote from the
    other person, or `null`), `comment` (may be empty).
  - `evidence`: `claims`. Claim: `id`, `quote`, `claim`, `verdict` (the five values in architecture §9.2), `contested`,
    `assessments` `[{"by":"EVALUATOR"|"SKEPTIC","verdict","confidence","reason"}]`, `sources` `[{"title","publisher","url","snippet"}]`.
    `confidence` may be a number from 0 to 1, `LOW`, `MEDIUM` or `HIGH`, or left out; `publisher` may be left out and `snippet`
    may be empty (2026-12-04, so FG-08's output fits as it is; see question 9).
    `checked` may be left out; `false` means the search or the evaluation failed, so there is no verdict to show (FG08-08).
    `why` says why there are no sources: `OPINION` and `PREDICTION` (not searched), `NO_RESULTS` (searched, nothing found),
    or `null`. It may be left out.
  - `practice`: `drills` `[{"id","title","task","note_id"}]`.
  - Note: `id`, `kind`, `quote`, `problem`, `repair`. Language kinds: `GRAMMAR`, `VOCABULARY`, `CLARITY`, `SENTENCE_STRUCTURE`.
    Argument kinds: `STRUCTURE`, `REBUTTAL`, `EVIDENCE`, `RELEVANCE`, `FALLACY`. Ids are unique in one report.
  - Score: `name`, `score` (0 to 100), `reason`, `contested`. Names in `language`: `GRAMMAR`, `VOCABULARY`, `FLUENCY`, `CLARITY`. Names in
    `summary`: `ARGUMENT_QUALITY`, `RELEVANCE`, `EVIDENCE`, `REASONING`, `REBUTTAL`, `COUNTERARGUMENTS`. The caller's only.
- `Progress`: `reports`, `metrics`, `recurring`. `reports` is `[{"room_id","ended_at"}]`: the caller's last 5 `READY`
  reports at most, **oldest first**. `metrics` has `words_per_minute`, `fillers_per_100_words`, `longest_pause_ms` and
  `lexical_diversity`, each a list with one entry per report in the same order, a number or `null` (the same meaning as in
  `Feedback`). `recurring` is `[{"kind","label","room_ids"}]`: a note kind that came back in 2 or more of those reports, most
  frequent first, at most 3. `kind` is a note kind, `label` one plain sentence (no level, grade or score), `room_ids` the
  reports it is in. Fewer than 3 reports is not an error: send what there is, and the page says how many more it needs.
- No server change: appearance (FR-65, kept in the browser), browsing and filtering motions (FR-06), soft turn mute (FR-61), Point of information (FR-62, LiveKit data
  messages) and the speaking indicator (FR-20) are client-side.

### Additional backend routes

All paths use the same /api/v1 prefix.

| Method and path | Access and response |
| --- | --- |
| GET /debates/{id}/report | Same as GET /rooms/{id}/feedback |
| POST /debates/{id}/analysis/retry | Same as POST /rooms/{id}/feedback/retry |
| GET /debates/history | Same pagination as GET /me/debates |
| GET /rooms/{id}/transcript/export or /debates/{id}/transcript/export | Participant downloads the ended transcript as JSON |
| DELETE /debates/{id} | Either participant removes the ended debate for both, 204 |
| DELETE /topics/{id} | Admin retires the topic, 204 |
| GET /admin/deletion-requests | Admin receives a requests array of user_id and requested_at |
| DELETE /admin/deletion-requests/{id} | Admin completes an existing account deletion, 204 or 409 for active users |

A flag change invalidates prior feedback. A new job excludes flagged speech and requires evidence from both speakers. Remote erasure retries after outages. An accepted retry is rate limited for 30 seconds.

## Backend contract status

Status checked 2026-12-24 against `api/authify` and its targeted tests. N1, N2, N4, N5, N7 and N8 have backend implementations; N3 remains worker-owned and N6 remains gated on the judge check. Implemented code is not released until its branch is reviewed and merged. Reasons and contract rules:
[PLANNED_FEATURES.md](../docs/pa5/PLANNED_FEATURES.md).

| # | Need | For | Status |
| --- | --- | --- | --- |
| N1 | Keep finished reports | Tài, Tuấn | Implemented in `authify`; report persistence/readback tests pass |
| N2 | An honest status for partial and failed reports | Tài | Implemented in `authify`; status is derived from participant report parts |
| N3 | Fill in the speaking measurements | Khoa, Tuấn | Pending in the Python worker; not part of Tài's backend changes |
| N4 | More time in free flow | Tài | Implemented in `authify`; endpoint tests cover countdown, accept/decline, expiry and repeat requests |
| N5 | Live audience | Tài | Implemented in `authify`; tests verify listener JWT grants and removal retry against a local Twirp test server; validate with configured LiveKit before release |
| N6 | Debate rating | Tài, Tuấn | Blocked on the judge stability check; not implemented |
| N7 | Database differences | Tài | Upgrade runner and schema docs updated; migration test passes on PostgreSQL 18.6; verify target PostgreSQL 16 before release |
| N8 | Server faults found by testing | Tài | Implemented in `authify`; focused regression tests pass |
| N9 | Faults in the N1, N2 and N5 code | Tài, Triết | Fixed 2026-12-26 with tests; 6 also needs the analysis service to report a waiting retry as `PROCESSING` (SCRUM-75) |

**N1. Keep finished reports.** Implemented in `authify`: each participant's finished `Feedback` projection is saved in PostgreSQL and served from there after worker-cache expiry. It is removed with the debate/account and when a transcript flag invalidates the report. The API shape is unchanged. A later run replaces it only when the new report has at least as many ready parts. While a retry runs, the saved ready parts stay readable and the other parts are `PROCESSING`. A job that has expired can be retried; it is then sent again as a new job.

**N2. Partial and failed reports.** Implemented in `authify`: report status is calculated from each participant's report parts. It is `PROCESSING` while any part is still being written, `READY` when at least one part is ready and none is processing, and `UNAVAILABLE` when none is ready. `can_retry` remains unchanged.

**N3. Speaking measurements.** `workers/analysis/projection.py` always sends `null` for every entry in
`language.metrics`, so the page shows "Not enough data" and `GET /me/progress` never has a trend.
`compute_speech_metrics` in `workers/transcription/metrics.py` already calculates them. Pass its result
through for spoken debates; keep `null` where there is no real timing, as in a typed debate.

**N4. More time in free flow.** Implemented in `authify`: `POST /rooms/{id}/extension` and the snapshot's `extension` field are server-owned. Requests are limited to one per debate, unavailable during the 3-second start countdown and final 15 seconds, expire after 20 seconds, require the other debater's response, and add 120 seconds only on acceptance. Regression tests cover countdown, accept/decline, late acceptance and repeat requests.

**N5. Live audience (FR-60).** Implemented in `authify`: separate creator-controlled audience codes, dual consent, a five-listener cap, listener-only snapshots, and listener removal on stop/end. Tests verify listener JWT publish/data restrictions and retry removal after a failed response from a local Twirp test server. Listener access never includes reports or transcripts after the debate. Validate against configured LiveKit before release.

| Method and path | Who, when | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `PUT /rooms/{id}/audience` | creator, `LOBBY`/`READY` | `{"allowed":true\|false}` | Snapshot; a new code each time it is turned on | 403, 409 |
| `PUT /rooms/{id}/audience/consent` | debater; `true` only in `READY`, `false` until `ENDED` | `{"consent":true\|false}` | Snapshot | 403, 409 |
| `POST /rooms/watch/lookup` | signed in | `{"code"}` | WatchPreview | 404 wrong or expired |
| `POST /rooms/watch` | signed in | `{"code"}` | listener Snapshot | 404, 409 full, 403 not agreed or stopped |

- Snapshot gains `audience`: `{"allowed","code","cap":5,"consent":{"<user_id>":true|false|null},"stopped_by","listeners":[{"user_id","display_name"}]}`.
  `code` is for debaters only. Before `LIVE`, `consent` holds only the caller's own answer.
- A listener's snapshot has `viewer: "LISTENER"`, `code: null` and `consent: {}`.
- `WatchPreview`: `{"room_id","motion","format","duration_seconds","debaters":[names],"state":"OPEN"|"FULL"|"CLOSED"}`.
  `room_id` is set only when the caller is a debater there.
- **At the start,** listeners stay only if both debaters consented. `consent: false` in `LIVE` sets `stopped_by`
  and removes every listener for the rest of the debate. The answer does not wait for LiveKit: the server removes them
  from the audio right after it, and tries again every 5 seconds until that worked.
- **Cancelled or expired:** a former listener's `GET /rooms/{id}` returns the `CANCELLED` snapshot with its
  `end_reason`. Their place and the listener code end.
- Admitted listeners may call `GET /rooms/{id}`, `GET /rooms/{id}/turns` and `POST /rooms/{id}/token`. After a stop,
  a cancel or an expiry, the last two answer 403.
- **After a stop,** a former listener's `GET /rooms/{id}` still returns the snapshot, with `stopped_by`, so the page
  can say who stopped it. After the end it returns the `ENDED` snapshot, without `has_transcript` or `report_status`.
- Listener token: `canSubscribe: true`, `canPublish: false`, `canPublishData: false`, `hidden: true`. On stop and on
  end, remove them from the LiveKit room at once (`RemoveParticipant`).
- **When a debater leaves before the start,** every stored `consent` is cleared: it was given for that pair.
- A listener who takes the free seat with the debate code stops being a listener.
- **A listener removed before the start** still gets the snapshot from `GET /rooms/{id}`, without themselves in
  `listeners`. The page then says that the debate no longer takes listeners.
- Listeners never count toward seats, history, transcripts or reports.

**N6. Debate rating (FR-66).** The page offers nothing until `GET /users/me` sends `rating`. How the numbers are
worked out is in [PLANNED_FEATURES.md](../docs/pa5/PLANNED_FEATURES.md) section 2. **Do not send ratings to real
learners before the judge check there has passed.**

- `POST /rooms` accepts `rated` (default `false`); Snapshot and Preview return it, so the partner sees it before agreeing.
  The page sends the field only when the caller has a `rating`.
- `GET` and `PATCH /users/me` gain `rating` (whole number) and `suggested_level` (the next level up, or `null`). The rating
  is never sent for anyone else. The page ignores a suggestion that is not exactly one level up. Changing the level
  does not change the rating.
- `Feedback` gains `rating`: `{"status":"PROCESSING"}`, `{"status":"NOT_RATED","reason"}` or
  `{"status":"RATED","before","after","change"}`, whole numbers with `before + change = after`; anything else is not shown.
  `reason` is `PRACTICE`, `TOO_SHORT`, `MODERATED`, `JUDGES_DISAGREE`
  or `NO_RESULT`.
- The analysis service returns each speaker's combined score and `contested` flag to the API only. The other person's
  score never reaches the browser.
- One stored change per person and room, applied once in one transaction, even when a report is made again.

**N7. Database differences.** The entity mappings in `api/authify/src/main/java/org/debatespeak/authify/entity/` define the physical tables. `DatabaseUpgradeRunner` applies the PA4 text/reason column widening and refresh-token revocation/hash-column upgrade once on PostgreSQL. Its integration test creates an isolated legacy schema, verifies the upgrade and reruns it to verify idempotence.
Run it against an isolated test database with `mvn -f api/authify/pom.xml -Dspeech.pgPort=<port> -Dtest=PostgresMigrationIntegrationTests test`. The test expects database `speech_test`, user `postgres`, and `POSTGRES_PASSWORD` when password authentication is enabled.

*1. A database from PA4 is not the same as a new one.* Existing installations need these upgrades; the runner applies them automatically:

| Column | PA4 database before upgrade | New database | Upgrade |
| --- | --- | --- | --- |
| `transcript_segments.text` | `varchar(500)` | `text` | Alter to `text` so long spoken lines are retained |

`DatabaseUpgradeRunner` widens this column once.

Two effects of the upgrade that are not faults: old rooms have no `original_motion`, so the server reads the motion
from the topic; and accounts deleted more than 6 days ago are erased, with their debates, at the first start.

`account_suspensions.reason` is widened from `varchar(255)` to `varchar(500)` to match the API's accepted 500-character reason (N8).

*2. Refresh-token storage.* New sessions store SHA-256 digests in `auth_sessions.current_token` and `previous_token`, each `varchar(64)`. The upgrade replaces legacy plaintext values with a fixed digest, clears the previous token and revokes each existing session before narrowing the columns. Users with legacy sessions must sign in again.

*3. Schema documents were out of date.* The database document now identifies the
physical `authify` schema; architecture section 13.2 is explicitly marked as a
logical proposal and links to that physical summary. The proposals below remain
intentionally different and must not be used as deployment DDL. They are the
[database document](../api/app/core/database_document.md) (Tài, 2026-10-26) and section 13.2 of the
[architecture spec](../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md), marked "proposed".

| Data | Real table | Database document proposal | Architecture 13.2 proposal |
| --- | --- | --- | --- |
| Accounts | `users`: `display_name`, `cefr_level`, `email_verified`, `is_suspended`, `deleted_at`; goals in `user_goals` | `users`: `full_name`, `target_cefr`; no verified, suspended or deleted columns | `users` and a separate `user_profiles` |
| Roles | `LEARNER`, `ADMIN` | `debater`, `moderator`, `admin` | `LEARNER`, `ADMIN` |
| Sign-in | `auth_sessions`, one row per device | `refresh_tokens`, one row per token | `auth_refresh_tokens`, one row per token |
| Email codes, suspensions | `auth_codes`, `account_suspensions` | none | none |
| Motions | `topics`: text id, `active`, `revision`, `vocabulary` as text | `debate_topics`: UUID id, `title`, JSONB words | `debate_topics`: UUID id, `title`, text array |
| Rooms | `debate_rooms`: `code`, `duration_seconds`, `creator_side`, `end_reason`, `ended_by`, `original_motion`; also `CANCELLED` | `turn_seconds`, `livekit_room_name`; no code, creator or `CANCELLED` | `invite_code`, `stance_mode`; no end columns |
| Seats | `room_participants`: `side` (`FOR`, `AGAINST`), `ready`, `input`; no time of consent | `debate_members`: `PROPOSITION`, `OPPOSITION`, `has_consented` | `debate_participants`: `PRO`, `CON`, `consent_given_at` |
| Sessions | `debate_sessions`: `analysis_dispatch`, `dispatch_attempts`, `analysis_job`, `retry_at` | none | `debate_sessions` with start, end and `analysis_status` |
| Transcript | `transcript_segments`: `at_ms`, `source`, `speaker_seq`, `words` as text, `unclear`, `flagged`; no end time | `transcripts`: start and end offsets, `audio_track_id` | start and end times, `words` as JSONB |
| Reports | `feedback_reports`: one row per room and user, with `job_id`, `status`, JSON body and `created_at` | `debate_reports`, `transcript_feedbacks`, `personalized_drills`, `fact_check_results` | `learning_reports`, `language_feedback`, `argument_feedback`, `detected_claims`, `evidence_sources`, `judge_evaluations`, `consensus_results`, `analysis_jobs` |
| Audience and extension state | `debate_rooms`: extension requester/status/expiry and audience allowed/code/stopped-by; `room_participants.audience_consent`; `room_listeners`: room/user/joined/active/media-removal state | none | none |
| Abuse reports | `abuse_reports`: `reported`, `last_seq`, `action`, `decision`, `decided_at` | none | `abuse_reports`: `status`, `handled_by` |
| Deletion waiting on Redis or LiveKit | `pending_remote_erasure` | none | none |
| Links between tables | One foreign key only (`user_goals` to `users`); the code does the cleaning up | Foreign keys on every table | Foreign keys on every table |

*4. PA5 schema change status.*

| For | Table | Change |
| --- | --- | --- |
| N4 | `debate_rooms` | Implemented: `extension_requested_by`, `extension_status` (16), `extension_expires_at` |
| N1 | `feedback_reports` | Implemented: `room_id`, `user_id`, `job_id`, `status`, `body`, `created_at`; one row per person and room |
| N5 | `debate_rooms` | Implemented: `audience_allowed`, `audience_code` (8, unique), `audience_stopped_by` |
| N5 | `room_participants` | Implemented: nullable `audience_consent` |
| N5 | `room_listeners` | Implemented: `room_id`, `user_id`, `joined_at`, `active`, `media_removal_pending`, nullable `removed_at`; unique per room/user |
| N6 | `users`, `debate_rooms`, `rating_changes` | Not implemented; wait for judge stability check |

N2 and N3 need no database change. PostgreSQL integration coverage verifies that the N7 column upgrades and token revocation are applied once.

**N8. Server faults found by testing.** The seven fixes are implemented in `authify`; focused regression coverage is in `AccessControlTests`, `AuthServicePasswordTests` and `PostDebateTests`. The table records the original failure and proposed fix for traceability.

| # | Original failure | Where | Applied fix |
| --- | --- | --- | --- |
| 1 | Two tabs that renew the session at the same moment can both be signed out | `AuthService.refresh` reads the session without a lock | Read it with `PESSIMISTIC_WRITE`, as rooms are |
| 2 | The person who was reported can delete the debate, and the abuse report goes with it before a moderator decides | `DELETE /debates/{id}`; erasing an account too | Refuse or delay the deletion while a report is open |
| 3 | A password over 72 bytes answers 500, though 128 characters are allowed. Vietnamese letters take 2 or 3 bytes each | BCrypt, on register and on reset | Check the bytes and answer 422, or hash the password with SHA-256 first |
| 4 | A suspension reason of 256 to 500 characters answers 500, and the person is not suspended | `account_suspensions.reason` | See N7 |
| 5 | `PATCH /users/me` with only `cefr_level` erases `native_language` | `AuthService`, profile update | Leave fields that are not sent alone. Until then the page sends both |
| 6 | A stolen refresh token is refused, but the session is not revoked: the exception rolls the change back | `AuthService.refresh`, "reuse detected" | `noRollbackFor = ResponseStatusException.class`. Do it after 1, or 1 gets worse |
| 7 | A motion with emoji can be refused below 200 characters | Motion length is counted in UTF-16 units | Count code points |

**N9. Faults in the N1, N2 and N5 code.** Found 2026-12-24 by running `b5c184f` on PostgreSQL 16 with a real LiveKit
server and a stand-in analysis service. All seven were fixed on 2026-12-26, each with a test in `PostDebateTests`.
For 7, the API removes a stopped listener again every 5 seconds for 10 minutes, while the debate is live, so someone
who reconnects with an old token can hear at most a few seconds.

| # | What happens | Where | Suggested fix |
| --- | --- | --- | --- |
| 1 | A stopped listener stays connected and can still hear the debate. LiveKit answers 401 to every removal, so the stop answers 503 and the retry never succeeds | `RoomService.removeLiveKitListener`: the token has `roomAdmin` without `room` | Add `"room", roomId.toString()` to the grant. With it, LiveKit answered 200 and the listener was out |
| 2 | A listener's snapshot holds the debate code, so a listener can take the free seat | `RoomService.snapshot` sends `r.getCode()` to everyone | Send `null` when `viewer` is `LISTENER` |
| 3 | `GET /rooms/{id}/feedback` answers 500 for a debate that was never sent to analysis, such as every PA4 debate | `ReportController.project`: `Set.of(...).contains(null)` throws | Compare with `equals`, as before |
| 4 | When one debater opens the finished report first, the other's report is not saved. Their history says there is no report until they open it, and it is lost when Redis expires | `ReportController.project` sets the shared session to `READY` or `FAILED` after saving one person's report | Save both reports there, or leave the session state to `AnalysisDispatch.reconcile` |
| 5 | Retry does nothing when every part failed. The API sends the same `PUT` again, and the analysis service does not queue a job it already has | `ReportController.retry` treats `FAILED` as "never sent" | Call `remote.retry` when the job was accepted before |
| 6 | After a retry of a partial report, the old saved report is still returned, so the page does not show that it is being written | `ReportController.project` returns the saved report first | Delete the saved report on retry, or ask the service while the state is `ACCEPTED` |
| 7 | A removed listener can rejoin the LiveKit room with the old token until it expires, up to 5 minutes | `RoomService.liveKitToken` | Shorten the listener token, or keep checking for removed listeners until it has expired |

### Historical frontend questions

These entries preserve the original design discussion. Their "Until then" notes
are historical snapshots and are superseded by the current status table above.
They are not a statement that those backend capabilities are still missing.

Original design discussion follows for context. The endpoint tables above describe current behavior.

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

4. **Can the backend add abuse reports and the moderator queue?** (asked 2026-12-03, FR-16, FR-17)
   - **Why:** strangers meet here by voice. Today the only answer to abuse is to leave, and nobody
     ever finds out.
   - **Change:** one `abuse_reports` table (room, reporter, reported, reason, note, created, decided
     by, outcome, reason, decided at), the four rows above, and `can_report` in the snapshot.
     `requireAdmin` and `suspendUser` already exist; call them.
   - **A suspended person keeps talking today:** `suspendUser` blocks their API calls, but an open
     LiveKit connection stays up until it drops. Deleting the LiveKit room on `END_DEBATE` and
     `SUSPEND` closes that gap.
   - **Until then:** no `can_report`, so no button; the admin page says reports are not available on
     this server yet. This frontend can merge first.

5. **Can admins manage the motions?** (asked 2026-12-03, FR-07, a Must)
   - **Why:** the eight motions are written in `seedTopics`. A bad or outdated one can only be changed in code.
   - **Change:** `is_active`, `vocabulary` and `@Version` on `TopicEntity`, the three rows above behind
     `requireAdmin`, and `listTopics` limited to active topics.
   - **Copy the motion into the room first:** `RoomService` reads `topic(room).getMotion()` for every
     snapshot, so editing a topic would reword finished debates, their transcripts and reports. Add a
     `motion` column to `RoomEntity`, filled on create, and fill it once for old rooms.
   - **Until then:** browsing works today. The admin page says motions cannot be managed on this
     server yet. This frontend can merge first.

6. **Can the room get captions and a transcript?** (asked 2026-12-03, FR-23 to FR-27, for Tài and Khoa)
   - **Why:** every kind of feedback in PA5 must quote the transcript, so nothing after this works without it.
     The badge on the stage already says "Transcribing", and today that is not true.
   - **Change:** a worker that joins each LIVE room hidden, with one STT stream per microphone track, and saves final
     lines as `source = "SPOKEN"`; `GET /rooms/{id}/transcript`; the fields above. The typed half is already stored.
   - **Three things in today's code:** `transcript_segments.text` holds 500 characters, so a long spoken line would
     fail. `GET /rooms/{id}/turns` returns every source; it must return `TYPED` only, or spoken lines would show
     as typed turns. `workers/audio_pipeline.py` falls back to `LocalMockSTTAdapter`, which makes up text, and fills
     in a confidence of 0.95 when there is none. In a real room that would invent a learner's words: on failure
     it must save nothing and the snapshot must say `UNAVAILABLE`.
   - **Until then:** no `captions` and no `has_transcript`, so the UI offers neither. This frontend can merge first.

7. **Can a finished debate get a feedback report?** (asked 2026-12-03, FG-06 to FG-10, for Tài, Khoa and Tuấn)
   - **Why:** it is what PA5 promises, and the page for it exists now. It needs question 6 first: no transcript, no report.
   - **Change:** analysis jobs that start when a room ends, one status per part; the four endpoints and the fields above.
     Until a real report exists, send `report_status: "UNAVAILABLE"`, or leave it out.
   - **Who sees what:** only the caller's own report. The partner's notes and scores must not be in the answer at all.
   - **Quotes:** copy the words from the line exactly. The browser checks them letter for letter, as architecture §20.3
     says, and leaves out what does not match. The risk table in §16 says "normalized whitespace/case"; a quote
     accepted that way would be dropped on the page. Which one is right?
   - **Notes:** at most 3 for A2, 5 for B1, 7 for B2 and 10 for C1 (architecture §10.1). No language note on unclear words.
   - **Flagged lines:** only the speaker can flag, so nobody can remove the partner's words (the spec says any participant). The
     page hides what quotes the line at once. A later analysis or retry must leave the line out.
   - **Retry:** only the missing parts, a limited number of times, and pressing it twice must not start two jobs.
   - **Evidence:** no source means no verdict; the page shows "Insufficient evidence" whatever is sent.
   - **Until then:** no `report_status`, so nothing opens the page. This frontend can merge first.

8. **Can the server sum up a learner's last reports?** (asked 2026-12-04, FR-51, for Tài, Khoa and Tuấn)
   - **Why:** FR-51 asks for progress over time, and the Debate history page now has a place for it.
     It needs question 7 first: no reports, nothing to compare.
   - **Change:** `GET /me/progress` and the `Progress` shape above. The numbers are the ones already in each report's
     `metrics`; no new analysis.
   - **Recurring:** count only notes whose quote passed the check in architecture §20.3, and leave out notes on a line
     the speaker flagged. A pattern links to the reports it came from, so the learner can see the quotes.
   - **No judgement:** the page says up, down or about the same, never better, worse, a level or a grade. Keep `label` the same way.
   - **Until then:** a 404 hides the section, as for `GET /me/debates`. This frontend can merge first.

9. **Which fact-check shape goes to the learner?** (asked 2026-12-04, FG-08, for Lộc and Tài)
   - **Why:** PR #93 adds `POST /rooms/{id}/fact-check` and its own panel on the wrap-up; PR #94 adds a Python
     stage with another shape; and the report already has an Evidence part (`evidence` in `Feedback`). If all
     three merge as they are, a learner sees the same claims checked twice, in two different ways.
   - **Proposal:** one result per debate, made by the stage when the room ends, stored in `claims` and
     `evidence_sources` (SCRUM-73), and sent only as `evidence` in `GET /rooms/{id}/feedback`. The wrap-up then
     links to the report and runs no check of its own. The field mapping is in
     [AI_HANDOFF.md](AI_HANDOFF.md) section 4. The page already accepts `confidence` as a word or not at all,
     no `publisher` and an empty `snippet`, so nothing else has to change.
   - **One gap either way:** the page finds a quote by its transcript line `id`. The Python stage has no
     line id (`ClaimInput` has `quote` only), so the claim detector must pass it through.
   - **Until then:** PR #93 and the report do not depend on each other. Decide before both are merged.

## Check against the frontend

Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in the repo-root `.env`, run
`npm run dev` in `web/`, and play one full debate in two browsers (create, join,
Ready, talk or type, end). The exact request bodies the UI sends are in
`tests/helpers/rooms.ts` and `tests/room-*.spec.ts`. Those tests mock the API, so
passing them does not prove the backend works.

For the answers the page reads after a debate, `npm run check:contract` runs the page's
own checking code against your server and lists what it would refuse or hide. How to
run it: [AI_HANDOFF.md](AI_HANDOFF.md) section 5.


## SCRUM-73 audio integration

All paths below use the configured `/api/v1` prefix. Public calls use the participant's bearer token. A room snapshot exposes `has_transcript` when an ended room contains stored lines. `GET /rooms/{id}/turns?after=0` returns only typed turns. Treat sequence numbers as cursors, since spoken rows can create gaps.

`GET /rooms/{id}/transcript` requires an ENDED room and a seat. A nonparticipant receives 403 and a participant before ENDED receives 409. Results are ordered by time then insertion sequence. For the first 8 seconds after a normal end a voice transcript is PROCESSING, because the last spoken lines are still being saved. After that it conservatively returns PARTIAL until a final-drain acknowledgement exists.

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
