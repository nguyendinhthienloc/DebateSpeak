# DebateSpeak AI

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Java: 17](https://img.shields.io/badge/Java-17-blue.svg)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Backend-Spring%20Boot-6DB33F.svg)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB.svg)](https://react.dev/)
[![LiveKit](https://img.shields.io/badge/Audio-LiveKit%20WebRTC-FF4F00.svg)](https://livekit.io/)
[![Docker](https://img.shields.io/badge/Deployment-Docker%20Compose-2496ED.svg)](https://www.docker.com/)


---

## 1. Overview

**DebateSpeak AI** is an open, real-time spoken debate and English fluency learning platform. Two learners enter an audio room to debate an assigned topic through live microphone exchange. As the debate unfolds, an asynchronous, multi-agent AI pipeline listens to speaker-isolated audio tracks and generates grounded evaluations covering spoken fluency, argument structure, and evidence validity.

> **Core Mission:** Bridge the gap between passive English comprehension and spontaneous, unscripted argumentative speech through structured peer interaction and grounded AI coaching.

```mermaid
graph LR
    subgraph Client ["Learner Devices"]
        UserA["Learner A<br/>Browser / Mic"]
        UserB["Learner B<br/>Browser / Mic"]
    end

    subgraph Media ["Real-Time Audio Layer"]
        LiveKit["LiveKit Cloud SFU<br/>Managed WebRTC"]
    end

    subgraph Backend ["Application & Processing"]
        API["Spring Boot API<br/>REST and authentication"]
        Worker["Transcription Worker<br/>VAD and STT adapters"]
        Agents["Multi-Agent Pipeline<br/>Language, Argument, Fact-Check"]
    end

    UserA <-->|WebRTC Audio| LiveKit
    UserB <-->|WebRTC Audio| LiveKit
    LiveKit -->|Audio Streams| Worker
    Worker -->|Final segments| API
    API -->|Configured private dispatch| Agents
    Agents -->|Finished feedback| API
    API -->|Own report| UserA
    API -->|Own report| UserB
```

---

## 2. Key Capabilities

- **Low-Latency Peer Audio (LiveKit Cloud SFU):** High-reliability WebRTC media exchange across NAT/firewalls with isolated per-speaker audio tracks.
- **Real-Time Speech Processing:** Voice activity detection (RMS or optional Silero) and streaming speech-to-text with word-level timestamps. Not built yet: pause and speech rate metrics in the report (N3 in [`web/API_CONTRACT.md`](web/API_CONTRACT.md)).
- **Multi-Agent Evaluation Engine:**
  - **Language Coach:** Evaluates spoken grammar, CEFR-aligned vocabulary breadth, and filler-word patterns.
  - **Argument Coach:** Analyzes argument claims, logical structure, rebuttals, and informal fallacies.
  - **Fact Investigator & Evaluator:** Web search retrieval to fact-check empirical claims made during rounds.
  - **Consensus Engine:** Synthesizes multi-agent feedback with strict quote-grounding guards (verbatim quote citation required).
- **Personalized Longitudinal Reports:** Keeps the reports of past debates and shows the mistakes that repeat across them. Not built yet: speech rate and filler trends over time.

---

## 3. Technology Stack

| Layer | Primary Technologies | Purpose |
|---|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons | Responsive SPA, room lobbies, live transcript view, interactive reports |
| **Backend API** | Java 17, Spring Boot 4, Spring Data JPA (AI workers stay in Python) | REST endpoints, JWT auth, room lifecycle state machine |
| **Data & Cache** | PostgreSQL 16, Redis 7 (ARQ task queue) | Saved data (PostgreSQL) and the job queue of the analysis workers (Redis) |
| **Real-Time Audio** | LiveKit Cloud SFU, LiveKit Client SDK | Low-latency WebRTC audio streaming, per-speaker track routing |
| **Speech Pipeline** | RMS or Silero VAD, Deepgram streaming, optional local Whisper fallback | Voice segmentation, word-level timestamps, pause detection |
| **AI Intelligence** | LLM Adapter Protocol, Search Adapter Protocol | Multi-agent analysis, grounding validation, factual verification |
| **Infrastructure** | Docker Compose, nginx | Reproducible multi-service deployment. Microphones need HTTPS on every address except `localhost`: it comes from outside, for example Tailscale Funnel. A Caddy TLS proxy is planned |

---

## 4. Documentation & Architecture

Comprehensive design, roadmap, and implementation documents are organized within the [`docs/`](docs/) directory:

- 🏛️ **[Software Architecture Specification](docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md):** Complete SRS, system invariants, database schema, API contracts, and security models.
- 🗺️ **[Development Roadmap](docs/ROADMAP.md):** 5-sprint incremental delivery milestones and build plan.
- 📋 **[Engineering Task Breakdown (TASKS.md)](docs/management/SPRINT_TASKS.md):** Multi-sprint work breakdown structure and subsystem assignments.
- 🧪 **[Quality Assurance & Testing Plan](docs/testing/TESTING_PLAN.md):** Unit, integration, audio chaos, and golden-set LLM evaluation protocols.
- 🤝 **[Team Collaboration Contract](docs/management/TEAM_CONTRACT.md):** Team commitments, communication protocols, and meeting cadences.
- 🎓 **[Course & Sprint Deliverables](docs/assignments/):** Specific course project documentation. PDFs are converted from Markdown with [`report/pdf/build.py`](report/pdf/README.md).
- 🗄️ **PA2 to PA4 folders:** removed after the PA5 submission. They stay in the Git history: [version of 28 December 2026](https://github.com/nguyendinhthienloc/DebateSpeak/tree/9f04172e70d0963ed24e19ca78326904bd850ef3/docs). The current use cases are in `docs/requirements/` and the C4 and deployment diagrams in `docs/architecture/`.

---

## 5. Quick Start (Development)

### Prerequisites
- [Docker Desktop](https://www.docker.com/) (Docker Compose v2+)
- [Python](https://www.python.org/) 3.11+
- [Node.js](https://nodejs.org/) 22 (with npm)

---

### Step 1: Environment Setup
Copy the sanitized environment template to create your local `.env`:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```
**macOS / Linux (Bash):**
```bash
cp .env.example .env
```

---

### Step 2: Start Local Infrastructure (Docker Compose)
Launch PostgreSQL 16, Redis 7, and the LiveKit WebRTC server in the background:

```bash
docker compose up -d
```

To work on accounts and rooms only, you need just the database. Start it alone, from a clean volume if you want a fresh one:

```bash
docker compose up -d --wait db
```

Verify that all three containers are healthy:
```bash
docker compose ps
```

| Service | Container Name | Local Port | Purpose |
|---|---|---|---|
| **PostgreSQL 16** | `debatespeak-db` | `5432` | Relational persistence (users, debate rooms, transcripts, reports) |
| **Redis 7** | `debatespeak-redis` | `6379` | In-memory cache & async worker queue (ARQ) |
| **LiveKit SFU** | `debatespeak-livekit` | `7880` (HTTP/WS), `7881` (TCP), `7882/udp` | Real-time audio routing (offline `--dev` mode) |

To run the whole app (web, Spring Boot API, Python worker, PostgreSQL, Redis and the local LiveKit dev server), first set `APP_JWT_SECRET` in `.env` to at least 32 characters, then:

```bash
docker compose --profile full up -d --build
```

| Service | Container Name | Local Port |
|---|---|---|
| **Web** (nginx, proxies `/api/` to the API) | `debatespeak-web` | `5173` |
| **API** (Spring Boot) | `debatespeak-api` | `8000` |
| **Worker** (Python, `/health` inside the network) | `debatespeak-worker` | `8001` (not published) |

With `STT_PROVIDER` empty the worker serves health only. For transcription, configure the [worker prerequisites](workers/transcription/README.md) and a matching LiveKit project. The Spring API and worker require the same private `INTERNAL_WORKER_SECRET`. Use matching LiveKit Cloud settings on both services for live rooms. For isolated testing see [the speech integration guide](docs/pa5/khoa/AUDIO_INTEGRATION.md). A ready health probe does not confirm caption delivery.

### PA5 web test with private analysis

Run these commands from a clean clone in PowerShell with Docker Desktop running.

```powershell
git fetch origin
git switch pa5
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Keep this development stack local. The API creates the two development accounts only when `SEED_LEARNER_PASSWORD` and `SEED_ADMIN_PASSWORD` are set in `.env`. Use two separate browser profiles on the same computer for the local test. The browser connects to LiveKit on loopback by default. Use LiveKit Cloud for separate devices or the transcription worker.

Keep secrets in the ignored root .env and use separate random values for APP_JWT_SECRET, JWT_SECRET, INTERNAL_WORKER_SECRET and ANALYSIS_SERVICE_TOKEN (at least 32 characters each). Configure LLM_PROVIDER, LLM_MODEL and LLM_API_KEY following the [provider guide](workers/analysis/README.md). For source-backed fact checks also configure SEARCH_PROVIDER and SEARCH_API_KEY. Use two verified learner accounts. New email verification requires working SPRING_MAIL_USERNAME and SPRING_MAIL_PASSWORD.

For voice, set the LiveKit Cloud values below and STT_PROVIDER, STT_MODEL and STT_API_KEY per the [transcription guide](workers/transcription/README.md). Leave LIVEKIT_ADMIN_URL empty for Cloud. For a local typed test leave all LiveKit and STT values blank. The overlay connects Spring to the private analysis service and uses the same Redis instance for both analysis processes. Stop any standalone analysis service using port 8001 before starting.

```powershell
docker compose -f docker-compose.yml -f compose.pa5.yml --profile full up -d --build
docker compose -f docker-compose.yml -f compose.pa5.yml --profile full ps
```

1. Open [the web app](http://localhost:5173) in two browser profiles. Sign in separately, create a room and join with the code.
2. Both participants consent and press Ready. For a quick check choose **Type instead** and send a substantive argument and reply from each account. For the audio check choose Voice, allow microphone access and wait for final speech from both participants before ending.
3. End manually. Open the transcript to confirm both speakers have saved lines. Voice transcripts can be partial because late audio may miss the cutoff.
4. Choose **Open the report** and **Check again** while processing. Reopen from Debate history. Compare each account’s own feedback, citations, scores and coaching. No winner is expected by default. Missing measurements stay blank. An unavailable section can reflect provider failure. Check the API, analysis-service and analysis-worker logs privately and retry when offered.
5. Stop the stack with `docker compose -f docker-compose.yml -f compose.pa5.yml --profile full down`. This preserves named volumes.

Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in `.env` to use LiveKit Cloud; left empty, the API uses the local dev server.

---

### Step 3: Verify Services

Test connectivity and health for each service:

```powershell
# 1. Test PostgreSQL connectivity (accepting connections)
docker exec debatespeak-db pg_isready -U debatespeak -d debatespeak

# 2. Test Redis responsiveness (Expects: PONG)
docker exec debatespeak-redis redis-cli ping

# 3. Test LiveKit WebRTC server (Expects: HTTP 200)
curl.exe http://localhost:7880/
```

---

### Step 4: Teardown
To stop the services without losing database records:
```bash
docker compose down
```
*(To completely reset and wipe local database data, use `docker compose down -v`)*

---

## 6. Project Team

| Student ID | Full Name | Lead Role |
|---|---|---|
| **24125047** | **Nguyễn Bảo Minh Triết** | **Team Leader & Frontend / WebRTC Lead** |
| **24125078** | **Nguyễn Hồng Tấn Tài** | **Backend & Real-Time Media Lead** |
| **24125058** | **Nguyễn Anh Khoa** | **AI Audio & Speech Pipeline Lead** |
| **24125107** | **Trần Lê Anh Tuấn** | **AI Orchestrator & Analysis Lead** |
| **24125093** | **Nguyễn Đình Thiên Lộc** | **DevOps & QA / Fact-Checking Lead** |

---

## License

This project is licensed under the [MIT License](LICENSE).
