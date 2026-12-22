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
STT_PROVIDER=deepgram
STT_API_KEY=...
STT_MODEL=nova-2
API_BASE_URL=http://localhost:8080/api/v1
INTERNAL_WORKER_SECRET=
```

---

## 2. Automated Unit & Lint Checks
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run from the repository root with the test dependencies installed. The worker suites require SCRUM-72.

```powershell
ruff check api/ workers/ tests/
ruff format --check api/ workers/ tests/
python -m pytest -q tests/unit/test_audio_pipeline.py tests/unit/test_transcription_worker.py tests/unit/test_speech_metrics.py
```

---

## Integration prerequisites

The following checks depend on the frontend checker from `feature/SCRUM-xx-ai-handoff` and the SCRUM-73/74 APIs. Check for `web/scripts/check-contract.mjs` first. Use the configured Spring API address and a test account. Record missing dependencies as blocked. A passing health probe or mock report cannot verify a live debate.

## 3. Contract & Two-Browser Live Verification
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

1. Start the full stack (`docker compose --profile full up`) or run API + web + transcription worker locally.
2. Open two browser sessions, create and join a room, give dual voice consent, and start the debate.
3. Confirm the transcription worker does **not** appear in the participant roster UI (hidden participant) and captions appear on topic `caption` attributed to each speaker.
4. End the debate and run the frontend contract checker from `web/`:
   ```powershell
   npm run check:contract -- --api http://localhost:8080/api/v1 --email <learner-email> --room-id <room-id>
   ```
5. Verify zero `!` warnings on room and transcript payloads.


## Negative and recovery checks

- Before both speakers consent, verify no subscription, caption or transcript write. Repeat after consent withdrawal and room end.
- Overlap two distinct phrases, then reconnect one microphone within 60 seconds. Verify stable speaker identities, increasing final sequence numbers per speaker and no duplicate stored lines.
- Disable the provider in a test environment. Verify that debate audio continues, unavailable transcription is reported and no synthetic sentence appears.
