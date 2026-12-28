# Test Cases — Frontend flows: create a room, and from a debate to its report

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Jira: SCRUM-81. Format and IDs: [TEST_PLAN.md §4](../TEST_PLAN.md#4-test-case-format-and-ids).

**What "Auto" proves here.** Cases marked Auto run in Playwright, in Chromium, against the real web app. Tests in
`web/tests/` replace the API with fixed answers in the browser. Tests in `web/mock-local/` run several people against
the in-memory mock API on port 5175. Neither one proves that the real backend stores anything. UC-03-01 says so
itself ("mocked success alone cannot establish persistence"), so TC-03-01-17 repeats the main flow on the real backend
by hand.

How to run: from `web/`, `npm run test:e2e` for `web/tests/`, and
`npx playwright test --config mock-local/playwright.config.ts` for the walk. `node scripts/review.mjs` runs both, after
the build and lint.

## 1. UC-03-01 — Create debate room
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Source: [UC-03-01](../../pa4/USE_CASE_SPECIFICATIONS.md#uc-03-01--create-debate-room), the
[room flow design](../../superpowers/specs/2026-11-19-room-flow-design.md), and the Spec Kit cases in
`specs/006-fg03-rooms/` (see the refinement log). The learner is Linh, signed in; the topic list holds six motions
(`web/tests/helpers/rooms.ts`) unless a case says otherwise.

| ID | Title | Preconditions | Steps | Test data | Expected result | Type | Origin |
|---|---|---|---|---|---|---|---|
| TC-03-01-01 | The defaults create a room and open it | Six motions load | Open `#/rooms/new`; press Create room | — | One `POST /rooms` with `topic_id: topic-1`, `format: FREE_FLOW`, `duration_minutes: 10`, `side: RANDOM`; the page opens `#/rooms/<id>` | Auto: `room-create.spec.ts` › defaults are chosen and creating a room opens it | Refined |
| TC-03-01-02 | The chosen motion, format and side are what is sent | Six motions load | Pick the homework motion, Timed turns and For; press Create room | Motion `topic-3` | The body has `topic_id: topic-3`, `format: TIMED_TURNS`, `side: FOR`; the room opens | Auto: `room-create.spec.ts` › the chosen format and side are what is sent | Refined |
| TC-03-01-03 | Choosing a motion updates the headline | Six motions load | Pick "Homework should be optional in secondary school" | — | The page heading is that motion | Auto: `room-create.spec.ts` › choosing a motion updates the headline | New |
| TC-03-01-04 | Timed turns replaces the length choice | Six motions load | Choose Timed turns | — | "About 7 minutes" shows; the 5–20 minute choices are gone | Auto: `room-create.spec.ts` › timed turns replaces the length choice | New (UC A1) |
| TC-03-01-05 | A motion picked on Home is preselected | On Home | Press "Cities should ban private cars…" | — | Create room opens with that motion as the heading | Auto: `room-create.spec.ts` › a topic picked on Home is preselected | New |
| TC-03-01-06 | Motions that fail to load can be tried again | `GET /topics` fails, then works | Open Create room; press Try again | First answer 500 | "The motions could not be loaded." with Try again and no Create room; after Try again the form shows | Auto: `room-create.spec.ts` › motions that fail to load can be tried again | New (UC E1) |
| TC-03-01-07 | With no motion to choose, nothing is created | `GET /topics` returns an empty list | Open Create room | `{"topics":[]}` | "There are no motions to choose from yet, so a room cannot be created."; no Create room; Back to home is offered; no `POST /rooms` | Auto: `room-create.spec.ts` › with no motion to choose, the page says so and creates nothing | New (UC E1) |
| TC-03-01-08 | A refused create keeps the choices and explains | `POST /rooms` answers 500 | Choose 15 min; press Create room | — | "The room could not be created. Try again."; 15 min is still chosen | Auto: `room-create.spec.ts` › a failed create keeps the choices and explains | New (UC E2) |
| TC-03-01-09 | A retired motion is refused, and no other one is picked | `POST /rooms` answers 422; the motion is gone from the next list | Pick the homework motion and 20 min; press Create room; press it again; pick another motion | — | "That motion is no longer available. Choose another one."; heading "Choose a motion"; 20 min kept; the second press sends nothing; picking a motion clears the message | Auto: `topics.spec.ts` › a retired motion is refused, and no other one is picked for the learner | New (UC E2) |
| TC-03-01-10 | A lost answer is unconfirmed, and never sent again by itself | The request never gets an answer | Press Create room once; wait | Network aborted | "We could not confirm the room was created. If it was, it closes by itself in 30 minutes."; exactly one `POST /rooms`; Create room can be pressed again on purpose | Auto: `room-create.spec.ts` › a lost answer is shown as unconfirmed and never sent again by itself | New (UC E4) |
| TC-03-01-11 | An unreadable answer is unconfirmed too | `POST /rooms` answers 201 with a body that is not a room | Press Create room once | `{"created":true}` | Same message as TC-03-01-10; one request | Auto: `room-create.spec.ts` › an unreadable answer is shown as unconfirmed and never sent again by itself | New (UC E4) |
| TC-03-01-12 | Pressing Create room twice sends one request | The answer is held back | Double-click Create room; then let the answer through | — | One `POST /rooms`; the room opens | Auto: `room-create.spec.ts` › pressing Create room twice sends one request | New (UC step 3) |
| TC-03-01-13 | The invite shows a grouped code and copies a join link | A `LOBBY` room; clipboard allowed | Open the room; press Copy invite link | Code `K7Q2M9XA` | The code shows as `K7Q2 M9XA`; the copied link ends in `#/join/K7Q2M9XA`; "Invite link copied" is announced | Auto: `room-invite.spec.ts` › the invite shows a grouped code and copies a join link | Refined |
| TC-03-01-14 | The creator can cancel from the invite | A `LOBBY` room created by Linh, nobody else in it | Press Cancel room | — | `POST /rooms/{id}/cancel`; the page says "You closed this room" | Auto: `room-invite.spec.ts` › the creator cancels the room from the invite | New |
| TC-03-01-15 | On a phone the motion list opens from a button, and Create room stays in reach | 390 × 844 | Open Create room; press Choose another motion; pick one | — | The list is closed until asked for; picking closes it; Create room sticks to the bottom | Auto: `room-create.spec.ts` › below 960px the motion list opens from a button and Create room sticks | New |
| TC-03-01-16 | Two learners fill a room; a third is refused; two rooms run at once | Mock API with four accounts | Linh creates; Sam joins; Mai opens the same code; Mai creates a second room and Alex joins | Four accounts | Sam's join moves the room to `READY`; Mai sees "This room already has two debaters"; both rooms run on their own | Auto: `mock-local/four-users.spec.ts` › two rooms run at once, and a third person is refused | Refined |
| TC-03-01-17 | The room is really stored | Backend on `pa5` running ([DEV_GUIDE.md §7](../../../web/DEV_GUIDE.md)); seeded learner | Create a room in the browser; reload; call `GET /api/v1/rooms/{id}` with the learner's token | — | After the reload the same invite shows; the API answers `LOBBY` with one participant, an 8-character code and `expires_at` 30 minutes after creation | Manual | New (UC special requirement) |

## 2. From a debate to its report (UC-10-01, UC-05-02, UC-10-03, UC-10-04)
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Source: [UC-10-01](../../pa4/USE_CASE_SPECIFICATIONS.md#uc-10-01--review-personalized-learning-report) and the use cases
named in each row, and the report shapes in [web/API_CONTRACT.md](../../../web/API_CONTRACT.md). These pages are built
(SCRUM-78, SCRUM-79), but the backend for them is not (questions 6 to 9 there). So the Auto cases use fixed answers or
the mock's sample report, which no AI wrote. TC-10-01-07 is the run against a real report.

| ID | Title | Preconditions | Steps | Test data | Expected result | Type | Origin |
|---|---|---|---|---|---|---|---|
| TC-10-01-01 | One debate, from signing in to its report | Mock API; Sam and Alex | Both sign in; Sam creates, Alex joins; both type and agree; they take four turns; Sam ends for both; each opens the report from the wrap-up | Four typed turns | Both wrap-ups say "Your feedback report is ready."; Sam's Language notes quote Sam's words, Alex's quote Alex's | Auto: `mock-local/four-users.spec.ts` › one debate, from signing in to its feedback report | New |
| TC-10-01-02 | Every part is there, and each note has its quote, what happened and what to try | A full report | Open `#/feedback/<id>` | `feedback.spec.ts` sample | Summary, Language, Argument, Evidence, Practice next and the transcript all show; each note shows its quote | Auto: `feedback.spec.ts` › every part is there, and each note has the quote, what happened and what to try | New |
| TC-10-01-03 | An invented quote is left out, and the page says so | A note whose words are not in its line | Open the report | Quote "Words nobody said." | The note is not shown; "1 item was left out because its quote is not in the transcript." | Auto: `feedback.spec.ts` › an invented quote is left out and the page says so | New (UC-06-05) |
| TC-10-01-04 | Verdicts are words, and no source means Insufficient evidence | Four claims: supported, contested, no source, unsafe link | Open the report | — | Each verdict is a word, not a colour; the contested one shows both checkers; the one with no source says "Insufficient evidence"; a `javascript:` link is not a link | Auto: `feedback.spec.ts` › verdicts are words; disagreement shows both checkers; no source means insufficient evidence | New (UC-08-01) |
| TC-10-01-05 | A claim as FG-08 writes it is shown | A claim with confidence `MEDIUM` or none, no publisher, no snippet | Open the report | Shape of PR #93 and #94 | "It rates its own confidence as medium."; no empty quote; the source link works | Auto: `feedback.spec.ts` › a claim as the fact-check stage writes it: confidence as a word or not at all, no publisher, no snippet | New |
| TC-10-04-01 | Missing parts say so, and Try again brings them in | Evidence unavailable, Practice still being written | Open the report; press Try the missing parts again while the server refuses (429), then again; press Check again | — | "This part could not be made." and "This part is still being written."; the refusal says the parts you have are safe; the second try starts the job and the button goes; Check again brings the parts in | Auto: `feedback.spec.ts` › missing and unfinished parts say so; retry and check again bring them in | New (UC-10-04) |
| TC-10-01-06 | Someone else's report is not shown, and a failed load can be tried again | `GET /rooms/{id}/feedback` answers 404, then 500, then 200 | Open the report; reload; press Try again | — | 404: "This feedback report is not available."; 500: "The feedback report could not be loaded."; Try again shows the report | Auto: `feedback.spec.ts` › someone else’s report is not shown, and a failed load can be tried again | New |
| TC-05-02-01 | Every transcript line has its speaker, side, time and words | A finished debate with one spoken and one typed line | Open the transcript page | A spoken line with one unsure word | Each line shows the speaker, side, time and words; the unsure word reads "noisy (unclear)"; the typed line says Typed; the page says spoken lines are written by a computer and can be wrong | Auto: `transcript.spec.ts` › every line has its speaker, side, time and words, and unsure words say so | New (UC-05-02) |
| TC-05-02-02 | A line you did not say can be marked, and its notes go and come back | Report open; a note on Linh's spoken line | Press Not what I said while saving fails, again when it works, then Undo | — | The failure says it was not saved and hides nothing; then the note is hidden and the page counts what was left out; Undo brings it back. Only your own spoken lines offer the button | Auto: `feedback.spec.ts` › a line you did not say can be flagged and unflagged; its notes go and come back | New (UC-05-02) |
| TC-10-03-01 | After 3 reports, each measure is one plain sentence | Four reports with numbers | Open Debate history | `progress.spec.ts` sample | One sentence per measure saying up, down or about the same, never better or worse | Auto: `progress.spec.ts` › after 3 reports each measure is one plain sentence: up, down or about the same | New (UC-10-03) |
| TC-10-03-02 | With fewer than 3 reports, the page says how many there are | Two reports | Open Debate history | — | "Trends appear after 3 debates with a feedback report. You have 2 so far." and no sentences | Auto: `progress.spec.ts` › with fewer than 3 reports the section says how many there are, and nothing else | New (UC-10-03) |
| TC-10-01-07 | A real report passes the page's own checks | SCRUM-74 report API and at least one analysis part merged; one debate played on the real backend | Run `npm run check:contract -- --api <server>/api/v1 --email <learner> --room-id <id>` ([AI_HANDOFF.md §5](../../../web/AI_HANDOFF.md#5-check-your-answer-before-the-pr)); open the report in the browser | — | No `!` lines; the report shows every part the server sent as ready | Manual | New |

## 3. Refinement log
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Case | Generated source | What was wrong or missing | Change |
|---|---|---|---|
| TC-03-01-01, 02 | `specs/006-fg03-rooms/spec.md` AC-1.1: `POST /api/v1/rooms` with `{ "topic_id": "...", "stance": "AFFIRMATIVE" }` | The client sends `side` (`FOR`, `AGAINST`, `RANDOM`), `format` and `duration_minutes` ([API_CONTRACT.md](../../../web/API_CONTRACT.md)). There is no `stance` and no `AFFIRMATIVE` | The cases check the body the client really sends, including Random and Timed turns |
| TC-03-01-13 | AC-1.1: "an 8-character uppercase alphanumeric `invite_code` (e.g. `DEB-8A3F`)" | The example has 7 characters and a hyphen, so it breaks its own rule. The built code has 8 characters and is shown in two groups | The case uses an 8-character code and checks the grouping and the copied link |
| TC-03-01-01, 17 | AC-1.2: the room starts in `WAITING` with "the opponent slot set to `null`"; AC-1.3: `201 Created` | The state is `LOBBY`, and the room lists its participants instead of a null slot. The client accepts 200 or 201 | The cases expect `LOBBY` and one participant |
| TC-03-01-16 | `specs/006-fg03-rooms/tasks.md` T3.2: a third browser "receives HTTP 409 and UI displays 'Room is full'" | The page says "This room already has two debaters" (room flow design, Other endings) | Expected text corrected; the case also runs two rooms at once |
| TC-03-01-06, 07 | None. Spec Kit had no case for UC-03-01 E1 | Writing TC-03-01-07 found a bug: an empty motion list said "The motions could not be loaded", which was untrue | Fixed in commit dda9ff4 on `feature/SCRUM-81-frontend-test-cases`; the case failed before the fix and passes after it |
| TC-03-01-10, 11 | None. Spec Kit had no case for UC-03-01 E4 | Writing them found a bug: after a lost answer the page said "The room could not be created", which §2.1 forbids because the room may exist. It invited a second room | Fixed in the same commit; both cases failed before and pass after |
| TC-03-01-12 | None | Step 3 says the learner "submits once"; nothing checked a double press | New case |
| TC-10-*, TC-05-02-*, TC-10-03-* | None. Spec Kit had no frontend cases for FG-05 to FG-10 | — | All new, from the use cases named in section 2 and the shapes in API_CONTRACT.md |

Mismatches between `specs/006-fg03-rooms/` and the code (stance, `WAITING`, `DEB-8A3F`, "Room is full") are passed to Khoa
for the doc sync (SCRUM-90). This file does not edit that spec.

## 4. Execution record
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Run on 2026-12-04 at the top of `feature/SCRUM-81-frontend-test-cases`, with `node scripts/review.mjs`: build, lint,
454 Playwright tests in `web/tests/` and 10 in the walk, all passed. This is a run against fixed answers and the mock;
the manual cases were not part of that run. The later real-backend room check is recorded below. Rerun on the frozen `pa5` build before the freeze.

| ID | Date | Tester | Status | Actual result | Bug |
|---|---|---|---|---|---|
| TC-03-01-01 … 06, 08, 09, 12 … 16 | 2026-12-04 | Triết | Pass | — | — |
| TC-03-01-07 | 2026-12-04 | Triết | Fail, then Pass | First run, before the fix: "The motions could not be loaded." for an empty list. Passes after commit dda9ff4 | BUG-02 |
| TC-03-01-10, 11 | 2026-12-04 | Triết | Fail, then Pass | First run, before the fix: "The room could not be created. Try again." after a lost or unreadable answer. Pass after commit dda9ff4 | BUG-03 |
| TC-03-01-17 | 2026-12-28 | Codex for Khoa | Pass | Chromium showed the same eight-character invite after reload. Authenticated GET returned LOBBY with one participant and a 30-minute expiry on PostgreSQL 16. | — |
| TC-10-01-01 … 06, TC-10-04-01, TC-05-02-01, 02, TC-10-03-01, 02 | 2026-12-04 | Triết | Pass | Against fixed answers and the mock's sample report, not a real analysis | — |
| TC-10-01-07 | 2026-12-28 | Triết, with Claude Code | Pass | Report of the real voice debate of 26 December (room `27d6a4f1`). All five parts showed in the browser. `check-contract.mjs` accepted the stored transcript and both reports with no problems. It ran in file mode, not with a sign-in | — |
