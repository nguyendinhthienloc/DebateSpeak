# Tasks: FG-05 Speech-to-Text & Speaker Attribution

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Input**: Design documents from `specs/008-fg05-transcription/`  
**Prerequisites**: [spec.md](spec.md), [plan.md](plan.md)  
**Jira References**: `SCRUM-70` (Spec Kit — Khoa), `SCRUM-72` (Transcription Worker — Khoa), `SCRUM-73` / `SCRUM-74` (Backend — Tài), `SCRUM-78` (Frontend — Triết), `SCRUM-83` (Test Cases — Khoa)

---

## Phase 1: Foundational Worker & Pipeline Hardening (`SCRUM-72` — Owner: Khoa)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- [ ] **T001** Update `workers/audio_pipeline.py` to remove silent fallback to `LocalMockSTTAdapter` in live room mode and preserve `None` confidence without fabricating `0.95`.
- [ ] **T002** [P] Add `workers/transcription/__init__.py` and environment configuration loader reading `LIVEKIT_*` and `STT_*` without hardcoded paths or secrets.
- [ ] **T003** [P] Implement `workers/transcription/vad.py` wrapping Silero VAD for 16 kHz mono PCM16 framing, speech/silence detection, and pause interval extraction (`>= 800 ms`).

---

## Phase 2: User Story 1 — Live Captions & Per-Track Streaming (`SCRUM-72` — Owner: Khoa)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Goal**: Stream live, speaker-attributed partial and final captions from a hidden LiveKit participant.  
**Independent Test**: Connect worker to a test room (or mocked LiveKit track events) and verify `caption` DataPackets carry `{user_id, segment, text, final}` with isolated speaker identities.

- [ ] **T004** [US1] Implement cloud streaming `STTAdapter` (plus optional `faster-whisper` local fallback) in `workers/transcription/stt_providers.py`, preserving filler tokens (`uh`, `um`, `like`).
- [ ] **T005** [US1] Implement `workers/transcription/agent.py` to join consented `LIVE` rooms as a hidden (`hidden: true`), subscribe-only participant and bind each `on_track_subscribed` event to an isolated `SpeakerAudioTrack`.
- [ ] **T006** [US1] Implement `workers/transcription/publisher.py` to emit `{ "user_id", "segment", "text", "final" }` JSON messages on LiveKit data topic `caption` with per-speaker monotonic `segment` numbers.
- [ ] **T007** [US1] Handle STT failure gracefully in `agent.py` / `publisher.py` (never invent text, keep audio room alive, report transcript unavailable on unrecoverable failure).

---

## Phase 3: User Story 2 — Idempotent Persistence & Transcript API (`SCRUM-73` — Owner: Tài; Worker Client — Khoa)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Goal**: Persist finalized `SPOKEN` segments idempotently and serve full transcripts without leaking into typed turns.  
**Independent Test**: Re-send identical `(session_id, speaker_id, seq)` segment and verify 1 row in `transcript_segments`; verify `GET /rooms/{id}/turns` excludes `SPOKEN`.

- [ ] **T008** [US2] In `workers/transcription/publisher.py`, forward finalized segments (`is_final=True`) with `seq`, `at_ms`, `words`, and `unclear` spans to Backend internal ingestion API / Redis stream.
- [ ] **T009** [US2] *(Backend — Tài, `SCRUM-73`)* Ensure `transcript_segments.text` supports unlimited `TEXT` (> 500 chars), enforce unique `(session_id, speaker_id, seq)` upsert, and filter `GET /api/v1/rooms/{id}/turns` to `source = 'TYPED'`.
- [ ] **T010** [US2] *(Backend — Tài, `SCRUM-73`/`74`)* Implement `GET /api/v1/rooms/{id}/transcript` returning `COMPLETE`/`PARTIAL`/`PROCESSING`, participants, and chronological `SPOKEN` + `TYPED` lines with participant auth check (`403`/`404`).

---

## Phase 4: User Story 3 — Mis-Transcription Flagging, Export & Verification (`SCRUM-74`, `SCRUM-78`, `SCRUM-83`)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- [ ] **T011** [US3] *(Backend — Tài, `SCRUM-74`)* Implement `PUT` and `DELETE /api/v1/rooms/{id}/transcript/{line_id}/flag` restricted to the speaker of that `SPOKEN` line (`403` for opponent/stranger).
- [ ] **T012** [US3] *(Frontend — Triết, `SCRUM-78`)* Verify live stage captions, transcript viewer, flag button, and text/Markdown export against live backend (`npm run check:contract`).
- [ ] **T013** [P] Write unit and integration tests in `tests/unit/test_transcription_worker.py` covering overlap, reconnect, STT failover without fabrication, and `unclear` spans (`SCRUM-72` / `SCRUM-83`).
- [ ] **T014** Author and execute `docs/pa5/test_cases/khoa_stt_pipeline.md` (≥ 10 cases anchored on `UC-05-01`) with refinement log and execution results (`SCRUM-83`).

---

## Dependencies & Execution Order
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. **T001–T003** (pipeline cleanup + VAD) can run immediately after `SCRUM-70` PR merges.
2. **T004–T007** depend on T001–T003 and deliver live captions independently of backend DB persistence.
3. **T008–T010** connect the worker to Tài's `SCRUM-73` backend ingestion and `GET /transcript`.
4. **T011–T014** close the loop with flagging, `npm run check:contract`, pytest, and `SCRUM-83` test execution.
