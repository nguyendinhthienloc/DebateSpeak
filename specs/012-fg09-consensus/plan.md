# FG-09 implementation plan

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71, SCRUM-76, SCRUM-84. Requirements: [spec.md](spec.md). Execution checklist: [tasks.md](tasks.md).

## Algorithm and worker integration

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Define a pure consensus function over validated assessments, distinct from LLM calls. It returns panel scores, median, spread and contested for at least three distinct complete judges; insufficient/duplicate panels fail validation. Use standard numeric median; never ask the LLM to calculate the final aggregate. For each judge, language, argument and evidence have equal weight, so the total is their arithmetic mean. Median and spread apply to these per-judge totals; retain per-dimension medians as well. Validate finite numbers before clamping to [0,100]. Reject booleans even though Python treats them as integers.

The judge executor performs bounded independent calls through `LLMAdapter`, using the same transcript snapshot and rubric but explicit judge roles. Ground any cited critique using existing domain validators. Stage errors are sanitized and persisted by the orchestrator; report synthesis runs only with a valid complete consensus. An unavailable judge remains a failed/retryable stage, not an unqualified score.

## Verification and limitations

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Cover known medians, ties, max/min spread, 15-point boundary, clamping, NaN/infinity/string/bool rejection, duplicate judges, empty/incomplete panels, spoofed speaker and citation rejection. Keep arithmetic cases independent of provider output. Record the real model/provider used for any live panel; multiple prompts against one model do not prove unbiased assessment or model independence.
