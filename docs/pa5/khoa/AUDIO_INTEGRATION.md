# SCRUM-73 audio integration

Local integration of the SCRUM-72 worker and the Spring room service. This guide covers speech persistence and the handoff to the private analysis service. It does not certify a two-person cloud trial.

## Reproduce from the repository root

Use JDK 21, Python 3.11 or newer, and Docker Desktop or Docker Engine for the RTC run. Install the project test dependencies in a virtual environment.

```sh
python -m pip install -e "api[dev]" "livekit>=1,<2" "websockets>=14,<16"
python scripts/check_speech.py
python scripts/check_speech.py --rtc
```

The first command after installation runs Spring against H2 and feeds two synthetic PCM signals through a local WebSocket recognizer and the Python worker. The test checks overlapping speakers, a new track after restarting the worker, sequence recovery, ordered retrieval and exclusion from typed turns.

The RTC option also starts disposable PostgreSQL 16 and LiveKit containers bound to loopback. Leave TCP ports 7880 and 7881 and UDP port 7882 free. The test uses Spring-issued tokens for two peers and the hidden worker subscribes to their independent synthetic microphones. The local recognizer classifies two tones and returns interim and final events. The first peer then disconnects, obtains a new token and publishes a new track. Both peers must see the next segment numbered 2 for that speaker and the transcript must contain exactly three distinct lines. No actual microphones, external STT keys or cloud accounts are used. Check Maven's test summary for failures or skipped cases. The private analysis receiver is simulated separately to check authorization, retry and idempotent dispatch.

## Live acceptance

1. Use the local `codex/audio-e2e` branch for the integrated web client. The backend-only branch is `codex/SCRUM-73-audio-integration`. Configure the same LiveKit Cloud project for Spring and the Python worker. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `INTERNAL_WORKER_SECRET`, `STT_PROVIDER=deepgram` and `STT_API_KEY` privately. Use an independent random secret for the internal API. Do not expose it to the web bundle.
2. Start the full profile as documented in the [root guide](../../../README.md). Verify the worker has a valid snapshot before starting a room. A status of unavailable indicates a missing endpoint, failed authorization or a timeout.
3. Use separate accounts with explicit consent and VOICE input. The assignment appears after the countdown. Once the worker has polled, open Audio settings and select Show captions in each browser. The availability signal represents polling, not STT provider health. Verify the worker is hidden, each peer receives the right captions and no audio is processed for a typed seat. A participant can end the room to terminate collection. A mute only stops publication. Polling can take roughly two seconds to notice a room change.
4. Finish [TC-05-01-11 and TC-05-01-12](../test_cases/khoa_stt_pipeline.md) with real testers. Check the ended transcript, including overlapping turns and a microphone reconnect. A voice transcript stays PARTIAL because the current worker cannot confirm a fully drained stream at room end.
5. For post-debate analysis, set `ANALYSIS_SERVICE_URL` to the private service origin and configure `ANALYSIS_SERVICE_TOKEN` on both services before starting the debate. Ended sessions are queued only when configured. The dispatcher sends an authenticated PUT keyed by the session UUID, requires evidence from both speakers and stops after five failed attempts. Check the session's `analysis_dispatch` value. ACCEPTED means the service took the job. It does not confirm report completion.

Use a fresh test database or back up an existing development database first. This project uses Hibernate schema update. Existing deployments must widen transcript text to PostgreSQL TEXT and ensure the unique speech key on session, user and speaker sequence is in place. No production database has been migrated by this test.

## Verification record · 2026-12-22

The RTC launcher passed 13 tests with zero skips (8 existing access checks and 5 integration checks). The media test used two isolated SDK clients, a hidden RTC worker, loopback speech recognition, a Spring HTTP server and PostgreSQL 16. Each peer received two initial interim/final pairs and a third pair after one peer rejoined. The resumed speaker continued at sequence 2, the other speaker stayed at sequence 1, and the ended transcript contained three distinct rows. The separate worker restart case used the same Spring interface with direct synthetic PCM. The private analysis receiver first returned 503, then 202, and received the same request on retry.

The 33 targeted Python checks passed. On the combined branch, 31 Playwright live room, caption and transcript tests passed with controlled API and audio fixtures. These tests do not establish real speech recognition quality or complete the two-person manual cases.
