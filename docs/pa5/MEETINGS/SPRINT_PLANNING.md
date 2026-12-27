# Sprint Planning (PA5, Sprint 5)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

**Methodology:** Scrum  
**Sprint dates:** 3 December 2026 to 11 December 2026 (Jira "Sprint 5")  
**Meeting date and time:** Thursday 24 December 2026, 09:30  
**Team members present:** Nguyễn Đình Thiên Lộc (24125093), Nguyễn Bảo Minh Triết (24125047), Nguyễn Hồng Tấn Tài (24125078), Nguyễn Anh Khoa (24125058), Trần Lê Anh Tuấn (24125107)  
**Team members absent:** None

The Sprint 5 issues (SCRUM-69 to SCRUM-98) were created in Jira by Nguyễn Anh Khoa on 1 December 2026. The team worked from those issues and the member TODO files; the meeting took place on 24 December, after the planned sprint dates.

## 1. Sprint goal
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Build 4: finish FG-05 to FG-10 so the product covers all ten functional groups, test it (at least 50 cases across 5 use cases), present a 15-minute live demo, write the reflective report, and submit the final `PA5-Group02.zip`.

## 2. Scope by assignment part
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Part | Topic | Points | Main deliverables |
|---|---|---|---|
| A | Test plan, test cases, execution, bug report | 30 | `TEST_PLAN.md`, `test_cases/*.md`, `TEST_EXECUTION_REPORT.md`, `BUG_REPORT.md` |
| B | Final live demo | 110 | Working Build 4, `DEMO_SCRIPT.md` |
| C | Reflective report | 20 | `REFLECTIVE_REPORT.md` |
| D | Final submission | — | Updated PA1–PA5 docs, AI usage log, PDFs, git log, zip |

## 3. Planned tasks
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Jira | Task | Owner | Reviewer |
|---|---|---|---|
| SCRUM-69 | Sprint setup, CI (Spring Boot, Python, Playwright), compose full profile | Lộc | Tài |
| SCRUM-70 | Spec Kit for FG-05 and FG-06 | Khoa | Tuấn |
| SCRUM-71 | Spec Kit for FG-07 to FG-10 | Tuấn | Khoa |
| SCRUM-72 | FG-05 transcription worker and speech metrics | Khoa | Tài |
| SCRUM-73 | Backend schema, transcript sync, Redis job dispatch | Tài | Khoa |
| SCRUM-74 | Backend report, history, retry, deletion, moderation APIs | Tài | Tuấn |
| SCRUM-75 | Analysis DAG, FG-06 Language Coach, FG-07 Argument Coach | Tuấn | Khoa |
| SCRUM-76 | FG-08 Claim Detector, FG-09 Judge and Consensus, FG-10 Learning Coach | Tuấn | Lộc |
| SCRUM-77 | FG-08 SearchAdapter, Evidence Evaluator, Skeptic pass | Lộc | Tuấn |
| SCRUM-78 | Frontend live transcript, export and flag, admin and moderation UI | Triết | Lộc |
| SCRUM-79 | Frontend report, evidence, history and progress UI | Triết | Tài |
| SCRUM-80 | Test plan; fact-check and security cases | Lộc | Tài |
| SCRUM-81 | Frontend test cases and E2E | Triết | Lộc |
| SCRUM-82 | Backend API test cases | Tài | Lộc |
| SCRUM-83 | STT pipeline test cases | Khoa | Lộc |
| SCRUM-84 | AI correctness test cases | Tuấn | Lộc |
| SCRUM-85 | Test execution report and bug report | Lộc | Tuấn |
| SCRUM-86 | Demo script, rehearsal and fallback | Triết | All |
| SCRUM-87 | Reflective report | Lộc | Tuấn |
| SCRUM-88 | AI usage log | Tuấn | Lộc |
| SCRUM-89 | Weekly report, meetings, Jira screenshot | Lộc | Tuấn |
| SCRUM-90 | Sync PA1–PA5 docs to the final code | Khoa | Tài |
| SCRUM-91 | Freeze, PDFs, git log, zip | Lộc | All |

## 4. Decisions and risks
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Decisions recorded in Jira and the repository:

- FG-08 is split: Tuấn detects claims (SCRUM-76) and Lộc checks them (SCRUM-77). The AI pipeline runs as a Python ARQ worker (`workers/analysis/`) after the debate ends.
- Each member writes and runs the test cases for their own feature, grouped by use case, so the team reaches 5 use cases × 10 cases. Lộc consolidates.

Other decisions taken in the meeting: none recorded.

| Risk | Impact | Response |
|---|---|---|
| FG-06, 07, 09 and 10 depend on the analysis DAG (SCRUM-75) and the schema (SCRUM-73), which start at the same time | Demo cannot show all ten FGs | FG-08 built as a separate module with a fixed contract; fakes let stages be tested before the DAG exists |
| Nine-day sprint holds the hardest work, testing and submission | Late merges, untested features | Test cases written before features finish; daily status in member TODOs |
| Real AI providers fail or hit free-tier limits during the demo | Demo stalls | Deterministic fakes and a pre-recorded fallback (SCRUM-86) |
