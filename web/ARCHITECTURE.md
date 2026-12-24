# How the web app is built, and how its audio works

For teammates who read, review or present the frontend. Written 2026-12-03 from the
code on `feature/SCRUM-xx-web-guide`, updated on `feature/SCRUM-xx-feedback-report`. Other guides: how to run it
([DEV_GUIDE.md](DEV_GUIDE.md)), how to check it ([REVIEW.md](REVIEW.md)), what the
backend must answer ([API_CONTRACT.md](API_CONTRACT.md)), how it looks
([DESIGN.md](../DESIGN.md)).

**Status in one paragraph.** The screens for accounts, rooms, the live debate, reports,
motions, captions, transcripts and the feedback report are built. They are tested against a mocked server.
Real LiveKit audio, the Spring Boot room endpoints with this frontend, and
speech-to-text have not been tested together. **Nothing turns speech into text yet, and no AI
writes feedback yet.**

## 1. What we use

| Tool | For |
| --- | --- |
| Vite 5, React 18, TypeScript | One single-page app, no server rendering |
| Tailwind 3 and plain CSS files | Colour tokens (four main colours, light and dark) in `src/index.css`, one CSS file per screen group |
| `livekit-client` | Real-time audio. Loaded only when a debate starts |
| `lucide-react`, self-hosted Archivo and Inter | Icons and fonts |
| Playwright | Browser tests, and the four-person walk on the mock |

There is no Redux, React Query, React Router or WebSocket of our own. State is React state plus
one small session store, and fresh room data comes from polling.

## 2. Layers

Arrows show who calls whom.

```mermaid
flowchart TD
  App["App.tsx, routes.ts<br/>shell, hash routes, sign-in state"] --> Pages["pages/, pages/rooms/<br/>screens"]
  Pages --> Components["components/<br/>headers, fields, buttons"]
  Pages --> Hooks["hooks in rooms/ and auth/<br/>loading, polling, timers"]
  Pages --> Rules["pure rules in rooms/<br/>clock, spotlight, captions, transcriptFile, feedback"]
  Hooks --> Api["rooms/api.ts, auth/api.ts<br/>HTTP"]
  Pages --> Api
  Api --> Contracts["contracts.ts<br/>types and checks on every answer"]
  Pages --> Audio["rooms/debateAudio.ts<br/>the only file that knows LiveKit"]
  Api --> Server["Spring Boot API"]
  Audio --> LiveKit["LiveKit"]
```

| Folder | What is in it |
| --- | --- |
| `src/App.tsx`, `src/routes.ts` | Picks the page from the `#/` address. Also page titles, focus, session restore and the invite kept through sign-in |
| `src/pages/` | Welcome, Home, account, admin, motions, history, transcript, feedback report |
| `src/pages/rooms/` | Create room, join, lobby, live stage, wrap-up, report form |
| `src/components/` | Shared UI: `ui.tsx`, headers, account menu |
| `src/auth/` | Account requests, answer checks, the session |
| `src/rooms/` | Room requests, answer checks, hooks, pure rules, audio |
| `tests/` | Playwright tests with mocked HTTP, microphone and LiveKit |
| `mock-local/` | Mock API with four accounts. Never part of the build |

**One page per room.** `RoomPage` reads the room and shows the screen for its status, so a reload
always lands in the right place:

```mermaid
stateDiagram-v2
  [*] --> LOBBY: create
  LOBBY --> READY: partner joins
  READY --> LOBBY: guest leaves
  READY --> LIVE: both agree and press ready
  LIVE --> ENDED: timer, End, Concede, lost partner, moderator
  LOBBY --> CANCELLED: cancelled or expired
  READY --> CANCELLED: cancelled, or creator leaves
```

## 3. Hooks

