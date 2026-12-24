# Weekly Report (PA5)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-89. Status checked against GitHub and Jira on **2026-12-04**; it will be updated at the sprint review. Meetings: [Sprint Planning](MEETINGS/SPRINT_PLANNING.md). Sprint Review: to be held on [Lộc: fill in].

## 1. Sprint goal
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Build 4 with all ten functional groups, the PA5 test campaign, the live demo, the reflective report and the final package. Sprint 5 runs from 3 to 11 December 2026.

## 2. Status per member
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

A merged PR is Done; an open PR is In Review; otherwise the Jira status is used.

| Member | Jira | Task | Status | Evidence |
|---|---|---|---|---|
| Lộc | SCRUM-69 | Sprint setup docs | In Review | PR #89 |
| Lộc | SCRUM-69 | CI: Playwright job; worker in compose full profile | In Review | PR #92, all 6 CI jobs green |
| Lộc | SCRUM-77 | FG-08 fact-check stage | In Review | PR #94; 26 new tests, 192 Python tests pass |
| Lộc | SCRUM-80 | Test plan and 19 test cases | In Review | PR #90; backend tests PR #96 |
| Lộc | SCRUM-85 | Test execution and bug report | In Progress | Draft PR #95; first run 16 executed, 15 pass, 1 fail (BUG-01) |
| Lộc | SCRUM-87 | Reflective report | In Progress | Draft PR #91; sections 1–4 drafted |
| Lộc | SCRUM-89 | Weekly report and meetings | In Progress | This file |
| Lộc | SCRUM-91 | Freeze and package | To Do | After every checklist row is complete |
| Triết | SCRUM-78, 79, 81, 86 | Transcript, admin, report UI; frontend cases; demo script | [check Jira] | — |
| Tài | SCRUM-73, 74, 82 | Schema, APIs, backend cases | [check Jira] | — |
| Khoa | SCRUM-70, 72, 83, 90 | FG-05/06 specs, transcription worker, STT cases, doc sync | [check Jira] | — |
| Tuấn | SCRUM-71, 75, 76, 84, 88 | FG-07–10 specs, analysis DAG and coaches, AI cases, AI usage log | [check Jira] | — |

## 3. Work completed with evidence
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

1. **Sprint 5 issues created in Jira** (SCRUM-69 to 98, Khoa, 2026-12-01).
2. **`docs/pa5/` scaffold** (PR #89): README with Build 4 owners and test-case rules, checklist with one row per file, a TODO for each member.
3. **CI** (PR #92): adds a Playwright E2E job (238 tests pass in 2.6 minutes) and the Python worker to the compose `full` profile. Backend, Python, web and Docker jobs were already in place from PA4 (PR #84).
4. **FG-08 fact-check stage** (PR #94): `workers/analysis/fact_check/` with a Tavily search adapter, Gemini Evidence Evaluator and Skeptic, deterministic fakes, and a contract for Tuấn's DAG and Tài's `evidence_sources` table.
5. **Test plan and cases** (PR #90), **first backend API tests** (PR #96), and **BUG-01** found by them (Jira SCRUM-99).

## 4. Blockers and risks
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- As of 2026-12-04 no PR exists yet for SCRUM-70 to 76 or 78, 79. FG-06, 07, 09 and 10 cannot be demonstrated or tested until the analysis DAG (SCRUM-75) and schema (SCRUM-73) land.
- The Spring Boot backend had a single automated test before PR #96; most backend behaviour is still only checked by hand.
- The local Docker engine was not running on Lộc's machine, so the full stack (`docker compose --profile full up`) has not been started locally this sprint.

## 5. Jira board
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

[Jira work items across all sprints, 24 December 2026](screenshots/jira-board.png). The view lists 73 items. All 23 PA5 items (SCRUM-69 through SCRUM-91) are marked Done. SCRUM-44 and SCRUM-45 remain To Do.
