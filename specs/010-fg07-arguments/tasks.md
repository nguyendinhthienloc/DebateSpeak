# FG-07 task breakdown

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR.

## Planned implementation and verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-71 delivers specifications only. Every implementation/test item below is planned for its own dependent ticket; this PR does not claim those items have been executed or accepted.

- [ ] T07-01 Define validated analysis snapshot and stage schemas, explicit dual consent, unique segments and speaker CEFR validation (SCRUM-75).
- [ ] T07-02 Implement bounded async language/argument calls through LLMAdapter, structured transcript boundaries and CEFR guidance; preserve opponent context for argument analysis (SCRUM-75).
- [ ] T07-03 Apply the existing exact Grounding Guard to every feedback item; reject wrong speaker/debate/segment, derive the requested kind and preserve actionable remediation (SCRUM-75).
- [ ] T07-04 Implement durable stage status, lease-fenced writes, timeout/cancellation handling and idempotent retry outside the live audio path (SCRUM-75).
- [ ] T07-05 Execute positive/negative evidence, malformed output, injection-boundary, CEFR and provider-failure cases; distinguish fixture checks from real-provider semantic evaluation (SCRUM-84).
- [ ] T07-06 Obtain Khoa's review and prove the authorized upstream transcript to persisted feedback to report integration with its owners (SCRUM-75/76/84).

Use [spec.md](spec.md) and [plan.md](plan.md) as the contract. Implementation and execution evidence will be delivered by SCRUM-75/76/84; no completed checkboxes or missing local evidence links are included here.
