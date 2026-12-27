# FG-05 Transcription Worker & Backend Ingestion Contract (`SCRUM-72` <-> `SCRUM-73`)

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Anh Khoa (24125058)*

This contract connects the Python live transcription worker (`workers/transcription/`, `SCRUM-72`) to Tài's Spring Boot backend (`api/authify/`, `SCRUM-73`) without adding a Redis consumer dependency to `api/authify/pom.xml`.

---

## 1. LiveKit Worker Join (`hidden: true`)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Anh Khoa (24125058)*

- The worker joins LiveKit room `room_id` (`room.getId().toString()`, matching `RoomService.liveKitToken`) using an HS256 JWT minted from `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` with:
  - `video.roomJoin = true`, `video.hidden = true`, `video.canSubscribe = true`, `video.canPublish = false`, `video.canPublishData = true`.
- Live captions are broadcast on LiveKit data channel topic **`caption`** with JSON:
  ```json
  { "user_id": "<uuid>", "segment": 1, "text": "I think...", "final": false }
  ```

---

## 2. Internal Final Transcript Ingestion Endpoint (for `SCRUM-73`)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Anh Khoa (24125058)*

When `STTAdapter` emits a finalized segment (`is_final = true`), `HttpTranscriptSink` sends:

- **Method & Path:** `POST /api/v1/internal/rooms/{roomId}/transcript/segments`
- **Header:** `X-Internal-Secret: <INTERNAL_WORKER_SECRET>` (validated against `app.internal-worker-secret` / `INTERNAL_WORKER_SECRET`; return `401`/`403` on mismatch; keep `/api/v1/internal/**` excluded from user Bearer JWT filter and protected by this shared secret).
- **Request Body:**
  ```json
  {
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "room_id": "11111111-1111-1111-1111-111111111111",
    "speaker_id": "22222222-2222-2222-2222-222222222222",
    "seq": 1,
    "source": "SPOKEN",
    "text": "Um, the city can, like, pay for night buses with the parking money.",
    "at_ms": 80000,
    "words": [
      { "word": "Um,", "start_ms": 80000, "end_ms": 80250, "confidence": 0.94 }
    ],
    "unclear": [[53, 60]]
  }
  ```
- **Idempotency & Schema Notes for `TranscriptSegmentEntity`:**
  1. Unique key for `SPOKEN` rows must be `(room_id, user_id, seq)` (or `(session_id, speaker_id, seq)`) — **not** `(room_id, seq)` alone, because Speaker A and Speaker B each count `seq` from `1` independently. On duplicate delivery, return `200 OK` without inserting a second row.
  2. Change `TranscriptSegmentEntity.text` from `length = 500` to `TEXT` (`@Column(nullable = false, columnDefinition = "TEXT")`) so long spoken turns (> 500 chars) persist without truncation.
  3. Filter `GET /api/v1/rooms/{id}/turns` to `source = "TYPED"` only so spoken lines never appear as typed turns.
  4. Persist `words` (`JSONB`/`TEXT`) and `unclear` (`[[start, end], ...]`) plus `flagged` (`boolean`, default `false`) for `GET /api/v1/rooms/{id}/transcript` and `PUT/DELETE /api/v1/rooms/{id}/transcript/{line_id}/flag`.


## 3. Room assignment contract for SCRUM-73

Update the API before this worker: a new worker with an old API transcribes nothing. Run one worker replica. With an empty `STT_PROVIDER` only the process health server runs. For local execution install the API package and RTC dependency with `python -m pip install ./api "livekit>=1,<2" "websockets>=14,<16"`, export the variables listed in `.env.example` and run `python -m workers`. Compose supplies the API hostname. Use matching LiveKit credentials on both services. The base image uses RMS activity detection. For Silero install CPU-compatible Torch, torchaudio and silero-vad in the worker environment and verify that `SileroVADSegmenter().backend` returns `silero` before the room trial. Local fallback requires a separately installed faster-whisper model and package.

Every second, the worker requests `GET /api/v1/internal/transcription/rooms` with `X-Internal-Secret`. Spring must authenticate this request, disable caching, and return a complete JSON list of current assignments. Return an empty list when none are eligible. Example with synthetic IDs:

```json
[{
  "room_id": "11111111-1111-4111-8111-111111111111",
  "session_id": "22222222-2222-4222-8222-222222222222",
  "status": "LIVE",
  "elapsed_ms": 4200,
  "speakers": [
    {"user_id":"33333333-3333-4333-8333-333333333333","stance":"AFFIRMATIVE","input":"VOICE","consent":true,"next_seq":1},
    {"user_id":"44444444-4444-4444-8444-444444444444","stance":"NEGATIVE","input":"VOICE","consent":true,"next_seq":1}
  ]
}]
```

Spring supplies the next durable sequence per speaker, and `elapsed_ms`: the time since the debate started, when the snapshot was made. A length is sent instead of a time of day so that two different clocks cannot shift the lines. The status is `LIVE`, or `ENDING` for 8 seconds after a normal end. For an `ENDING` room the worker stops listening, lets the provider finish, saves the last lines within 6 seconds, and starts no job. Spring refuses lines that start after the end. A missing assignment, any other status, lost consent, a 4xx answer or a malformed snapshot cancels collection at once. When the snapshot cannot be reached (no answer within two seconds, a network error or a 5xx answer), running rooms continue until the last good snapshot is five seconds old. A revoked participant must lose media access at the server immediately. Polling can take up to roughly two seconds to detect a change, or about six if the API stops answering, and cannot recall audio already sent. Also reject new transcript writes after revocation.

Only assigned microphones are subscribed. Captions target those two identities. Deepgram uses a [live WebSocket](https://developers.deepgram.com/reference/speech-to-text/listen-streaming) per microphone, with interim captions and final-only ingestion. The adapter joins the pieces Deepgram sends into whole lines; the rules are in `specs/008-fg05-transcription/spec.md`, "Where a Line Ends". Non-speech frames are replaced with silence. After a provider failure the worker connects again until the room ends, and sends the newest 5 seconds that were not sent yet. An installed fallback takes over instead when there is one. While a room has no working connection, the next poll names it, as in `?interrupted=<room id>`, and Spring answers `captions: "UNAVAILABLE"` to its debaters. For Whisper, audio windows close after 800 ms of quiet or about four seconds of audio. Whisper uses buffered recognition, so provider latency adds to this delay. The final incomplete window is discarded on cancellation. A normal track ending flushes it. Timing is relative to the start of the debate, also after a restart.

This branch provides both endpoints in the Spring API. On deployments missing SCRUM-73, a 404 disables transcription. The process health endpoint alone cannot establish readiness for a live demo.

The health response distinguishes disabled, starting, unavailable, idle and assigned control-plane states. Assigned means the backend requested a job. It does not certify provider success.
