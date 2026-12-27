# AI Usage Report — PA5 — Nguyễn Anh Khoa

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Role: AI Audio & Speech Pipeline Lead

<!-- Only the owner edits this file. Write in English. Replace every [bracket] and delete the example row.
     Record only what really happened. Never paste API keys, passwords or personal data.
     Tuấn merges the five files into docs/pa5/AI_USAGE_REPORT.md (SCRUM-88). -->

## 1. Usage log
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

One row per task. If you used no AI for a task, write "None" under Tool.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-07 | Antigravity (Gemini) | SCRUM-70, PR #119 | Suggested outline ideas and phrasing for `specs/008-fg05-transcription/` and `specs/009-fg06-language/` | Rewrote acceptance criteria to match our actual Spring Boot port (`8000`), LiveKit hidden-participant rules, and strict grounding contracts | Ran `.specify/scripts/powershell/check-prerequisites.ps1` and reviewed every spec section manually |
| 2026-12-07 – 2026-12-22 | Antigravity (Gemini), Codex | SCRUM-72, PR #120 | Suggested structural patterns for VAD chunking, filler-word context rules, and `STTAdapter` provider wrappers | Implemented and refactored the full worker runtime, removed any silent `LocalMockSTTAdapter` fallback in live rooms, fixed filler regex double-counting, and owned all backend ingestion wiring | Executed `pytest` (`test_audio_pipeline.py`, `test_transcription_worker.py`, `test_speech_metrics.py`) and verified streaming over loopback sockets |
| 2026-12-08 – 2026-12-22 | Antigravity (Gemini) | SCRUM-83 | Suggested test-case table structure and edge-case ideas for `docs/pa5/test_cases/khoa_stt_pipeline.md` | Authored the refinement log against `UC-05-01`/`UC-06-02`, mapped every case to real test functions, and removed unverified claims | Executed the full unit suite and recorded real pass/fail and blocker evidence |
| 2026-12-22 | Codex | SCRUM-90 | Suggested diff checklists across PA4 C4 diagrams and `README.md` | Manually audited `RoomController`, `workers/transcription/`, and `web/API_CONTRACT.md` to mark only verified runtime paths and distinguish streaming vs buffered providers | Cross-checked diagrams against merged code and verified Markdown formatting |
| 2026-12-22 – 2026-12-23 | Codex | SCRUM-73, SCRUM-74, SCRUM-82, E2E | Suggested troubleshooting ideas for HTTP/1.1 analysis dispatch and authenticated polling | Diagnosed, implemented, and tested all Spring Boot + worker + Playwright integration fixes myself | Ran Maven tests, Python tests, and local end-to-end pipeline verification |

## 2. Key prompts
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Two or three prompts that mattered most.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Summarize PA5 requirements and list remaining tasks for FG-05/06 based on the repo specs and API contract." | Produced an initial task checklist and pointed out contract gaps (`hidden: true`, `null` metrics). | Edited: verified every requirement against `PA5-2026.pdf`, `web/API_CONTRACT.md`, and Jira before acting. |
| "Suggest edge cases for deterministic speech metrics (WPM, MATTR, contextual fillers) and live STT failure handling." | Suggested boundary ideas for `< 50`-word MATTR, `> 2000 ms` silence exclusion, and no-mock failover. | Edited: fixed overlapping filler regexes myself and wrote all final formulas and unit tests. |
| "Identify discrepancies between PA4 C4/spec documents and the current Spring Boot + Python codebase." | Highlighted outdated `[Planned]` tags and mismatched `ready` / `audio-status` routes. | Edited: manually checked every endpoint in `RoomController` before updating documentation. |

## 3. Spec Kit
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- Artifacts I worked on (`specs/...`): `specs/008-fg05-transcription/{spec.md,plan.md,tasks.md,quickstart.md}`, `specs/009-fg06-language/{spec.md,plan.md,tasks.md,quickstart.md}`, and `specs/README.md`.
- What AI generated and what I corrected: AI suggested initial story phrasing and baseline test outlines, while I aligned all ports, `TranscriptSegment` constraints (`TEXT` length and `(session_id, speaker_id, seq)` idempotency), `hidden: true` LiveKit token claims, and `null`-on-insufficient-data rules with our real Spring Boot and React implementation.

## 4. Mistakes and limits
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- Where AI was wrong, and how I found out: An initial AI-suggested regex for counting contextual fillers (`"like"` and `"so"`) double-counted `", like,"` in `"a plan, like, so that"`, which I caught immediately when running `test_filler_context_rules_do_not_penalize_lexical_like_or_so` and fixed myself; AI also initially overlooked environment differences such as Spring Boot port `8000` and HTTP/1.1 analysis dispatch behavior during live integration.
- What I did without AI, and why: I made all architectural decisions, managed Git branching/PR merges across the team, ran local end-to-end audio and LiveKit debugging, and verified every Spring Boot/Python/Playwright check directly because AI cannot observe live WebRTC media, local secrets, or real runtime behavior.

## 5. Confirmation
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Anh Khoa, 2026-12-24
