# Quickstart & Verification Guide: FG-05 Speech-to-Text & Speaker Attribution

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Target Feature: `008-fg05-transcription`

---

## 1. Environment Variables
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Configure `.env` (never commit `.env`) with LiveKit and STT credentials matching `.env.example`:

```env
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
STT_PROVIDER=...
STT_API_KEY=...
STT_MODEL=...
INTERNAL_WORKER_SECRET=...
```

The API and the worker need the same `INTERNAL_WORKER_SECRET`. With `STT_PROVIDER` set, the worker does not start without it.

---

## 2. Automated Unit & Lint Checks
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run from the repository root:

```powershell
ruff check api/ workers/ tests/
ruff format --check api/ workers/ tests/
pytest
```

---

## 3. Contract & Two-Browser Live Verification
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. Start the full stack (`docker compose --profile full up`) or run API + web + transcription worker locally.
2. Open two browser sessions, create and join a room, give dual voice consent, and start the debate.
3. Confirm the transcription worker does **not** appear in the participant roster UI (hidden participant) and captions appear on topic `caption` attributed to each speaker.
4. End the debate and run the frontend contract checker from `web/`:
   ```powershell
   npm run check:contract -- --api http://localhost:8000/api/v1 --email <learner-email> --room-id <room-id>
   ```
5. Verify zero `!` warnings on room and transcript payloads.
