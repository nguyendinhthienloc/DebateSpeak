# Live Audience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A third signed-in person can listen to and read a live debate, only after both debaters agree. Either debater can stop it. This is built in the web app and the mock; the server is question 10 for Tài.

**Architecture:** The room snapshot gains an optional `audience` field and, for listeners, `viewer: "LISTENER"`. All audience UI reads it through one validating helper, `audienceOf(room)`, so a server without it (or with a broken one) shows nothing new. Debaters get a switch, a consent box and a line on the stage. Listeners get a `#/watch/:code` dialog and their own read-only `ListenerView`, so `LiveStage` gains only the line. The audio layer picks the partner by user id, so an extra person in the call is never the partner.

**Tech Stack:** Vite 5, React 18, TypeScript, Tailwind plus CSS, Playwright (`web/tests` on port 5173 with mocked HTTP; the mock walk `web/mock-local/four-users.spec.ts` on port 5175).

**Spec:** [docs/superpowers/specs/2026-12-04-live-audience-design.md](../specs/2026-12-04-live-audience-design.md)

## Global Constraints

- Branch `feature/SCRUM-xx-live-audience` (stacked on `feature/SCRUM-81-frontend-test-cases`). Never commit to `pa5`, `dev` or `main`. No AI credit lines in commits.
- Spec before code: Task 1 lands before any code task.
- Cap is 5. A listener never opens a microphone, never sends data, and is never shown as the partner.
- The consent box is unticked and not required for Ready. The partner's answer is never shown before the start.
- Stopping is final for the debate and needs no confirmation.
- A snapshot without `audience` (or with one that fails validation) shows no switch, no box and no line.
- Quoted copy, verbatim:
  - Switch: "Allow listeners", with "Up to 5 people can listen. They cannot speak or type."
  - Link button: "Copy listener link", copying `#/watch/<code>`.
  - Box: "Let listeners hear this debate", with "They hear both of you and see typed turns. You can stop it at any time."
  - Stage line: "2 listening: Mai, Alex" / "Listeners allowed · nobody yet" / "Listeners stopped by Linh". A listener without a name is "a listener".
  - Stop button: "Stop listeners".
  - Dialog errors: "This listener link no longer works", "5 people are already listening", "Linh and Sam have not agreed to listeners".
  - Waiting text: "Waiting for the debate to start".
  - Listener lines: "Listening · you cannot speak" (voice) and "Reading · you cannot type" (both typing).
  - Ending text: "Linh stopped sharing this debate" / "The debate has ended" / "This debate was cancelled" / "This room expired before the debate started", each with Back to home.
- Files are CRLF where they already are; keep line endings when editing.
- No absolute paths in code or docs (CI greps for them).

## Review Focus

1. **A malformed `audience`** (for example `listeners` not an array, or `cap` missing). Expected: the debate runs as if there were no audience, with no crash. Pinned in Task 2 (`audienceOf` returns `undefined`) and Task 5 (the stage still renders with the partner chip).
2. **A debater opens a listener link to their own room.** Expected: their room opens, never the listener view. Pinned in Task 6.
3. **A listener reloads mid-debate.** Expected: the same listener stage, with no microphone prompt (`getUserMedia` never called). Pinned in Task 7.
4. **Stop listeners pressed twice, or its request fails.** Expected: one request; on failure, an alert, and the line stays as it was. Pinned in Task 5.
5. **The creator turns listening off while a debater's box is ticked, or the consent request fails.** Expected: the box disappears (or reverts) and never shows ticked without the server agreeing. Pinned in Task 4.

---

