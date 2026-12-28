# Weekly Report (PA5)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-89. Status checked against GitHub and Jira on **2026-12-24**. Meetings: [Sprint Planning](MEETINGS/SPRINT_PLANNING.md), [Sprint Review](MEETINGS/SPRINT_REVIEW.md). Tuấn reviewed the update before the final test numbers were added. Sections 2 to 5 are the 24 December snapshot; section 6 has the current numbers.

## 1. Sprint goal
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Build 4 with all ten functional groups, the PA5 test campaign, the live demo, the reflective report and the final package. Sprint 5 was planned for 3 to 11 December 2026. Work continued after that, and the last feature branches were merged into `pa5` on 24 December.

## 2. Status per member
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira marks all 23 issues Done. This table follows the repository instead: Done means the work is in `pa5`.

| Member | Jira | Task | Status | Evidence |
|---|---|---|---|---|
| Lộc | SCRUM-69 | Sprint setup, CI, compose full profile | Done | PR #89, #92 |
| Lộc | SCRUM-77 | FG-08 fact-check stage | Done | PR #94 |
| Lộc | SCRUM-80 | Test plan, 19 test cases, backend access tests | Done | PR #90, #96; 17 of 19 cases run |
| Lộc | SCRUM-99 | BUG-01 fix | Done | PR #114 |
| Lộc | SCRUM-85 | Test execution and bug report | In Review | PR #122 |
| Lộc | SCRUM-87 | Reflective report | In Progress | Three individual reflections missing |
| Lộc | SCRUM-89 | Weekly report and meetings | In Review | PR #122 |
| Lộc | SCRUM-91 | Freeze and package | To Do | After every checklist row is complete |
| Triết | SCRUM-78, 79 | Transcript, moderation, report, history and progress UI | Done | PR #102 to #109 |
| Triết | SCRUM-81 | Frontend test cases and E2E | Done | PR #112; 27 of 29 cases run |
| Triết | SCRUM-86 | Demo script | To Do | `DEMO_SCRIPT.md` is not in the repository |
| Tài | SCRUM-73, 74 | Schema, transcript storage, job dispatch, report and moderation APIs | Done | Merge `e5fbb0b`; code committed by Khoa |
| Tài | SCRUM-82 | Backend API cases | Done | 18 cases, committed by Khoa; reviewed by Lộc |
| Khoa | SCRUM-70 | Specs for FG-05 and FG-06 | Done | PR #119 |
| Khoa | SCRUM-72 | Transcription worker and speech metrics | Done | PR #120; trial with two people pending |
| Khoa | SCRUM-83 | Speech test cases | Done | PR #121; 14 of 16 cases run |
| Khoa | SCRUM-90 | Sync documents to the final code | In Progress | `khoa/IMPLEMENTATION_MAP.md`; final check pending |
| Tuấn | SCRUM-71 | Specs for FG-07 to FG-10 | Done | PR #115 |
| Tuấn | SCRUM-75, 76 | Analysis pipeline, coaches, judges, report | Done | PR #116 |
| Tuấn | SCRUM-84 | AI correctness cases | Done | PR #117; five cases wait for Lộc's review |
| Tuấn | SCRUM-88 | AI usage report | To Do | Member templates in PR #122; merged report missing |

## 3. Work completed with evidence
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

1. **All Build 4 feature code is in `pa5`:** speech to text, language and argument coaching, fact-checking, consensus, reports, history and moderation.
2. **CI is green** on `pa5` at `ea2e66d` ([run 51509825383](https://github.com/nguyendinhthienloc/DebateSpeak/actions/runs/51509825383)): 454 web, 466 Python and 16 backend tests pass.
3. **Test campaign:** 130 cases written, 124 run, 119 passed, 5 waiting for a human judgement, 6 not run. See [TEST_EXECUTION_REPORT.md](TEST_EXECUTION_REPORT.md).
4. **Bugs:** five recorded, four fixed and verified, one open (BUG-05). See [BUG_REPORT.md](BUG_REPORT.md).
5. **The full app ran locally** on 24 December with Docker Compose, from sign-in to the report page, with an offline language model.

## 4. Blockers and risks
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- **BUG-05 (Critical):** the API creates an admin account with a password that is in the public source code. It must be fixed before any public deployment.
- **PR #118** (backend contract and debate extension) conflicts with `pa5` in five files, and its backend tests fail. The room-expiry fix on `feature/SCRUM-60-room-expiry` has no pull request yet.
- **Live voice** has not been tried by two people on LiveKit Cloud with a real speech provider.
- **Live audience (FR-60)** has a design and a plan only. No code is in the repository.
- **Missing documents:** demo script, team AI usage report, three individual reflections (Triết, Tài, Tuấn), their AI usage files, and the PDFs.
- **Jira is ahead of the repository:** SCRUM-86, 87, 88, 90 and 91 are marked Done but are not finished.

## 5. Jira board
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

[Jira work items across all sprints, 24 December 2026](screenshots/jira-board.png). The view lists 73 items. All 23 PA5 items (SCRUM-69 through SCRUM-91) are marked Done. SCRUM-44 and SCRUM-45 remain To Do.

## 6. Update on 28 December 2026
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093), Nguyễn Bảo Minh Triết (24125047)*

Sections 2 to 5 describe the project on 24 December. Since then:

- **Test campaign:** all 130 cases run, 128 passed and 2 failed. Both failures are linked to BUG-07.
- **Bugs:** BUG-05 is fixed and verified on a new database. BUG-06 is verified. BUG-07 (a cited web page is no longer available) is open.
- **Merged into `pa5`:** the backend contract (PR #118), and the bug-scan and room-expiry fixes (PR #130, #132).
- **Documents:** the demo script and the AI usage report now exist. All five entries of the reflective report are filled in; Lộc wrote Tài's entry from the Git history, and Tài confirmed it.
- **Live voice:** Triết and Khoa held five debates with real microphones, and the demo was rehearsed. Khoa reviewed the AI usage files.
- **Still open:** BUG-07 and the speaking measurements in the report (N3).
