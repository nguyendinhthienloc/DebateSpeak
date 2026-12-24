# Review script: check the web app by hand

For whoever reviews the frontend branches. Two parts: one command, then about 35 minutes of
clicking with the four mock accounts. Everything here runs on the mock. Passing it says nothing
about the real backend or real LiveKit sound.

## 1. Run the checks and refresh the pictures

From `web/`, after `npm ci` and `npx playwright install chromium`:

```powershell
node scripts/review.mjs              # build, lint, all tests, then the pictures
node scripts/review.mjs --pictures   # only the four-person walk and its pictures
```

It stops at the first failure and says which command failed. No server has to be running.

Open `web/ui-review/index.html`. Every screen is there twice, desktop (1440px) and phone (390px):

| Folder | Screens |
| --- | --- |
| `1-before-sign-in` | Welcome, sign in, register, recovery |
| `2-two-rooms` | Home, create, invite, full room, agree, live, extra time, concede, wrap-up, history |
| `3-timed-turns` | Turn mute, point of information, captions |
| `4-report` | Audio settings, report form, moderator's queue and decision |
| `5-motions` | Create room, manage, add, retired motion, browse, no match |
| `6-transcript` | Transcript, wrap-up with its link |
| `7-accounts` | Profile card, edit form and Debate history; sessions, admin, delete |
| `8-feedback` | History links, report with missing parts, full report, scores open, a line marked as wrong |
| `9-sign-in-to-report` | Wrap-up of a new typed debate with its report link, and that report |
| `10-listeners` | Offering a listener link, the listener's dialog and stage, and being stopped |
| `11-rating` | Choosing Rated, what the partner is told, the report line, Profile, a suggested level |

The folder is not committed. Each run replaces it, so **copy it first if you want to
compare before and after**.

**Look for:** text cut off or on top of other text; buttons in one row with different heights; a main
action that does not stand out; wording that promises something that does not exist; anything outside
Cream & Yellow.

**Not a fault:** pictures of a whole page show a bottom bar or a dialog's shade in
the middle of the page, because those are fixed to the window. **Preview screen** exists only in
development.

## 2. Click through it

```powershell
npm run dev -- --config mock-local/vite.mock.config.ts
```

Restart it first if it was already running, so the data is fresh. Open one tab per person
(password `debate-practice`): `http://linh.localhost:5174`, `http://sam.localhost:5174`,
`http://alex.localhost:5174` (admin). Emails are `<name>@example.com`.
More cases are in [DEV_GUIDE.md](DEV_GUIDE.md), sections 3 to 5.

### A. Motions (step 9)

| # | Do | See |
| --- | --- | --- |
| 1 | Linh: **Set up room**, choose 15 min, then **Browse all motions** | Motions with search, level and category |
| 2 | Search `zebra`, then **Clear filters** | "No motions match.", then all of them |
| 3 | Pick "Homework should be optional…" | Create room with that motion, still 15 min |
| 4 | Alex: **Account**, **Manage motions**, retire that motion | It asks first, then shows Retired |
| 5 | Linh: **Create room** | "That motion is no longer available. Choose another one." No other motion is chosen in its place |

### B. A voice debate with captions (step 10)

| # | Do | See |
| --- | --- | --- |
| 6 | Linh: choose a motion, **Timed turns**, create. Sam: join with the code | Both on the agree screen |
| 7 | Both: tick the box, **Test microphone**, **I'm ready** | Countdown, then the stage |
| 8 | Look at the person who is not in turn | "Muted · …'s turn" and **Stay muted** |
| 9 | That person, after 10 seconds: **Offer a point**. The other: **Accept** | 15 seconds with the microphone open |
| 10 | Gear, **Show captions** | A line starting "Mock caption". Off by default, and only on your own screen |

### C. A report (step 8)

| # | Do | See |
| --- | --- | --- |
| 11 | Linh: gear, **Report a problem**, **Send report** without a reason | "Choose a problem." |
| 12 | Choose one, send | "Report sent. A moderator will review it." Sam sees nothing |
| 13 | Alex: **Account**, **Reports**, **Review** | The note shows only after opening |
| 14 | **End the debate**, a reason, **Save decision**, **Confirm** | Linh and Sam: "A moderator ended the debate." |

### D. The transcript (step 10)

| # | Do | See |
| --- | --- | --- |
| 15 | Linh: **Home**, **Read transcript** on "Cities should ban private cars…" | Names, sides and times; "noisy" is marked as unclear |
| 16 | **Download text**, open the file | The same lines |
| 17 | Copy the address after `#`, open it as Alex | Not shown: Alex was not in that debate |

### E. The feedback report (step 11)

