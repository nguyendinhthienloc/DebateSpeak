# FG-09 task breakdown

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR.

## Planned implementation and verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

This is the SCRUM-71 specification. SCRUM-76 implements judging/consensus, SCRUM-75 supplies durable execution, and SCRUM-84 records measured verification. All tasks remain unchecked in this specification-only PR.

- [ ] T09-01 Define the published rubric, typed assessment, distinct panel identities and attributable rationale/remediation (SCRUM-76).
- [ ] T09-02 Implement finite numeric validation/clamping and pure median/spread arithmetic, with contested strictly greater than 15 (SCRUM-76).
- [ ] T09-03 Execute at least three bounded judge calls, fail incomplete panels honestly, and preserve status and retry semantics through the DAG (SCRUM-75/76).
- [ ] T09-04 Test medians, odd/even panels, ties, 15-point boundaries, numeric rejection, identity, citation and provider-failure behavior (SCRUM-84).
- [ ] T09-05 Run the real provider, review rubric/attack-control output with a human, and verify caller-specific report/API/UI integration before acceptance (SCRUM-76/84).

Reference [spec.md](spec.md) and [plan.md](plan.md). Fixture arithmetic checks and real-model judging quality are separate evidence requirements.
