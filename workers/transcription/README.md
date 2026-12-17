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
