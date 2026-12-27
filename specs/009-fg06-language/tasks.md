# Tasks: FG-06 English Language Analysis

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Input**: Design documents from `specs/009-fg06-language/`  
**Prerequisites**: [spec.md](spec.md), [plan.md](plan.md)  
**Jira References**: `SCRUM-70` (Spec Kit — Khoa), `SCRUM-72` (Speech Metrics — Khoa), `SCRUM-75` (Language Coach — Tuấn / reassignable), `SCRUM-73` / `SCRUM-74` (Backend — Tài), `SCRUM-79` (UI — Triết), `SCRUM-84` (AI Tests — Tuấn)

---

## Phase 1: User Story 1 — Deterministic Speech Metrics (`SCRUM-72` — Owner: Khoa)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Goal**: Compute reproducible speaking metrics from finalized segments and word timings with `null` fallback on insufficient data.  
**Independent Test**: Run `pytest tests/unit/test_speech_metrics.py` across normal, short, silent, and overlapping speech fixtures.

- [ ] **T001** [US1] Implement `workers/transcription/metrics.py` computing `words`, `words_per_minute` (excluding silences `> 2000 ms`), `fillers_per_100_words` (with context rules for `"like"`/`"so"`), `pauses` (`>= 800 ms`), `longest_pause_ms`, `talk_share`, `lexical_diversity` (MATTR window 50), and `words_per_sentence`.
- [ ] **T002** [US1] Add explicit `None` (`null`) guards in `metrics.py` when speech is absent, timing is invalid, or word count is below the MATTR window (`50`), ensuring `0` is never emitted as a placeholder.
- [ ] **T003** [P] [US1] Write `tests/unit/test_speech_metrics.py` verifying formulas, filler disambiguation, overlap track isolation, and `None` boundary cases.

---

## Phase 2: User Story 2 — AI Language Coach & Grounding Guard (`SCRUM-75`)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Goal**: Generate CEFR-scaled language notes and 4 dimension scores strictly grounded in verbatim transcript lines.  
**Independent Test**: Run `pytest tests/unit/test_analysis_coach_contracts.py tests/unit/test_analysis_engine.py` using fake `LLMAdapter` (plus one real-provider smoke run).

- [ ] **T004** [P] [US2] Define Pydantic schemas in `workers/analysis/models.py` matching `web/contract/feedback.json` (`language.status`, `metrics`, `notes`, `scores`).
- [ ] **T005** [P] [US2] Author CEFR-aware prompts (`A2`–`C1`) and untrusted-data delimiters in `workers/analysis/prompts.py`.
- [ ] **T006** [US2] Implement `workers/analysis/coaches.py` (the scores are in `workers/analysis/judging.py`):
  - Filter out `flagged: true` segments and reject notes targeting `unclear` character spans.
  - Chunk speaker turns (~300 words) and invoke `LLMAdapter.complete_json()` with 1 schema-repair retry before marking `UNAVAILABLE`.
  - Validate every note via `ground_feedback()` (`api/app/domain/grounding.py`) for exact letter-for-letter matching.
  - Clamp scores (`GRAMMAR`, `VOCABULARY`, `FLUENCY`, `CLARITY`) to `[0, 100]` and enforce CEFR note caps (`3`/`5`/`7`/`10`).
- [ ] **T007** [P] [US2] Write `tests/unit/test_analysis_coach_contracts.py` and `tests/unit/test_analysis_engine.py` covering verbatim grounding, cross-speaker rejection, flagged/unclear exclusion, CEFR note caps, schema-repair retry, and prompt-injection resistance.

---

## Phase 3: User Story 3 — Backend Persistence, Isolation & Contract Verification (`SCRUM-73`, `SCRUM-74`, `SCRUM-79`, `SCRUM-84`)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- [ ] **T008** [US3] *(Backend — Tài, `SCRUM-73`/`74`)* Persist the finished report of each participant in `feedback_reports` and expose only the caller's own `language` block in `GET /api/v1/rooms/{id}/feedback` (plus `GET /api/v1/me/progress` aggregation of grounded, non-flagged recurring note kinds).
- [ ] **T009** [US3] *(Frontend — Triết, `SCRUM-79`)* Verify Language tab rendering (metrics, notes, 4 scores, `UNAVAILABLE` state, retry flow) via `npm run check:contract` against the real API.
- [ ] **T010** [US3] Execute golden-set evaluation with a real `LLMAdapter` provider and log results in `docs/pa5/test_cases/tuan_ai_analysis.md` (`SCRUM-84`).

---

## Dependencies & Execution Order
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. **T001–T003** (`SCRUM-72` deterministic metrics) depend only on `WordTiming` structures and can be built and merged immediately after `SCRUM-70`.
2. **T004–T007** (`SCRUM-75` Language Coach) build on `api/app/adapters/llm.py`, `api/app/domain/grounding.py`, and T001 metrics.
3. **T008–T010** integrate Language Coach outputs into the backend report API, frontend UI (`npm run check:contract`), and PA5 Part A test execution.
