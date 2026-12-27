# Developer guide: run and test the web app

How to start the frontend, run the mock API, demo the microphone check, the live
stage and typed turns, and what is built today. Commands are for PowerShell and
run from `web/` unless a step says otherwise.

## Where things are

The frontend work since PA4 is a stack of branches on `pa5`, one pull request each,
merged in the order in [REVIEW.md](REVIEW.md) section 4. Section 6 below says what
runs where today. What the server still has to build is in
[API_CONTRACT.md](API_CONTRACT.md), and the AI parts in [AI_HANDOFF.md](AI_HANDOFF.md).

## 1. Start the frontend

```powershell
git fetch origin
cd web
npm ci
npm run dev
```

Open `http://localhost:5173`. With no API running you can browse the welcome,
sign-in and register screens, and the **Preview screen** selector at the bottom
(development only) opens every screen with sample data. Signing in needs an API:
the mock (section 2) or the real backend (section 7).

## 2. Run the mock API

`web/mock-local/` is a Vite plugin that fakes the whole API in memory, including
everything the real backend does not have yet (section 6). It runs only with the
dev server and is never part of `npm run build`.
`npm run dev` can stay running; the mock uses another port:

```powershell
npm run dev -- --config mock-local/vite.mock.config.ts
```

Four accounts, all with password `debate-practice`. Give each person their own
address and they stay signed in separately, in ordinary tabs of one browser:

| Person | Address | Email |
| --- | --- | --- |
| Linh, learner | `http://linh.localhost:5174` | `linh@example.com` |
| Sam, learner | `http://sam.localhost:5174` | `sam@example.com` |
| Mai, learner | `http://mai.localhost:5174` | `mai@example.com` |
| Alex, admin | `http://alex.localhost:5174` | `alex@example.com` |

That is enough for two rooms at once, or a third person at a full room. You can
register more accounts.

- **An address is only a separate cookie jar.** Any account can sign in at any of
  them. Two tabs at the same address become the same user after a reload. If a
  browser does not open `*.localhost`, use a normal and a private window.
- **An invite link keeps the sender's address.** When Linh copies a link, change
  `linh` to `sam` before opening it as Sam, or use the code.
- Data lives in memory and resets when the server restarts.
- Mocked: sign in, register, refresh, sign out, profile, sessions and signing
  one out, account deletion, admin find/suspend/reactivate, topics and managing
  them, every room endpoint, typed turns, extra time, concede, abuse reports and
  the moderator's queue, debate history, transcripts, feedback reports and progress,
  listeners, and the debate rating. The rating's judge is fixed: whoever speaks first scores 62, the other 48.
- **Reports and captions are samples, and say so.** No AI and no speech-to-text
  run. A typed debate of four or more turns, taking turns, gets a sample report
  when it ends; Linh's four latest seeded debates have one too.
- Mocked without sound: the LiveKit connection (`mock-local/mockAudio.ts`). The
  browser opens the real microphone and shows its level, and the partner sees
  who is here, muted or speaking, and points of information. **You cannot hear
  each other**; that needs LiveKit.
- Not mocked: account recovery by email.
- Rooms waiting for a partner or for Ready expire after 30 minutes.

## 3. Demo the microphone check

Use `http://localhost`: browsers allow the microphone only on `localhost` or
HTTPS, so the Network URL Vite prints (your LAN IP) will not work from a phone.

1. **Window A** (normal): sign in as Linh, **Create a room**, pick a motion,
   format, length and side, then **Create room**. Click **Copy invite link**.
2. **Window B** (private): sign in as Sam, paste the link, then
   **Take the open seat**. Both windows switch to the agree screen with opposite
   sides.
3. In each window, tick **I agree for this debate**.
4. Click **Test microphone**. The browser asks for the microphone only now,
   never before. Allow it.
