# Feature Specification: FG-05 Speech-to-Text & Speaker Attribution

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Feature Branch**: `feature/SCRUM-70-speckit-fg05-fg06`  
**Created**: 2026-12-07  
**Feature**: `008-fg05-transcription`  
**Status**: Built in `workers/transcription/`, `api/authify/` and `web/`. The default worker image uses an RMS loudness check for voice detection; Silero VAD runs when it is installed.  
**Target Build**: Build 4 (PA5 Release — FG-05)  
**Companion Docs**: [SOFTWARE_ARCHITECTURE_SPEC.md](../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md) (§7, §13.2, §15, §16), [USE_CASE_SPECIFICATIONS.md](../../docs/requirements/USE_CASE_SPECIFICATIONS.md) (`UC-05-01`–`UC-05-03`), [AGENTS.md](../../AGENTS.md) (§4.3, §4.4, §7, §8).

---

## 1. Executive Summary & Scope
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

FG-05 turns live, per-participant LiveKit WebRTC audio tracks into a near-real-time, deterministically speaker-attributed English transcript (`FR-23` to `FR-27`). Rather than mixing audio and relying on probabilistic speaker diarization, the server-side transcription worker subscribes to each debater's independent microphone track as a **hidden, subscribe-only LiveKit participant**. Partial hypotheses stream to the live stage as captions while finalized utterances—including disfluencies (`uh`, `um`, `like`) and word-level timing/confidence—are persisted idempotently for post-debate review, export, and downstream FG-06–FG-10 analysis.

Mixed-audio diarization fallback (`FR-28`, `UC-05-03`) remains an explicitly out-of-MVP stretch path and is not enabled for Build 4 scoring.

---

## 2. User Scenarios & Acceptance Criteria *(mandatory)*
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

### User Story 1 — Live Speaker-Attributed Captions During Debate (Priority: P1)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

As an authenticated debater in a `LIVE` room with dual consent, I want my own and my opponent's spoken words to appear as near-real-time captions labeled with the exact speaker so I can follow fast spoken turns without misattribution.

**Why this priority**: Live captions and speaker-attributed segments are the foundational input for every downstream PA5 feature (`FG-06` through `FG-10`).

**Independent Test**: Connect two voice participants (or publish two distinct PCM16 tracks) to a `LIVE` room with the transcription worker running; verify partial and final `caption` data messages arrive on topic `caption` from a hidden participant with exact `user_id` attribution.

**Acceptance Scenarios**:

1. **AC-1.1 (Dual-Consent & Hidden Worker Join)**: Given a room transitions to `LIVE` and both participants have confirmed transcription consent, When the worker joins the LiveKit room (room name = `room.id`), Then it joins as a hidden, subscribe-only participant (`hidden: true`, `canPublish: false`, `canPublishData: true`) so clients never mistake the worker for a third debater or partner.
2. **AC-1.2 (Deterministic Track-to-Speaker Binding)**: Given Participant A and Participant B each publish an independent microphone track, When audio frames arrive on Track A and Track B (including simultaneous/overlapping speech), Then each track runs its own `SpeakerAudioTrack` + Silero VAD + `STTAdapter` stream and every emitted caption/segment carries the track's immutable `participant.identity` (`user_id`), never mixing speaker identities.
3. **AC-1.3 (Live Caption Streaming)**: Given speech is detected by Silero VAD, When interim hypotheses and finalized segments arrive from `STTAdapter`, Then the worker publishes JSON payloads `{ "user_id", "segment", "text", "final" }` on LiveKit data channel topic `caption`, where `segment` increments monotonically per `user_id` and `final: true` replaces the prior `final: false` text for that `segment`.
4. **AC-1.4 (Disfluency Preservation)**: Given a learner utters fillers such as `"um"`, `"uh"`, or `"like"`, When normalization segments the utterance, Then disfluency tokens are preserved verbatim rather than stripped, so downstream `FG-06` fluency metrics remain accurate.

---

### User Story 2 — Idempotent Final Segment Persistence & Live/Post-Debate Sync (Priority: P1)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

