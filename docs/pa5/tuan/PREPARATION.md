# PA5 preparation — Tuấn

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending human review | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Historical record: this document preserves the earlier preparation/audit/bundled implementation and its dated receipts. It is not verification of the current rebased PR head. Current PR verification belongs in [PR_VERIFICATION_2026-12-10.md](PR_VERIFICATION_2026-12-10.md). SCRUM-88 is deferred by the user; its local unpublished material and provider-setup note are excluded from these PRs.

Prepared on 2026-12-06 (Asia/Bangkok). This is a local preparation record, not a Jira status update or a claim of completed implementation.

## Source and workspace

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending human review | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

- All configured remotes were fetched with pruning. The working branch `prep/pa5-tuan` starts at `origin/pa5`, commit `7fcd0a9894adce7b820e73f8f1add3399384cb5d`.
- From the original repository, enter this workspace with `cd .worktrees/pa5`. Existing local modifications and other worktrees were preserved. The original `main` checkout was not advanced.
- The task mapping below comes from `docs/pa5/tuan/TODO.md` on `origin/feature/SCRUM-69-pa5-scaffold`, commit `1d88dc5e5811ad3d64d8111f117c0abf5cb92bdc`. That scaffold is not present on the inspected `pa5` base; its statuses are not live Jira evidence.
- Atlassian is not yet connected in this session. Assignee, acceptance criteria, sprint dates, dependencies and current status must be verified against Jira before claiming agreement or completion. No Jira writes were made.
- The scaffold records a December 11 freeze/submission date. Confirm that date against Jira and the course before treating it as an authoritative deadline.

## Assigned work and suggested order

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending human review | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

| Order | Ticket from scaffold | Deliverable | Assigned reviewer from scaffold |
|---|---|---|---|
| 1 | SCRUM-71 | Spec Kit artifacts for `specs/010-fg07-arguments/`, `011-fg08-factcheck/`, `012-fg09-consensus/`, `013-fg10-reports/` | Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead |
| 2 | SCRUM-75 | `workers/analysis/` ARQ DAG, stage status/retry, Language Coach, Argument Coach, injection boundaries and score clamping | Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead |
| 3 | SCRUM-76 | Ranked claim detector, judge/consensus, learning report; verify the proposed >15-point contested rule in specs | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |
| Alongside 1–3 | SCRUM-84 | At least 15 AI correctness cases in `docs/pa5/test_cases/tuan_ai_analysis.md`, at least 10 for UC-06-01; golden-set evaluation and execution evidence | Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead |
| Separate deferred task | SCRUM-88 | Deferred by the user; local material excluded from this PR | Owner review and genuine member confirmations remain pending |

Review responsibilities recorded by the scaffold: SCRUM-77 (fact-check), SCRUM-85 (execution report), SCRUM-87 (reflection), SCRUM-89 (weekly report), and SCRUM-70 (transcription/language specs). Assignment is not evidence that a review has happened.

## Integration checks before implementation

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending human review | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. Update `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md` and `docs/requirements/PROJECT_PROPOSAL.md` before code, as explicitly required by the supplied repository instructions. Reconcile the supplied FastAPI invariant with the fetched repository's Spring Boot backend decision before designing backend changes; do not migrate either stack as part of preparation.
2. Reuse `api/app/adapters/llm.py` and `api/app/domain/grounding.py`. They already define provider-independent completion and exact, final-segment quote validation by speaker and debate. Quote presence alone does not establish that an AI diagnosis is correct.
3. Coordinate transcript snapshots, consent checks, Redis dispatch, persistence, retry and report contracts with Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead (SCRUM-73/74). Coordinate FG-05/06 specs with Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead (SCRUM-70/72).
4. Inspect `workers/analysis/fact_check/README.md` on `origin/feature/SCRUM-77-fact-check-pipeline`, inspected commit `259147598c9f1742ab5a05c6852f64b38b551b5e`. It describes `ClaimInput`, async `check_claims`, `FactCheckReport`, an eight-claim budget, explicit demo flags and per-claim failures. It is a proposed integration dependency, not merged code on this base. Reference the agreed contract in spec 011; avoid duplicating Lộc's evidence evaluator.
5. Coordinate report payloads with Nguyễn Bảo Minh Triết (24125047), Frontend & WebRTC/Audio Lead (SCRUM-79). Inspect the existing `web/API_CONTRACT.md`; preserve traceability from transcript through analysis to report UI.
6. Deliver a working vertical slice first: authorized finalized transcript → queued analysis → grounded language feedback → persisted report → UI, including partial failure and retry. Keep analysis off the live audio path, enforce both speakers' consent, and pair every evidence-based critique with concrete remediation.
7. Branch each implementation ticket from the current `pa5` and target PRs into `pa5`. Keep preparation separate from unfinished feature branches; do not merge every remote branch. Do not edit Lộc's shared checklist or fabricate teammate approvals, reflections or AI-use confirmations.

## Local verification and outstanding setup

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending human review | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

- Before this record, the new worktree was clean and matched `origin/pa5`.
- Ignore checks passed for `.env`, `.env.local`, `.venv/`, `node_modules/`, `__pycache__/`, `build/` and `dist/`. No secret files were read, staged or committed.
- Attempted: `python -m pytest tests/unit/test_llm_adapter.py tests/unit/test_grounding.py -q`. It did not run: the default interpreter is Python 3.10 and has no pytest module. The project requires Python 3.11 or later; `py --list` found no registered installations.
- Node, npm and Java executables are discoverable. Their versions and application compatibility were not validated. Docker was not discoverable in PATH.
- Next setup: make Python 3.11+ available, create a local `.venv`, install the documented project/test dependencies, and run the two baseline suites above. Configure Docker for service-backed integration checks. Keep provider credentials only in ignored local configuration.
- No application tests passed in this preparation run. No services were started, data reset, feature code changed, PDF built, commit pushed or PR opened.
