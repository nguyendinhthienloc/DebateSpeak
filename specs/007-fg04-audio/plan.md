# Implementation Plan: FG-04 Real-Time Audio Communication
*Performed: Nguyễn Anh Khoa (24125058) | Reviewed: Trần Lê Anh Tuấn (24125107) | Edited: Nguyễn Anh Khoa (24125058)*

Target Feature: `007-fg04-audio`  
Branch: `feature/SCRUM-62-fg04-livekit-token-api` (Backend) & `feature/SCRUM-63-fg04-livekit-frontend` (Frontend)  
Status: PA4 plan with PA5 contract corrections (Build 3)

---

## 1. Architecture & Component Decomposition

FG-04 integrates WebRTC audio routing across 3 primary components:

1. **Backend Token Service (`api/authify/`)**:
   - `RoomService.liveKitToken`: Signs the JWT (HS256) with `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. No LiveKit server SDK is used.
   - `RoomController`: Endpoint `POST /api/v1/rooms/{id}/token` enforcing room membership.
2. **Frontend Media Client (`web/src/`)**:
   - SDK: `livekit-client`.
   - `web/src/pages/rooms/LiveStage.tsx`: Renders the two speakers, the active speaker mark and the mute/unmute button.
   - `web/src/pages/rooms/AudioPanel.tsx`: Device pickers, audio level meter and mute/unmute button. `AgreeView.tsx` has the consent and the microphone test.
   - `web/src/rooms/debateAudio.ts`: LiveKit client wrapper encapsulating room connection, track publishing, and disconnection handlers.
3. **Audio Worker Ingestion (`api/app/`, `workers/`)**:
   - `run_livekit_room_agent` in `workers/transcription/agent.py`: Python worker subscribing to server-side audio tracks and streaming frames to `STTAdapter`.

---

## 2. Technical Invariants & Security Enforcements

* **Zero Leaked Secrets (AGENTS.md §2)**: LiveKit API secret is strictly injected via environment variable `LIVEKIT_API_SECRET`. Never bundled in frontend code.
* **Ephemeral Tokens**: LiveKit JWT tokens expire after 300 seconds.
* **Audio Track Isolation**: Audio tracks are published as mono Opus with `echoCancellation: true`, `noiseSuppression: true`, and `autoGainControl: true`.

---

## 3. Testing & Verification Strategy

1. **Backend Unit Tests**:
   - Valid JWT token signing and claims verification.
   - Unauthorized user rejection (HTTP 403) when requesting a token for a room they are not enrolled in.
2. **Frontend Component Tests**:
   - Microphone consent modal state.
   - Active speaker highlighting when `onActiveSpeakersChanged` emits participant identity.
3. **LiveKit End-to-End Test**:
   - Two client instances connect to the same room UUID, publish audio, and verify bidirectional track delivery.