As a debater finishing a round, I want every finalized spoken segment saved reliably in time order with word timings and uncertainty spans so my transcript is complete, never duplicated on reconnect, and separated from typed turns.

**Why this priority**: Downstream `FG-06`–`FG-10` analysis quotes finalized lines by `line_id`; missing or duplicated lines corrupt the entire learning report.

**Independent Test**: Replay an identical `(session_id, speaker_id, seq)` final segment payload twice to the backend ingestion contract and verify a single `SPOKEN` row is stored, while `GET /api/v1/rooms/{id}/turns` returns `TYPED` lines only and `GET /api/v1/rooms/{id}/transcript` returns combined chronological lines.

**Acceptance Scenarios**:

1. **AC-2.1 (Final-Only Idempotent Persistence)**: Given `STTAdapter` emits `is_final: false` and then `is_final: true`, When the worker forwards updates to the backend, Then partial hypotheses are never persisted to PostgreSQL and finalized segments are upserted idempotently by `(session_id, speaker_id, seq)` with `source = "SPOKEN"`, `at_ms`, `words` (timings + confidence), and `unclear` character intervals for words below the confidence threshold.
2. **AC-2.2 (Long Utterance Support)**: Given a speaker delivers a long uninterrupted turn exceeding 500 characters, When the finalized segment is persisted, Then storage succeeds without truncation or 500-character overflow errors (unlike typed turns which remain capped at 500 characters).
3. **AC-2.3 (Source Isolation on Endpoints)**: Given a room contains both `TYPED` and `SPOKEN` segments, When a client calls `GET /api/v1/rooms/{id}/turns`, Then only `source = "TYPED"` rows are returned; When a participant calls `GET /api/v1/rooms/{id}/transcript` on an `ENDED` room, Then `SPOKEN` and `TYPED` lines are returned together in ascending `at_ms` order.
4. **AC-2.4 (Participant Authorization)**: Given a signed-in user who is not a participant in room `{id}`, When they call `GET /api/v1/rooms/{id}/transcript`, Then the API returns `403` (or `404` consistent with room privacy rules) with zero transcript content leaked.

---

### User Story 3 — Mis-Transcription Flagging & Transcript Export (Priority: P2)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

As a learner reviewing my finished debate transcript, I want to flag my own mis-transcribed spoken lines and export the transcript as text or Markdown so inaccurate ASR output is not used to criticize my English and I can review offline.

**Why this priority**: Protects learner dignity (`AGENTS.md` §7) when automatic speech recognition makes mistakes on accented or noisy speech.

**Independent Test**: Call `PUT /api/v1/rooms/{id}/transcript/{line_id}/flag` as the line's speaker, verify `flagged: true` is returned and persisted, verify the opponent receives `403` if attempting to flag someone else's line, and verify export downloads plain text/Markdown.

**Acceptance Scenarios**:

1. **AC-3.1 (Speaker-Only Flagging)**: Given an `ENDED` debate with `SPOKEN` lines, When the speaker of `line_id` calls `PUT /api/v1/rooms/{id}/transcript/{line_id}/flag` (or `DELETE` to unflag), Then `flagged` toggles to `true` (or `false`) and the updated line is returned; When the opponent or a non-participant attempts to flag `line_id`, Then the API returns `403 Forbidden`.
2. **AC-3.2 (Downstream Exclusion of Flagged Lines)**: Given a `SPOKEN` line has `flagged: true`, When post-debate analysis or retry runs, Then all feedback quoting that line is excluded/withheld and the line is omitted from new analysis runs.
3. **AC-3.3 (Export Integrity)**: Given a participant opens the finished transcript, When they export as `.txt` or `.md`, Then the export includes speaker labels, timestamps, recognition caveats, and flagged markers, and never includes raw audio, session tokens, or unescaped markup.

---