### Task 1: Specs and contract before code

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-live-audience-design.md` (the "What the server must do" section)
- Modify: `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md:300` (FR-60 row)
- Modify: `docs/requirements/PROJECT_PROPOSAL.md` (audience access; required by AGENTS.md §5.1)
- Modify: `web/API_CONTRACT.md` ("Called by the web, not on the server yet" table, plus question 10 after question 9 at about line 307)
- Modify: `DESIGN.md` (a new dated section above "SCRUM-xx debate controls", following that section's style)
- Modify: `docs/superpowers/specs/2026-11-19-room-flow-design.md` (screens list and the Other endings table)

- [ ] **Step 1: Write four refinements into the design's server section.** Mark each "(builder's call, 2026-12-04)":
  - **Preview.** `POST /rooms/watch/lookup {"code"}` returns `{"room_id": string|null, "motion", "format", "duration_seconds", "debaters": [display names], "state": "OPEN"|"FULL"|"CLOSED"}`. It answers 404 for a wrong or expired code only. `room_id` is set when the caller is a debater of that room. This mirrors the seat invite's `/rooms/lookup`, so the dialog can name the debaters, even in its errors.
  - **Consent privacy.** Before `LIVE`, `consent` holds only the caller's own entry. Listeners always get `{}`.
  - **A removed listener's view.** After a stop, a removed listener's `GET /rooms/{id}` still returns the snapshot with `stopped_by` set, so the page can name who stopped it. `GET /turns` and `POST /token` return 403. After `ENDED`, `GET` returns the `ENDED` snapshot.
  - **A room that never starts.** When the creator cancels or the room expires, an admitted listener's `GET /rooms/{id}` returns the `CANCELLED` snapshot with `end_reason` `CANCELLED` or `EXPIRED`, not 403. The server ends their admission and the listener code: `GET /turns` and `POST /token` return 403, and `POST /rooms/watch` returns 404.
- [ ] **Step 2: Update FR-60's row.** Add the note "Frontend built on a branch (feature/SCRUM-xx-live-audience); backend is API_CONTRACT question 10." Leave its priority as C. In `PROJECT_PROPOSAL.md`, say the same in one paragraph: listeners need both debaters' consent, either debater can stop them, and the server part is not built.
- [ ] **Step 3: Update API_CONTRACT.md.**
  - Add rows to the table:
    - `PUT /rooms/{id}/audience`;
    - `PUT /rooms/{id}/audience/consent`;
    - `POST /rooms/watch/lookup`;
    - `POST /rooms/watch`;
    - listener access to `GET /rooms/{id}`, `GET /rooms/{id}/turns` and `POST /rooms/{id}/token`.
    Each row gives who, when, body, success and errors, as in the design, and the requirement FR-60.
  - Add question 10, "Can a room have listeners?" (asked 2026-12-04, FR-60, for Tài). Give:
    - the `audience` and `viewer` shapes;
    - the token grants (`canSubscribe: true`, `canPublish: false`, `canPublishData: false`, `hidden: true`);
    - `RemoveParticipant` on stop and end;
    - "listeners never count toward seats, history, reports or transcripts".
- [ ] **Step 4: Add DESIGN.md "Live audience — December 4, 2026 (proposed)".** Cover:
  - the switch and link under the seat invite, visually second to it;
  - the consent box under the debate consent;
  - the stage line under the motion, with Stop listeners as a text action outside the dock;
  - the listener stage (same Ink stage, no dock actions, a fixed status line).
- [ ] **Step 5: Update the room flow design.** Add the watch dialog and the listener view to the screens list. Add Other endings rows for "stopped by a debater", "ended while listening", "cancelled while waiting" and "expired while waiting".
- [ ] **Step 6: Verify.**
  - Run `git diff --stat`. Expected: exactly the six files above.
  - Run `grep -rnE "[A-Z]:\\\\|/Users/|/home/" docs/superpowers/plans docs/superpowers/specs web/API_CONTRACT.md DESIGN.md`. Expected: no output.
- [ ] **Step 7: Commit.**
```bash
git add docs/superpowers/specs/2026-12-04-live-audience-design.md docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md docs/requirements/PROJECT_PROPOSAL.md web/API_CONTRACT.md DESIGN.md docs/superpowers/specs/2026-11-19-room-flow-design.md
git commit -m "docs: live audience in the spec, API contract question 10 and DESIGN.md (FR-60)"
```

---

### Task 2: Contract types, API calls and the watch route

**Files:**
- Modify: `web/src/rooms/contracts.ts` (after `RoomSnapshot`)
- Modify: `web/src/rooms/api.ts`
- Modify: `web/src/routes.ts`
- Modify: `web/src/App.tsx:73-85` (invite memory)
- Test: `web/tests/audience-contract.spec.ts` (new; pure, like `room-routes.spec.ts`)
- Test: `web/tests/room-routes.spec.ts`

**Interfaces:**
- Produces, in `contracts.ts`:
  - `interface AudienceListener { user_id: string; display_name: string | null }`
  - `interface Audience { allowed: boolean; code: string | null; cap: number; consent: Record<string, boolean | null>; stopped_by: string | null; listeners: AudienceListener[] }`
  - `RoomSnapshot` gains `audience?: unknown; viewer?: 'LISTENER'`.
  - `function audienceOf(room: RoomSnapshot): Audience | undefined`: validated, or `undefined`.
  - `interface WatchPreview { room_id: string | null; motion: string; format: RoomFormat; duration_seconds: number; debaters: string[]; state: 'OPEN' | 'FULL' | 'CLOSED' }`, with `isWatchPreview`.
  - `function bothAgreed(audience: Audience, room: RoomSnapshot): boolean`: true when both participants' consent is `true`.
- Produces, in `api.ts`:
  - `setAudience(id: string, allowed: boolean, signal): Promise<RoomSnapshot>` sends `PUT /rooms/{id}/audience`.
  - `setAudienceConsent(id: string, consent: boolean, signal): Promise<RoomSnapshot>` sends `PUT /rooms/{id}/audience/consent`.
  - `lookupWatch(code: string, signal): Promise<WatchPreview>` sends `POST /rooms/watch/lookup`.
  - `watchRoom(code: string, signal): Promise<RoomSnapshot>` sends `POST /rooms/watch`.
- Produces, in `routes.ts`:
  - `DynamicRoute` gains `{ kind: 'watch'; code: string }`. The code is normalised by `normalizeInviteCode`, since listener codes use the invite code format.
  - `rememberInvite(path: string)` and `takeInvite(): string | undefined` now hold a whole hash path (`/join/X` or `/watch/X`).

- [ ] **Step 1: Write the failing tests.**
```ts
// audience-contract.spec.ts
const good = { allowed: true, code: 'W4TC8HXZ', cap: 5, consent: { [linhId]: true, [samId]: null }, stopped_by: null, listeners: [{ user_id: 'u-mai', display_name: 'Mai' }] };
test('a well-formed audience is read', () => expect(audienceOf(snapshot({ audience: good }) as RoomSnapshot)).toEqual(good));
test('a missing audience is undefined', () => expect(audienceOf(snapshot() as RoomSnapshot)).toBeUndefined());
test('a malformed audience is undefined', () => {
  for (const broken of [{ ...good, listeners: 'Mai' }, { ...good, cap: undefined }, { ...good, consent: [] }, 'yes', null])
    expect(audienceOf(snapshot({ audience: broken }) as RoomSnapshot)).toBeUndefined();
});
test('both agreed only when both participants say true', () => {
  expect(bothAgreed(good, snapshot() as RoomSnapshot)).toBe(false);
  expect(bothAgreed({ ...good, consent: { [linhId]: true, [samId]: true } }, snapshot() as RoomSnapshot)).toBe(true);
});
// room-routes.spec.ts
expect(matchDynamicRoute('/watch/w4tc-8hxz')).toEqual({ kind: 'watch', code: 'W4TC8HXZ' });
expect(matchDynamicRoute('/watch/short')).toBeUndefined();
```
- [ ] **Step 2: Run the tests and check they fail.**
  - Run: `npx playwright test tests/audience-contract.spec.ts tests/room-routes.spec.ts`
  - Expected: FAIL. `audienceOf` and `bothAgreed` are not exported, and the watch route returns `undefined`.
- [ ] **Step 3: Implement the interfaces above.**
  - `audienceOf` checks every field's type: listener `display_name` is a string or null, and `consent` is a record of `true`, `false` or `null`.
  - The four API calls use the existing `request` helper with `isRoomSnapshot` or `isWatchPreview`.
  - In `App.tsx`, the signed-out redirect covers both kinds: it remembers `/join/${code}` or `/watch/${code}`, and `signedIn` goes to `takeInvite() ?? '/home'`.
  - Add the page title "Listen to a debate" for `watch` on `App.tsx:38`. The page itself comes in Task 6.
- [ ] **Step 4: Run the tests and check they pass.** Then run `npx playwright test tests/room-routes.spec.ts tests/room-invite.spec.ts tests/auth.spec.ts`. Expected: all pass, including the signed-out invite test.
- [ ] **Step 5: Commit.** `feat(web): audience contract, listener calls and the watch route (FR-60)`

---

### Task 3: The partner is picked by user id

**Files:**
- Modify: `web/src/rooms/debateAudio.ts` (`DebateAudio.connect` options, `wire`, `liveKitAudio`)
- Modify: `web/src/pages/rooms/LiveStage.tsx:180` (pass `partnerId`)
- Modify: `web/tests/helpers/fakeAudio.ts` (the `Connect` type gains `partnerId?`)
- Test: `web/tests/room-audio.spec.ts`

**Interfaces:**
- Produces: `connect(options: { url; token; publishMic; startMuted; deviceId?; partnerId?: string })`.
  - With `partnerId`, only the remote participant whose `identity === partnerId` drives `partner` events and `partnerLevel()`.
  - Without it (a listener), no `partner` events are emitted at all.
  - `setPartnerVolume` still applies to every remote participant, which gives a listener one volume for both voices.

- [ ] **Step 1: Write the failing tests** in `room-audio.spec.ts`, with the fake LiveKit.
  - Change the existing tests' remote identity from `'sam'` to `samId`, so they still describe the partner.
  - Add:
```ts
test('someone else in the call is never taken for the partner', async ({ page }) => {
  // open the live room with installFakeLiveKit as the existing tests do, then:
  // add { identity: 'mai-listener', isMicrophoneEnabled: true } and emit ParticipantConnected
  await expect(page.getByTestId('partner-chip')).toContainText('Connecting…');
  // then add samId with isMicrophoneEnabled: true and emit ParticipantConnected
  await expect(page.getByTestId('partner-chip')).toContainText('Live');
  // then emit ParticipantDisconnected for 'mai-listener'
  await expect(page.getByText('Sam lost connection. Waiting up to 60 seconds.')).toHaveCount(0);
});
```
- [ ] **Step 2: Run the tests and check they fail.**
  - Run: `npx playwright test tests/room-audio.spec.ts`
  - Expected: the new test FAILs. After `mai-listener` connects, the chip reads `Live`.
- [ ] **Step 3: Implement it.** `partner()` becomes `[...room.remoteParticipants.values()].find(p => p.identity === partnerId)`. `ParticipantConnected` and `ParticipantDisconnected` call `partnerState` only for that identity. The initial check after `connect` uses `partner()`. `LiveStage` passes `partnerId: partner?.user_id`.
- [ ] **Step 4: Run the tests and check they pass.**
  - Run: `npx playwright test tests/room-audio.spec.ts tests/room-live.spec.ts tests/room-speaking.spec.ts tests/room-captions.spec.ts`
  - Expected: all pass.
- [ ] **Step 5: Commit.** `fix(web): the partner is the other debater by user id, not the first person in the call`

---

### Task 4: The creator's switch and each debater's consent

**Files:**
- Create: `web/src/pages/rooms/AudienceControls.tsx` (`ListenerAccess` for the creator, `ListenerConsent` for each debater)
- Modify: `web/src/pages/rooms/InviteView.tsx` (render `ListenerAccess` after the invite panel)
- Modify: `web/src/pages/rooms/AgreeView.tsx` (render `ListenerAccess` for the creator, and `ListenerConsent` inside the agree card under the "I agree" box)
- Modify: `web/src/pages/rooms/rooms.css`
- Modify: `web/tests/helpers/rooms.ts` (add `audience(overrides)`, returning the Task 2 `good` shape with `code: 'W4TC8HXZ'` and empty `listeners`)
- Test: `web/tests/room-audience.spec.ts` (new)

**Interfaces:**
- Consumes: `audienceOf`, `setAudience` and `setAudienceConsent` from Task 2.
- Produces:
  - `ListenerAccess({ room, onChange }: { room: RoomSnapshot; onChange: (room: RoomSnapshot) => void })` renders nothing unless `audienceOf(room)` exists and the caller `is_creator`. When listening is on, it shows the code in `<p className="listener-code">`, which the walk in Task 8 reads.
  - `ListenerConsent({ room, onChange })` renders nothing unless the audience is `allowed`.

- [ ] **Step 1: Write the failing tests** (`room-audience.spec.ts`, using `mockRoom` and `openReadyRoom`, signed in as Linh, the creator):
  - `no audience field, no switch and no box`: with no `audience`, there is no "Allow listeners" switch and no "Let listeners hear this debate" box, in `LOBBY` or `READY`.
  - `turning listeners on sends allowed and shows the listener link`: switch on → `PUT …/audience` body `{allowed:true}`. Then "Copy listener link" puts a URL ending `#/watch/W4TC8HXZ` on the clipboard, and "Up to 5 people can listen. They cannot speak or type." is shown.
  - `turning it off removes the link`: `{allowed:false}` is sent, and "Copy listener link" has count 0.
  - `only the creator sees the switch`: signed in as Sam, the switch has count 0.
  - `the box starts unticked and is not needed for Ready`: with `allowed: true`, the box is visible and not checked, and "I'm ready" is enabled after passing the agree step without ticking it.
  - `ticking and unticking send consent`: `PUT …/audience/consent` with `{consent:true}`, then `{consent:false}`.
  - `the partner's answer is never shown`: with `consent: { [samId]: true }` in the snapshot, the page has no text naming Sam's answer. Assert no element contains "Sam" together with "listen".
  - (Review Focus 5) `a failed consent request reverts the box and says so`: the route answers 500, so the box is unchecked again and an alert reads "That did not go through. Try again."
  - (Review Focus 5) `the box goes when the creator turns listening off`: tick it, then patch the snapshot to `allowed: false`. After the next poll, the box has count 0.
  - At 390 px, the invite page with the switch on has no horizontal scroll (`document.documentElement.scrollWidth <= 390`).