| Hook | What it does |
| --- | --- |
| `useRoute` | The current `#/` path |
| `useSession` | Who is signed in |
| `useAuthForm` | One request at a time for a form, field errors, focus on the first wrong field |
| `useRoom` | Polls the room: every 2 s before the debate, 5 s live, 2 s while extra time waits for an answer |
| `useTypedTurns` | Typed turns: loads, sends, asks for new ones every 5 s or when the partner's browser says so |
| `usePoint` | Points of information: offer, accept, decline, 15 seconds |
| `useExtension` | The one request for 2 more minutes |
| `useAnswer` | One yes or no about listeners: the answer on its way, and whether it failed |
| `useMicCheck` | The lobby microphone test. It stays in the browser |
| `useTrackLevel` | Loudness of a track that is already open |
| `useTopics`, `useDebates` | The motions, and the debate history a page at a time |
| `useFeedback` | The feedback report and its transcript together, check again, retry |

React's own: `useState`, `useEffect`, `useRef`, `useCallback`, `useId`, `useSyncExternalStore`.

## 4. Design patterns

| Pattern | Where | Why |
| --- | --- | --- |
| Adapter | `DebateAudio` in `debateAudio.ts` | The stage knows `connect`, `setMuted`, `sendPoint`. Only this file knows LiveKit |
| Observer | `audio.subscribe(event => …)`, and the session store | LiveKit and session changes arrive as a few typed events |
| Factory | `createDebateAudio()` | In development, tests and the mock swap in a fake. The production build has no such door |
| Pure state functions, reducer style | `nextSpotlight`, `nextCaptions`, `nextOffset`, `phaseAt` | Rules about time are tested without a browser |
| Custom hooks | section 3 | Loading, timers and clean-up live in one place |
| Server is the authority | Room status, clock, sides, roles | The browser shows a snapshot and asks for changes. Admin pages hide links, but the server must refuse |
| Check every quote | `shownFeedback` in `feedback.ts` | A note whose quote is not in the transcript, letter for letter, is left out and counted. It proves the words, not that the criticism is right |
| Check every answer | `isRoomSnapshot` and the others in `contracts.ts` | A wrong answer becomes an error message, not a broken screen |
| Hidden until the server sends it | `extension`, `can_report`, `captions`, `has_transcript`, `report_status`, `flagged`, `audience`, `rated`, `rating` | The frontend can merge before the backend without dead buttons |
| State lifted to the shared parent | `setup` in `App`, the report draft in `RoomPage` | Browsing motions, or the debate ending, loses no input |
| Cancel on leave | `AbortController` in effects | An old answer never changes a new screen |

**The session.** The access token lives in memory only, never in `localStorage`. A reload gets a new
one from the HttpOnly refresh cookie. The app renews it up to a minute before it expires, one call
at a time, because each refresh token works once.

**The clock.** Each snapshot carries `server_now`. The browser keeps the difference and counts down
from the shared `started_at`, so both people see the same time. A slow answer never steps it back.

## 5. Audio with LiveKit

Audio does not go through our API. Each browser sends its microphone to LiveKit, a server that
forwards it to the other person (an SFU). The API's only part is to hand out a pass for one room.

```mermaid
sequenceDiagram
  participant A as Linh's browser
  participant API as Spring Boot API
  participant LK as LiveKit
  participant B as Sam's browser
  Note over A,B: Lobby: the mic test stays in each browser
  A->>API: ready + consent
  B->>API: ready + consent
  API-->>A: LIVE, starts in 3 s
  API-->>B: LIVE, starts in 3 s
  A->>API: POST /rooms/{id}/token
  API-->>A: LiveKit address and token
  A->>LK: connect, publish microphone
  B->>API: POST /rooms/{id}/token
  API-->>B: LiveKit address and token
  B->>LK: connect, publish microphone
  LK-->>B: Linh's track
  LK-->>A: Sam's track
```

1. **Consent first.** No audio leaves the browser until both have agreed and pressed **I'm ready**,
   and the countdown is over.
2. **The token** is signed by the API, lasts 5 minutes and names one room and one person. Someone
   who chose to type gets `canPublish: false`.
3. **Connect.** `livekit-client` is downloaded, the room opens, and the microphone is published with echo
   cancellation, noise suppression and automatic gain.
