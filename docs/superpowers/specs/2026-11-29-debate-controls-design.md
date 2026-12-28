# Debate controls — design

Date: 2026-11-29. Ticket: SCRUM-xx (no Jira ID yet). Branch: `feature/SCRUM-xx-debate-features` from `pa4`.
Status: **proposed; §1 (speaking indicator) built on this branch, §2 and §3 (turn mute, Point of information) built on `feature/SCRUM-xx-turn-mute-poi`, §5 (Concede) built in the frontend on `feature/SCRUM-xx-concede`, §4 (Extend time) built in the frontend on `feature/SCRUM-xx-extend-time`, §7 (history) built in the frontend on `feature/SCRUM-xx-debate-history`, §6 (reports) built in the frontend on `feature/SCRUM-xx-report-problem`.** Target: PA5 (Build 4) unless the team pulls part of it into PA4.
Mode: Operate, on the live debate stage. Performer and peer review are to be recorded by the branch owner; no approval is claimed here.

Covers six additions requested by the user on 2026-11-29: a speaking indicator, soft turn muting in timed turns, Point of information, Extend time, Concede, Report partner, and debate history on Profile.

## Why

- The stage shows who spoke last, but not who is making sound right now. Video-call users expect a live cue per person (as in common meeting apps), and FR-20 already asks for "speaking status visible to both".
- Timed turns show whose turn it is, but either person can talk over the other. The user asked for the format to hold; there is no learner research behind it.
- Debaters can only end a debate. Real debate has more moves: offering a point, asking for time, conceding.
- History exists in the requirements (FR-50) but has no home in the UI.

## Conflicts with current documents

These features change decisions that are written down. Each row lists the text that changes. The matching edits are in this branch and listed in `docs/requirements/USE_CASE_CHANGES.md` §5.

| # | Feature | Current text | Where | Change |
|---|---|---|---|---|
| C-1 | Soft turn mute | "Nobody is muted when a turn ends." | room-flow spec (2026-11-19), Debate section | Off-turn voice debaters are muted by their own browser in turn phases |
| C-2 | Soft turn mute | "Timed turns … (timer UI plus turn markers; no audio enforcement)"; "it does not mute the other speaker" | `SOFTWARE_ARCHITECTURE_SPEC.md` §6.4 | Same; enforcement is client-side only |
| C-3 | Soft turn mute | "Turn markers guide speaking and never automatically mute anyone." | `docs/requirements/USE_CASE_SPECIFICATIONS.md` §2.2 | Same |
| C-4 | Soft turn mute | "it never flashes or auto-mutes a speaker" | UC-03-07 step 3 | It never flashes; it mutes the off-turn speaker in turn phases |
| C-5 | Speaking indicator | "Nothing shakes and nothing exceeds 320ms, except the two loops" | `DESIGN.md` Motion | A third sanctioned live element, driven by audio, not a timer |
| C-6 | Concede | Requested as "forfeit" | PRODUCT.md principle 5 ("learning and reflection ahead of winning, rankings"); Vision defers rankings | Renamed **Concede**; no win/loss record anywhere |
| C-7 | History on Profile | "Home places the two doors and history on the left"; Profile is "the form beside a raised links pane" | `DESIGN.md` Layout | Profile gains a Debate history section; Home keeps the latest three |

No conflict: Report partner is already UC-03-08 / FR-16 (and FR-17 for moderators). History is FR-50. The speaking indicator is FR-20 and UC-04-02 step 3 ("real … active-speaker state"); only its motion conflicts with DESIGN.md.

## Design

### 1. Speaking indicator

- **Where:** three places, one per person, never more.
  - Partner chip: a small level mark after the name.
  - Mute button in the dock: the same mark shows your own mic level (as in common meeting apps), so you can see you are heard without opening settings.
  - Spotlight: the current speaker's name gets the mark at display scale's side.