- [ ] **Step 2: Run the tests and check they fail.**
  - Run: `npx playwright test tests/room-audience.spec.ts`
  - Expected: FAIL, with "Allow listeners" not found.
- [ ] **Step 3: Implement it.**
  - The switch is a `role="switch"` button with `aria-checked`, as the other switches in DESIGN.md are.
  - The box is a real checkbox whose checked state follows `audience.consent[me]` from the server (`=== true`). While a request is in flight, it shows the requested value.
  - Copy uses the same copy-and-status pattern as `InviteView`.
- [ ] **Step 4: Run the tests and check they pass.**
  - Run: `npx playwright test tests/room-audience.spec.ts tests/room-invite.spec.ts tests/room-agree.spec.ts`
  - Expected: all pass.
- [ ] **Step 5: Commit.** `feat(web): allow listeners and each debater's consent (FR-60)`

---

### Task 5: Who is listening on the stage, and Stop listeners

**Files:**
- Create: `web/src/pages/rooms/AudienceLine.tsx`
- Modify: `web/src/pages/rooms/LiveStage.tsx` (one line after `<h1 className="stage-motion">`)
- Modify: `web/src/pages/rooms/stage.css`
- Test: `web/tests/room-audience.spec.ts`

**Interfaces:**
- Consumes: `audienceOf`, `bothAgreed` and `setAudienceConsent`.
- Produces: `AudienceLine({ room, onChange }: { room: RoomSnapshot; onChange: (room: RoomSnapshot) => void })`.
  - It renders nothing unless the audience is allowed and both agreed, or `stopped_by` is set.
  - Line text:
    - stopped: `Listeners stopped by ${name}`, where `name` is "you" for the caller and otherwise the participant's `display_name`;
    - nobody listening: `Listeners allowed · nobody yet`;
    - otherwise `${n} listening: ${names.join(', ')}`, with `display_name ?? 'a listener'`.
  - "Stop listeners" shows only while listeners are allowed and not stopped.

