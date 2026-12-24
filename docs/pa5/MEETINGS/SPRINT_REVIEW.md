# Sprint Review and Retrospective (PA5, Sprint 5)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

**Methodology:** Scrum  
**Date and time:** Thursday 24 December 2026, 09:30 (same meeting as [Sprint Planning](SPRINT_PLANNING.md))  
**Team members present:** Nguyễn Đình Thiên Lộc (24125093), Nguyễn Bảo Minh Triết (24125047), Nguyễn Hồng Tấn Tài (24125078), Nguyễn Anh Khoa (24125058), Trần Lê Anh Tuấn (24125107)  
**Team members absent:** None

Lộc compiled sections 1 to 4 from the repository, CI and Jira after the meeting, with `pa5` at `ea2e66d`. They are not a word-for-word record of what was said.

## 1. Sprint results
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Part | Scope | Status on 24 December | Evidence |
|---|---|---|---|
| A | Test plan, cases, execution, bugs | Nearly done | 130 cases, 124 run, 119 passed, 5 waiting for human judgement; 5 bugs, 1 open |
| B | Working Build 4 and live demo | Code merged, demo not ready | CI green on `pa5`; `DEMO_SCRIPT.md` missing; live voice not tried by two people |
| C | Reflective report | Draft | Three individual reflections missing |
| D | Final package | Not started | PDFs, team AI usage report and freeze outstanding |

## 2. Increment review (Build 4)
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Functional group | In `pa5` | Not yet proven |
|---|---|---|
| FG-05 Transcription | Speech worker, live captions, transcript page | Two people on LiveKit Cloud with a real speech provider |
| FG-06, FG-07 Coaching | Language and argument coaches with exact quotes | Human judgement of the real provider outputs |
| FG-08 Fact-checking | Claim detection, search, evidence and skeptic checks | Tavily with Gemini (TC-08-01-11); verdicts in a real report (TC-08-01-12) |
| FG-09 Consensus | Three judges, median score, contested flag | Human judgement of the scores |
| FG-10 Reports | Report, retry, history, progress, deletion | A full report from a real debate in the app |
| FG-02, FG-03 | Moderation, topics, conceding, turn mute, point of information | Room expiry fix and debate extension are not merged |

## 3. Retrospective
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

**What went well**

- The pages, analysis pipeline and speech worker were built separately against written contracts, and `pa5` passed all CI jobs once they were joined.
- Writing test cases found real bugs (BUG-01 to BUG-03) before the demo.

**What went wrong**

- The sprint meeting took place 13 days after the planned end of the sprint.
- Most backend and speech work was merged on the last day, so little time was left to test the whole product.
- Several pull requests targeted other feature branches, so work marked as merged was not yet in `pa5`.
- Jira showed all tasks as Done while some documents did not exist.

**What to do differently**

- Hold the planning meeting in the first two days of a sprint.
- Merge small pull requests straight into the sprint branch.
- Mark a Jira issue Done only after its pull request is merged.

## 4. Open items
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: pending | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

| Item | Owner |
|---|---|
| Resolve conflicts and failing tests in PR #118; open a pull request for `feature/SCRUM-60-room-expiry` | Tài |
| Fix BUG-05 (admin account with a fixed password) | Tài |
| Write `DEMO_SCRIPT.md`; say where the live audience code is; run TC-03-01-17 and TC-10-01-07 | Triết |
| Run TC-05-01-11 and 12 with two people; finish the document sync (SCRUM-90) | Khoa |
| Merge the five AI usage files into `AI_USAGE_REPORT.md` | Tuấn |
| Judge the five real-provider cases; run TC-08-01-11 and 12; freeze, PDFs and package | Lộc |
| Write a 3 to 5 sentence reflection and fill in `AI_USAGE.md` | Every member |
