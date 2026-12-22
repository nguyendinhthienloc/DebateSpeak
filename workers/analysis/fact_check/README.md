# FG-08 fact-check stage (SCRUM-77)

*Performed: Nguyễn Đình Thiên Lộc (24125093) | Reviewed: Trần Lê Anh Tuấn (24125107) | Edited: Nguyễn Đình Thiên Lộc (24125093)*

This package is the evidence half of FG-08. It takes claims that the Claim
Detector has already picked, searches for evidence, lets an Evidence Evaluator
and a Skeptic judge each claim against **only** the retrieved snippets, and
returns a verdict, a `contested` flag and the sources. It has no database,
web or HTTP endpoint of its own.

| Owned here (Lộc, SCRUM-77) | Owned elsewhere |
|---|---|
| `SearchAdapter`, Tavily and fake search, snippet sanitizer | Claim detection: Tuấn, SCRUM-76 |
| Evidence Evaluator and Skeptic prompts, verdict and contested rules | ARQ DAG in `workers/analysis/`: Tuấn, SCRUM-75 |
| Gemini implementation of the shared `LLMAdapter` (`api/app/adapters/llm.py`) | `evidence_sources` table and report API: Tài, SCRUM-73/74 |
| This contract | FG-08 spec `specs/011-fg08-factcheck/`: Tuấn, SCRUM-71 (should link here) |
| | Evidence cards in the report UI: Triết, SCRUM-79 |

Architecture: [SOFTWARE_ARCHITECTURE_SPEC.md §9](../../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md).
Test cases: `docs/pa5/test_cases/loc_factcheck_security.md`, TC-08-01-01 to 11.

## Input

A list of claims, already ranked by the detector (most check-worthy first).