- **Look:** three vertical bars, 3px wide, rounded, Ink on White chips and Yellow on the Ink stage. Height follows the real track level (`useTrackLevel`), smoothed over ~100ms. Silent means three flat dots, not hidden, so the layout never jumps.
- **Truth:** driven only by the actual audio track. A muted or disconnected person shows the muted or connection state instead, never a level. A typed debater has no mark.
- **Motion:** it is a level readout, not decoration, so it is the third sanctioned live element in DESIGN.md (after the open-seat pulse and the welcome waveform). Under `prefers-reduced-motion`, the bars freeze and the chip shows the word "Speaking" while level is above threshold.
- **Screen readers:** no live announcements of level. The partner chip contains the hidden word "Speaking" while the level is above the threshold; silence adds no word. *(Corrected 2026-12-02 to match the build.)*

### 2. Soft turn mute (timed turns only)

Timed turns run Opening (60 s each) → Rebuttal (45 s each) → Cross-talk (2 min, both) → Closing (30 s each).

- **Who:** in Opening, Rebuttal and Closing, the voice debater who does not hold the turn. Cross-talk and free flow never mute anyone.
- **How:** the off-turn browser mutes its own published track at the phase boundary (LiveKit `setMicrophoneEnabled(false)`). **This is a soft mute.** A modified client can bypass it. It keeps the format; it is not a security control. Server-side enforcement would need a backend change and is out of scope.
- **Warning:** five seconds before your turn ends, a polite status reads "Your turn ends in 5 seconds". No flash, no colour change, no sound.
- **While muted by the turn:** ~~the Mute button reads "Muted · Sam's turn" and is disabled with that explanation.~~ *Changed 2026-12-03, user's decision:* the status line reads "Muted · Sam's turn" and Mute becomes a **Stay muted** toggle. Pressed, your mic does not open when the turn mute lifts. The level mark is replaced by the muted state. Point of information (below) is the only way to speak.
- **Turn returns:** your mic reopens only if you were unmuted when the turn muted you. If you had muted yourself, you stay muted. The status reads "Your turn · mic on" or "Your turn · you are muted".
- **Typed debaters:** Send is disabled off-turn in turn phases, with "You can send when it's your turn". Typing a draft is still allowed.
- **Reload:** follows UC-04-03: rejoin muted, whatever the phase.

Added 2026-12-03, before the build:

- **Your mic never opens as a surprise.** Five seconds before the turn mute lifts, an off-turn voice debater who is not self-muted reads "Your mic opens in 5 seconds". Cross-talk lifts it too, and then reads "Cross-talk · mic on" or "Cross-talk · you are muted".
- **Typing:** the off-turn Send lock applies to everyone, because a voice debater can type too.
- **Time is up:** the last turn's mute holds until the server ends the room.
- **Starting off-turn:** the mic is first opened at your first turn, on the microphone picked in the lobby.

### 3. Point of information (timed turns only)

- **Offer:** in the other person's Opening or Rebuttal turn, a quiet **Offer a point** action appears in the dock. Not in the first or last 10 seconds of a turn, not in Closing.
- **Holder sees:** a small White card above the dock, "Sam offers a point", with **Accept** and **Decline**. It does not cover the spotlight and does not take focus. It closes by itself after 10 seconds (counted as declined, no message to the offerer beyond "Not taken").
- **Accepted:** the offerer's mic opens for 15 seconds (or they may send one typed turn). A slim bar on their chip shows the 15 seconds. The turn holder's clock keeps running. After 15 seconds the soft mute returns.
- **Limit:** one offer per opponent turn. This stops it from being used to interrupt.
- **Self-muted offerer** *(added 2026-12-03)*: an accepted point lifts the turn mute only. Someone who had muted themselves stays muted and can press Unmute; the status reads "Your point · mic on" or "Your point · you are muted".
- **Messages** *(added 2026-12-03)*: topic `poi`, JSON `{"action":"offer"|"accept"|"decline","turn":<phase index, 0 to 6>}`, reliable. A message for another turn, or a second offer in the same turn, is ignored. If no answer arrives in 12 seconds the offerer reads "Not taken". A point ends with the turn. Offers need a connected partner. A reload forgets the offer, so the one-offer limit is as soft as the mute.
- **Transport:** LiveKit data messages between the two browsers; no server state. POI events are not saved, so the report cannot mention them. Saving them is a later decision.