### Edge Cases & Failure Handling
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- **Where a Line Ends (live provider)**: The provider sends a spoken sentence in pieces. The worker joins them, and one line is one stretch of speech. A line ends at a pause of 0.8 seconds when its sentence is finished, and at 2 seconds when it is not (no `.`, `?` or `!` at the end, or `...`). A line of 30 words or more ends with its sentence without a pause, and no line grows after it reaches 60 words. Until then the caption shows the whole line so far with `final: false`. When the connection drops or the debate ends normally, the open line is saved as it is.
- **STT Provider Failure in Live Room (No Fabricated Speech)**: If the primary cloud `STTAdapter` fails or times out and no real local STT fallback (e.g., `faster-whisper`) is configured/healthy, the worker **must not** fall back to `LocalMockSTTAdapter` or emit fabricated text/confidence (`0.95`). It must log the failure, preserve live WebRTC audio between debaters, persist no invented lines, and mark transcript status `UNAVAILABLE` / `PARTIAL`. For a live provider the worker connects again until the room ends, waiting 0.5, 1, 2 and then 5 seconds between tries. Meanwhile it keeps the newest 5 seconds of sound in memory, reports the room as interrupted, and the stage shows "Not transcribing". Sound that was sent once is never sent again. When a finished line cannot be saved after three tries, the worker starts the room job again with the sequence numbers the API holds. Before that, the other microphone has up to 6 seconds to finish its sentence, as after a normal end.
- **Overlapping Speech**: Both tracks are processed concurrently in isolated asyncio tasks; overlap does not block either stream or merge attribution.
- **Speaker Reconnect / Track Republish**: If a debater drops and reconnects within the 60s grace period (`FR-15`), a new track subscription resumes `segment` numbering without duplicating earlier finalized segments.
- **Normal End**: When a debate ends by `TIMER`, `MANUAL`, `CONCEDED` or `DISCONNECT`, its assignment has the status `ENDING` for 8 seconds. The worker stops listening, lets the provider finish what it was sent, and has up to 6 seconds to save the last lines. It never starts a job for an `ENDING` room. The API accepts lines that start before the end and refuses the rest with `409`. Until those 8 seconds are over the transcript is `PROCESSING`, and analysis of a voice debate waits until 10 seconds after the end.
- **Consent Withdrawal or Moderated End**: When a moderator ends the debate (`MODERATED`), a participant loses consent, or the room is missing from the assignments for any other reason, the worker stops at once: it closes the STT streams without asking for a last result, saves nothing more, disconnects from LiveKit, and discards all raw PCM audio from memory.

---

## 3. Requirements & Data Contracts *(mandatory)*
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

### Functional Requirements
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- **FR-05-01**: Transcription worker MUST join consented `LIVE` rooms as a hidden, subscribe-only LiveKit participant and open one isolated `STTStream` per voice track (`FR-24`).
- **FR-05-02**: Worker MUST segment audio with Silero VAD, track speech/silence boundaries, and preserve filler tokens (`FR-23`, §7.2).
- **FR-05-03**: Worker MUST stream `{"user_id","segment","text","final"}` payloads over LiveKit data topic `caption` (`FR-26`).
- **FR-05-04**: Backend MUST persist finalized spoken segments idempotently by `(session_id, speaker_id, seq)` with `source = "SPOKEN"`, `at_ms`, `words`, `unclear` spans, and `flagged` boolean (`FR-25`).
- **FR-05-05**: Backend MUST expose `GET /api/v1/rooms/{id}/transcript`, `PUT /api/v1/rooms/{id}/transcript/{line_id}/flag`, and `DELETE /api/v1/rooms/{id}/transcript/{line_id}/flag` with participant/speaker authorization (`FR-27`).
- **FR-05-06**: Worker MUST NEVER persist raw audio or substitute `LocalMockSTTAdapter` synthetic text during live rooms (`AGENTS.md` §7, §8).

### Key Entities & JSON Shapes
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. **LiveKit Caption Message** (Data channel topic `caption`, from hidden worker):
   ```json
   {
     "user_id": "user-uuid",
     "segment": 1,
     "text": "I think cars make the centre loud and dirty.",
     "final": true
   }
   ```
