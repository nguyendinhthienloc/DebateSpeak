# Implementation Plan: FG-05 Speech-to-Text & Speaker Attribution

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

**Branch**: `feature/SCRUM-70-speckit-fg05-fg06` (Implementation on `feature/SCRUM-72-*`) | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)  
**Target Feature**: `008-fg05-transcription` | **Jira**: `SCRUM-70` (Spec), `SCRUM-72` (Worker), `SCRUM-73` (Backend Sync), `SCRUM-78` (UI)

---

## 1. Summary
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Build the server-side live transcription worker in Python (`workers/transcription/`) using the `livekit` Python SDK, Silero VAD, and the `STTAdapter` protocol (`api/app/adapters/stt.py`), integrated with the Spring Boot backend (`api/authify/`, `SCRUM-73`) and React live stage (`web/src/`, `SCRUM-78`).

```mermaid
sequenceDiagram
    participant DebaterA as Debater A Browser
    participant LK as LiveKit SFU
    participant Worker as Python Worker (Hidden)
    participant STT as Cloud STTAdapter
    participant API as Spring Boot + Postgres

    DebaterA->>LK: Publish audio track (identity=userA)
    LK-->>Worker: on_track_subscribed(track, userA)
    Worker->>Worker: Silero VAD (speech/silence)
    Worker->>STT: send_audio(pcm16)
    STT-->>Worker: STTEvent(is_final=false)
    Worker->>LK: DataPacket topic="caption" {user_id, segment, text, final:false}
    LK-->>DebaterA: Render live caption
    STT-->>Worker: STTEvent(is_final=true, words, confidence)
    Worker->>LK: DataPacket topic="caption" {..., final:true}
    Worker->>API: Persist final segment (session_id, speaker_id, seq)
```

---

## 2. Technical Context
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

- **Language / Runtime**: Python 3.11+ (workers & STT adapters), Java 17 / Spring Boot (backend API), TypeScript / React (frontend).
- **Primary Dependencies**: `livekit`, `httpx`, `websockets`, `pydantic` v2. Silero uses `silero-vad` and Torch when installed. The base image uses the RMS fallback.
- **Storage**: PostgreSQL 16 (`transcript_segments` table); Redis 7 (job queue / room events). Raw PCM audio is never stored on disk or DB.
- **Testing**: `pytest` + `pytest-asyncio` (unit & mocked track/STT tests), `ruff` (lint + format), JUnit/MockMvc (`api/authify/`), Playwright (`web/tests/`).
- **Constraints**:
  - Zero hardcoded absolute paths (`AGENTS.md` §1).
  - Secrets (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `STT_PROVIDER`, `STT_API_KEY`, `STT_MODEL`) injected via environment variables only (`.env.example`).
  - No `LocalMockSTTAdapter` fallback in live production/staging rooms; failover only to a real configured fallback adapter or mark `UNAVAILABLE`.

---

## 3. Constitution & Invariant Check
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

| Gate | Requirement | Design Compliance |
|---|---|---|
| Portability (`§1`) | No absolute paths | Relative imports (`workers.*`, `app.*`) and env config only |
| Secrets (`§2`) | No `.env` or API keys in VCS | Keys read via env vars; `.env.example` already defines `STT_*`, `LIVEKIT_*` |
| Dual-Consent (`§5`) | Never transcribe unconsented rooms | Worker only joins `LIVE` rooms with recorded dual-consent; leaves on `ENDED`/`CANCELLED` |
| Attribution (`§4.3`) | Deterministic per-track speaker ID | `AudioPipelineManager` creates one `SpeakerAudioTrack` per `(participant_identity, track_sid)` |
| Honesty (`§8`) | No fabricated transcripts | Remove silent fallback to `LocalMockSTTAdapter` in live worker path; pass explicit `unclear` spans |

---

## 4. Project Structure
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

### Documentation (`specs/008-fg05-transcription/`)
```text
specs/008-fg05-transcription/
├── spec.md          # Requirements, user stories, contracts, baseline test cases
├── plan.md          # Architecture, sequence, and module boundaries
├── tasks.md         # Actionable implementation checklist mapped to Jira
└── quickstart.md    # Local verification steps for worker & transcript flow
```

