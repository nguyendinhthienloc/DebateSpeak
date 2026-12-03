# Implementation Plan: FG-08 Fact-Checking
*Performed: Nguyễn Đình Thiên Lộc (24125093) | Reviewed: pending PR review | Edited: Nguyễn Đình Thiên Lộc (24125093)*

Target Feature: `008-fg08-fact-check`
Branch: `feature/SCRUM-xx-fact-check` (Jira key to be added)

---

## 1. Components

1. **Backend (`api/authify/`)**
   - `factcheck/SearchAdapter`, `factcheck/LLMAdapter`: provider-agnostic interfaces (AGENTS.md §5.2).
   - `TavilySearchAdapter`, `GeminiLLMAdapter`: HTTP implementations using `java.net.http.HttpClient` with a 15 s timeout.
   - `FakeSearchAdapter`, `FakeLLMAdapter`: deterministic, offline. Used when the provider is empty or `fake`.
   - `UnavailableAdapters`: chosen when a real provider has no key or the name is unknown; every call throws, so the API returns 503.
   - `FactCheckConfig`: picks the adapters from `app.search.*` and `app.llm.*`.
   - `FactCheckService`: access and state checks, pipeline, grounding guard, verdict mapping, persistence.
   - `FactCheckEntity`, `FactCheckRepository`, `FactCheckResponses`, `FactCheckController`.
2. **Frontend (`web/src/`)**
   - `rooms/factCheck.ts`: types, response guard, `runFactCheck()`.
   - `pages/rooms/FactCheckPanel.tsx` and `factCheck.css`: the panel.
   - Mount: one line in `WrapUp.tsx` (Triết's file), needed so the Playwright spec can reach the panel. Triết may move it.

## 2. Pipeline

1. Load the room (404), require a seat (403), require `ENDED` (409).
2. Return the stored result if there is one.
3. Load segments by `seq`. None: store and return an empty result.
4. **Extract** (one LLM call): the prompt lists segments as `[seq] text` and asks for JSON `{"claims":[{"quote","claim","verifiable","check_worthiness"}]}`.
5. **Guard**: keep a claim only if its quote is a substring of a segment; take `seq` and speaker from that segment. Drop `check_worthiness < 0.6`, sort descending, keep the top 8.
6. **Search**: for each verifiable claim, up to 3 results; sanitise snippets.
7. **Evaluate** (one LLM call for all claims, to stay inside the Gemini free-tier rate limit): JSON `{"results":[{"claim_id","verdict","confidence","explanation","source_ids"}]}`.
8. **Map**: normalise verdict and confidence; keep only cited sources that exist; apply AC-2.2 and AC-2.3.
9. Store and return. Provider errors throw `503` and store nothing.

## 3. Configuration

| Variable | Values | Default |
|---|---|---|
| `SEARCH_PROVIDER` | empty, `fake`, `tavily` | empty (fake) |
| `SEARCH_API_KEY` | Tavily key | empty |
| `LLM_PROVIDER` | empty, `fake`, `gemini` | empty (fake) |
| `LLM_API_KEY` | Gemini API key | empty |
| `LLM_MODEL` | Gemini model id | `gemini-2.5-flash` |
| `LLM_BASE_URL` | Gemini REST base | `https://generativelanguage.googleapis.com/v1beta` |

If either adapter is fake, the result is `mode: DEMO`.

## 4. Verification

- JUnit with Mockito, no database or network: verdict mapping, guard drops a fabricated quote, 403, 409, empty transcript, no-source rule, unavailable provider, fake end to end.
- Playwright `web/tests/fact-check.spec.ts` with mocked routes: claim list, demo notice, no claims, unavailable and retry.
- `npm run build`, `npm run lint`.
