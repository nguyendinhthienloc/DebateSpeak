# PA5 — Sprint 5

> **Sprint closed.** PA5 was submitted in December 2026. The working rules below are kept as a record.

Sprint 5 runs **2026-12-03 to 2026-12-11** (Jira "Sprint 5"). Each member's tasks: `loc/`, `triet/`, `tai/`, `khoa/`, `tuan/` → `TODO.md`. Assignment: [PA5-2026.pdf](../assignments/PA5-2026.pdf).

## How to work (everyone)
1. Branch task branches from `pa5`: `feature/SCRUM-<nn>-<short-name>`.
2. Open the PR **into `pa5`**, never into `dev` or `main`. One teammate reviews; a merged PR counts as reviewed.
3. Never commit directly to `pa5`.
4. Spec before code: write or update the Spec Kit artifacts in `specs/` before the feature code.
5. Every document section starts with one line: *Performed by: … | Reviewed by: … | Edited by: …*
6. Record your own status only in your own `TODO.md`. Lộc alone edits [CHECKLIST.md](CHECKLIST.md).
7. After the freeze, Lộc opens pull requests from `pa5` into `dev` and `main`.

## What PA5 grades (160 pts total)

| Part | Topic | Points |
|---|---|---|
| A | Test plan, test cases (≥ 5 use cases × ≥ 10 cases), execution results, bug report | 30 |
| B | 15-minute live demo of the finished product, all 10 FGs, every member presents | 110 |
| C | Reflective report (team, Spec Kit, AI tools, SDLC feedback, individual reflections) | 20 |
| D | Final package: all PA1–PA5 docs updated, source, specs, tests, AI usage report, git log | — |

## Build 4: who builds what

| FG | Work | Owner | Jira |
|---|---|---|---|
| FG-05 | Transcription worker, VAD, STTAdapter, speech metrics | Khoa | SCRUM-72 |
| FG-05..10 | Schema, transcript sync, Redis job dispatch | Tài | SCRUM-73 |
| FG-09/10 | Report, history, retry, deletion and moderation APIs | Tài | SCRUM-74 |
| FG-06/07 | ARQ analysis DAG, Language Coach, Argument Coach | Tuấn | SCRUM-75 |
| FG-08/09/10 | Claim Detector, Judge and Consensus, Learning Coach | Tuấn | SCRUM-76 |
| FG-08 | SearchAdapter, Evidence Evaluator, Skeptic pass | Lộc | SCRUM-77 |
| FG-05, FG-02/03 | Live transcript UI, export/flag, admin and moderation UI | Triết | SCRUM-78 |
| FG-06..10 | Report, evidence cards, history and progress UI | Triết | SCRUM-79 |

Spec Kit: Khoa writes `specs/008-fg05-transcription/` and `specs/009-fg06-language/` (SCRUM-70); Tuấn writes `specs/010`–`013` for FG-07 to FG-10 (SCRUM-71).

## Part A: test cases

The rubric counts **at least 10 cases per use case, for at least 5 use cases**. Each member's file is grouped by use case. Suggested anchor use cases, one per member:

| Member | File | Anchor use case (≥ 10 cases) |
|---|---|---|
| Lộc | `test_cases/loc_factcheck_security.md` | UC-08-01 Inspect claim verdicts and evidence |
| Triết | `test_cases/triet_frontend_flows.md` | UC-03-01 Create debate room |
| Tài | `test_cases/tai_backend_api.md` | UC-03-02 Join invited room |
| Khoa | `test_cases/khoa_stt_pipeline.md` | UC-05-01 View speaker-attributed live transcript |
| Tuấn | `test_cases/tuan_ai_analysis.md` | UC-06-01 Review language corrections |

Use the case format and IDs in [TEST_PLAN.md](TEST_PLAN.md). Lộc merges all results into `TEST_EXECUTION_REPORT.md` and `BUG_REPORT.md`.
