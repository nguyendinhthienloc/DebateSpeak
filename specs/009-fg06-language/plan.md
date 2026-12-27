# Implementation Plan: FG-06 English Language Analysis

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Branch**: `feature/SCRUM-70-speckit-fg05-fg06` (Implementation on `SCRUM-72` & `SCRUM-75`) | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)  
**Target Feature**: `009-fg06-language` | **Jira**: `SCRUM-70` (Spec), `SCRUM-72` (Metrics), `SCRUM-75` (Language Coach), `SCRUM-73`/`74` (Backend), `SCRUM-79` (UI)

---

## 1. Summary
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

FG-06 splits cleanly into two testable stages executed after a debate ends:
1. **Deterministic Speech Metrics (`SCRUM-72`)**: Pure Python calculation of pace, filler rate, pauses, talk share, MATTR, and sentence length from `WordTiming` and VAD intervals.
2. **AI Language Coach (`SCRUM-75`)**: Chunked LLM evaluation via `LLMAdapter.complete_json()` (`api/app/adapters/llm.py`) using prompt-injection delimiters, CEFR conditioning, Pydantic validation, single-retry repair, and strict verbatim `ground_feedback()` verification (`api/app/domain/grounding.py`).

Status: stage 2 is built. The scores come from the FG-09 judges, not from the coach. Not built yet: stage 1 in the report (the functions exist and have tests, but nothing calls them), and the `FLUENCY` score.

```mermaid
flowchart LR
    T["Finalized Transcript + WordTimings (non-flagged)"] --> M["Deterministic Speech Metrics"]
    T --> F["Filter unclear spans & chunk ~300 words"]
    F --> L["Language Coach (LLMAdapter + CEFR prompt)"]
    M --> L
    L --> V["Pydantic Schema Check (+1 repair retry)"]
    V --> G["Grounding Guard (letter-for-letter match)"]
    G --> C["CEFR Cap (3/5/7/10) + Score Clamp [0..100]"]
    M --> R["language {status, metrics, notes, scores}"]
    C --> R
```

---

## 2. Technical Context
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- **Language / Runtime**: Python 3.11+ (`workers/`), Java 17 / Spring Boot (`api/authify/`).
- **Primary Dependencies**: `pydantic` v2, `httpx`, `arq` (Redis 7 async queue), existing `api/app/adapters/llm.py` and `api/app/domain/grounding.py`.
- **Storage**: Redis 7 (stage results, usage and a fingerprint of the prompts and the model); PostgreSQL 16 (the finished report of each person, as JSON in `feedback_reports`). There is no separate table for language results.
- **Testing**: `pytest` + `pytest-asyncio` (deterministic unit tests with fake `LLMAdapter`, plus real-provider golden-set run), `ruff`, `npm run check:contract` in `web/`.
- **Constraints**:
  - Zero hardcoded paths (`AGENTS.md` §1) and zero committed API keys (`AGENTS.md` §2).
  - Never train/fine-tune custom models (`SOFTWARE_ARCHITECTURE_SPEC.md` §1.5 NG1); use `LLMAdapter` via env configuration (`LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`).
  - Strict letter-for-letter quote check matching `ground_feedback()` and frontend `check:contract`.

---

## 3. Constitution & Invariant Check
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

| Gate | Requirement | Design Compliance |
|---|---|---|
| Portability (`§1`) | No absolute paths | Relative package imports and env vars only |
| Vendor Decoupling (`§3`) | Use `LLMAdapter` protocol | Business logic imports `LLMAdapter` / `validate_completion`, never vendor SDKs directly |
| Grounding Guard (`§6`) | Every note cites verbatim quote | Reuse `api/app/domain/grounding.py` (`ground_feedback`) before persistence |
| Brutal Honesty (`§6`) | No false praise or invented errors | Empty valid findings return `notes: []` with honest caveat; failures return `UNAVAILABLE` |

---

## 4. Project Structure
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

### Documentation (`specs/009-fg06-language/`)
```text
specs/009-fg06-language/
├── spec.md          # User stories, CEFR rules, contracts, baseline test cases
├── plan.md          # Deterministic metrics + Language Coach pipeline design
├── tasks.md         # Task breakdown across SCRUM-72, SCRUM-75, SCRUM-73/74, SCRUM-79
└── quickstart.md    # Verification steps with fake & real LLM providers
```

### Source Code Layout
```text
api/app/
├── adapters/llm.py                # Existing LLMAdapter, LLMResult, validate_completion
└── domain/grounding.py            # Existing TranscriptSegment, FeedbackItem, ground_feedback

workers/
├── transcription/
│   └── metrics.py                 # Pure-Python FG-06 deterministic speech metrics (SCRUM-72)
└── analysis/                      # Shared by FG-06 to FG-10 (SCRUM-75)
    ├── coaches.py                 # Language & Argument Coach: chunking, LLM call, 1x repair retry, grounding, CEFR caps
    ├── models.py                  # Pydantic schemas, score clamping
    ├── prompts.py                 # CEFR-conditioned prompts + injection delimiters
    ├── judging.py                 # Language scores, given by the three judges
    ├── provider.py                # LLMAdapter for Gemini and OpenAI-compatible APIs
    └── projection.py              # Each person's own report, matching web/contract/feedback.json

tests/unit/
├── test_speech_metrics.py         # Deterministic metrics & null-handling tests (SCRUM-72)
└── test_analysis_*.py             # Grounding, CEFR caps, unclear exclusion, injection tests (SCRUM-75 / 84)
```

---

## 5. Key Design Decisions
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. **Deterministic Metrics Module (`workers/transcription/metrics.py`)**:
   - Implemented as pure functions taking validated speaker segments, `WordTiming` lists, and VAD silence intervals.
   - Guard against `0` denominators (e.g., `speaking_time_ms == 0` or `words < 50` for MATTR) by returning `None` (`null` in JSON).
   - Context-aware filler matcher: treat `"uh"`/`"um"` unconditionally as fillers; apply positional/punctuation heuristics for `"like"` and `"so"` so legitimate lexical usage is not over-counted.
2. **Language Coach Stage (`workers/analysis/coaches.py`)**:
   - Pre-filter: drop segments with `flagged == True`; mask or skip notes targeting character ranges overlapping `unclear` spans.
   - Process speaker segments in ~300-word chunks (`temperature <= 0.2`) using `LLMAdapter.complete_json()`.
   - Map validated candidate notes into `FeedbackItem` objects (`kind="language"`) and run `ground_feedback(candidates, final_segments)` from `api/app/domain/grounding.py`.
   - Rank accepted items by `(frequency * severity_weight)` and slice to CEFR limit (`A2: 3`, `B1: 5`, `B2: 7`, `C1: 10`).
   - Clamp scores (`GRAMMAR`, `VOCABULARY`, `FLUENCY`, `CLARITY`) to `[0, 100]` and combine `FLUENCY` with deterministic WPM/filler/pause indicators. The judges give the scores (`judging.py`). Not built yet: `FLUENCY`.
3. **Resilience & Observability**:
   - Store `prompt_version`, `model`, `prompt_tokens`, `completion_tokens`, and `latency_ms` on the job record in Redis.
   - Re-use the `GeminiLLMAdapter` / fake pattern already established in `workers/analysis/fact_check/llm.py` (`SCRUM-77`) or a shared factory so every AI stage reads the same `.env` variables. Built: `workers/analysis/provider.py` is this factory.