2. **`TranscriptSegment` (PostgreSQL, `transcript_segments`)**: `id` (UUID), `room_id`, `user_id` (the speaker), `seq` (unique in the room), `source` (`SPOKEN` | `TYPED`), `text` (`TEXT`, > 500 chars supported for `SPOKEN`), `at_ms`. Spoken lines also have `session_id`, `speaker_seq` (the `seq` that the worker sends; unique with `session_id, user_id`), `words` (list of `{word, start_ms, end_ms, confidence}`) and `unclear` (list of `[start_char, end_char]`), both as JSON in text columns. `flagged` (bool, empty means `false`).
3. **`GET /api/v1/rooms/{id}/transcript` Response** (aligned with `web/contract/transcript.json`):
   `{ "status": "COMPLETE" | "PARTIAL" | "PROCESSING", "motion": string, "started_at": ISO8601, "participants": [{"user_id", "display_name", "side"}], "lines": [{"id", "user_id", "at_ms", "source", "text", "unclear"?, "flagged"?}] }`.

---

## 4. Baseline Test Cases (Generated for Part A Review & Refinement)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

These baseline cases feed `SCRUM-83` (`docs/pa5/test_cases/khoa_stt_pipeline.md`, anchor `UC-05-01`) for human review and negative-flow refinement:

| Baseline ID | Mapped AC | Scenario | Expected Result |
|---|---|---|---|
| BL-05-01 | AC-1.1 | Worker joins a `LIVE` room with dual consent | Joins as hidden participant; does not appear as a third debater in UI |
| BL-05-02 | AC-1.2 | Debater A and Debater B speak on separate tracks | Segments emitted for Track A have `user_id = A`; Track B have `user_id = B` |
| BL-05-03 | AC-1.2 | Simultaneous overlapping speech on Track A and B | Both streams emit independent segments without speaker cross-talk |
| BL-05-04 | AC-1.3 | Interim hypothesis followed by final result | `final: false` updates same `segment` on `caption`; `final: true` finalizes it |
| BL-05-05 | AC-1.4 | Utterance contains `"um"` and `"like"` | Finalized text retains `"um"` and `"like"` verbatim |
| BL-05-06 | AC-2.1 | Duplicate final segment `(session_id, speaker_id, seq)` delivered twice | Database stores exactly one row; no duplicate transcript line |
| BL-05-07 | AC-2.2 | Spoken final segment has 850 characters | Persists without 500-char limit error |
| BL-05-08 | Edge | Primary STT raises connection timeout during live debate | Audio call continues uninterrupted; no mock text saved; status reflects failure |
| BL-05-09 | Edge | Debater disconnects and reconnects within 60s | New track attaches cleanly; `seq` continues monotonically |
| BL-05-10 | AC-3.1 | Speaker flags own `SPOKEN` line; opponent tries to flag same line | Speaker gets `200` (`flagged: true`); opponent gets `403` |

---

## 5. Success Criteria & Assumptions
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

### Measurable Outcomes
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- **SC-001 (Attribution)**: 100% deterministic speaker attribution across per-participant tracks (`0` cross-speaker label swaps in automated and two-browser runs).
- **SC-002 (Caption Latency)**: Live `caption` updates reach connected browsers within 2.5 seconds of utterance end under normal broadband with cloud streaming STT.
- **SC-003 (Zero Fabrication)**: `0` synthetic/mock lines persisted when live STT providers fail or time out.
- **SC-004 (Idempotency)**: `0` duplicate `SPOKEN` lines after reconnects or repeated delivery of identical `(session_id, speaker_id, seq)`.

### Assumptions
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- LiveKit Cloud (or local containerized LiveKit server) provides independent audio tracks keyed by `participant.identity = user_id` (`007-fg04-audio`).
- Backend schema and endpoints (`SCRUM-73`, `SCRUM-74`) own PostgreSQL persistence for `transcript_segments` and REST exposure of `/transcript` and `/flag`.
- `web/API_CONTRACT.md` Question 6 shapes represent the frontend expectation pending backend confirmation by Tài.