### 4. Extend time (free flow only)

- **Request:** an **Ask for 2 more minutes** item in the End debate dialog (so the dock does not grow). Once per debate, and not in the last 15 seconds.
- **Partner sees:** a card above the dock, "Linh asks for 2 more minutes", **Accept** / **Not now**. Expires after 20 seconds as Not now. No pressure wording.
- **Accepted:** the server moves `ends_at` by 120 seconds; both clocks follow the next snapshot. The status reads "2 minutes added".
- **Server:** needed, because the clock is server-owned. Backend implementation and endpoint regression tests are in `api/authify`; see API below and N4 in `web/API_CONTRACT.md`.

Added 2026-12-03, before the build:

- **One request per debate, from either side.** A request that is accepted, declined or missed uses it up, so nobody is asked twice.
- **Only when the server can do it:** the item shows only if the snapshot has the `extension` field. A backend without it simply never offers more time.
- **Not offered** during the countdown, or while the partner has lost connection.
- **Asker sees:** "Asked Sam for 2 more minutes", then "2 minutes added" or "No extra time this time" for 6 seconds. The answer always comes from the server, never from the asker's own timer, so the two can never disagree.
- **Delay:** the card arrives with the next poll, up to 5 seconds late, so the partner has 15 to 20 seconds. While a request is open both sides poll every 2 seconds.
- **Failures:** "Asking for more time did not work." or "The 2 minutes were not added." After a failed Accept the card stays until it expires. A failed Not now needs no message: the request expires anyway.

### 5. Concede

The user asked for "forfeit". Forfeit means a loser. PRODUCT.md puts learning ahead of winning, and the Vision Document defers rankings, so this is **Concede**: conceding is a normal debate move, and FG-07 already tracks concessions.

- **Where:** End debate opens a dialog with three choices: **End for both of you**, **Concede the motion**, **Keep debating**. Concede has its own confirmation line: "You accept Sam's side of the motion. The debate ends for both of you."
- **Result:** the room ends with `end_reason: CONCEDED` and `ended_by` = you. The wrap-up reads "You conceded the motion." or "Sam conceded the motion." No winner label, no score change, no count on Profile.
- **Guards** *(added 2026-12-03)*: Concede appears once the countdown ends. The confirmation puts focus on Keep debating, and the second click of a double click does not count. If the server refuses, the debate stays on and the message says so.
- **Report (PA5):** the judge sees the concession as part of the transcript, like any other move.

### 6. Report partner

Already specified as UC-03-08 (learner) and UC-03-09 (moderator). Placement on the stage:

- **Where:** a **Report a problem** text action at the bottom of the audio settings panel, and on the wrap-up. Never in the main dock, where it could be hit mid-sentence.
- **Form:** reason (Insults or harassment / Hate speech / Sexual content / Something else), an optional note (500 characters), and a checkbox **Also end the debate now**. Send shows "Report sent. A moderator will review it." The reported person is not told.
- **Moderator:** `#/admin/reports` list and detail, reusing the Manage accounts layout. Actions: dismiss, or suspend through the existing flow (UC-01-08).

Added 2026-12-03, before the build:

- **Never a dead button:** Report a problem shows only when the snapshot has `can_report: true`. Someone being harassed must not press it and learn that the server has no reports.
- **The form is not a wall:** it sits where audio settings sits, never blocks the stage, and takes no outside click as Cancel. On phones it covers the dock, so it carries its own **End debate** button. Cancel and End debate discard the unsent report (UC-03-08 A1).
- **If the other person ends the debate first,** the half-written report continues on the wrap-up.
- **Also end the debate now** sends the report, then ends the debate as a normal End. The partner reads "Linh ended the debate.", nothing about a report. If the report fails, nothing is ended and the words stay: "Your report was not sent. Try again, or end the debate first and report it afterwards."
- **Optional transcript reference** (UC-03-08 step 2) waits for the transcript view (plan step 10).
- **Moderator outcomes:** dismiss, **end the debate** (FR-17 and UC-03-09 require closing rooms; the first version of this section missed it), or suspend. Each needs a recorded reason; the last two ask again. Leaving a report alone keeps it open.
- **Neutral notice:** a closed debate reads "A moderator ended the debate." for both people, with no reason and no name. The history row reads "Ended by a moderator".
- **Least access:** the queue lists no notes and no transcript. Opening one report loads its note and at most the last 10 transcript lines before it. Accounts are shown by display name, not email.
- **No self-judging:** an administrator who took part in the debate cannot decide the report (same rule as UC-01-08 E3).

### 7. Debate history on Profile

- **Profile:** below the form and links pane, a full-width **Debate history** section: one row per debate with motion, partner, date, length, how it ended, and report status (Ready, Processing, Not available). Newest first, 20 per page.
- **Home:** "Recent debates" keeps the latest three rows and a **See all** link to `#/profile/history`, which is Profile opened at the history section *(corrected 2026-12-03: the app uses hash routes, so a second # cannot work)*.
- **Empty:** a dashed placeholder like the open seat: "No debates yet. Your first one will appear here."
- **Rules:** no wins, losses, streaks or scores in the list. A conceded debate shows "Conceded" as how it ended, nothing more.

Added 2026-12-03, before the build:

- **Only finished debates** (`ENDED`). Rooms cancelled before the start are not debates.
- **More rows:** a **Show more** button adds the next 20 and moves focus to the first new row. If it fails, the rows stay and the button can be pressed again.
- **Failure:** "Your debates could not be loaded." with **Try again** (UC-10-02 E2).
- **Empty on Profile** adds a **Set up room** link (UC-10-02 A1); on Home the doors are already above it.
- **Backend without history (404):** Home keeps today's "Your past debates will appear here in a later release." and Profile shows no section, so the frontend can merge first.
- **Rows do not open anything yet.** The transcript and the report are steps 10 and 11 of the plan, so FR-50 is only half met until then.

## API changes (proposed; backend owner Tài)

Full rows go in `web/API_CONTRACT.md` under "Proposed". Summary:

| Change | Endpoint | Notes |
|---|---|---|
| Concede | `POST /rooms/{id}/end` with `{"reason":"CONCEDED"}` | New `end_reason` value; `ended_by` set |
| Extend time | `POST /rooms/{id}/extension` `{"action":"REQUEST"\|"ACCEPT"\|"DECLINE"}` | Snapshot gains `extension: {requested_by, status, expires_at}`; once per room |
| Report | `POST /rooms/{id}/reports`; snapshot gains `can_report` | UC-03-08 |
| Moderator queue | `GET /admin/reports`, `GET /admin/reports/{id}`, `POST /admin/reports/{id}/resolve`; new `end_reason` `MODERATED` | UC-03-09 |
| History | `GET /me/debates?page=` | FR-50 |

Soft turn mute, the speaking indicator and Point of information need no server change.

## Testing

Each feature gets a Playwright spec on the mock stack: `room-speaking.spec.ts`, `room-turn-mute.spec.ts`, `room-poi.spec.ts`, `room-extend.spec.ts`, `room-concede.spec.ts`, `room-report.spec.ts`, `profile-history.spec.ts`. Key checks:

- Turn mute: at a phase boundary the off-turn track is muted; a self-muted debater stays muted when the turn returns.
- Speaking indicator: no level shown for a muted or typed debater; reduced motion shows the word "Speaking".
- POI: a second offer in the same turn is not possible; the auto-decline fires at 10 s.
- Concede: wrap-up text for both sides; no winner wording anywhere (text search).