- [ ] **Step 1: Write the failing tests** (`openLiveRoom` with `fields: { audience: … }`):
  - `no line unless both agreed`: with `consent: { [linhId]: true, [samId]: false }`, there is no "listening" or "Listeners" text.
  - `names who is listening`: two listeners, Mai and Alex, give the text "2 listening: Mai, Alex". With `listeners: []`, the text is "Listeners allowed · nobody yet".
  - `a listener without a name`: `display_name: null` gives "1 listening: a listener".
  - `Stop listeners ends it for good`: click → one `PUT …/audience/consent` `{consent:false}`. The route returns the snapshot with `stopped_by: linhId, listeners: []`. The text is "Listeners stopped by you", and the "Stop listeners" button has count 0.
  - `the partner stopping it is named`: patching `stopped_by: samId` gives "Listeners stopped by Sam".
  - (Review Focus 4) `a double click sends one request, and a failure leaves the line`: dblclick → 1 request. With a 500 answer, an alert reads "Listeners could not be stopped. Try again.", and "2 listening: Mai, Alex" is still shown.
  - (Review Focus 1) `a malformed audience leaves the stage as it was`: `audience: { allowed: true, listeners: 'Mai' }` gives no line, and `partner-chip` still contains "Sam".
  - The partner chip, the 60-second wait and the spotlight are unchanged when listeners are present. Covered by Task 3, so no new test here.
