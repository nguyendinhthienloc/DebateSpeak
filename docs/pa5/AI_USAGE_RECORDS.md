# AI Usage Records — DebateSpeak (PA1 to PA5)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-88. This file is the full-text companion to the summary in [AI_USAGE_REPORT.md](AI_USAGE_REPORT.md). It puts the existing AI usage records of every sprint in one file. The text of each record is unchanged; only heading levels and relative links were adjusted, and template comments were removed. Each record keeps its own author and review line and describes the project on its own date.

## 1. PA1

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

No AI usage log was kept for PA1, so this file makes no claim about it.

## 2. PA2

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Source: `docs/pa2/AI_USAGE_LOG.md`, recovered from the Git history (commit `0d1fd27`). It was removed from the repository in the clean-up of Sprint 3.

| Date | Member | Tool | Task | What AI did | What was changed by human | Notes |
|---|---|---|---|---|---|---|
| 18-10-2026 | Nguyễn Bảo Minh Triết | ChatGPT |  UI layout | Suggested page layouts and CTA arrangements for the authentication flow | Selected the final layout, redesigned the page structure, wrote the actual frontend code |
| 24-10-2026 | Nguyễn Đình Thiên Lộc | ChatGPT | QA checklist and documentation structure | Suggested clearer wording for QA checklist items | Finalized the checklist | |
| 27-10-2026 | Team | Gemini | Discuss project planning and sprint scope | Helped compare possible sprint priorities, explain organizing tasks and workstreams | Decided the final sprint plan, assigned roles, and documented the final decisions in the project files | AI used as a discussion recorder and summarizing |

## 3. PA3

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Sources: `docs/pa3/AI_USAGE_LOG.md` and `docs/pa3/tuan/AI_USAGE.md`.

### Team log

*Performed: Nguyễn Anh Khoa (24125058); Review: Nguyễn Đình Thiên Lộc (24125093), pending; Edited: Nguyễn Anh Khoa (24125058)*