5. Say a few words. The meter moves, and after about one second of sound the
   status says **We can hear you**. The test then closes the microphone (the
   browser's mic indicator goes off).
6. **I'm ready** is enabled only after both the tick and the passed test. Click
   it. Click **Not ready yet** to withdraw.
7. When both are ready, the live stage opens (section 4).

| Also try | You should see |
| --- | --- |
| Stay silent for 6 seconds after **Test microphone** | "We can't hear anything yet. Check that the microphone is on, then test again." |
| Block the microphone in the browser prompt | "Your browser is blocking the microphone…", and Ready stays locked |
| Plug in a second microphone | A **Microphone** list to pick from |
| Window B clicks **Leave room** | B sees "You left the room. No audio was shared."; A's seat reopens |
| Window A clicks **Cancel room** on the invite screen, before B joins | The room closes; the code stops working |
| Window A (the creator) clicks **Leave room** on the agree screen | The room closes for both |

## 4. Demo the live stage

Get both windows ready (section 3, or **Type instead** from section 5).

| Do this | You should see |
| --- | --- |
| Both click **I'm ready** | A 3-second countdown in both windows, then the stage |
| Watch the clock | A progress bar and exact digits, the same in both windows |
| Create the room with **Timed turns** | The phase and who holds the turn: Opening, Rebuttal, Cross-talk, Closing (390 seconds in all) |
| Timed turns, both with a microphone | Off-turn, the status reads "Muted · Linh's turn" and Mute becomes **Stay muted**; press it and your mic does not open at your turn. "Your turn ends in 5 seconds" and "Your mic opens in 5 seconds" come before each change |
| Off-turn in Opening or Rebuttal, after 10 seconds: **Offer a point** | The partner gets a card with **Accept** and **Decline** for 10 seconds. Accept opens your mic for 15 seconds |
| **End debate**, then **Keep debating** | The question closes; nothing ends |
| **End debate**, then **End for both of you** | Both see **Debate finished**, "You ended the debate." for the one who ended it |
| **End debate**, **Concede the motion**, then confirm | "You conceded the motion." for you, "Linh conceded the motion." for the partner, and no winner. The real backend refuses this until the change in [API_CONTRACT.md](API_CONTRACT.md) |
| Free flow: **End debate**, **Ask for 2 more minutes** | The partner gets a card with **Accept** and **Not now** for up to 20 seconds. Accept: "2 minutes added" and both clocks move. One request per debate. Mock only: the real backend does not have it yet, so the button is hidden there |
| Create a 5-minute room and wait | At zero both see "The debate ended when time ran out." |
| **Home** and **Account**, after a debate | The latest three under **Recent debates**; **See all** opens the **Debate history** page. On the mock Linh starts with 23 debates and Alex with none. On the real backend Home still says "in a later release" |
| Home or Create room, **Browse all motions** | Search, level and category narrow the list; picking one opens Create room with your other choices kept. Works on the real backend too |
| As Alex: **Account**, **Manage motions** | Add, edit, retire, bring back. A learner who still has a retired motion open is told to choose another. Mock only for now |
| Voice debate: gear, **Show captions** | A line under the speaker's name. On the mock it is fake and says "Mock caption": no speech-to-text runs. Hidden on the real backend |
| **Read the transcript** on the wrap-up, or **Read transcript** in Debate history | Every line with name, side and time; **Download text** or **Download Markdown**. On the mock: typed debates, and Linh's four latest seeded debates with spoken lines. **Not what I said** strikes out your own spoken line and hides the notes about it; **Undo** brings them back |
| **Your progress** at the top of Debate history | After 3 or more ready reports: one sentence per speaking measure (up, down or about the same) and up to 3 patterns that came back, each linking to its reports. On the mock Linh has 3 ready sample reports, 4 after **Try the missing parts again**; the patterns are labelled as samples. Hidden on the real backend until `GET /me/progress` exists |
| **Open report** in Debate history | The feedback report. On the mock Linh's four latest seeded debates have a **sample** report that no AI wrote: the newest one has missing parts and **Try the missing parts again**. One sample note quotes words nobody said, so the page must leave it out and say so. Hidden on the real backend |
| Invite screen, **Allow listeners**, then open the listener link as Mai | Mai waits, and hears nothing unless both debaters tick **Let listeners hear this debate**. Both then see "1 listening: Mai", and **Stop listeners** ends it for good. Mock only for now |
| Create room, **Rated** | The partner is told before agreeing. After a debate with 100 words from each, the report says "Rating +15" or so, and Profile shows the new rating. Mai's Profile suggests level B1. Mock only for now |
| Gear, **Report a problem**, then sign in as Alex: **Account**, **Reports** | The reporter reads "Report sent. A moderator will review it." and the partner is told nothing. Alex can dismiss it, end a live debate (both read "A moderator ended the debate.") or suspend. Mock only: the real backend does not have it yet, so the button is hidden there |
| On **Debate finished** | Partner and length, "There is no feedback report for this debate." on the mock ("coming in a later release" on the real backend), **Back to home** and **Set up another room** |

Needs LiveKit, so only the automated tests cover it for now: hearing the
partner, partner volume, connection quality, and **Turn on sound** when the browser blocks playback. Run
`npx playwright test tests/room-live.spec.ts tests/room-audio.spec.ts`.

## 5. Demo typed turns

No microphone needed.

1. Windows A and B: create and join a room (section 3, steps 1 and 2).
2. In each window, click **Type instead** under "Check your microphone", tick
   **I agree for this debate**, then click **I'm ready**. The consent list says
   "Anything you type is saved in your transcript and analysed by AI."
3. After the countdown both see the stage with the **Typed turns** panel open
   and no **Mute** button. The badge reads
   "Live · Typed debate · Saved to transcript".
4. Window A: write in **Type your turn**, click **Send**. The box clears, the
   turn appears in A's panel and in the spotlight.
5. Window B: the same turn appears within about 5 seconds (the page asks every
   5 seconds; with real LiveKit it arrives at once).
6. Reload window B: the turns are still there.
7. **End debate**, then **End for both of you**: both see **Debate finished**.

| Also try | You should see |
| --- | --- |
| Choose **Type instead**, then **Use my microphone** | Back to the microphone test; Ready locked until the mic is allowed |
| One window types, the other tests the mic | The typist has the panel open; the speaker opens it with **Type** |
| Paste more than 500 characters | The box stops at 500; the counter shows what is left |
| Type `<b>hi</b>` | Shown as plain text, not bold |
| Stop the mock server, then **Send** | "Your turn was not sent. Try again." and your words stay in the box |

## 6. What is available now

As of 2026-12-04. "Branch" means built on the frontend stack, not yet merged into `pa5`.

| Area | Frontend | Backend on `pa5` | How to test |
| --- | --- | --- | --- |
| FG-01 accounts: sign in, register, profile, sessions, sign out, delete, admin suspend | Merged | Built | Real backend (section 7) |
| FG-01 recovery: forgot, verify, reset password | Off: "Account recovery is not available in this build" | Endpoints exist | Not testable in the UI |
| FG-03 rooms: create, invite, join, full room, leave, cancel, agree, mic check, ready | Merged | Built | Real backend or mock |
| FG-04 live stage, LiveKit audio, typed turns, wrap-up | Merged | Built | Real backend for typed debates; voice needs LiveKit keys |
| Speaking mark, turn mute, point of information | Branch | Nothing needed | Mock |
| Concede, extra time | Branch | Questions 1, 2 | Mock |
| Debate history, abuse reports, managing motions | Branch | Questions 3 to 5 | Mock |
| Captions, transcript, marking a wrong line | Branch | Question 6 | Mock (fake captions) |
| Feedback report, progress | Branch | Questions 7 to 9 | Mock (sample reports); `npm run check:contract` for a server's answers |
| Fact-check | Branch (report's Evidence part) | PR #93 and #94, open | See question 9 |
| Colour and light or dark mode (2026-12-24) | Branch `feature/SCRUM-xx-appearance` | Nothing needed | **Account**, **Appearance** |
| Listeners (2026-12-24) | Branch `feature/SCRUM-xx-appearance` | Not built: N5 | Mock |
| Debate rating (2026-12-24) | Branch `feature/SCRUM-xx-appearance` | Not built: N6 | Mock |

More room checks with the mock:

| Check | Expected |
| --- | --- |
| **Join with code**, 4 characters | "Enter the 8-character code from your partner." |
| **Join with code**, 8 wrong characters | "This invite no longer works" |
| A third account uses a full room's code | "This room already has two debaters" |
| Open `#/rooms/<made-up id>` | "This room is not available" with a way home |
| **Copy code** / **Copy invite link** | Copied confirmation |

## 7. Real backend (two terminals)

Run the API from a second worktree, a separate folder on the same repository.
It keeps running while you switch branches in your main folder.

**Create the worktree** (once, from the repository root). `--detach` means
nothing can be committed to `pa5` from it:

```powershell
git fetch origin
git worktree add --detach ..\DebateSpeak-pa5 origin/pa5
```

Update it later with `git fetch origin` then
`git -C ..\DebateSpeak-pa5 checkout --detach origin/pa5`. Remove it with
`git worktree remove ..\DebateSpeak-pa5`.

**Terminal 1, backend:**

```powershell
cd ..\DebateSpeak-pa5
docker compose up -d db
cd api\authify
$env:DATABASE_URL="jdbc:postgresql://localhost:5432/debatespeak"
$env:DATABASE_USERNAME="debatespeak"
$env:DATABASE_PASSWORD="debatespeak_dev_password"
$env:APP_JWT_SECRET="<any random string of 32+ characters>"
# Only for email codes: $env:SPRING_MAIL_USERNAME and $env:SPRING_MAIL_PASSWORD
.\mvnw spring-boot:run
```

Wait for `Started AuthifyApplication`, then open
`http://localhost:8000/api/v1/health`. Needs JDK 17+ (`java -version`).
Without `APP_JWT_SECRET` (or `JWT_SECRET`) the API does not start.

**Terminal 2, frontend:** add this line to `.env` in your repository root (copy
`.env.example` if there is none; never commit `.env`), then from `web/` run
`npm run dev`:

```text
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Open exactly `http://localhost:5173`; the API rejects other origins with 403.
Restart Vite after editing `.env`, and remove the line to go back to `/api/v1`.
The mock ignores this line.

Seeded accounts: `learner@example.com` and `admin@debatespeak.org`. The API creates
them only when `SEED_LEARNER_PASSWORD` and `SEED_ADMIN_PASSWORD` (12 to 128
characters) are set before it starts. Never set them on a public server. Registering emails a code, so
without mail settings expect it to fail; use the seeded accounts.

| Check | Expected |
| --- | --- |
| Sign in as the learner; wrong password | Home opens; an error keeps you on Sign in |
| Reload while signed in | Still signed in |
| Profile: change name and level, save, reload | Changes kept |
| Sign in from a private window too, open Active sessions | Two sessions; revoking one asks first |
| Admin: `#/admin/users`, suspend the learner with a reason | Learner cannot sign in; reactivate restores it |
| Delete account (needs the password) | Signed out; the account cannot sign in |
| Sign out | Back to Sign in; reload stays signed out |

## 8. Automated tests

```powershell
npx playwright install chromium
npm run build
npm run lint
npm run test:e2e
```

One file: `npx playwright test tests/room-type.spec.ts` (add `--headed` to
watch). Tests mock all HTTP, the microphone and LiveKit, so no API is needed.
They reuse a dev server already on port 5173.

**Four people on the mock API.** This walk signs in all four accounts, runs two
rooms at once, and tries a full room, a typed debate, timed turns by voice with
a point of information, one debate from signing in to its report, a rated debate, a
listener who is stopped, sessions, suspension and deletion. It starts its own mock on port 5175 and saves desktop and phone
pictures of each screen in `ui-review/` (not committed):

```powershell
npx playwright test --config mock-local/playwright.config.ts
```

**A server's answers.** `npm run check:contract` runs the page's own checks on
the transcript, report and progress a server sends; see
[AI_HANDOFF.md](AI_HANDOFF.md) section 5. `tests/contract-examples.spec.ts` keeps
the examples in `contract/` true to the page.

`node scripts/review.mjs` runs all of the above and makes `ui-review/index.html` to
look through the pictures. The steps to check by hand are in [REVIEW.md](REVIEW.md).