- [ ] **Step 2: Run the tests and check they fail.** Run: `npx playwright test tests/room-audience.spec.ts -g "listening|Stop|stopped|malformed"`. Expected: FAIL.
- [ ] **Step 3: Implement `AudienceLine`, and render it in `LiveStage` after the motion.**
  - The line is a plain `<p>`, not a live region.
  - Stop is `className="action action-text"`, guarded by a `pending` flag.
- [ ] **Step 4: Run the tests and check they pass.**
  - Run: `npx playwright test tests/room-audience.spec.ts tests/room-live.spec.ts tests/room-stage.spec.ts tests/room-layout.spec.ts`
  - Expected: all pass.
- [ ] **Step 5: Commit.** `feat(web): the stage names who is listening, and either debater can stop it (FR-60)`

---

### Task 6: The watch dialog

**Files:**
- Create: `web/src/pages/rooms/WatchDialog.tsx` (modelled on `JoinDialog.tsx`, reusing its `join-dialog` styles)
- Modify: `web/src/App.tsx` (the `watch` case, next to the `join` case at line 116)
- Test: `web/tests/room-watch.spec.ts` (new)
- Modify: `web/tests/helpers/rooms.ts` (add Mai to `people`, with `maiId = 'b5e6f7a8-9b0c-4d1e-8f2a-3b4c5d6e7f80'`)

