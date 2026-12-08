# TODO — Tài (Backend & Real-Time Media Lead)

Sprint 5 (PA5). Scope and rules: [../README.md](../README.md). Branch from `pa5`, PR into `pa5`.

| Task | Jira | Reviewer | Status |
|---|---|---|---|
| Entities: `analysis_jobs`, `language_analyses`, `argument_analyses`, `claims`, `evidence_sources`, `judge_evaluations`, `learning_reports`, `abuse_reports`; idempotent transcript ingestion; transcript sync to the web; Redis job dispatch on ENDED | SCRUM-73 | Khoa | To Do |
| Report, history and retry APIs; transcript export and flag; deletion cascade and IDOR checks; admin topic CRUD; abuse report and force-close; keep `web/API_CONTRACT.md` in sync | SCRUM-74 | Tuấn | To Do |
| ≥ 10 backend test cases in `docs/pa5/test_cases/tai_backend_api.md` (anchor: UC-03-02, ≥ 10 cases); execution log | SCRUM-82 | Lộc | To Do |
| Review: CI overhaul (SCRUM-69), test plan (SCRUM-80), Triết's report UI (SCRUM-79), Khoa's doc sync (SCRUM-90) | review | — | To Do |

Notes:
- `evidence_sources` should store what FG-08 returns per source: URL, title, snippet, linked to the claim, plus the claim's verdict and `contested`. Field list: `workers/analysis/fact_check/README.md` (Lộc).

## Reflection (for the reflective report, 3–5 sentences)

_To be written by Tài._