The reports are samples. No AI wrote them, so judge the page, not the advice.

| # | Do | See |
| --- | --- | --- |
| 18 | Linh: **Account**, **Debate history**, **Open report** on the newest "Report in progress" | Evidence "could not be made", Practice next "still being written", the rest is there |
| 19 | **Try the missing parts again**, then **Check again** | The missing parts arrive |
| 20 | Look under the list of parts | "1 item was left out because its quote is not in the transcript." The sample has an invented quote on purpose |
| 21 | **Show scores** under Summary | Closed until you open it; a reason for each, no total, nothing about Sam |
| 22 | A note: **See it in the transcript**, then **Back to the note** | To the line and back |
| 23 | Transcript: **Not what I said** on your first line, then **Undo** | Its notes go and come back; the page says scores do not change. Sam's lines have no such button |

### F. The account pages (profile relayout)

| # | Do | See |
| --- | --- | --- |
| 24 | Mai: **Account** | The account menu on the left, the profile card on the right, the pair centred. Narrow the window: the menu moves above |
| 25 | **Edit profile**, change the name, **Cancel**; then **Edit profile**, **Save changes** | Cancel keeps the old name; Save shows "Profile saved" and the new name on the card |
| 26 | **Debate history**, then **Active sessions** in the menu | Each opens its own page; the menu marks where you are |
| 27 | Linh: **Debate history**, read **Your progress** | Four sentences (up, down or about the same), two sample patterns with links to their reports, and "not a level or a grade". Mai, with one ready report, sees "You have 1 so far" |

### G. Without a mouse, and on a phone

| # | Do | See |
| --- | --- | --- |
| 28 | Any page: only Tab, Enter and Escape | Focus always visible, in reading order |
| 29 | Browser zoom 200% | Nothing cut off, no sideways scroll |
| 30 | A real phone | **Not possible with the mock:** browsers open the microphone only on HTTPS or `localhost` |

## 3. Known, please do not report again

- On a phone the open **Typed turns** sheet covers **End debate** and the gear. **Close** brings them back.
  This was chosen so the clock and the speaker stay in view.
- Most history rows say "Report not available": only Linh's four latest seeded debates, and typed debates of
  four or more turns played on the mock, have a sample report.
- Welcome still marks audio and transcript "Coming in a later release".
- Recovery pages say "not available in this build".
- Problems in the audio path: [ARCHITECTURE.md](ARCHITECTURE.md), section 7.

## 4. Read the code in this order

Each branch is stacked on the one before, and this is also the order to merge them: one pull
request each, into `pa5`, from the top. Compare each branch with the one before it, not with `pa5`:

| # | Branch `feature/SCRUM-xx-…` | Start reading at |
| --- | --- | --- |
| 1 | `debate-features` | `src/pages/rooms/LevelMark.tsx` |
| 2 | `turn-mute-poi` | `src/rooms/usePoint.ts` |
| 3 | `concede` | `src/pages/rooms/LiveStage.tsx` (merge with or after the backend's `CONCEDED`) |
| 4 | `extend-time` | `src/rooms/useExtension.ts` |
| 5 | `debate-history` | `src/rooms/useDebates.ts` |
| 6 | `report-problem` | `src/pages/rooms/ReportForm.tsx`, `src/pages/AdminReportsPage.tsx` |
| 7 | `topics` | `src/pages/TopicsPage.tsx`, `src/pages/AdminTopicsPage.tsx` |
| 8 | `transcript` | `src/rooms/captions.ts`, `src/pages/TranscriptPage.tsx` |
| 9 | `web-guide` | These documents, `scripts/review.mjs` |
| 10 | `feedback-report` | `src/rooms/feedback.ts`, `src/pages/FeedbackPage.tsx` |
| 11 | `profile-layout` | `src/components/AccountNav.tsx`, `src/pages/AccountPages.tsx` |
| 12 | `progress-trends` | `src/rooms/progress.ts` |
| 13 | `ai-handoff` | [AI_HANDOFF.md](AI_HANDOFF.md), `scripts/check-contract.mjs` |
| 14 | `SCRUM-81-frontend-test-cases` (not `SCRUM-xx`) | `src/pages/rooms/CreateRoomPage.tsx`, then `docs/pa5/test_cases/triet_frontend_flows.md` |
| 15 | `appearance`, after the backend's `feature/SCRUM-xx-pa5-pipeline-test`, which it starts from | `src/appearance.ts`; `src/pages/rooms/ListenerView.tsx`; `src/rooms/rating.ts` |

```powershell
git diff feature/SCRUM-xx-topics...feature/SCRUM-xx-transcript
```
