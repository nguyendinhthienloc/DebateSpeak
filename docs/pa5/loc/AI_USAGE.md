# AI Usage Report — PA5 — Nguyễn Đình Thiên Lộc

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Role: DevOps & QA / Fact-Checking Lead

<!-- Only the owner edits this file. Write in English. Replace every [bracket] and delete the example row.
     Record only what really happened. Never paste API keys, passwords or personal data.
     Tuấn merges the five files into docs/pa5/AI_USAGE_REPORT.md (SCRUM-88). -->

## 1. Usage log
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

### How I set up and coordinated AI

AI helped me plan the sprint and split my work into smaller tasks. I set the scope and priorities, and AI then drafted code, tests and documents within that scope. Merge decisions stayed with me and the team.

| Part | What I used | What it was for |
|---|---|---|
| Coding agents | Claude Code (main), Codex | Planning, splitting tasks, drafting code, tests and documents, and running checks |
| Jira | Atlassian MCP server | The agent read the sprint, updated task status, created SCRUM-99 for BUG-01 and corrected two missing assignees |
| Google Drive | Google Drive MCP server | Created the evidence sheet and uploaded the Git logs and charts |
| Browser | Claude in Chrome | Filled in and checked the contribution sheet |
| Code map | graphify skill | Answered structure questions, such as where fact-checking is called. I set it up in Sprint 4 and had a team guide written: `docs/reference/AI_SKILLS_GUIDE.md` |
| Planning | grilling skill | Made the agent ask me for scope decisions before it wrote code |
| Reports | spreadsheet and chart skills | Contribution statistics and charts |

How I coordinated the work:

- I split large work into separate Claude Code sessions, for example one for FG-08 and one for CI, each with its own branch and PR.
- When my plan and the team's plan in Jira differed, I chose to follow Jira.
- Team rules for agents are in `AGENTS.md` and `CLAUDE.md`: no secrets in Git, work through branches and PRs, and no task marked Done before its PR is merged.
- I arranged Codex access for Khoa, who used it for SCRUM-72, 73, 74, 82 and 90.

### Log

One row per task.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I decided, changed or rejected | How it was checked |
|---|---|---|---|---|---|
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5), Atlassian MCP | SCRUM-69: PR #89, #92 | Helped plan the sprint, drafted its documents, and drafted the CI split, the Playwright job and the Compose worker | Put the CI work in its own session, before feature work | CI ran twice on the last commit of PR #92. All jobs passed in one run; the Playwright job failed in the other, which ended after the merge |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5), Atlassian MCP | SCRUM-77: PR #93, #94 | Drafted the fact-check code, contract and tests from the scope I chose | Chose Tavily and Gemini, and checking after the debate. Closed PR #93, which did not match the task split in Jira, and replaced it with the Python stage in PR #94 | 26 new tests and the full Python suite passed |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-80: PR #90, #96 | Drafted the test plan, 19 cases and the access-control tests | Chose the use cases to cover, and asked for access-control tests in JUnit | Ran the tests; TC-SEC-03 failed and became BUG-01 |
| 2026-12-03 to 04 | Claude Code (Claude Opus 5.5) | SCRUM-85, 87, 89: PR #95, #91, #97 | Drafted the test, bug, reflective and weekly reports | Asked for missing meeting facts to be marked, not invented. Each member writes their own reflection | Tuấn approved the three PRs |
| 2026-12-08 | Claude Code (Claude Opus 5.5) | SCRUM-99, 91: PR #114, #113 | Fixed BUG-01; wrote the checklist and TODO files; helped with PR and branch clean-up | Chose which PRs to merge and which branches to keep | Access tests passed in CI |
| 2026-12-24 | Codex | SCRUM-89, 91: PR #122 | Added the Jira screenshot and the Git log of each member | Kept as a dated snapshot | Commit counts match the evidence sheet, apart from one commit under the AI tool's name |
| 2026-12-24 | Claude Code (Claude Opus 5.6), Atlassian and Google Drive MCP, Claude in Chrome | SCRUM-22: PR #123, contribution sheet | Added `.mailmap`; collected commits, PRs and Jira tasks into an evidence sheet; filled in the contribution sheet | Set the percentages and the basis for the hours myself. The hours are estimates | Totals compared between the two sheets, Jira and Git |
| 2026-12-24 | Claude Code (Claude Opus 5.6), graphify | SCRUM-85, 87, 88, 89: PR #122 | Checked `pa5`, ran the app locally, ran TC-SEC-03 and 07, deleted merged branches, updated the reports, and drafted the sprint review, my reflection and this file | Gave the meeting facts, chose which branches to delete, and asked for this file to show the tools and coordination more clearly | CI results and API answers are linked in the test report |

## 2. Key prompts
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

My prompts were in Vietnamese or English. They are translated, shortened or paraphrased here. The second column gives the context behind each one.

| Prompt | Why I asked | Result | Used as is, edited or rejected |
|---|---|---|---|
| Planning request (paraphrased): manage my PA5 task list, organise the work, and use /grill-me to question me when a decision is mine | My PA5 tasks depend on each other: CI first, then FG-08, tests and reports. I wanted questions before code | It asked about scope, providers, tests and ownership. My answers became a plan with smaller tasks, sessions and PRs, and the drafts listed in the log | Edited: I closed the first FG-08 version. The rest was merged through PRs |
| "Add instructions on how to use graphify and Spec Kit, because none of us seem to know how to call those skills." (Sprint 4) | The tools were installed but the team was not using them | `AI_SKILLS_GUIDE.md` | Edited: I made graphify optional |
| "What does the fact-checking role mean here? I am talking about understanding the codebase. The bugs will be fixed later." | I own FG-08 and must explain it in the Q&A | A walk through the fact-check stage, found with graphify and then read in the source | Used to prepare for the Q&A |
| "How can we prove every commit and Jira task? Statistics would be even better." | The contribution sheet needs evidence, not only numbers | An evidence sheet with links to commits, PRs and Jira | Edited: I had the numbers and format corrected several times |

## 3. Spec Kit
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Artifacts I worked on (`specs/...`): `specs/008-fg08-fact-check/` in PR #93 (closed, not in `pa5`). The final FG-08 spec, `specs/011-fg08-factcheck/`, is by Tuấn and follows my contract in `workers/analysis/fact_check/README.md`.
- What AI generated and what I corrected: the generated room spec listed `POST /rooms/{id}/ready`, but the code uses `PUT` and `DELETE`. The audio spec listed `GET /rooms/{id}/audio-status`, which does not exist. Both are in the refinement log of `test_cases/loc_factcheck_security.md`.

## 4. Mistakes and limits
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Where AI was wrong, and how it was found:
  - It built FG-08 as a Spring Boot service with its own page before checking Jira. Jira gave the page to Triết and claim detection to Tuấn. I closed PR #93. Since then the agent reads the sprint in Jira first.
  - It typed the task total into the contribution sheet as a fixed number. I noticed 77 in one tab and 80 in the other, and the number was replaced by a formula.
  - On 24 December it said the debate extension endpoint was in Khoa's branch. A second check showed it exists only in PR #118.
  - The reflective report said the first FG-08 plan was changed before any code was written. PR #93 shows the code existed, so the sentence was corrected.
- What I did without AI, and why: I set the contribution percentages, gave the facts of our meetings and arranged Codex access for Khoa. These depend on knowing the team, which an AI tool cannot check.

## 5. Confirmation
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Đình Thiên Lộc, 2026-12-24