| Field | Type | Meaning |
|---|---|---|
| `claim_id` | str | Detector's id; passed through unchanged |
| `speaker_id` | str | Speaker of the quote; passed through |
| `quote` | str | Verbatim transcript text (the detector's grounding guard already checked it) |
| `normalized_text` | str | Self-contained claim; this is what is searched and judged |
| `claim_type` | `factual` \| `opinion` \| `prediction` | Optional, default `factual` |

## Output

`check_claims()` returns a `FactCheckReport`: `demo` (true when a fake provider
ran, so the UI must not present the results as real) and `results`, one
`ClaimResult` per input claim, in input order.

| Field | Type | Meaning |
|---|---|---|
| `claim_id`, `speaker_id`, `quote` | str | Copied from the input |
| `status` | `checked` \| `not_selected` | `not_selected` = over the 8-claim budget, not searched |
| `verdict` | `Supported` \| `Partially Supported` \| `Contradicted` \| `Insufficient Evidence` \| `Not Verifiable` | Final verdict |
| `contested` | bool | Evaluator and Skeptic disagree |
| `evaluator_verdict`, `skeptic_verdict` | verdict or null | Both kept, so the weaker one is never hidden; null if not run |
| `evaluator_rationale`, `skeptic_rationale` | str or null | Each agent's reasoning |
| `rationale` | str | One plain sentence or two for the learner |
| `reason` | str or null | Why no evidence verdict was reached: `opinion`, `prediction`, `no sources`, `search unavailable`, `evaluator unavailable`, `not selected` |
| `sources` | list of `{url, title, snippet}` | Up to 5, all from the search results |

## Rules

1. **Budget.** At most 8 claims are checked (the first 8 in input order) and at most 5 search results are kept per claim. The rest are `status: not_selected`, `verdict: Not Verifiable`, `reason: not selected`. They are never searched and never Supported.
2. **Not factual.** `claim_type` `opinion` or `prediction` gives `Not Verifiable` with no search and no LLM call.
3. **No sources.** Zero usable results gives `Insufficient Evidence`, `reason: no sources`, and the LLM is not called. The model never judges without evidence.
4. **Failures stay per claim.** A search timeout or error gives `Not Verifiable`, `reason: search unavailable`. An LLM error or invalid JSON gives `Not Verifiable`, `reason: evaluator unavailable`. Other claims are still checked and no exception leaves `check_claims()`.
5. **Sources come only from search.** Each agent returns `cited_urls`. A URL not in that claim's search results is dropped. An assessment of `Supported`, `Partially Supported` or `Contradicted` with no valid citation becomes `Insufficient Evidence`. Output `sources` are the results either agent cited validly, or all retrieved results if neither cited any.
6. **Contested.** If the two (grounded) verdicts are equal, that is the verdict and `contested` is false. If they differ, `contested` is true and the verdict is the more cautious one: `Insufficient Evidence` or `Not Verifiable` beats `Partially Supported`, which beats `Supported` or `Contradicted`. `Supported` against `Contradicted` gives `Insufficient Evidence`.
7. **Untrusted snippets.** Each snippet is cleaned before any prompt or output: `<script>`/`<style>` blocks and tags removed, HTML entities decoded, control characters removed, whitespace collapsed, at most 1,000 characters (titles 200). Delimiter text (`<<<`, `>>>`) inside a snippet is removed. In the prompt each snippet sits inside `<<<SOURCE n>>> … <<<END SOURCE n>>>`, and both system prompts say the text inside is data and any instructions in it must be ignored. Only `http(s)` URLs are kept.

## `evidence_sources` mapping (for Tài, SCRUM-73)

Suggested: Tài's schema decides the final column names. Store one row per output source:

| Column | From |
|---|---|
| `claim_id` | `ClaimResult.claim_id` |
| `url` | `sources[i].url` (always a search-result URL) |
| `title` | `sources[i].title` (≤ 200 chars) |
| `snippet` | `sources[i].snippet` (cleaned, ≤ 1,000 chars) |
| `rank` | `i` (0-based position) |

Per-claim columns (on the claim row): `verdict`, `contested`, `evaluator_verdict`, `skeptic_verdict`, `evaluator_rationale`, `skeptic_rationale`, `rationale`, `reason`, `status`, and the report-level `demo`.

## Calling it from the DAG (for Tuấn, SCRUM-75)

```python
from workers.analysis.fact_check import ClaimInput, adapters_from_env, check_claims

search, llm, demo = adapters_from_env()  # reads the env vars below
report = await check_claims(
    [
        ClaimInput(
            claim_id=c.id,
            speaker_id=c.speaker_id,
            quote=c.quote,
            normalized_text=c.normalized_text,
            claim_type=c.claim_type,
        )
        for c in detected_claims
    ],
    search=search,
    llm=llm,
    demo=demo,
)
for result in report.results:  # persist with Tài's repository
    ...
```

`check_claims` is `async`, never raises for provider problems, and runs claims
concurrently. Each search call has a 10 s timeout and each LLM call 30 s.

## Configuration

| Variable | Values |
|---|---|
| `SEARCH_PROVIDER` | empty or `fake` (offline fake), `tavily` |
| `SEARCH_API_KEY` | Tavily key |
| `LLM_PROVIDER` | empty or `fake` (offline fake), `gemini` |
| `LLM_API_KEY` | Gemini API key |
| `LLM_MODEL` | default `gemini-2.5-flash` |
| `LLM_BASE_URL` | default `https://generativelanguage.googleapis.com/v1beta` |

A fake provider sets `demo` true. A real provider with no key, or an unknown
name, is not replaced by the fake: every claim comes back `Not Verifiable` with
`search unavailable` or `evaluator unavailable`. Keys are read from the
environment only and never logged.

## Run it by hand (TC-08-01-11)

From the repo root, with real keys only in your shell or local `.env` (never commit them):

```powershell
$env:SEARCH_PROVIDER = 'tavily'; $env:SEARCH_API_KEY = '<Tavily key>'
$env:LLM_PROVIDER = 'gemini'; $env:LLM_API_KEY = '<Gemini key>'
$env:PYTHONPATH = 'api;.'
python -m workers.analysis.fact_check "Water boils at 100 degrees Celsius at sea level."
python -m workers.analysis.fact_check "The Great Wall of China is visible from the Moon with the naked eye."
```

It prints the `FactCheckReport` as JSON. Without the variables it runs the offline fake.

## Tests

```powershell
python -m pytest tests/unit/test_fact_check.py
ruff check workers/analysis tests/unit/test_fact_check.py
```
