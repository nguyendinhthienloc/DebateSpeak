# TODO — Tuấn (AI Orchestrator & Analysis Lead)

Sprint 5 (PA5). Scope and rules: [../README.md](../README.md). Branch from `pa5`, PR into `pa5`.

| Task | Jira | Reviewer | Status |
|---|---|---|---|
| Spec Kit: `specs/010-fg07-arguments/`, `011-fg08-factcheck/`, `012-fg09-consensus/`, `013-fg10-reports/` | SCRUM-71 | Khoa | To Do |
| `workers/analysis/` ARQ DAG with per-stage status and retry; Language Coach; Argument Coach; injection delimiters and score clamping | SCRUM-75 | Khoa | To Do |
| Claim Detector (top-N check-worthy claims); Debate Judge and Consensus (> 15 pt Contested); Learning Coach report | SCRUM-76 | Lộc | To Do |
| ≥ 15 AI correctness test cases in `docs/pa5/test_cases/tuan_ai_analysis.md` (anchor: UC-06-01, ≥ 10 cases); golden-set run; execution log | SCRUM-84 | Lộc | To Do |
| `docs/pa5/AI_USAGE_LOG.md`: Sprint 5 entries from all members, project-wide summary | SCRUM-88 | Lộc | To Do |
| Review: FG-08 pipeline (SCRUM-77), test report (SCRUM-85), reflective report (SCRUM-87), weekly report (SCRUM-89), Khoa's specs (SCRUM-70) | review | — | To Do |

Notes:
- FG-08 is split: you detect claims (SCRUM-76), and Lộc's module checks them (SCRUM-77). The DAG calls `workers/analysis/fact_check/` with the claims; the contract is in its `README.md`. Please reference it from `specs/011-fg08-factcheck/`.
- Risk: FG-06, 07, 09 and 10 all depend on this DAG, and the demo needs all 10 FGs working. Say early if the sprint end (2026-12-11) is at risk.

## Reflection (for the reflective report, 3–5 sentences)

_To be written by Tuấn._
