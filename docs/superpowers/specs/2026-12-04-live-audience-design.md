# Live audience design (FR-60, UC-03-12)

Date: 2026-12-04. Status: frontend-first design; backend implementation approved on 2026-12-24 and present in `api/authify`. Backend contract: question 10 in
[web/API_CONTRACT.md](../../../web/API_CONTRACT.md), for Tài. Validate LiveKit token issuance/removal and merge before release.

## Intent

A third signed-in person can **watch, read and listen** to a live debate: a classmate, a
teacher, a friend. They are an audience, not a judge. They never speak, type, grade, report
or take a seat. They get in only when **both** debaters agree, and either debater can take
that back at any moment.

FR-60 is a Could, post-MVP item, and audience rooms are deferred in the Vision Document. This
adds it to scope at the frontend owner's request; the team should know (see Open decisions).

## Goals

- A creator can offer listening with a separate link, kept apart from the seat invite.
- Each debater decides on their own, before the debate, whether listeners may hear it.
- Debaters always see who is listening, and can stop it in one press.
- A listener sees the debate as it happens: motion, clock, who has the floor, typed turns,
  captions when the room has them, and hears both voices.

## Non-goals

- Judging, scores, notes or chat from listeners (FR-55, FR-56 stay separate).
- Listeners after the debate: no transcript, no report, no history row for them.
- Public or signed-out watching, recordings, more than one room at a time.

## Anti-goals (a failure even if it works)

- Anyone hears a learner who did not tick the box, or after they withdrew.
- A listener is taken for the partner: shown in the partner chip, counted for the 60-second
  drop rule, or treated as the speaker.
- A debater feels pushed to agree: the box is unticked, its wording neutral, and saying no
  changes nothing else about the debate.
- The seat invite becomes a listening pass, or the listening link a way into a seat.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | A separate listener link the creator switches on; a separate consent per debater; withdraw at any time | A second code and more server work; clear control and consent |
| B | The seat invite doubles as a listening pass when the room is full | One code, but anyone with the debate invite can listen; weak consent |
| C | Share the finished transcript only | Little risk, but not live, which is the point |

The user chose A on 2026-12-04.

## The design

### Creator: offering listening (`LOBBY` and `READY`)

On the invite screen, and on the Agree screen for the creator, a quiet switch:
**Allow listeners**, with "Up to 5 people can listen. They cannot speak or type." When on, a
listener code and **Copy listener link** (`#/watch/<code>`) appear below the seat invite,
visually second to it. Turning it off removes the code. It cannot be turned on once the
debate is `LIVE`. The cap is 5 (our call, from "capped by the creator"; a choice of cap can
come later).

### Both debaters: consent (`READY`)

When listening is allowed, the Agree step shows a second, separate checkbox under the debate
consent, unticked: **Let listeners hear this debate**, with "They hear both of you and see
typed turns. You can stop it at any time." It is not required for Ready. Listeners are let in
only when both boxes are ticked when the debate starts. The partner's choice is not shown before
the start, so nobody is pressed by the other's answer.

### On the stage: who is listening, and stopping it (`LIVE`, debaters)