**Interfaces:**
- Consumes: `lookupWatch` and `watchRoom` from Task 2.
- Produces: `WatchDialog({ code }: { code: string })`.
  - Its states are loading, preview, error, and waiting for nothing: Listen goes straight to `#/rooms/<id>`.
  - Closing it in any way goes to `#/home`.

- [ ] **Step 1: Write the failing tests** (signed in as Mai, with `/rooms/watch/lookup` and `/rooms/watch` routed):
  - `the preview names the motion and both debaters`: the heading reads "Listen to Linh and Sam". The motion and "Free flow · 10 min" are shown, and so are the buttons "Listen" and "Not now".
  - `Listen admits and opens the room`: `POST /rooms/watch` gets body `{code:'W4TC8HXZ'}`, and the URL ends `#/rooms/<roomId>`.
  - Error titles:
    - lookup 404 → "This listener link no longer works";
    - `state: 'FULL'` → "5 people are already listening", with no Listen button;
    - `state: 'CLOSED'` → "Linh and Sam have not agreed to listeners";
    - `POST /rooms/watch` 409 after the preview → "5 people are already listening";
    - `POST /rooms/watch` 403 after the preview → "Linh and Sam have not agreed to listeners".
  - (Review Focus 2) `a debater's own link opens their room`: when lookup gives `room_id`, the URL becomes `#/rooms/<roomId>` and no dialog is shown.
  - `a server without listeners`: lookup 501 or 404 → "This listener link no longer works".
  - `signed out, sign in, then back to the link`: open `#/watch/W4TC8HXZ` signed out, sign in as Mai, and the URL ends `#/watch/W4TC8HXZ`.
  - At 390 px, the dialog has no horizontal scroll.
- [ ] **Step 2: Run the tests and check they fail.** Run: `npx playwright test tests/room-watch.spec.ts`. Expected: FAIL. The page is "Page not found", or the dialog is missing.
- [ ] **Step 3: Implement `WatchDialog`, and render it over `HomePage` for `watch`,** as `join` is.
- [ ] **Step 4: Run the tests and check they pass.** Run: `npx playwright test tests/room-watch.spec.ts tests/room-routes.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(web): open a listener link from a dialog over Home (FR-60)`

---

### Task 7: The listener's view

**Files:**
- Create: `web/src/pages/rooms/StageParts.tsx`. Move `Spotlight` and the clock bar (as `StageClock({ room, left })`) out of `LiveStage.tsx` unchanged.
- Create: `web/src/pages/rooms/ListenerView.tsx` (`ListenerView` picks the state; `ListenerStage` is the live read-only stage)
- Modify: `web/src/pages/rooms/LiveStage.tsx` (import from `StageParts`)
- Modify: `web/src/pages/rooms/RoomPage.tsx` (`room.viewer === 'LISTENER'` → `<ListenerView room={room} />` before the status switch)
- Modify: `web/src/pages/rooms/AudioPanel.tsx` (`PartnerVolume` gains `label?: string`, which replaces `${name}'s volume` when given)
- Modify: `web/tests/helpers/rooms.ts` (add `openListenerRoom(page, fields)`. It signs in as Mai, installs fake audio, and routes `GET /rooms/{id}` with `viewer: 'LISTENER'` and listeners `[{ user_id: maiId, display_name: 'Mai' }]`, plus `/turns` and `/token`. It returns `{ patch }`, as `openLiveRoom` does.)
- Test: `web/tests/room-watch.spec.ts`

