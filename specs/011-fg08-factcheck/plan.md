# FG-08 implementation plan

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71, SCRUM-76, SCRUM-77, SCRUM-84. Requirements: [spec.md](spec.md). Execution checklist: [tasks.md](tasks.md).

## Implementation sequence

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. Define typed detector output, separating original quote from normalized search text and check-worthiness from factual verdict.
2. Run bounded async detection through `LLMAdapter`, ground selected claims against the frozen transcript, deduplicate, sort and enforce the maximum budget.
3. Define a fact-check adapter boundary in the DAG so a missing provider is visible as unavailable. The SCRUM-76 bridge must reuse the owned SCRUM-77 ClaimInput/check_claims contract inspected at commit 259147598c9f1742ab5a05c6852f64b38b551b5e, confirm its compatibility and record any integration changes. This PR imports no implementation. Real claims require configured search and a real LLM; zero claims may complete with an empty result without fabricated verification.
4. Validate returned claim IDs, identity and supported verdict/source shape; persist results without changing contested or demo flags. Preserve per-claim failure reasons.
5. Pass evidence outcomes into learning-report context as evidence-qualified data. The judge's evidence rubric scores support visible in the transcript only; it does not claim external factual verification. An unavailable fact-check cannot be described as a verified factual conclusion.

## Risks and validation

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Normalization may change meaning despite an exact source quote; human golden-set review must check semantic fidelity. Scores determine search priority, not truth. Use unit tests for rank/budget/grounding, adapter contract tests for malformed/wrong-claim output, and an explicit real search run for factual correctness. No production dependency silently falls back to fake evidence. Keep storage and frontend handoffs separate from the worker module's correctness evidence.