| Date | Member | Tool | Task | What AI did | What was changed by human | Notes |
|---|---|---|---|---|---|---|
| 2026-10-27 | Trần Lê Anh Tuấn | Codex | SCRUM-19: Build 1 API, state-machine, and token contract | The PR description states that Codex assisted with drafting the specification. | Tuấn reviewed and revised the proposed contract; the PR description says peer review was still pending at that point. | Disclosed in [PR #8](https://github.com/nguyendinhthienloc/DebateSpeak/pull/8). Record this as PA2 use unless Tuấn confirms it also applies to PA3. |
| 2026-10-29 | Trần Lê Anh Tuấn | Codex | SCRUM-20: Project Plan | The Project Plan idea was drafted with Codex assistance. | Tuấn reviewed and edited the draft | Disclosed in [PR #12](https://github.com/nguyendinhthienloc/DebateSpeak/pull/12). |
| 2026-11-09 | Nguyễn Đình Thiên Lộc | Claude Code | SCRUM-43: CI migrate and seed job | Wrote the gated `migrate-seed-ci` job in `ci.yml` | Lộc reviewed and opened [PR #17](https://github.com/nguyendinhthienloc/DebateSpeak/pull/17) | The job skips until SCRUM-41 lands, so it is not yet proven against a real database. |
| 2026-11-10 | Nguyễn Đình Thiên Lộc | Claude Code | Sprint review status check; corrections to `SPRINT_REVIEW.md` and `Changes.md` | Compared the repo with the PA3 requirements and drafted the corrections | Lộc decided the scope and reviews every change | Replaces claims that FG-03 was done with the real status. |
| 2026-11-14 | Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead | Codex | SCRUM-49: shared account UI, typography, tests and navigation review | Assisted with React/CSS changes, local Vietnamese fonts, specification updates, mocked-boundary tests and before/after captures | Tuấn inspected the preview, asked to waive Figma edits after checking with Triết, and authorized finishing the review handoff | [Evidence and review findings](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/tuan/scrum49/README.md); Lộc's review and merge pending. No real account or media operation. |

#### Team-wide AI use in PA3 (recorded 2026-11-14)
*Performed: Nguyễn Anh Khoa (24125058); Review: Nguyễn Đình Thiên Lộc (24125093), pending; Edited: Nguyễn Anh Khoa (24125058)*

The whole team uses AI for the same three kinds of work. Per-member rows list the tools each member reported. Each member should still add the actual tasks and prompts used before submission.

| Date | Member | Tool | Task | What AI did | What was changed by human | Notes |
|---|---|---|---|---|---|---|
| 2026-11-14 | Nguyễn Đình Thiên Lộc | Claude, Antigravity | Code review; Jira automation; document creation | Helped with code review, Jira automation and document drafting (member to detail) | Lộc set scope and reviewed changes | Tools as reported by the member; prompts to be listed |
| 2026-11-14 | Nguyễn Bảo Minh Triết | Codex | Code review; Jira automation; document creation | As reported by the member (to detail) | Member reviews own changes | Tool as reported; prompts to be listed |
| 2026-11-14 | Nguyễn Hồng Tấn Tài | Codex | Code review; Jira automation; document creation | As reported by the member (to detail) | Member reviews own changes | Tool as reported; prompts to be listed |
| 2026-11-14 | Nguyễn Anh Khoa | Copilot with Claude | Code review; Jira automation; document creation | As reported by the member (to detail) | Member reviews own changes | Tools as reported; prompts to be listed |

### Trần Lê Anh Tuấn (24125107)

Performed: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead. Reviewed: Tuấn and assigned human reviewers, pending. Edited: Trần Lê Anh Tuấn (24125107).

Recorded 2026-11-09; publication authorization updated 2026-11-10. This is a per-member contribution record for incorporation into the team's Part F report, not a replacement for real meeting minutes or the team's weekly report.

#### 1. User authorization and inputs
Performed: Tuấn (24125107). Reviewed: Tuấn, pending. Edited: Trần Lê Anh Tuấn (24125107).

The user supplied Jira screenshots for SCRUM-28, SCRUM-36, SCRUM-37 and SCRUM-47, requested a detailed explanation/plan, then authorized local completion of all four tickets with an initial prohibition on commits and pushes. On 2026-11-10, the user replaced that restriction with explicit authorization to create a PR, selecting Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead, as reviewer. Sources were the local `pa3` worktree at commit `fc6de2c`, original PA3-2026 PDF, requirements/architecture/G1 contracts, Vision and PA3 scope. Live Jira access was unavailable; no current Jira state beyond the screenshots was inferred.

#### 2. Assistance performed
Performed: Tuấn (24125107). Reviewed: assigned human reviewers, pending. Edited: Trần Lê Anh Tuấn (24125107).

Codex updated the architecture/proposal contracts before coding; implemented room lifecycle and exact-grounding/LLM domain components with unit tests; drafted the 54-UC model and matching specifications; created offline HTML/CSS/JavaScript prototypes and main/alternative screenshots; added reproducible capture/traceability helpers; and used the existing Pandoc/Mermaid/latexmk pipeline for submission PDFs. Local tooling was installed only in ignored project directories. AI assistance included parallel drafting and independent code/design review by Codex agents; no agent review is represented as a human teammate's approval.

#### 3. Verification and corrections
Performed: Tuấn (24125107). Reviewed: human verification pending. Edited: Trần Lê Anh Tuấn (24125107).

The full backend suite passed 135 tests, including 131 new ticket-specific tests; backend Ruff checks passed. Traceability checks covered 54 UCs, all 60 FRs and ten FGs. Headless browser checks covered 201 branch outcomes, consent/confirmation controls and mobile overflow without external requests. Mermaid diagrams were rendered and PDFs compiled using latexmk.

Independent review prompted corrections to the prototype: twelve grading values using the six required dimensions for both debaters, independent sharing grants, blocked unchecked consent, creator-selected stance, pre-LIVE leaving, moderation dismissal and camera refusal. Source and screenshots were regenerated after corrections. Local document validation and selected visual inspection are evidence of local preparation, not proof of deployment or complete product correctness.

#### 4. Human review and remaining ownership
Performed: Tuấn (24125107). Reviewed: assigned human reviewers, pending. Edited: Trần Lê Anh Tuấn (24125107).

The Jira screenshots name Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead, for SCRUM-28/36 and Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead, for SCRUM-37; Nguyễn Bảo Minh Triết (24125047), Frontend & WebRTC/Audio Lead, is its co-owner. SCRUM-47's reviewer is not identified in the supplied screenshot. The user subsequently selected Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead, to review the combined PR. No meeting, peer approval, Jira update, paid model call, real media test or end-to-end deployment was performed. Initial delivery made no commit/push/PR; subsequent feature-branch publication is explicitly authorized. No merge is authorized or claimed.
#### 5. SCRUM-49 — account UI refinement and navigation review (2026-11-14)
Performed: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead. Reviewed: Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead — pending. Edited: Trần Lê Anh Tuấn (24125107).

Tuấn asked for direct UI changes, a running preview and an explanation of changes, then reported that Triết does not require Figma edits and instructed that step to be skipped. Codex assisted with the existing account CSS/React components, Vietnamese font coverage, architecture/proposal updates, browser tests, navigation source review and before/after evidence. The existing auth request/response behavior and preview/media limits were preserved. Tuấn inspected the preview, requested the Figma exception and then authorized finishing the ticket, including its review handoff. This records those actual decisions, not a claim that Tuấn manually wrote every line or that another teammate approved it.

Browser auth checks intercept HTTP, and screenshot capture blocks API requests. No real account, password storage, media capture or backend deployment is part of this work. The navigation review covers the available baseline; UI-R02's still-visible preview selector is recorded as a follow-up for that package. Final verification and screenshots are in [the SCRUM-49 evidence record](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/tuan/scrum49/README.md). Peer review and merge remain pending.

## 4. PA4

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Source: `docs/pa4/AI_USAGE_LOG.md`.

*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Nguyễn Đình Thiên Lộc (24125093)*

Every member used Codex or Claude this sprint, both for their own tasks and for managing Jira. Each member checks their own rows before submission.

| Date | Member | Tool | Task | What AI did | What was changed by human | Notes |
|---|---|---|---|---|---|---|
| 2026-11-22 | Nguyễn Đình Thiên Lộc | Claude Code | SCRUM-59: Deployment Diagram | Read `docker-compose.yml` and drafted the Mermaid diagram and port table | Lộc corrected the backend note and the Jira keys | Diagram shows only the three real containers |
| 2026-11-22 | Nguyễn Đình Thiên Lộc | Claude Code | SCRUM-68: graphify and Spec Kit guide | Set up graphify on the repo and drafted `docs/reference/AI_SKILLS_GUIDE.md` | Lộc marked graphify as optional | |
| 2026-11-27 | Nguyễn Đình Thiên Lộc | Claude Code | SCRUM-54 review (PR #72) | Reviewed the use cases against PA3 and the frontend code | Lộc checked the findings (diagrams 11 → 3, Triết's credits dropped) and posted the review | |
| 2026-11-27 | Nguyễn Đình Thiên Lộc | Claude Code | SCRUM-55, 58, 64 drafts; SCRUM-67 weekly report | Drafted the C4 context, C4 frontend components and FG-03/FG-04 Spec Kit specs from the code; updated statuses from Jira and GitHub | Lộc supplied meeting facts; owners reviewed and confirmed their drafts | Drafts confirmed by owners (including Tài for SCRUM-55) |
| Sprint 4 | Nguyễn Bảo Minh Triết | Codex / Claude | SCRUM-61, 63: FG-03 and FG-04 frontend (PR #70, #71, #73) | Assisted with React code, Playwright tests and the mock API | Triết reviewed, tested in two browsers and opened the PRs | |
| Sprint 4 | Nguyễn Hồng Tấn Tài | Codex / Claude | SCRUM-55 (C4 System Context), SCRUM-62/65 (FG-03 Room API & FG-04 LiveKit token), Jira management | Assisted with Spring Boot room/token scaffolding and Jira updates | Tài implemented and confirmed the Spring Boot FG-03/FG-04 backend (merged in PR #78) and verified the C4 System Context (`ARCHITECTURE_C4_CONTEXT.md`) | Confirmed by Tài |
| 2026-11-24 | Nguyễn Anh Khoa | Codex / Claude | SCRUM-56, 57: C4 container and backend component diagrams | Assisted with drafting the diagrams | Khoa reviewed and pushed | |
| Sprint 4 | Nguyễn Anh Khoa | Codex / Claude | Scrum master for the week; Jira task management | Assisted with Jira updates | Khoa reviewed | |
| 2026-11-25 | Trần Lê Anh Tuấn | Codex | SCRUM-54: revised use-case model, specifications and `Changes.md` | Assisted with drafting and checking the revisions and building the PDFs | Tuấn reviewed the output | Disclosed in [PR #72](https://github.com/nguyendinhthienloc/DebateSpeak/pull/72) |
| 2026-11-28 | Nguyễn Đình Thiên Lộc | Antigravity | SCRUM-54, 56, 57, 59, 67, 68: PR reviews, CI/build fixes, Weekly Report, Sprint Review, Part A/C/D/F PDFs | Reviewed PR #78/#79/#82, fixed `ruff` CI regression on `pa4` (PR #83), restored `api/app/` & Jackson 3 JWT serialization (PR #78), aligned C4 Backend & Part A Mermaid diagrams + rebuilt all PDFs | Lộc verified every CI run, Maven compile, `ruff` check, pytest suite, and LaTeX build logs; approved and merged PR #72, #78, #79, #82, #83 | Team authorized Lộc to finalize & merge PA4 PRs |
| 2026-11-28 | Nguyễn Đình Thiên Lộc | Antigravity | CI/CD & Docker overhaul (PR #84), PA4 C4 Context / AI Log / Deployment doc sync | Replaced FastAPI CI with Java 17 Spring Boot + PostgreSQL 16 workflow, added multi-stage Dockerfiles (`api/authify/Dockerfile`, `web/Dockerfile`) & Compose `--profile full`, fixed circular `LIVEKIT_URL` placeholder, synced PA4 docs & rebuilt PDFs | Lộc ran 5/5 GitHub Actions checks to green, merged PR #84, and verified LaTeX PDF logs after Tài's confirmation | Multi-agent orchestration (`ci-cd-engineer`, `docker-runtime-engineer`) |
| Sprint 4 | All members | Codex / Claude | Jira management | Created and updated Sprint 4 issues and statuses | Each member reviewed their own issues | |

## 5. PA5

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058), pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Sources: the five member reports, `docs/pa5/<member>/AI_USAGE.md`, as already submitted in the Group02 package.

### Nguyễn Đình Thiên Lộc (24125093)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Role: DevOps & QA / Fact-Checking Lead

#### 1. Usage log
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

##### How I set up and coordinated AI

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

##### Log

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

#### 2. Key prompts
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

My prompts were in Vietnamese or English. They are translated, shortened or paraphrased here. The second column gives the context behind each one.

| Prompt | Why I asked | Result | Used as is, edited or rejected |
|---|---|---|---|
| Planning request (paraphrased): manage my PA5 task list, organise the work, and use /grill-me to question me when a decision is mine | My PA5 tasks depend on each other: CI first, then FG-08, tests and reports. I wanted questions before code | It asked about scope, providers, tests and ownership. My answers became a plan with smaller tasks, sessions and PRs, and the drafts listed in the log | Edited: I closed the first FG-08 version. The rest was merged through PRs |
| "Add instructions on how to use graphify and Spec Kit, because none of us seem to know how to call those skills." (Sprint 4) | The tools were installed but the team was not using them | `AI_SKILLS_GUIDE.md` | Edited: I made graphify optional |
| "What does the fact-checking role mean here? I am talking about understanding the codebase. The bugs will be fixed later." | I own FG-08 and must explain it in the Q&A | A walk through the fact-check stage, found with graphify and then read in the source | Used to prepare for the Q&A |
| "How can we prove every commit and Jira task? Statistics would be even better." | The contribution sheet needs evidence, not only numbers | An evidence sheet with links to commits, PRs and Jira | Edited: I had the numbers and format corrected several times |

#### 3. Spec Kit
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Artifacts I worked on (`specs/...`): `specs/008-fg08-fact-check/` in PR #93 (closed, not in `pa5`). The final FG-08 spec, `specs/011-fg08-factcheck/`, is by Tuấn and follows my contract in `workers/analysis/fact_check/README.md`.
- What AI generated and what I corrected: the generated room spec listed `POST /rooms/{id}/ready`, but the code uses `PUT` and `DELETE`. The audio spec listed `GET /rooms/{id}/audio-status`, which does not exist. Both are in the refinement log of `test_cases/loc_factcheck_security.md`.

#### 4. Mistakes and limits
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- Where AI was wrong, and how it was found:
  - It built FG-08 as a Spring Boot service with its own page before checking Jira. Jira gave the page to Triết and claim detection to Tuấn. I closed PR #93. Since then the agent reads the sprint in Jira first.
  - It typed the task total into the contribution sheet as a fixed number. I noticed 77 in one tab and 80 in the other, and the number was replaced by a formula.
  - On 24 December it said the debate extension endpoint was in Khoa's branch. A second check showed it exists only in PR #118.
  - The reflective report said the first FG-08 plan was changed before any code was written. PR #93 shows the code existed, so the sentence was corrected.
- What I did without AI, and why: I set the contribution percentages, gave the facts of our meetings and arranged Codex access for Khoa. These depend on knowing the team, which an AI tool cannot check.

#### 5. Confirmation
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Đình Thiên Lộc, 2026-12-24

### Nguyễn Bảo Minh Triết (24125047)

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Role: Frontend & WebRTC/Audio Lead

#### 1. Usage log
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

#### 2. Key prompts
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Two or three prompts that mattered most.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Build it separately, just a simple visualisation for me", then "the merge of B and C: hide the options like C, but use the side bar like B" | Layout options for the profile page, then the page in PR #109 | Edited: I combined two options |
| "Have a setting that allows the user to choose the colours, default blue, and a light theme switch. Draft the plan first, and wait until I tell you." | A plan, then the Appearance page | Built after I approved the plan |
| "Spawn some subagents, individually check for potential bugs or fatal errors on the web for 20 minutes, then fix them." | One fatal fault and about 30 smaller ones | Web faults fixed except four minor ones; server faults passed to Tài |

#### 3. Spec Kit
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- Artifacts I worked on (`specs/...`): none changed in PA5. I used `specs/006-fg03-rooms/` as the source for my test cases. My designs for this sprint are in `docs/superpowers/specs/`, not in Spec Kit.
- What AI generated and what was corrected: the generated room spec used `stance: AFFIRMATIVE`, a `WAITING` state and the invite code `DEB-8A3F`. The app uses `side: FOR`, `LOBBY` and an 8-character code. The corrections, also drafted with Claude Code, are in the refinement log of `docs/pa5/test_cases/triet_frontend_flows.md`.

#### 4. Mistakes and limits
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

#### 5. Confirmation
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Bảo Minh Triết, 2026-12-24

### Nguyễn Hồng Tấn Tài (24125078)

*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

Role: Backend & Real-Time Media Lead

#### 1. Usage log
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-10 | ChatGPT Codex | SCRUM-73: my draft. The version in `pa5` was committed by Khoa ([652b76a](https://github.com/nguyendinhthienloc/DebateSpeak/commit/652b76a)) | Drafted PostgreSQL/Spring Boot entity schema for transcript persistence/sync and boilerplate for Redis job dispatch | Adjusted foreign-key constraints and timestamp indexing to match the existing DebateSpeak schema; changed Redis queue payload keys to align with the FG-05 worker contract | Ran local Spring Boot migrations, tested transcript sync endpoint via Postman/curl, and verified queued jobs appeared in Redis |
| 2026-12-15 | ChatGPT Codex | SCRUM-74: my draft. The version in `pa5` was committed by Khoa ([0265332](https://github.com/nguyendinhthienloc/DebateSpeak/commit/0265332)) | Suggested REST controller skeletons, DTOs, and error-handling flow for FG-09/FG-10 reports, history, retry, deletion, and moderation APIs | Added stricter ownership/role authorization checks, rejected a soft-delete shortcut in favor of explicit privacy-compliant deletion behavior, and refined HTTP status codes for invalid state transitions | Tested all endpoints locally with valid, unauthorized, and invalid-state payloads and verified DB updates |
| 2026-12-20 | ChatGPT Codex | SCRUM-82: my draft. The version in `pa5` was committed by Khoa ([bafba24](https://github.com/nguyendinhthienloc/DebateSpeak/commit/bafba24)) | Brainstormed edge cases and drafted test-case outlines for backend API, auth, and privacy testing (>= 10 cases) | Removed redundant happy-path cases, added negative cases for cross-user report access and deleted-data leakage, and adapted steps to actual API routes | Executed all test cases against the running backend and logged pass/fail results |
| 2026-12-19 | GitHub Copilot | SCRUM-60: [c9f24fb](https://github.com/nguyendinhthienloc/DebateSpeak/commit/c9f24fb), no PR yet | Co-author of the commit that returns 404 for an expired room and saves the expired state | Not recorded | Two regression tests are in the same commit |

SCRUM-73, 74 and 82 were shared work. The rows above cover my drafts and checks. Khoa integrated and committed the final code and tests on 22 and 23 December, and his own AI usage report covers that part.

My commits in PA5:

- [c9f24fb](https://github.com/nguyendinhthienloc/DebateSpeak/commit/c9f24fb) (19 December): expired rooms, SCRUM-60.
- [fa5455d](https://github.com/nguyendinhthienloc/DebateSpeak/commit/fa5455d) (24 December): room endpoints and debate controls, PR #118.
- [88bf1d6](https://github.com/nguyendinhthienloc/DebateSpeak/commit/88bf1d6) and [b5c184f](https://github.com/nguyendinhthienloc/DebateSpeak/commit/b5c184f) (24 December): report, audience and sign-in fixes, tests and API documents, PR #124.

#### 2. Key prompts
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Design Spring Boot entities and a Redis job dispatch payload for FG-05 transcript persistence and async processing based on our existing room/session schema." | Generated JPA entities, repository interfaces, and a basic Redis producer service | Edited — renamed fields/keys to match the team's worker contract and tightened DB constraints |
| "Outline REST endpoints, DTOs, and edge cases for FG-09/FG-10 reports, history, retry, deletion, and moderation with strict user authorization." | Provided endpoint table, DTO structures, and sample service methods | Edited — enforced stricter ownership checks and aligned status codes and deletion flow with project privacy rules |
| "Suggest at least 10 backend test cases covering auth, room/report API authorization, retry limits, and privacy/deletion behavior." | Returned a structured list of functional and negative test cases | Edited — removed duplicates and customized payloads/assertions to actual DebateSpeak routes |

#### 3. Spec Kit
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Artifacts I worked on (`specs/...`): none changed in my PA5 commits. I updated `web/API_CONTRACT.md`, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md` and `docs/requirements/PROJECT_PROPOSAL.md`.
- What AI generated and what I corrected: AI helped draft initial API contract descriptions and payload examples. I corrected field names, Redis job payload conventions, authorization rules, and error codes to match the shared backend contract and Sprint 5 implementation.

#### 4. Mistakes and limits
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Where AI was wrong, and how I found out: AI initially proposed generic Redis payload fields and omitted strict ownership checks on report retry/deletion endpoints. I caught both issues when cross-checking against the team's worker contract and running unauthorized-access tests locally.
- What I did without AI, and why: Final database migration verification, real-time/Redis integration debugging, end-to-end API testing, and final authorization decisions were done manually because AI did not have live access to our local Docker/Redis state or final team review decisions.

#### 5. Confirmation
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Hồng Tấn Tài, 2026-12-24

### Nguyễn Anh Khoa (24125058)

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Role: AI Audio & Speech Pipeline Lead

#### 1. Usage log
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

One row per task. If you used no AI for a task, write "None" under Tool.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-07 | Antigravity (Gemini) | SCRUM-70, PR #119 | Suggested outline ideas and phrasing for `specs/008-fg05-transcription/` and `specs/009-fg06-language/` | Rewrote acceptance criteria to match our actual Spring Boot port (`8000`), LiveKit hidden-participant rules, and strict grounding contracts | Ran `.specify/scripts/powershell/check-prerequisites.ps1` and reviewed every spec section manually |
| 2026-12-07 – 2026-12-22 | Antigravity (Gemini), Codex | SCRUM-72, PR #120 | Suggested structural patterns for VAD chunking, filler-word context rules, and `STTAdapter` provider wrappers | Implemented and refactored the full worker runtime, removed any silent `LocalMockSTTAdapter` fallback in live rooms, fixed filler regex double-counting, and owned all backend ingestion wiring | Executed `pytest` (`test_audio_pipeline.py`, `test_transcription_worker.py`, `test_speech_metrics.py`) and verified streaming over loopback sockets |
| 2026-12-08 – 2026-12-22 | Antigravity (Gemini) | SCRUM-83 | Suggested test-case table structure and edge-case ideas for `docs/pa5/test_cases/khoa_stt_pipeline.md` | Authored the refinement log against `UC-05-01`/`UC-06-02`, mapped every case to real test functions, and removed unverified claims | Executed the full unit suite and recorded real pass/fail and blocker evidence |
| 2026-12-22 | Codex | SCRUM-90 | Suggested diff checklists across PA4 C4 diagrams and `README.md` | Manually audited `RoomController`, `workers/transcription/`, and `web/API_CONTRACT.md` to mark only verified runtime paths and distinguish streaming vs buffered providers | Cross-checked diagrams against merged code and verified Markdown formatting |
| 2026-12-22 – 2026-12-23 | Codex | SCRUM-73, SCRUM-74, SCRUM-82, E2E | Suggested troubleshooting ideas for HTTP/1.1 analysis dispatch and authenticated polling | Diagnosed, implemented, and tested all Spring Boot + worker + Playwright integration fixes myself | Ran Maven tests, Python tests, and local end-to-end pipeline verification |

#### 2. Key prompts
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Two or three prompts that mattered most.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Summarize PA5 requirements and list remaining tasks for FG-05/06 based on the repo specs and API contract." | Produced an initial task checklist and pointed out contract gaps (`hidden: true`, `null` metrics). | Edited: verified every requirement against `PA5-2026.pdf`, `web/API_CONTRACT.md`, and Jira before acting. |
| "Suggest edge cases for deterministic speech metrics (WPM, MATTR, contextual fillers) and live STT failure handling." | Suggested boundary ideas for `< 50`-word MATTR, `> 2000 ms` silence exclusion, and no-mock failover. | Edited: fixed overlapping filler regexes myself and wrote all final formulas and unit tests. |
| "Identify discrepancies between PA4 C4/spec documents and the current Spring Boot + Python codebase." | Highlighted outdated `[Planned]` tags and mismatched `ready` / `audio-status` routes. | Edited: manually checked every endpoint in `RoomController` before updating documentation. |

#### 3. Spec Kit
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- Artifacts I worked on (`specs/...`): `specs/008-fg05-transcription/{spec.md,plan.md,tasks.md,quickstart.md}`, `specs/009-fg06-language/{spec.md,plan.md,tasks.md,quickstart.md}`, and `specs/README.md`.
- What AI generated and what I corrected: AI suggested initial story phrasing and baseline test outlines, while I aligned all ports, `TranscriptSegment` constraints (`TEXT` length and `(session_id, speaker_id, seq)` idempotency), `hidden: true` LiveKit token claims, and `null`-on-insufficient-data rules with our real Spring Boot and React implementation.

#### 4. Mistakes and limits
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- Where AI was wrong, and how I found out: An initial AI-suggested regex for counting contextual fillers (`"like"` and `"so"`) double-counted `", like,"` in `"a plan, like, so that"`, which I caught immediately when running `test_filler_context_rules_do_not_penalize_lexical_like_or_so` and fixed myself; AI also initially overlooked environment differences such as Spring Boot port `8000` and HTTP/1.1 analysis dispatch behavior during live integration.
- What I did without AI, and why: I made all architectural decisions, managed Git branching/PR merges across the team, ran local end-to-end audio and LiveKit debugging, and verified every Spring Boot/Python/Playwright check directly because AI cannot observe live WebRTC media, local secrets, or real runtime behavior.

#### 5. Confirmation
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Anh Khoa, 2026-12-24

### Trần Lê Anh Tuấn (24125107)

*Performed by: Trần Lê Anh Tuấn (24125107)*

Role: AI Orchestrator & Analysis Lead. Prepared with Codex assistance; Tuấn reviewed and accepted the document wording on 2026-12-24. This personal entry follows Lộc's template in [PR #122](https://github.com/nguyendinhthienloc/DebateSpeak/pull/122). The coding-assistant model version is not established by the cited records and is therefore reported as not recorded.

Scope: Tuấn's AI assistance used for PA5 work only. Lộc handles the group AI usage report. Earlier assignments keep their own AI usage records; the project-wide reflection is in TODO.md.

#### 1. Usage log

*Performed by: Trần Lê Anh Tuấn (24125107)*

One row describes a task or a dated verification session. Verification below was AI-assisted and executed through tools; it is not a claim that I manually wrote or independently inspected every generated line. Historical results retain their original runtime and scope.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-06 to 10 | Codex; assistant model not recorded | SCRUM-71; PR #115 | Helped inspect task boundaries and draft four Spec Kit sets for argument analysis, fact-check handoff, consensus and learning reports, with architecture/proposal updates and PDFs | Revisions kept exact transcript/speaker grounding, bounded claims and explicit unavailable states; planned work was not marked implemented | Artifact inventory, relative links, diff checks and latexmk PDFs are recorded in the PR and verification record |
| 2026-12-06 to 10 | Codex; assistant model not recorded | SCRUM-75/76; PR #116 | Helped implement coaches, claims, consensus, learning synthesis, ARQ/Redis checkpoints, a private analysis API and caller-specific projection | AI-assisted audit revisions addressed opponent context, lease-fenced writes, cancellation, retry, source provenance and safe provider failure; Lộc's fact-check source remained attributed to its owner | December 10 receipts recorded 379 passed/1 skip on Windows and 380 passed/0 skipped on Linux with Redis/HTTP/ARQ processes; these were not real-model quality tests |
| 2026-12-08 to 14 | Codex; assistant model not recorded | SCRUM-84; PR #117 | Helped refine test cases, create semantic fixtures, collect actual provider responses and correct defects exposed by the campaign | Separated language/argument schemas and rejected-note/point counts; validated null-score citations; reclassified older repository-derived cases as New and supplied 15 actual source-traced refinements | Published JUnit receipts recorded 437 passed/7 skipped on each Windows runtime and 443 passed/1 skipped on Linux; the case matrix has 48 named cases, not 443 use-case cases |
| 2026-12-14 | Codex-assisted evaluation tooling; application model recorded as `deepseek-flash` through the compatible adapter; Tavily search | SCRUM-84 real-provider campaign; PR #117 | Collected language A2/C1, argument, claims/evidence, baseline/adversarial judge panels and learning outputs using synthetic transcript inputs | Kept human semantic decisions Pending; preserved null/unavailable fields and the general-practice display limitation instead of inventing errors or note IDs | Saved outputs show all eight requested stage runs completed, zero rejected coaching/claim candidates and exact retained grounding; these structural results do not prove universal correctness |
| 2026-12-14 | Codex-assisted review; assistant model not recorded | Assigned reviews: SCRUM-85/87/89; PRs #95, #91, #97 | Helped inspect the test/bug, reflective and weekly reports and prepare review findings | Draft completeness was distinguished from final acceptance, individual declarations and real-stack evidence | GitHub records approvals by `tuantran2406` on the three PRs; shared reports still have their own final-completion requirements |
| 2026-12-22 to 23 | Codex; assistant model not recorded | Peer PR reviews #110, #111, #112, #118, #119, #120, #121 | Read diffs/contracts and used tests and reproductions to investigate transcript streaming, consent, failover, timestamps, persistence and UI behavior | An initially narrow requested-reviewer query was expanded to include assignees; inherited E2E failures were separated from PR-specific regressions | December 23 local checks recorded 22 Python tests, 48 targeted Playwright tests and one mock walk passing on the reviewed revisions; those tests did not certify real media/database integration |
| 2026-12-23 | Codex tool execution under my explicit request; assistant model not recorded | GitHub reviews/merges #110, #111, #112, #119, #120 | Submitted five reviews; approved and merged #111/#112 after checking SHA, checks and mergeability; requested changes on the other three | My recorded request authorized review and merge; findings were retained despite no textual conflict, and existing feature targets were preserved | GitHub review and merge receipts identify the actual targets; merging feature branches was not described as release to pa5 |
| 2026-12-24 | Codex; assistant model not recorded | Task audit, personal reflection and PA5 AI usage | Refreshed GitHub status, compared stale TODOs with merged evidence and drafted my personal entry and reflection using Lộc's forms | I selected the difficulties that matched my experience, limited AI usage to PA5, reviewed the wording and assigned group consolidation to Lộc | Cross-checked PRs #115–#117 and PR #122's templates; rebuilt the personal PDFs with latexmk; this documentation session ran no new provider calls or product acceptance tests |

##### Evidence index

- Merged deliverables: [PR #115](https://github.com/nguyendinhthienloc/DebateSpeak/pull/115), [PR #116](https://github.com/nguyendinhthienloc/DebateSpeak/pull/116), [PR #117](https://github.com/nguyendinhthienloc/DebateSpeak/pull/117).
- Dated verification: [PR_VERIFICATION_2026-12-10.md](tuan/PR_VERIFICATION_2026-12-10.md), [LOCAL_COMPLETION_2026-12-14.md](tuan/LOCAL_COMPLETION_2026-12-14.md), [case matrix](test_cases/tuan_ai_analysis.md).
- Actual December 14 results: [Windows Python 3.12](tuan/completion_2026-12-14/REGRESSION_WINDOWS.xml), [Windows Python 3.11](tuan/completion_2026-12-14/REGRESSION_PY311.xml), [Linux](tuan/completion_2026-12-14/REGRESSION_LINUX.xml), [provider results](tuan/completion_2026-12-14/REAL_PROVIDER_RESULTS.json), [frontend receipt](tuan/completion_2026-12-14/frontend-contract/CHECK_RECEIPT.json).
- Review approvals on December 14: [#95](https://github.com/nguyendinhthienloc/DebateSpeak/pull/95#pullrequestreview-6335735077), [#91](https://github.com/nguyendinhthienloc/DebateSpeak/pull/91#pullrequestreview-6335737485), [#97](https://github.com/nguyendinhthienloc/DebateSpeak/pull/97#pullrequestreview-6335740579).
- December 23 submitted reviews: [#110](https://github.com/nguyendinhthienloc/DebateSpeak/pull/110#pullrequestreview-6478143177), [#119](https://github.com/nguyendinhthienloc/DebateSpeak/pull/119#pullrequestreview-6478143991), [#120](https://github.com/nguyendinhthienloc/DebateSpeak/pull/120#pullrequestreview-6478144895), [#111](https://github.com/nguyendinhthienloc/DebateSpeak/pull/111#pullrequestreview-6478145762), [#112](https://github.com/nguyendinhthienloc/DebateSpeak/pull/112#pullrequestreview-6478146646).

#### 2. Key prompts

*Performed by: Trần Lê Anh Tuấn (24125107)*

These are shortened English translations or explicit paraphrases of recorded requests, not a reconstructed verbatim prompt archive. The initial implementation request is described in the dated preparation record; the later requests are present in the current session.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| Paraphrase: fetch the current project, explain my task dependencies, implement the assigned work and test multiple cases | Specs, worker/service implementation and correctness evidence, later published through #115–#117 | Iteratively edited through audits and regressions; incomplete integration and human acceptance remained explicit |
| Translation: review all PRs requesting my review; then review the five assigned/requested PRs and merge if there is no conflict | Diff review, runtime reproductions, five posted reviews and two merges | Merge decisions also considered the identified defects and checks; no-conflict status did not erase findings |
| Translation: complete my PA5 AI usage and the reflection using Lộc's form; Lộc handles the group report | Personal AI usage and a five-sentence reflection in TODO.md | I selected the difficulty themes, reviewed the wording and removed the group report from this change |

#### 3. Spec Kit

*Performed by: Trần Lê Anh Tuấn (24125107)*

- Artifacts I worked on: [010-fg07-arguments](../../specs/010-fg07-arguments/), [011-fg08-factcheck](../../specs/011-fg08-factcheck/), [012-fg09-consensus](../../specs/012-fg09-consensus/) and [013-fg10-reports](../../specs/013-fg10-reports/), delivered through SCRUM-71 and PR #115.
- Codex assisted with the feature specifications, plans, task breakdowns, contract reconciliation and document builds. Implementation was delivered separately through #116 and corrected further in #117.
- The December 14 refinement campaign traced fifteen cases to a pinned SCRUM-70 baseline and recorded before/gap/after/assertion mappings. Fourteen older repository-derived cases were corrected to New instead of claiming unverified Spec Kit provenance.
- Neither a generated acceptance criterion nor a passed schema/grounding check was treated as a human decision that a diagnosis or final product was correct.

#### 4. Mistakes and limits

*Performed by: Trần Lê Anh Tuấn (24125107)*

- **Overstated refinement provenance:** earlier material labeled fourteen repository-derived cases Refined without establishing the required generated baseline. The final case matrix preserves the correction and supplies fifteen genuinely source-traced refinements.
- **Coach schema and attribution defects:** the shared schema admitted cross-category output, rejected-point totals could be confused with rejected notes, and a null-score dimension citation needed stronger ownership checking. The provider campaign and subsequent regressions drove the corrections in #117.
- **Accepted shape did not mean a complete UI result:** saved reports included five/four recommendations, but the pinned projection/UI contract displayed only two for learner A and no practice section for learner B. General recommendations were not assigned fabricated error-note IDs to make the UI appear complete.
- **Stale status summaries:** earlier TODOs and prepublication records still described already-merged work as unpublished. December 24 status was checked against GitHub; dated historical evidence was kept rather than rewritten as a later event.
- **Independent judgement is still required:** exact quotes establish attribution, not the correctness of the criticism; same-provider judge perspectives are not independent external authorities. The saved eight-item semantic review remains Pending until an actual reviewer decides.
- **What I did without AI:** the available records do not establish an implementation task completed entirely without AI. I supplied task scope and publication/review requests in the recorded conversation, while drafting, code review and tool-driven verification used AI assistance. This report makes no unsupported claim of unaided coding or independent manual testing.
- AI-assistant use is distinct from the product's LLM/search calls. The latter were part of software evaluation on synthetic data, not evidence that a coding assistant independently validated itself.

#### 5. Confirmation

*Performed by: Trần Lê Anh Tuấn (24125107)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Trần Lê Anh Tuấn (24125107), 2026-12-24, through his explicit confirmation of both statements in the working conversation. This personal declaration does not replace the separate semantic acceptance decisions or change Jira status.