When listeners are allowed and both agreed, a line under the motion (nothing at all
otherwise, so neither debater learns the other's answer before the start): **2 listening: Mai, Alex**,
or **Listeners allowed · nobody yet**. Next to it, **Stop listeners** (text action, not in the
dock where it could be hit mid-sentence). One press, no confirmation: it removes every listener
at once, for the rest of the debate, and the line reads **Listeners stopped by Linh**. It cannot
be turned back on in this debate (our call: a withdrawal should not be renegotiated under
pressure mid-debate). Names come from the server; a listener whose account is gone shows as
"a listener".

### The listener

1. Opens `#/watch/<code>` signed in (signed out: sign in, then back, as for invites).
2. A dialog over Home, like the join dialog: motion, "Linh and Sam", format, and
   **Listen** / **Not now**. Errors: wrong or expired code ("This listener link no longer
   works"), full ("5 people are already listening"), not allowed ("Linh and Sam have not agreed
   to listeners"), and the caller is one of the debaters (opens their room instead).
3. Before the start: "Waiting for the debate to start" with the countdown when it runs. The
   listener is not told how each debater answered. If the debate starts without both boxes ticked,
   the listener sees "Linh and Sam have not agreed to listeners" and nothing of the debate (our call).
   Reloading `#/rooms/<id>` as an admitted listener returns to the same view.
4. `LIVE`: the stage, read-only. Same motion, clock, phase, spotlight, typed turns and
   captions (shown when the room has them; off by default as for debaters, with the same
   toggle). A fixed line: **Listening · you cannot speak**. In a typed debate there is nothing
   to hear: the line reads **Reading · you cannot type**, and there are no audio controls. Audio: both voices, a volume slider
   and output picker; no microphone is ever opened, so no microphone prompt appears. No Mute,
   Type, End, Concede, Extend, Point of information or Report a problem.
5. Stopped by a debater, or the room ends: the stage is replaced by **Linh stopped sharing this
   debate** or **The debate has ended**, with Back to home. Nothing after the debate is shown.
6. The debate never starts: if the creator cancels, the listener sees **This debate was cancelled**.
   If the room expires, they see **This room expired before the debate started**. Both have Back to
   home. Their place is removed, polling stops, and no audio was ever connected.

### What the server must do (question 10)

- Snapshot gains `audience` (missing means the server has none, and nothing above is offered):
  `{"allowed", "code" (debaters only, else null), "cap", "consent": {"<user_id>": true|false|null},
  "stopped_by" (user id or null), "listeners": [{"user_id","display_name"}]}`.
  For a listener, the snapshot carries `viewer: "LISTENER"`, `audience.code: null`, and its
  `participants` without anything private (no `ready` detail is needed; the same fields are fine).
- `PUT /rooms/{id}/audience` creator, `LOBBY` or `READY`: `{"allowed": true|false}`; a new code each time it is turned on.
- `PUT /rooms/{id}/audience/consent` debater: `{"consent": true|false}`. `true` only in `READY`;
  `false` any time before `ENDED`. In `LIVE`, `false` sets `stopped_by` and removes every listener.
- `POST /rooms/watch` signed in: `{"code"}` → the listener snapshot. Before `LIVE` it admits to a
  waiting state; at the start, listeners stay only if both consents are `true`. 404 wrong or expired code,
  409 full, 403 not agreed or stopped, and the caller's own room returns their normal snapshot.
- `GET /rooms/{id}` and `GET /rooms/{id}/turns` allowed for an admitted listener; 403 once stopped.
- `POST /rooms/{id}/token` for a listener: `canSubscribe: true`, `canPublish: false`,
  `canPublishData: false`, **`hidden: true`**. Stopping or ending must remove listeners from the
  LiveKit room (`RemoveParticipant`) at once, not wait for the token to expire.
- Cancel and expiry end every admission and the listener code. A former listener's `GET /rooms/{id}`
  returns the `CANCELLED` snapshot with `end_reason` `CANCELLED` or `EXPIRED`, so the page can say what
  happened; `GET /rooms/{id}/turns` and `POST /rooms/{id}/token` return 403.
- Listeners never count toward the two seats, history, reports or transcripts.

Refinements (builder's call, 2026-12-04):

- **Preview.** `POST /rooms/watch/lookup {"code"}` → `{"room_id", "motion", "format", "duration_seconds",
  "debaters": [names], "state": "OPEN"|"FULL"|"CLOSED"}`, and 404 only for a wrong or expired code.
  `room_id` is set when the caller is a debater there. The dialog can then name the debaters, even in its errors.
- **Consent privacy.** Before `LIVE`, `consent` holds only the caller's own entry. Listeners always get `{}`.
- **A removed listener's view.** After a stop, their `GET /rooms/{id}` still returns the snapshot, with
  `stopped_by` set, so the page can name who stopped it. This replaces "403 once stopped" above for that one
  call; `GET /turns` and `POST /token` do answer 403. After `ENDED` they get the `ENDED` snapshot.
- **A room that never starts.** See "Cancel and expiry" above. `POST /rooms/watch` with the old code returns 404.

### Frontend changes in outline

- `contracts.ts`: the `audience` and `viewer` fields; `api.ts`: the four calls.
- `debateAudio.ts`: pick the partner by user id (the other participant in the snapshot), not
  "the first other person in the call", so a listener the server failed to hide is never the
  partner. A listener connects with no microphone.
- `InviteView`, `AgreeView`: the switch, the link and the second checkbox.
- A new `ListenerStage` for the read-only stage, reusing the clock, spotlight and caption parts.
  `LiveStage.tsx` is already over 400 lines (ARCHITECTURE.md §7), so listeners do not get
  branches inside it; it only gains the "listening" line.
- `#/watch/:code` route and a `WatchDialog` modelled on `JoinDialog`.
- Mock: audience fields, the four endpoints, and listeners in `mockAudio.ts`; the four-person
  walk adds Mai listening to Linh and Sam, then Sam stopping it.

### Specs to update before code

`SOFTWARE_ARCHITECTURE_SPEC.md` FR-60 note ("frontend built on a branch, backend question 10"),
`docs/requirements/PROJECT_PROPOSAL.md` (AGENTS.md §5.1), `web/API_CONTRACT.md` rows and question 10, `DESIGN.md` (the listening line and the listener
stage), and the room flow design (screens and Other endings). `docs/requirements/USE_CASE_CHANGES.md` is Tuấn's:
tell him, do not edit it.

## Done when

- A listener hears and sees a voice debate on the mock and can do nothing else; the debaters'
  partner chip, drop timer and spotlight ignore the listener.
- Nobody can listen unless both boxes were ticked; stopping removes the listener's stage within
  one poll (5 s) on the mock, and the line names who stopped it.
- A listener waiting in a room that is cancelled or expires sees why, and can go back to Home.
- A server without `audience` shows no switch, no box and no line; `#/watch/...` explains the
  link does not work.
- All existing tests pass; new tests cover each state above, at 1440 and 390 px.

## Left to the builder

Exact wording beyond the quoted lines, layout details within DESIGN.md, test file names, and
how the listener stage shares code with `LiveStage`.

## Open decisions (for the team, not blocking the frontend)

- Adding a post-MVP Could item in PA5; the frontend can merge with it hidden until question 10.
- The cap of 5, and whether withdrawal should be final for the debate (chosen: final).