### Source Code Layout
```text
api/app/adapters/
└── stt.py                         # Existing STTAdapter, STTStream, STTEvent, WordTiming, LocalMockSTTAdapter

workers/
├── audio_pipeline.py              # Existing SpeakerAudioTrack & AudioPipelineManager (to refine for live mode)
├── health.py                      # Worker health check
└── transcription/                 # New FG-05 worker package (SCRUM-72)
    ├── __init__.py
    ├── agent.py                   # LiveKit hidden participant room session & track subscriber
    ├── vad.py                     # Silero VAD frame chunker & silence/pause boundary detector
    ├── stt_providers.py           # Cloud streaming STTAdapter + optional local faster-whisper fallback
    └── publisher.py               # LiveKit "caption" DataPacket emitter & backend ingestion client

tests/unit/
├── test_audio_pipeline.py         # Existing pipeline attribution tests
└── test_transcription_worker.py   # New VAD, caption, failover, and idempotent payload tests (SCRUM-72 / SCRUM-83)
```

---

## 5. Key Design Decisions & Module Responsibilities
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. **Refining `workers/audio_pipeline.py` (Honesty Fix)**:
   - Make `fallback_adapter` explicit and optional (`None` by default in live room mode instead of defaulting to `LocalMockSTTAdapter`).
   - Do not synthesize `confidence = 0.95` when `STTEvent.confidence` is `None`; keep `None` or compute word-confidence spans accurately to populate `unclear: [[start, end], ...]`.
2. **Silero VAD Integration (`workers/transcription/vad.py`)**:
   - Resample/frame incoming WebRTC audio to 16 kHz mono PCM16.
   - Track speech onset and silence intervals (`>= 800 ms` pauses and `> 2000 ms` turn breaks) so `FG-06` speech metrics receive accurate pause boundaries alongside STT word timings.
3. **Hidden Participant & `caption` Channel (`workers/transcription/agent.py`, `publisher.py`)**:
   - Mint or receive a worker LiveKit token with `hidden: true`, `canSubscribe: true`, `canPublish: false`, `canPublishData: true`.
   - Maintain a per-speaker `segment` counter (`1, 2, 3...`), publishing partial and final JSON to topic `caption` and forwarding finalized segments (`is_final=True`) to the Spring Boot internal ingestion endpoint (or Redis stream) with `(session_id, speaker_id, seq)` idempotency key.
4. **Backend & Frontend Integration Boundaries**:
   - **Backend (`SCRUM-73`, `SCRUM-74` — Tài)**: `transcript_segments` table (`TEXT` column for `text`, `source` in `{SPOKEN, TYPED}`, unique `(session_id, speaker_id, seq)`), `GET /rooms/{id}/turns` filtered to `TYPED`, `GET /rooms/{id}/transcript`, and `PUT/DELETE /rooms/{id}/transcript/{line_id}/flag`.
   - **Frontend (`SCRUM-78` — Triết)**: Must consume `caption` data messages from hidden participant and `GET /rooms/{id}/transcript` per `web/API_CONTRACT.md`; verify live integration using `npm run check:contract`.


## Worker lifecycle acceptance

Verify an authenticated snapshot admits exactly two consenting LIVE voice seats, rejects malformed records, and cancels on lost authorization. Bounded audio windows must finalize during a debate. On revocation discard unsubmitted audio without calling the provider again. Test cancellation separately from normal track closure.

For streaming STT test the full duplex transport against a loopback service. Confirm an interim caption before microphone closure, word offsets relative to the room, final-only persistence and cancellation cleanup.


## SCRUM-73 audio integration

Use the SCRUM-72 snapshot and final ingestion contract. Verify zero assignments before dual voice readiness, stable next_seq cursors after reconnection, rejection of unknown speakers and late writes, typed-only turns, ordered transcript access and separation from analysis failures.

For a local media integration test, join two isolated RTC clients using Spring tokens, publish distinct synthetic tones, and require both clients to receive attributed captions. Use loopback services and a disposable PostgreSQL database. Never open the host microphone.

The RTC test must reconnect one speaker using a fresh Spring token and a new microphone track. Require the recovered final to use sequence 2, preserve sequence 1 for the other participant, and return exactly three distinct stored lines.
