# Frontend audit: pa4 room flow and auth

Record of 2026-11-27; not kept up to date.

Date: 2026-11-27. Branch: `feature/SCRUM-xx-frontend-audit`, cut from `origin/pa4` at `97694af`.

## How it was done

- Four read-only reviews: plan conformance, live audio, room state, and auth/app shell.
- Sources of truth: `docs/superpowers/specs/2026-11-19-room-flow-design.md`, `docs/superpowers/plans/2026-11-19-room-flow.md`, `web/API_CONTRACT.md`, `AGENTS.md`, `docs/ROADMAP.md`.
- Every P1 and the main P2s were re-checked against the code. P3s were spot-checked only.
- Baseline on this branch: `npm run build` passes, `npm run lint` is clean, and all 204 Playwright tests pass.
- Build warning: the `livekit-client` chunk is 590 kB.

Most of the bugs below are not caught by the tests. See [Test gaps](#test-gaps).

Severity:

- **P1**: breaks a debate or a safety rule.
- **P2**: a real bug in a normal flow.
- **P3**: an edge case, polish, or doc drift.

Paths are relative to `web/` unless they start with `docs/` or `api/`.

---

## P1

### 1. The mic can open after the screen says it won't (consent)

- **Where:** [AgreeView.tsx:104](src/pages/rooms/AgreeView.tsx#L104), [AgreeView.tsx:53](src/pages/rooms/AgreeView.tsx#L53), [LiveStage.tsx:47](src/pages/rooms/LiveStage.tsx#L47), [debateAudio.ts:87](src/rooms/debateAudio.ts#L87).
- **Plan:**
  - spec:166-167: "Type instead … No microphone is requested."
  - spec:21: "No audio leaves a browser until both debaters have agreed."
  - AGENTS.md §7: dual consent.
- **Steps:**
  1. Linh presses I'm ready. The server stores `input: VOICE`.
  2. Linh clicks Type instead, which is still enabled. The card now says "No microphone is used". Nothing is sent to the server.
  3. Sam presses I'm ready, and the room goes LIVE.
  4. `publishMic` is true, so Linh's mic publishes.
- **Fix:** disable the mic card once `me.ready` is true, or send `clearReady` before allowing a switch.

### 2. Token expiry signs the user out mid-debate

- **Where:** [session.ts:36](src/auth/session.ts#L36), [session.ts:58-63](src/auth/session.ts#L58-L63), [rooms/api.ts:16](src/rooms/api.ts#L16), [rooms/api.ts:29](src/rooms/api.ts#L29), [auth/api.ts:131-134](src/auth/api.ts#L131-L134), [App.tsx:56](src/App.tsx#L56), [App.tsx:61-63](src/App.tsx#L61-L63).
- **What happens:**
  - The refresh timer fires exactly at expiry, and only then starts `/auth/refresh`.
  - Any room or turn poll during that round trip finds the token expired and calls `clearSession(true)`. The app goes to `#/sign-in`, the stage unmounts, and audio drops.
  - Any 401 clears the session with no refresh attempt.
  - After laptop sleep, or with throttled background timers, the first request signs the user out even though the refresh cookie is still valid.
  - A refresh that fails briefly (an offline blip) also signs the user out.
- **Odds:** tokens last about 15 minutes and the room polls every 2–5 s, so a 20-minute debate crosses at least one expiry.
- **Fix:** refresh about 60 s before expiry through one shared promise. On an expired token or a 401, refresh once and retry before clearing the session.

### 3. No room backend on pa4, and the room UI has no feature flag

- **Where:**
  - `api/authify/.../AuthController.java` has only auth, user and admin mappings. No Java file mentions rooms.
  - `api/app/rooms/` holds only `.gitkeep`.
  - `api/authify/.../SecurityConfig.java:45` allows GET, POST, PATCH, DELETE and OPTIONS. There is no PUT.
- **Plan:**
  - AGENTS.md §6: "Every feature increment must connect UI -> API -> Database/Service." "Stubs must be feature-flagged …"
  - API_CONTRACT.md:14: "Add `PUT` to the CORS methods."
- **What happens against the real API:**
  - Home and Create show that topics could not be loaded.
  - `POST /rooms/lookup` gets a 404, so [JoinDialog.tsx:14](src/pages/rooms/JoinDialog.tsx#L14) tells a valid invitee "This invite no longer works".
  - I'm ready would also fail CORS, because PUT is not allowed.
- **Status:** the build-order "Done when" checks have not been met on a real stack, and Task 17 (`full-cycle.e2e.spec.ts`) does not exist.
- **Owner:** the backend is Tài's (SCRUM-60, SCRUM-62).
- **Fix:** put the room UI behind a flag until the backend lands, and add PUT to CORS.

---

## P2: live audio

The first three were in the earlier review. All three are confirmed.

### A. The mic chosen in the mic check is ignored

- **Where:** [useMicCheck.ts:19](src/rooms/useMicCheck.ts#L19), [LiveStage.tsx:114](src/pages/rooms/LiveStage.tsx#L114), [debateAudio.ts:93](src/rooms/debateAudio.ts#L93).
- **What happens:**
  - The chosen `deviceId` lives only in the hook's local state.
  - It is lost when AgreeView unmounts.
  - `connect()` accepts `deviceId`, but LiveStage never passes it.
- **Second path:** `setMuted` calls `setMicrophoneEnabled(!next)` with no device. After a rejoin, which starts muted, or after Mute is pressed while connecting, unmuting creates the track on the default mic. So passing `deviceId` into `connect` alone does not fix it.
- **Fix:**
  - Lift `deviceId` into RoomPage state or sessionStorage.
  - Pass it to `connect`.
  - Set it as `audioCaptureDefaults.deviceId`, or call `room.switchActiveDevice('audioinput', id)`.

### B. A partner who never connects is never reported

- **Where:** [debateAudio.ts:88](src/rooms/debateAudio.ts#L88), [LiveStage.tsx:127](src/pages/rooms/LiveStage.tsx#L127).
- **What happens:**
  - The partner state is emitted only if `remoteParticipants.size > 0`.
  - LiveKit does not fire ParticipantConnected for people already in the room during the initial connect.
  - With no partner, `partnerPresent` stays `undefined`. The chip shows "Connecting…" forever, and the 60-second end never starts.
- **Scenario:** the partner closes the tab during the countdown, or their token request fails.
- **Fix:** always emit `{ present: remoteParticipants.size > 0 }` after connect.

### C. The partner shows "Muted" while speaking

- **Where:** [debateAudio.ts:34-35](src/rooms/debateAudio.ts#L34-L35), [debateAudio.ts:46-49](src/rooms/debateAudio.ts#L46-L49).
- **What happens:**
  - `isMicrophoneEnabled` is false until a mic track is published.
  - There is no `TrackPublished` or `TrackUnpublished` handler, and TrackMuted/TrackUnmuted only fire on an existing publication.
  - Both clients connect at countdown zero, so the second to connect often sees the first before their mic is published. A partner who reloads hits it too.
- **Fix:** handle `TrackPublished` and `TrackUnpublished` for the microphone source, and recompute the partner state there.

### 4. A failed mic publish leaves the stage half-broken

- **Where:** [debateAudio.ts:87-89](src/rooms/debateAudio.ts#L87-L89), [LiveStage.tsx:114-116](src/pages/rooms/LiveStage.tsx#L114-L116).
- **What happens:**
  - If `setMicrophoneEnabled` rejects (permission denied, mic busy, or a Safari re-prompt), `connect` rejects after the room has already connected.
  - The partner state and playback check are skipped.
  - The dock stays on "Connecting audio…" even though the partner's audio plays.
  - The message "Audio is not connected" is wrong, and Try again fails the same way.
- **Fix:** catch the mic error separately, show a mic-specific message, and still emit the partner and playback state.

### 5. A failed unmute still shows you as unmuted

- **Where:** [LiveStage.tsx:139-143](src/pages/rooms/LiveStage.tsx#L139-L143).
- **What happens:**
  - `toggleMute` sets `muted=false`, then fires `setMuted` with no await, no catch and no rollback.
  - If getUserMedia fails after a rejoin, the button says Mute while nothing is published.
  - The rejection is also left unhandled.
- **Fix:** await the call, roll back on failure, and show an error.

### 6. Your own reconnect looks like the partner leaving, and can end the debate

- **Where:** [debateAudio.ts:47](src/rooms/debateAudio.ts#L47), [LiveStage.tsx:126-132](src/pages/rooms/LiveStage.tsx#L126-L132).
- **What happens:**
  - A full reconnect makes LiveKit fire ParticipantDisconnected for every remote participant.
  - The screen says "Sam lost connection".
  - If your reconnect then fails, your client sends `endRoom('DISCONNECT')` after 60 s and ends the debate for both people.
- **Fix:** ignore partner-absence events while your own connection is reconnecting or dropped.

### 7. Withdrawing consent can lose a race

- **Where:** [AgreeView.tsx:50](src/pages/rooms/AgreeView.tsx#L50), [AgreeView.tsx:54](src/pages/rooms/AgreeView.tsx#L54), [RoomPage.tsx:55](src/pages/rooms/RoomPage.tsx#L55).
- **What happens:**
  - A presses Not ready yet while B presses Ready.
  - If B wins, A's DELETE gets a 409, and A only sees "That did not go through".
  - The next poll shows LIVE, and A's mic publishes after the countdown.
- **Fix:** remember the user's last intent and do not publish if they withdrew. Treat 409 as "refresh and ask again".

### 8. The mic defaults to on when your seat is not found

- **Where:** [LiveStage.tsx:45-47](src/pages/rooms/LiveStage.tsx#L45-L47).
- **What happens:**
  - `publishMic = me?.input !== 'TYPE'` is true when `me` is undefined, for example on a user id mismatch.
  - `partner` can then be your own seat.
- **Fix:** publish only when `me?.input === 'VOICE'`.

### 9. Any remote participant counts as the partner

- **Where:** [debateAudio.ts:33](src/rooms/debateAudio.ts#L33), [debateAudio.ts:46-47](src/rooms/debateAudio.ts#L46-L47).
- **Why it matters:** the architecture spec (§7.2) has the STT worker join the LiveKit room. If it is not marked hidden, its restart starts the 60-second end, or the chip shows the worker's mic state.
- **Fix:** match the partner by `user_id` from the room snapshot.

## P2: room state

### 10. Polling silently stops when the server is slower than the interval

- **Where:** [useRoom.ts:14-28](src/rooms/useRoom.ts#L14-L28), [useTypedTurns.ts:30-37](src/rooms/useTypedTurns.ts#L30-L37).
- **What happens:**
  - The next tick is timed from when a request starts.
  - The tick change aborts the request still running, and aborts set no error.
  - If responses take longer than 2 s (LOBBY/READY) or 5 s (LIVE), every request is cancelled.
  - The creator never sees the partner join, and nothing on screen says the room is stale.
- **Fix:** schedule the next poll after the current one settles.

### 11. An older poll can overwrite an action's result

- **Where:** [useRoom.ts:16-17](src/rooms/useRoom.ts#L16-L17), [useRoom.ts:31](src/rooms/useRoom.ts#L31).
- **What happens:** `apply()` neither aborts the in-flight GET nor compares freshness.
  - After End, WrapUp shows, then a LIVE snapshot lands. The stage remounts, and the token call returns 409 ("Audio is not connected").
  - After Cancel, the invite comes back for about 2 s.
  - After I'm ready, the button flips back.
- **Fix:** abort the GET inside `apply`, or drop snapshots whose `server_now` is older.

### 12. A partner's typed turn can be skipped for good

- **Where:** [useTypedTurns.ts:33](src/rooms/useTypedTurns.ts#L33), [useTypedTurns.ts:47](src/rooms/useTypedTurns.ts#L47).
- **Steps:**
  1. The partner saves seq 5.
  2. You send and get seq 6, which is merged into `known`.
  3. The next poll asks `after=6`, so seq 5 is never fetched until a reload.
- **When it happens:** it is the normal case when LiveKit is not connected. That includes the mock, which returns 501 for `/token`.
- **Fix:** advance the cursor only from list results, or refetch from the old cursor after a send.

### 13. Response checks are too shallow

- **Where:** [contracts.ts:37-46](src/rooms/contracts.ts#L37-L46), [contracts.ts:81-83](src/rooms/contracts.ts#L81-L83).
- **What is checked:**
  - `isRoomSnapshot` checks only `id`, `motion`, `status` and `participants`.
  - `isParticipant` skips `side` and `input`.
  - `isRoomPreview` skips `format`, `duration_seconds`, `stance_mode` and `room_id`.
- **What breaks:** a backend sending camelCase, or omitting nulls (Jackson `NON_NULL`), still passes. Then:
  - The countdown shows "NaN", and audio never connects ([LiveStage.tsx:50](src/pages/rooms/LiveStage.tsx#L50), [clock.ts](src/rooms/clock.ts)).
  - A missing `input` makes a typing user publish their mic.
  - The join dialog shows "NaN min".
- **Fix:** check every field the UI reads, and treat a mismatch as `unexpected_response`.

### 14. The partner is told "X is ready"

- **Where:** [AgreeView.tsx:66](src/pages/rooms/AgreeView.tsx#L66).
- **Plan:** spec:130-131 says the partner sees only "Sam hasn't finished yet". spec:35 lists "your partner is waiting" as an anti-goal.
- **Fix:** show neutral wording only.

## P2: auth

### 15. A failed logout leaves the user signed in after a reload

- **Where:** [App.tsx:80-87](src/App.tsx#L80-L87), [App.tsx:22-26](src/App.tsx#L22-L26).
- **What happens:**
  - Memory is cleared before `/auth/logout` is called.
  - If logout fails, the HttpOnly refresh cookie is still valid, and the next reload silently restores the session. On a shared PC, the next person is signed in.
  - The test `account-management.spec.ts:37` locks this behaviour in.
- **Fix:** retry the logout, or skip the restore for this page load once a logout has failed. Fix the copy as well.

---

## Where the code diverges from the plan

| # | Where | Plan says | Code does |
|---|---|---|---|
| 16 | [InviteView.tsx:68](src/pages/rooms/InviteView.tsx#L68), `mock-local/mockApi.ts:135,141` | API_CONTRACT.md:64: `side` is `null` until READY | The mock sets the side in LOBBY. A backend that follows the contract shows "Side at random" to a creator who picked For |
| 17 | `mockApi.ts:205`, [LiveStage.tsx:147](src/pages/rooms/LiveStage.tsx#L147) | plan:409-413: ending twice returns 200 | API_CONTRACT.md:36 and the mock return 409, and the loser sees "The debate could not be ended" |
| 18 | [routes.ts:24](src/routes.ts#L24), [routes.ts:30](src/routes.ts#L30) | API_CONTRACT.md:47: "all ids are strings" | `#/rooms/:id` matches only a UUID. The contract should say UUID |
| 19 | [LiveStage.tsx:167](src/pages/rooms/LiveStage.tsx#L167), [AgreeView.tsx:73](src/pages/rooms/AgreeView.tsx#L73) | spec:38 anti-goal: do not show fake data as real | "Live · Transcribing" and "transcribed as you speak" are shown, but nothing transcribes (DEV_GUIDE lists FG-05 as not built) |
| 20 | — | ROADMAP.md:16, :44: PA4 is FG-04 **and** FG-05 (streaming STT) | The room-flow spec covers only FG-03 and FG-04. There is no transcript UI, worker or segment endpoint |
| 21 | `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md:462`, `:1137-1140`, §6.5 | AGENTS.md §5: update the specs before the code | The old `/debates/rooms/{id}/token\|start\|consent` endpoints are still listed. `specs/006-fg03-rooms` and `specs/007-fg04-audio` do not exist. `PROJECT_PROPOSAL.md` has no typed-turn requirement |
| 22 | `api/app/domain/rooms.py:193-205` | spec:247: the mic test is required only for voice | Old, unused Python code requires both mic tests. Mentioned only, not deleted |
| 23 | — | plan:476: token TTL is 600 s | API_CONTRACT.md:101 says "a few minutes" |

---

## P3

**Live audio**

- **No message for a lost or unplugged mic.** LiveKit mutes the track, but nothing listens for local TrackMuted or MediaDevicesError, so the user still sees "Mute".
- **Wrong connection status.**
  - Reconnecting is mapped to "Weak connection" ([debateAudio.ts:43](src/rooms/debateAudio.ts#L43)).
  - The dropped case leaves the dock saying "Connected" ([LiveStage.tsx:105](src/pages/rooms/LiveStage.tsx#L105)).
- **"Turn on sound" can disappear while audio is still blocked.** It clears `blocked` without awaiting `startAudio()` ([LiveStage.tsx:194](src/pages/rooms/LiveStage.tsx#L194)).
- **The clock offset jitters.** There is no round-trip correction, and the offset is recomputed every poll. A slow poll near the start can flip `started` back to false and reconnect LiveKit.
- **Every mic-check failure says the browser is blocking the mic** ([useMicCheck.ts:43-45](src/rooms/useMicCheck.ts#L43-L45)). That includes no device, a mic in use, and an unplugged device. The spec asks for browser-specific steps.
- **The DISCONNECT end request is swallowed and never retried** ([LiveStage.tsx:129](src/pages/rooms/LiveStage.tsx#L129)).

**Room state**

- **A 403 or 404 while a room is shown leaves a dead room on screen.** Polling stops ([useRoom.ts:25](src/rooms/useRoom.ts#L25), [RoomPage.tsx:44-49](src/pages/rooms/RoomPage.tsx#L44-L49)).
- **At 00:00 the stage waits up to 5 s for the next poll.** A typed turn sent then gets a 409 and the misleading "Try again". `useRoom.refresh` is never called.
- **End has no pending guard.** Several clicks send several POSTs, and a 409 shows an error for a debate that is already over ([LiveStage.tsx:145-148](src/pages/rooms/LiveStage.tsx#L145-L148)).
- **Buttons show no pending state, and requests have no timeout.**
  - Create, Take the open seat, Cancel, Not ready yet and Leave give no visual feedback while their request runs.
  - Leave does nothing while a Ready request is pending ([AgreeView.tsx:55](src/pages/rooms/AgreeView.tsx#L55)).
- **The typed draft is lost.**
  - Closing the panel loses it ([TypePanel.tsx:19](src/pages/rooms/TypePanel.tsx#L19)).
  - Text typed while sending is wiped on success.
- **A retried send can duplicate a turn.** There is no idempotency key.
- **The creator sees the joiner's wording for an expired room.** "Ask your partner for a new code" ([RoomPage.tsx:14-15](src/pages/rooms/RoomPage.tsx#L14-L15)).
- **Status changes are not announced, and focus is lost.**
  - WrapUp has no live region. spec:271-272 says the end is announced.
  - `aria-controls="type-panel"` points at a missing element while the panel is closed.
- **The countdown is not always "from 3".** The first person to press Ready learns of LIVE from a 2-second poll.
- **Escape during join can still seat the user.** The abort happens on the client only ([JoinDialog.tsx:63-64](src/pages/rooms/JoinDialog.tsx#L63-L64)).
- **Browser Back from LIVE silently disconnects.** The same account in two tabs keeps kicking itself out of LiveKit.

**Auth and app shell**

- **A refresh in flight can sign the user back in after they sign out** ([App.tsx:56](src/App.tsx#L56)).
- **Tabs do not stay in sync.** There is no BroadcastChannel, and concurrent refreshes reuse the rotating cookie.
- **Deep links are lost after sign-in.** Only invites are remembered, and a stale invite can be followed later ([App.tsx:67-78](src/App.tsx#L67-L78)).
- **A signed-in user can open `/sign-in` and log in as someone else.** The old refresh family is left orphaned ([App.tsx:109-110](src/App.tsx#L109-L110)).
- **Change password is a dead end.** It leads to "not available" (`RECOVERY_ENABLED = false`, [RecoveryPage.tsx:104](src/pages/RecoveryPage.tsx#L104)), but the API docs say it is built.
- **Some error mappings are misleading** ([auth/api.ts:46](src/auth/api.ts#L46), [auth/api.ts:80](src/auth/api.ts#L80)):
  - Any login 403 shows "not allowed from this site".
  - An admin 404 shows "account service could not be found".
- **The admin page can act on the wrong account.** Search stays enabled while a suspend is pending ([AdminPage.tsx:29-58](src/pages/AdminPage.tsx#L29-L58)).

**Mock, config, docs and style**

- **The mock differs from the contract:**
  - READY rooms expire.
  - `code` is kept on ENDED rooms.
  - `ended_by` is set for DISCONNECT.
  - Cancel by a non-creator returns 403.
  - `duration_minutes` is enforced for TIMED_TURNS.
  - `/token` returns 501.
- **The mock is reachable on the LAN.** `vite.config.ts` has `host: true`, and the mock uses a fixed password. Its `PATCH /users/me` accepts `email` and `id`.
- **The root `.env.example` has dev values, not empty placeholders.** AGENTS.md §2 asks for placeholders.
- **The CORS list in `docs/api/fg01-auth-contract.md` is incomplete.** It omits GET, PATCH, DELETE and `Authorization`.
- **The bottom sheet adds a new shadow.** [stage.css:88](src/pages/rooms/stage.css#L88), but plan:23 says no new shadows.
- **DEV_GUIDE overstates the Preview selector.** It says it opens every screen with sample data, but it lists only static routes.
- **Small spec drift:** `ended_by`, the `dropped` audio event, and the `useTypedTurns` signature.
- **`feature/SCRUM-xx-typed-turns` merged with a placeholder ticket key.**

---

## Test gaps

- **The fake LiveKit cannot produce these bugs.** `tests/helpers/fakeLiveKit.ts`:
  - always has an empty `remoteParticipants`;
  - never emits ParticipantConnected, TrackPublished or TrackSubscribed;
  - ignores capture options;
  - always reports `canPlaybackAudio` as true.
- **`room-live.spec.ts` skips the code under test.** It uses `fakeAudio.ts`, which replaces `debateAudio` entirely, and injects partner events directly.
- **`room-audio.spec.ts:9` asserts only that the mic is on.** No test carries the chosen device into the debate or makes the mic publish fail.
- **The polling tests pass even if polling has stopped.** These are `room-page.spec.ts:48-57` and `room-live.spec.ts:92-98`.
- **No test covers:**
  - slow responses;
  - stale-poll ordering;
  - an own send with an unfetched partner turn;
  - a 403 on GET;
  - a double-clicked End;
  - token expiry in a room;
  - the partner's view of "X is ready";
  - Type instead after Ready.
- **No two-browser test exists.** That is spec row 4 and plan Task 17.

## What was checked and is fine

- **Room states:** every server status has a view. Polling stops on unmount and on ENDED or CANCELLED.
- **Endpoints:** all 13 paths, methods and bodies in `src/rooms/api.ts` match API_CONTRACT.md.
- **Mic test:** `getUserMedia` is called only after Test microphone is clicked. Tracks stop and the AudioContext closes on every exit path.
- **Token request:** the media token is requested only once the room is LIVE and the countdown ends. LiveKit is lazy-loaded and disconnects on unmount.
- **Rejoin:** reloading mid-debate rejoins muted.
- **Mute:** it mutes the real track; it is not just a label.
- **Type mode:** it never publishes. Typed turns render as plain text and are limited to 500 characters.
- **Invite codes:** they are normalised. A clipboard failure has a fallback message.
- **Join dialog:** it uses a native `<dialog>` with Escape and a focus trap.
- **Clock:** server skew is corrected through `server_now`.
- **Access token:** it is kept in memory only. There is no `dangerouslySetInnerHTML`, no `console.*` and no open redirect.
- **Production bundle:** the mock and the dev audio factory are not in it.
- **No hardcoded values:** no absolute paths, secrets or hardcoded URLs in `src/`.

## Suggested fix order

1. P1 #1, the consent bug. Ask Tài about the room backend and CORS (P1 #3).
2. P1 #2: refresh before expiry, and retry once on a 401.
3. B together with #4, then C, then A (including the `setMuted` path).
4. #10 and #12: time the next poll after the last one ends, and fix the turn cursor.
5. #13: stricter response checks.
6. Fake LiveKit: give it participants, publications and events, so tests can catch these bugs.
