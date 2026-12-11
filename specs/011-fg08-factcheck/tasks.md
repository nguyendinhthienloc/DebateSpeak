# FG-08 task breakdown

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR.

## Planned implementation and verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-71 specifies this interface; detector/bridge implementation is SCRUM-76 and orchestration is SCRUM-75. The owned SCRUM-77 evaluator/Skeptic remains Lộc's dependency. No implementation or passing run is claimed by this PR.

- [ ] T08-01 Implement grounded typed claim detection, meaning-preserving nonblank normalization and factual/opinion/prediction classification (SCRUM-76).
- [ ] T08-02 Implement stable ranking, deduplication, finite check-worthiness and a top-N budget no greater than eight (SCRUM-76).
- [ ] T08-03 Integrate the inspected SCRUM-77 contract, retain claim/speaker/quote/segment provenance and demo state, and report missing providers explicitly (SCRUM-75/76).
- [ ] T08-04 Test ranking/budget boundaries, forged evidence, invalid adapter results, unavailable sources and cancellation/log privacy; record actual source revisions and test receipts (SCRUM-84).
- [ ] T08-05 Confirm the contract with Lộc and persistence/API mapping with Tài; execute real search/model and inspect normalized claims and retrieved evidence (SCRUM-76/84).

Dependencies and exact callable shapes are specified in [spec.md](spec.md) and [plan.md](plan.md). Reuse the evaluator instead of creating duplicate implementation under Tuấn's task.
