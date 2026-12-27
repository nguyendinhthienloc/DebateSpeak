# Quickstart & Verification Guide: FG-04 Real-Time Audio Communication
*Performed: Nguyễn Anh Khoa (24125058) | Reviewed: Trần Lê Anh Tuấn (24125107) | Edited: Nguyễn Anh Khoa (24125058)*

Target Feature: `007-fg04-audio`

---

## 1. Prerequisites & Environment Setup

### Local or Cloud LiveKit Configuration
Ensure your `.env` contains valid LiveKit credentials:

```env
# LiveKit Cloud or Local Docker container
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
```

If running LiveKit locally with Docker:
```powershell
docker compose up -d livekit
```

---

## 2. Token generation check

In browser developer tools inspect the network request after both users have consented and the room becomes LIVE. The client sends an authenticated `POST /api/v1/rooms/{id}/token` to Spring on port 8000. Confirm a 200 response with `token` and `url` without copying either value into logs. A seated user before LIVE receives 409. Missing server configuration returns 503.

---

## 3. End-to-End Audio Walkthrough (Two Browsers)

1. Open two browser windows (Chrome and Firefox) logged in as Debater 1 and Debater 2 in the same room.
2. In both browsers, stay on the page "Agree to this debate".
3. Observe that microphone access is **not** immediately requested.
4. Before the stage opens, in Browser 1 tick "I agree for this debate", click "Test microphone" $\rightarrow$ allow microphone, then click "I'm ready".
5. Do the same in Browser 2. The stage opens after a 3-second countdown.
6. Speak into microphone in Browser 1:
   - Confirm Debater 2 hears audio cleanly through speakers/headphones.
   - Confirm Debater 1's avatar displays the glowing "Active Speaker" indicator in both browsers.
7. Click "Mute" in Browser 1:
   - Confirm audio ceases in Browser 2 and UI updates to "Muted".
