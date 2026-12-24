# AI Usage Report — PA5 — Nguyễn Đình Thiên Lộc

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Role: DevOps & QA / Fact-Checking Lead

<!-- Only the owner edits this file. Write in English. Replace every [bracket] and delete the example row.
     Record only what really happened. Never paste API keys, passwords or personal data.
     Tuấn merges the five files into docs/pa5/AI_USAGE_REPORT.md (SCRUM-88). -->

## 1. Usage log
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

One row per task. If you used no AI for a task, write "None" under Tool.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-69: PR #89, #92 | Drafted the sprint documents, split the CI into jobs, added the Playwright job and the worker to Compose | — | All CI jobs passed |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-77: PR #93, #94 | Wrote the fact-check code, contract and tests | Closed PR #93: a Spring Boot version that did not match the task split in Jira. Replaced it with the Python stage in PR #94 | 26 new tests and the full Python suite passed |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-80: PR #90, #96 | Drafted the test plan, 19 cases and the access-control tests | — | Ran the tests; TC-SEC-03 failed and became BUG-01 |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-85, 87, 89: PR #95, #91, #97 | Drafted the test, bug, reflective and weekly reports | — | Tuấn approved the three PRs |
| 2026-12-08 | Claude Code (Claude Opus 5.5) | SCRUM-99, 91: PR #114, #113 | Fixed BUG-01; wrote the checklist and TODO files; helped with PR and branch clean-up | Chose which PRs to merge and which branches to keep | Access tests passed in CI |
| 2026-12-24 | Codex | SCRUM-89, 91: PR #122 | Added the Jira screenshot and the Git log of each member | — | — |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | SCRUM-22: PR #123 | Added `.mailmap`; helped fill in the project contribution sheet | Gave the contribution figures myself | — |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | SCRUM-85, 87, 88, 89: PR #122 | Checked `pa5`, ran the app locally, ran TC-SEC-03 and 07, deleted merged branches, updated the reports, and drafted the sprint review, my reflection and this file | Gave the meeting facts; chose which branches to delete | CI results and API answers are linked in the test report |

## 2. Key prompts
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Two or three prompts that mattered most.

| Prompt (short, translated) | Result | Used as is, edited or rejected |
|---|---|---|
| "You manage Lộc's tasks. Organise and finish all of Lộc's PA5 work. Ask me if you need my ideas." | Plan, FG-08 code, CI, test plan and first reports | FG-08 version 1 rejected, the rest merged through PRs |
| "Check the codebase." | Found one failing test, missing documents and branches not merged into `pa5` | Used to plan the last day |
| "Check whether any documents are missing, add an AI usage template for each member, then run the app for me." | List of missing files, five templates, a local run of the full app | Used |

## 3. Spec Kit
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Artifacts I worked on (`specs/...`): `specs/008-fg08-fact-check/` in PR #93 (closed, not in `pa5`). The final FG-08 spec, `specs/011-fg08-factcheck/`, is by Tuấn and follows my contract in `workers/analysis/fact_check/README.md`.
- What AI generated and what I corrected: the generated room spec listed `POST /rooms/{id}/ready`, but the code uses `PUT` and `DELETE`. The audio spec listed `GET /rooms/{id}/audio-status`, which does not exist. Both are in the refinement log of `test_cases/loc_factcheck_security.md`.

## 4. Mistakes and limits
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Where AI was wrong, and how I found out: 
  - It built FG-08 as a Spring Boot service with its own page before checking Jira. Jira gave the page to Triết and claim detection to Tuấn. I closed PR #93.
  - On 24 December it said the debate extension endpoint was in Khoa's branch. A second check showed it exists only in PR #118.
  - The reflective report said the first FG-08 plan was changed before any code was written. PR #93 shows the code existed, so the sentence was corrected.
- What I did without AI, and why: [Lộc: fill in]

## 5. Confirmation
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- [ ] I reviewed all AI output listed here and can explain it.
- [ ] This report is complete and accurate.

Confirmed by: [name, date]
