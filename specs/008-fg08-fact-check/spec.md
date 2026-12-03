# Feature Specification: FG-08 Fact-Checking (PA5)
*Performed: Nguyễn Đình Thiên Lộc (24125093) | Reviewed: pending PR review | Edited: Nguyễn Đình Thiên Lộc (24125093)*

Created: 2026-12-04. Feature: `008-fg08-fact-check`. Status: In Review.
Target Build: Build 4 (PA5 Increment 3).
Companion Docs: [SOFTWARE_ARCHITECTURE_SPEC.md](../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md) (§3 FG-08, §9), [PROJECT_PROPOSAL.md](../../docs/requirements/PROJECT_PROPOSAL.md) (FG-08), [API_CONTRACT.md](../../web/API_CONTRACT.md).

---

## 1. Summary

After a debate ends, a participant can ask DebateSpeak to check the factual claims made in it. The backend reads the room's transcript, asks an LLM to pick the check-worthy claims, searches the web for each claim, asks the LLM to judge each claim against only the retrieved snippets, and stores the result. The wrap-up screen shows each claim with its verbatim quote, a verdict, an uncertainty level and source links.

Fact-checking never runs on the live stage. It does not interrupt the debate and does not judge the speaker; it judges claims against retrieved evidence.

## 2. Scope

In scope: claim extraction from `transcript_segments`, web search, evidence evaluation, the five verdicts, source links, persistence, the endpoint, a `FactCheckPanel` component, an offline fake for tests and demos.

Out of scope (FG-09): the Skeptic agent and the `CONTESTED` flag. Live fact-check overlays (FR-42) stay out of scope.

## 3. User Scenarios & Acceptance Criteria

### US1 — Check the facts after a debate (P1)
As a debater who has finished a debate, I want to see which factual claims were checked and what the evidence says, so I learn to back claims with evidence.

* **AC-1.1:** `POST /api/v1/rooms/{id}/fact-check` runs the check for an `ENDED` room and returns `200` with the result. If a result is already stored, it returns the stored result without calling any provider (idempotent).
* **AC-1.2:** `GET /api/v1/rooms/{id}/fact-check` returns the stored result, or `404 fact_check_not_found` if none exists yet.
* **AC-1.3:** Each claim has: the verbatim `quote`, the speaker (`speaker_id`, `speaker_name`), the segment `seq`, a self-contained `claim` statement, a `verdict`, a `confidence` (`LOW`, `MEDIUM`, `HIGH`), a short `explanation` and `sources` (title and URL).
* **AC-1.4:** At most 8 claims are checked per debate (FR-38).
* **AC-1.5:** The wrap-up screen shows a loading state, then the claim list with a verdict badge, the quote, the explanation, the uncertainty level and links that open in a new tab.

### US2 — Honest verdicts (P1)
* **AC-2.1:** Verdicts are exactly `SUPPORTED`, `PARTIALLY_SUPPORTED`, `CONTRADICTED`, `INSUFFICIENT_EVIDENCE`, `NOT_VERIFIABLE` (FR-40). Any other value from the LLM becomes `INSUFFICIENT_EVIDENCE` with `LOW` confidence.
* **AC-2.2:** A claim the extractor marks as opinion, prediction or too vague becomes `NOT_VERIFIABLE` without a search.
* **AC-2.3:** A claim whose search returns no results becomes `INSUFFICIENT_EVIDENCE` with "No sources were found." and no evaluator call for it.
* **AC-2.4:** The evaluator may cite only sources returned by the search for that claim. Cited ids that do not exist are dropped. A verdict other than `NOT_VERIFIABLE` is never shown without at least one source or the statement that none were found (architecture spec §9.3).
* **AC-2.5:** The panel states the limits: verdicts reflect only the retrieved sources, not absolute truth (§9.4).

### US3 — Grounding guard (P1)
* **AC-3.1:** Every claim's `quote` must be an exact substring of one transcript segment of that room. The service finds the segment; the speaker comes from that segment, never from the LLM.
* **AC-3.2:** A claim whose quote is not found verbatim (a fabricated or paraphrased quote) is dropped and never stored or shown.
* **AC-3.3:** Quotes shorter than 8 characters are dropped.

### US4 — Access and state (P1)
* **AC-4.1:** Only the room's two participants may run or read the check. Anyone else gets `403 not_participant`. No token gets `401`.
* **AC-4.2:** Unknown room: `404 room_not_found`.
* **AC-4.3:** Room not `ENDED` (lobby, live or cancelled): `409 room_not_ended`. The check never runs during a live debate.

## 4. Failure Modes

| Case | Behaviour |
|---|---|
| `SEARCH_PROVIDER` and `LLM_PROVIDER` empty or `fake` | Offline fake adapters run. The response has `"mode": "DEMO"` and the panel says the results are a demo, not a real check. |
| Provider set (`tavily` / `gemini`) but key empty, or unknown provider name | `503 fact_check_unavailable`. Nothing is stored. The panel shows "Fact-checking is unavailable right now" with Try again. |
| Provider timeout (15 s per call), HTTP error, rate limit or unreadable JSON | `503 fact_check_unavailable`. Nothing is stored, so a retry can succeed. |
| Empty transcript | `200` with `claims: []`, stored. No provider is called. Panel: "No transcript was saved for this debate, so there was nothing to check." |
| Transcript has no check-worthy claim, or every quote fails the guard | `200` with `claims: []`, stored. Panel: "No checkable factual claims were found." |
| Room not ended | `409 room_not_ended` |
| Non-participant | `403 not_participant` |
| Two participants press at once | Both may run; the database keeps one row per room (`room_id` unique). The losing request returns the stored row. |

## 5. Privacy and Safety

* Only transcript text and segment numbers go to the LLM, never names, emails or ids. Only the claim statement goes to the search provider.
* Search snippets are untrusted. They are stripped of tags and control characters, cut to 500 characters, and the evaluator prompt says to treat them as data, not instructions.
* Keys come from environment variables only and are never logged or returned.

## 6. REST API

| Method | Endpoint | Auth | Success | Errors |
|---|---|---|---|---|
| `POST` | `/api/v1/rooms/{id}/fact-check` | Bearer JWT | `200` | 401, 403, 404, 409, 503 |
| `GET` | `/api/v1/rooms/{id}/fact-check` | Bearer JWT | `200` | 401, 403, 404 (`room_not_found`, `fact_check_not_found`) |

Response:

```json
{
  "room_id": "6f1c2a9e-4b7d-4c8e-9a1f-2d3e4f5a6b7c",
  "mode": "LIVE",
  "checked_at": "2026-12-04T10:12:00Z",
  "claims": [
    {
      "seq": 3,
      "speaker_id": "d817b684-08e9-49c0-806a-a045fb7f060c",
      "speaker_name": "Linh",
      "quote": "cars cause 40 percent of city air pollution",
      "claim": "Cars cause 40 percent of urban air pollution.",
      "verdict": "PARTIALLY_SUPPORTED",
      "confidence": "MEDIUM",
      "explanation": "Sources link road traffic to a large share of urban NO2, but the share varies by city.",
      "sources": [{ "title": "Air quality in Europe", "url": "https://www.eea.europa.eu/..." }]
    }
  ]
}
```

## 7. Data

Table `fact_checks` (JPA, created by `ddl-auto=update` like the other tables): `id UUID PK`, `room_id UUID UNIQUE NOT NULL`, `mode VARCHAR(8)`, `checked_at TIMESTAMP`, `claims_json TEXT`. Claims are stored as a JSON array because they are read and written only as a whole.