**Interfaces:**
- Consumes: `audienceOf`, `countdownLeft`, `useTypedTurns(room.id, { announce: () => {}, onArrive })`, `createDebateAudio`, `AudioPanel` (`publishMic={false}`), `PartnerVolume`.
- Produces: `ListenerView({ room }: { room: RoomSnapshot })`. The states come from the snapshot, in this order:
  1. `ENDED` → "The debate has ended".
  2. `CANCELLED` → "This room expired before the debate started" when `end_reason` is `EXPIRED`, otherwise "This debate was cancelled".
  3. `stopped_by` set → `${name} stopped sharing this debate`.
  4. `LOBBY` or `READY`, or `LIVE` with the countdown running → "Waiting for the debate to start", with "Starting in N" during the countdown.
  5. `LIVE` and the caller is in `listeners` → `ListenerStage`.
  6. `LIVE` otherwise → `${a} and ${b} have not agreed to listeners`.

  States 1, 2, 3 and 6 show a `RoomNotice` with a Back to home action. In 1 and 2 the room is over, so polling stops.

- [ ] **Step 1: Write the failing tests** (`openListenerRoom`):
  - `waiting before the start`: `status: 'READY'` gives "Waiting for the debate to start", and no audio connects.
  - `the live stage is read-only`:
    - "Listening · you cannot speak" is shown, with the motion and the clock digits.
    - The buttons Mute, Type, End debate, Offer a point and Concede have count 0.
    - Audio connects once with `publishMic: false`, `startMuted: true` and no `partnerId`.
  - (Review Focus 3) `no microphone is ever asked for`: an init script counts `navigator.mediaDevices.getUserMedia` calls. After the stage connects and after `page.reload()`, the count is 0, and the stage is shown again.
  - `the spotlight follows both debaters`: emit speakers `[samId]` and the spotlight name is "Sam"; emit `[linhId]` and it is "Linh".
  - `typed turns are shown`: a turn served by `/turns` appears in the spotlight as typed text.
  - `audio settings have volume and speaker, no microphone`: open "Audio settings". The panel has a "Volume" range and no "Microphone" select.
  - `a typed debate is read, not heard`: with both inputs `TYPE`, the line is "Reading · you cannot type", there is no "Audio settings" button, and audio does not connect.
  - `stopped by a debater`: patch `stopped_by: samId, listeners: []` to show "Sam stopped sharing this debate" within one poll (`timeout: 6000`). Back to home goes to `#/home`, and audio disconnects.
  - `the debate ends`: patch `status: 'ENDED'` to show "The debate has ended".
  - `cancelled while waiting`: from `READY`, patch `status: 'CANCELLED', end_reason: 'CANCELLED'` to show "This debate was cancelled" within one poll. Back to home goes to `#/home`, no further `GET /rooms/{id}` is sent, and audio never connected.
  - `expired while waiting`: from `LOBBY`, patch `status: 'CANCELLED', end_reason: 'EXPIRED'` to show "This room expired before the debate started", with the same checks.
  - `not agreed at the start`: `LIVE` with `listeners: []` and no `stopped_by` gives "Linh and Sam have not agreed to listeners".
  - At 390 px, the live listener stage has no horizontal scroll.
- [ ] **Step 2: Run the tests and check they fail.** Run: `npx playwright test tests/room-watch.spec.ts -g "waiting|read-only|microphone|spotlight|typed|settings|stopped|ends|cancelled|expired|agreed"`. Expected: FAIL. The listener sees the debater's agree or stage view.
- [ ] **Step 3: Move `Spotlight` and the clock into `StageParts.tsx`,** then run `npx playwright test tests/room-*.spec.ts`. Expected: all pass, since nothing else changed.
- [ ] **Step 4: Implement `ListenerView` and `ListenerStage`.**
  - The stage shows the clock, the turn line for timed turns, the motion, the spotlight, the captions toggle in audio settings when `room.captions` is set, and the fixed line.
  - It uses the `stage` layout without `stage-dock` actions, keeping only the gear and the connection text.
  - It connects once the countdown is 0, with `{ publishMic: false, startMuted: true }`. It disconnects on unmount and when the state leaves 5.
  - It has no 60-second drop rule, no `endRoom` call and no `announceTurn`.
- [ ] **Step 5: Run the tests and check they pass.** Run: `npx playwright test tests/room-watch.spec.ts tests/room-*.spec.ts`. Expected: all pass.
- [ ] **Step 6: Commit.** `feat(web): a read-only stage for listeners (FR-60)`

---

### Task 8: The mock serves listeners, and the walk has one

