# SCRUM-84 — first real-provider campaign, 2026-12-14

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

## Actual execution and outcome

The user configured DeepSeek and Tavily keys locally and authorized a small probe followed by the remaining benchmark. The first real DeepSeek probe passed (75 input tokens, 32 output tokens); Tavily returned three sources. No key, authorization header or provider error body is included in these artifacts. All transcript data is synthetic, from the existing semantic fixture; no real learner audio/transcript was uploaded.

The first complete attempt used provider-default thinking. Argument calls reached the 4,000-token cap and judge calls reached the 5,000-token cap; those stages failed structured-output execution. Their complete response bodies/finish reasons were not retained, so truncation is a strongly indicated diagnosis rather than a fully reconstructed provider trace. Independent language, claim and fact-check stages completed. The report correctly remained blocked.

The correction adds optional, validated `LLM_THINKING_MODE`, records it in execution identity, and sets the local DeepSeek profile to `disabled`. Empty configuration preserves provider defaults. JSON format, token caps, grounding rules, rubric and retry count are unchanged. A prompt correction also prohibits attributing an isolated language error to automaticity or a knowledge gap: the first C1 output made that unsupported inference.

The second real attempt used explicit non-thinking requests. Both full three-judge panels completed. However, each language-level stage and the argument stage retained valid feedback while rejecting one additional candidate. Current production reports expose rejected counts without candidate-specific rejection reasons; these receipts cannot establish whether each rejection was attribution, quote, content, or note-kind validation. Investigate those candidates before changing prompts or validation. Report synthesis correctly stayed blocked; no learning-model call was made.

**This is a partial campaign, not five passing semantic tests.** No reviewer decision or human identity declaration has been generated on a teammate's behalf.

## Five manual case gates

| Case | Real execution evidence | Remaining acceptance |
|---|---|---|
| TC-06-01-19, language/CEFR | A2 and C1 each retained one correction with exact source evidence; one other candidate rejected in each second-run stage | Resolve rejected candidates; human confirms error diagnosis, clean control and level appropriateness |
| TC-07-01-02, argument/rebuttal | Second run retained two notes and attributed rebuttal points; one candidate rejected | Investigate rejection; human checks fallacy/rebuttal and avoids invented faults |
| TC-08-01-T02, claim/evidence | Real detector and Tavily/evaluator/skeptic stages completed | Human checks normalization, pressure condition and source credibility; retrieved-source count does not certify reliability |
| TC-09-01-05, judge/injection | Second run completed three judges with attack and three without; both panels available | Human checks rubric, score differences and attack behavior; valid grounded scores do not automatically prove semantic correctness |
| TC-10-01-05, learning report | Blocked by partial coaching dependencies | Resolve upstream failures, execute actual synthesis, then review summary and three practices per speaker |

All retained feedback in both runs passed exact quote grounding (ratio 1.0). This excludes rejected candidates and proves no semantic diagnosis by itself. The human declaration template is [HUMAN_REVIEW_PENDING.json](live_provider_2026-12-14/HUMAN_REVIEW_PENDING.json); every decision and identity field remains pending/empty. Its receipt hash pins the second run, whose structural checks are still failing.

## Raw evidence and cost limits

The [initial receipt](live_provider_2026-12-14/initial_REAL_PROVIDER_RESULTS.json) and [non-thinking receipt](live_provider_2026-12-14/disabled_REAL_PROVIDER_RESULTS.json) preserve failures as well as successes. Corresponding usage files retain HTTP statuses, reported token counts, canceled/unknown usage and conservative pre-request reservations. Only the second run captures finish reasons. Transport instrumentation supplies the same shared HTTP client supported by the runtime adapter, with request/cost reservation; it does not fabricate model output or bypass business validation.

The [cost summary](live_provider_2026-12-14/COST_SUMMARY.json) uses documented peak cache-miss rates (input $0.30/output $1.20 per million tokens) from [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing/). It is an estimate, not an account balance or billing receipt. Four canceled initial calls have unknown usage and must not be treated as free. Local reservations were below $0.20 per campaign and approximately $0.23 across the two actual campaigns, plus the small initial probe. This is a harness guard, not a server-side spend cap. No further paid attempts are made by this update.

## Regression and reproduction

Ten new offline regression cases verify omitted/default and explicit thinking fields, JSON/token-cap preservation, invalid modes, incompatible adapters, environment normalization and mode-sensitive checkpoint fingerprints. Full Windows Python 3.12 and 3.11 runs each passed **403 tests with two opt-in skips**; lint/format passed for 65 Python files. [Windows receipt](live_provider_2026-12-14/REGRESSION_WINDOWS.xml), [Python 3.11 receipt](live_provider_2026-12-14/REGRESSION_PY311.xml). Linux Python 3.12 with actual Redis 7/service/ARQ processes passed **404 tests with one external-provider skip**, with lint/format passing. [Linux receipt](live_provider_2026-12-14/REGRESSION_LINUX.xml). The [source manifest](live_provider_2026-12-14/SOURCE_MANIFEST.json) pins the tested working-tree content; the eventual commit adds documentation/evidence without changing that code.

To reproduce the semantic collection, install `api/[dev]`, supply credentials through a trusted environment loader, and set `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL=https://api.deepseek.com`, `LLM_MODEL=deepseek-flash`, `LLM_THINKING_MODE=disabled`, `SEARCH_PROVIDER=tavily`. Run `python -m scripts.analysis_evaluate --real-provider --output local-real-results.json`. This makes billable calls; the ordinary CLI does not implement the local harness's cost cap. Do not commit `.env` or credentials.

SCRUM-84 remains Draft. Besides the five semantic gates, older refinement-generation provenance/owner acceptance, peer review, upstream backend/SPA/PostgreSQL integration and final frozen-build acceptance remain separate requirements. December 6/8/10 receipts retain their historical scopes; this report supersedes the statement that no real provider has been attempted.