4. **Listen.** When the partner's track arrives, it plays in a hidden `<audio>` element. The volume
   slider changes it on this device only.
5. **Leave.** The stage disconnects when the debate ends or the page closes.

**One track per person.** That is how we will know who said what: the track's identity is the user
id. No software has to guess voices.

**What LiveKit tells the stage:**

| LiveKit | Stage |
| --- | --- |
| Active speakers | The large name. It holds for 1.2 s so it does not flicker |
| Audio level | The three loudness bars. Your own come from your own track |
| Joined, left, muted | The partner chip. After 60 s away the debate ends as `DISCONNECT` |
| Connection quality, reconnecting | "Weak connection", "Connection lost. Reconnecting…" |
| Disconnected | "Audio is not connected" with **Try again** |
| Microphone stopped by the device | "Your microphone stopped", and the button reads **Unmute** |
| Playback blocked by the browser | **Turn on sound** |

**Small messages on the same connection** (LiveKit data, JSON):

| Topic | Body | Sent by | Use |
| --- | --- | --- | --- |
| `turn` | `{seq}` | The other browser | "I saved a typed turn, fetch it." The words come from the API |
| `poi` | `{action, turn}` | The other browser | Offer, accept or decline a point of information |
| `caption` | `{user_id, segment, text, final}` | The server only | Live captions. One sent by a debater is ignored, so nobody can put words in the other's mouth |

**Turn mute.** In timed turns the browser closes the microphone of the person who is not in turn. It
is a courtesy, not security: a changed browser could ignore it. Someone who muted themselves stays muted
when their turn comes. After a reload you rejoin muted.

## 6. Planned: from speech to text

**Nothing in this section runs yet.** It is the plan in the
[architecture spec](../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md) (sections 6 and 7) and
question 6 in [API_CONTRACT.md](API_CONTRACT.md). Tài and Khoa have not agreed to question 6.
Who sends what for the AI parts, and how to check it: [AI_HANDOFF.md](AI_HANDOFF.md).

```mermaid
flowchart LR
  A["Linh's track"] --> LK[LiveKit]
  B["Sam's track"] --> LK
  LK -.-> W["Hidden worker<br/>one STT stream per track"]
  W -. "captions, topic caption" .-> LK
  W -. "final lines" .-> API[API and database]
  API -. "GET /rooms/{id}/transcript" .-> Web["Transcript page"]
```

| Part | Today |
| --- | --- |
| Browser: show captions, transcript page, download | Built, works on the mock |
| `workers/audio_pipeline.py` | Classes only. Nothing joins a LiveKit room, and no worker runs in `docker-compose.yml` |
| Saving spoken lines, `GET /rooms/{id}/transcript` | Not built. Typed turns are saved |
| Browser: feedback report page, marking a wrong line | Built, works on the mock with sample reports |
| Browser: progress over the last reports (FR-51) | Built, works on the mock with sample reports |
| AI analysis, `GET /rooms/{id}/feedback` | Not built. Question 7 in API_CONTRACT.md, not agreed |

## 7. Known problems

1. **The badge says "Transcribing" on every voice debate, and today that is not true** on the real
   backend. The consent text says the same. Fix the words or build the worker before real learners
   use it.
2. **The speech fallback makes up text.** When speech-to-text fails, `audio_pipeline.py` switches to
   `LocalMockSTTAdapter`, and it fills in a confidence of 0.95 when there is none. In a real debate that
   would invent a learner's words, which AGENTS.md forbids.
3. **A suspended person keeps talking.** Their API calls stop, but an open LiveKit connection stays up
   until it drops.
4. **The worker must be hidden.** The stage takes the first other person in the LiveKit room as the
   partner. A visible worker could be shown as the partner.
5. **The token allows more than audio.** The spec says audio only; the API sets `canPublish` without
   limiting the source, so a changed browser could also send video. Our app never shows it.
6. **Polling, not push.** A partner can see a room change up to 5 seconds late in a live debate.
7. **`LiveStage.tsx` is over 400 lines** and holds most of the stage's state. Split it before adding more.