**Files:**
- Modify: `web/mock-local/mockApi.ts`
- Modify: `web/mock-local/mockAudio.ts`
- Modify: `web/mock-local/four-users.spec.ts` (a new test before "sessions, suspension and deletion…")

**Interfaces:**
- Consumes: every endpoint and shape from Task 1, the token format below, and the relay.
- Produces, in `mockApi.ts`:
  - `Room` gains `audience?: { allowed: boolean; code: string | null; consent: Record<string, boolean | null>; stopped_by: string | null; listeners: string[] }`.
  - `view(room, viewer: User)` adds `audience` as the caller should see it (Task 1's privacy rules) and `viewer: 'LISTENER'` for listeners. Every call site passes `me`.
- Produces, the mock media token:
  - a debater's token stays `room:me:partner`;
  - a listener's token is `room:me:listen`.

- [ ] **Step 1: Write the failing walk test** "a classmate listens, and a debater stops it":
  - Linh creates a room and turns on Allow listeners, and copies the code from `.listener-code`. Sam joins.
  - Mai opens `#/watch/<code>`, presses Listen, and sees "Waiting for the debate to start".
  - Linh and Sam each tick "Let listeners hear this debate", test the microphone and press I'm ready.
  - On Linh's page: "1 listening: Mai".
  - On Mai's page: "Listening · you cannot speak". When Sam speaks (the fake mic beeps), Mai's spotlight shows "Sam".
  - Linh's partner chip still contains "Sam".
  - Sam presses Stop listeners. Mai sees "Sam stopped sharing this debate" within 8 s, and Linh sees "Listeners stopped by Sam".
  - Pictures go to `ui-review/10-listeners/`, using `bothSizes`.
- [ ] **Step 2: Run the walk and check it fails.** Run: `npx playwright test --config mock-local/playwright.config.ts -g "listens"`. Expected: FAIL, because the mock answers 501 `not_in_mock` for `/audience`.
- [ ] **Step 3: Implement the mock.**
  - Room creation sets `audience: { allowed: false, code: null, consent: {}, stopped_by: null, listeners: [] }`.
  - Add the four endpoints with the design's states and errors. `PUT audience` is creator-only in `LOBBY` or `READY`, and makes a new code with `newCode()` each time it is turned on. `/rooms/watch/lookup` and `/rooms/watch` find a room by `audience.code`.
  - At `LIVE` (the `/ready` handler), listeners are cleared unless both consents are `true`.
  - Listener access is allowed only for `GET ''`, `GET /turns` and `POST /token`. After a stop, `/turns` and `/token` answer 403.
  - On stop, end, cancel or expiry, the relay ends that room's listener streams. Cancel and expiry also clear `listeners` and the listener code, and a former listener's `GET` returns the `CANCELLED` snapshot.
  - The relay accepts `listen` tokens for current listeners. It copies every debater `level`, `state` and `turn` event to the room's listener streams as `{ ...event, from: me }`.
  - In `mockAudio.ts`, a `listen` token never opens the mic. It keeps a level per `from` id and emits `speakers` for each id above `speech`, with the same fake captions.
- [ ] **Step 4: Run the walk, then the whole review, and check they pass.**
  - Run: `npx playwright test --config mock-local/playwright.config.ts`. Expected: all walk tests pass.
  - Run: `node scripts/review.mjs`. Expected: build, lint, e2e and the walk all pass.
- [ ] **Step 5: Commit.** `test(mock): listeners on the mock, and a walk where Mai listens until Sam stops it`

---

### Task 9: Hand-off docs and the final check

**Files:**
- Modify: `web/REVIEW.md` §4 (row 15: this branch, after SCRUM-81) and the pictures table (`10-listeners`)
- Modify: `web/DEV_GUIDE.md` (the mock list: listeners; the §6 status table: Live audience, "frontend and mock; server is question 10")
- Modify: `web/README.md` ("Waiting on the backend": question 10)

- [ ] **Step 1: Update the three docs.** Add one line each where the neighbouring items sit. Do not edit `docs/requirements/USE_CASE_CHANGES.md`, which is Tuấn's.
- [ ] **Step 2: Run the final verification.**
  - `cd web && npm run build && npm run lint && npx playwright test`: all pass, and the count is the previous 454 plus the new tests.
  - The CI absolute-path grep finds nothing.
  - `git log --format=%B pa5..HEAD | grep -i "co-authored\|claude"` prints nothing.
- [ ] **Step 3: Commit.** `docs(web): live audience in the review order, dev guide and backend list`
