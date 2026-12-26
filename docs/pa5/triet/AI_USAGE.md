# AI Usage Report — PA5 — Nguyễn Bảo Minh Triết

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Role: Frontend & WebRTC/Audio Lead

<!-- Only the owner edits this file. Write in English. Replace every [bracket] and delete the example row.
     Record only what really happened. Never paste API keys, passwords or personal data.
     Tuấn merges the five files into docs/pa5/AI_USAGE_REPORT.md (SCRUM-88). -->

## 1. Usage log
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

One row per task. If you used no AI for a task, write "None" under Tool.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-02 to 03 | Claude Code (Claude Opus 5.5) | Debate controls: turn mute, Point of information, concede (PR #100), more time (PR #101) | Wrote the design details, code, mock API and tests | Set the order of the features and one branch per step | Playwright tests, run by Claude Code |
| 2026-12-03 | Claude Code (Claude Opus 5.5) | SCRUM-78: PR #103, #104, #105 | Wrote the moderator queue, motion list, live captions and transcript page, with tests | Set the order of the features | Playwright tests, run by Claude Code |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-79: PR #102, #107, #109 | Wrote the history, report and progress pages, with tests and docs | Asked for layout options before any code for the profile page, chose a mix of two of them, and asked for fainter example text | Playwright tests, run by Claude Code |
| 2026-12-04 | Claude Code (Claude Opus 5.5) | SCRUM-81: PR #112 | Wrote the frontend test cases, the refinement log and the missing automated tests | — | The new cases for two bugs failed before the fix and passed after it |
| 2026-12-04 | Claude Code (Claude Opus 5.5) | Live audience design and plan (FR-60) | Asked me questions, then wrote the design and the plan | Limited it to people who only listen, not judge | — |
| 2026-12-14 | Claude Code (Claude Opus 5.5) | One backend contract | Merged the API notes into one document | — | — |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | Colours and light/dark mode, live audience, debate rating (web app and mock) | Wrote the plan, specs, code and tests | Chose the four colours with blue as default; asked for a plan before code; asked for a rating based on performance, not only on winning | Playwright tests and the mock walkthrough, run by Claude Code |
| 2026-12-24 | Claude Code (Claude Opus 5.6), with subagents | Bug search in the web app | Several agents tested the app separately; Claude Code fixed the web faults and listed the server faults for Tài | Asked for the search and for fixes | Of 572 web tests, 571 passed; the last one was corrected and then passed. A typed and a voice debate ran on the full Docker stack, without AI or speech keys |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | Check of Tài's backend | Ran the backend tests and the new endpoints, and wrote 7 faults into `web/API_CONTRACT.md` (N9) | — | Real PostgreSQL 16 and LiveKit, with a stand-in for the analysis service |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | Contribution sheet and this file | Estimated my task hours, partly from my Git history, added commit links, and drafted this file from my Claude Code session records | My final total in the sheet is 35 hours, a group estimate based on about 30 minutes a day | — |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | SCRUM-86, SCRUM-87: demo script and my reflection | Drafted `DEMO_SCRIPT.md` and the reflection in my `TODO.md` | Asked for simple words and a guide of what to do; gave the facts about my own work | The button names were checked against the web code; the demo is not rehearsed yet |

The commit messages for this work do not name an AI tool, by team rule (`CLAUDE.md`). This file is the record.

## 2. Key prompts
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Two or three prompts that mattered most.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Build it separately, just a simple visualisation for me", then "the merge of B and C: hide the options like C, but use the side bar like B" | Layout options for the profile page, then the page in PR #109 | Edited: I combined two options |
| "Have a setting that allows the user to choose the colours, default blue, and a light theme switch. Draft the plan first, and wait until I tell you." | A plan, then the Appearance page | Built after I approved the plan |
| "Spawn some subagents, individually check for potential bugs or fatal errors on the web for 20 minutes, then fix them." | One fatal fault and about 30 smaller ones | Web faults fixed except four minor ones; server faults passed to Tài |

## 3. Spec Kit
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- Artifacts I worked on (`specs/...`): none changed in PA5. I used `specs/006-fg03-rooms/` as the source for my test cases. My designs for this sprint are in `docs/superpowers/specs/`, not in Spec Kit.
- What AI generated and what was corrected: the generated room spec used `stance: AFFIRMATIVE`, a `WAITING` state and the invite code `DEB-8A3F`. The app uses `side: FOR`, `LOBBY` and an 8-character code. The corrections, also drafted with Claude Code, are in the refinement log of `docs/pa5/test_cases/triet_frontend_flows.md`.

## 4. Mistakes and limits
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- Where AI was wrong, and how it was found:
  - The web code written with AI passed its tests but had a fatal fault: with browser translation on, choosing an option blanked the whole app. The bug search on 24 December found it.
  - On a slow connection the room page froze, because each new request cancelled the one before. The same search found it. The earlier tests used fast, fake answers.
  - An empty motion list said "The motions could not be loaded", which was untrue. Writing test case TC-03-01-07 found it.
- What I did without AI (some of it before PA5):
  - Set up the first version of the frontend.
  - Decided the frontend architecture.
  - Chose the reference websites for the design.
  - Wrote some of the implementation plans and documents. The plans and documents that Claude Code wrote are listed in section 1.
  - Reviewed the frontend visually.

## 5. Confirmation
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Bảo Minh Triết, 2026-12-24
