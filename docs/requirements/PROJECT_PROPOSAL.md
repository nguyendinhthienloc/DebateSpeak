# Part B: Project Proposal — DebateSpeak AI

> **PA5 implementation snapshot, 2026-12-22.** See the [SCRUM-90 implementation map](../pa5/khoa/IMPLEMENTATION_MAP.md) for the delivered scope and remaining integration checks. Earlier design targets and proposed APIs describe requirements. Spring Boot owns public HTTP routes. The Python transcription and analysis workers depend on backend authorization and delivery of session data.

| Field | Description |
|---|---|
| Course | CS300 / CSC13002 — Introduction to Software Engineering |
| Project Title | **DebateSpeak AI: Real-Time Spoken Debate & English Learning Arena** |
| Target Type | Responsive Web Application (Vite + React SPA / Mobile-responsive) |
| Score Allocation | Part B (10 Points) |
| PA2 companion | [Vision Document](VISION_DOCUMENT.md) — initial draft, merged via PR #6 |

The PA2 vision refines these functional groups into stakeholder needs, user workflows, and measurable acceptance targets without asserting implementation completion. Its Markdown is the source for the submission PDF: render Mermaid locally, convert to LaTeX with Pandoc, and compile with `latexmk`. Build instructions are in [the vision report guide](../../report/pdf/README.md); generated intermediates stay in the ignored `report_build/` directory.

The [initial UI design study](../design/initial/README.md) translates FG-01 (login, registration, profile), FG-02 (topic discovery), FG-03 (create/join entry points and lobby), and FG-04 (explicit microphone setup) into editable desktop and mobile Figma review screens. The main menu also exposes the FG-10 learning-history entry point. It draws visual references from the repository's Existing App Survey while preserving DebateSpeak's learning focus and dual-consent requirements. These static designs do not assert working authentication, live audio, or AI analysis; detailed follow-up flows are listed in the design handoff.

---

## 1. Introduction & Value Proposition

**API-ready authentication frontend (November 12, 2026).** The user requested
sign-up and sign-in based on the repository's existing design and clarified that
the API/database need not be finished. The proposed frontend slice replaces
preview-only auth actions with validated forms and a typed client for the G1
registration/login contracts, including loading states, safe error recovery and
memory-only session handling. Successful actions require API responses; browser
tests simulate those responses without claiming real persistence. Room and media
screens retain their preview boundaries. Backend authentication, database writes,
refresh/logout integration and full FG-01 acceptance remain separate work.
See [the auth design](../superpowers/specs/2026-11-12-auth-frontend-design.md).
Status: frontend implemented; build, lint and 65 browser contract tests passed.
Backend/database acceptance remains unverified.

Auth recovery messages distinguish missing endpoints, unreachable services,
invalid credentials, validation/conflicts, access denial, throttling, server
failures, unexpected responses and timeouts. Messages describe the appropriate
recovery action and do not expose backend exception details or account eligibility.

**Frontend scaffold scope (November 6, 2026).** The user requested only page
navigation and responsive layouts from the selected Cream & Yellow Figma design.
The [scaffold contract](../design/UI_SCAFFOLD.md) covers linked account, room setup,
profile, invitation, lobby and recovery screens. All data and success/error states
are explicitly labeled previews; this does not deliver authentication, room
services, audio, transcription or AI coaching, and does not count as a completed
vertical product increment. The roadmap and functional-group acceptance criteria
remain unchanged.
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

### 1.1 Problem Statement
Intermediate English learners (CEFR levels A2 to C1) frequently reach a fluency plateau: they understand grammar rules and can pass written tests, but struggle with unscripted, spontaneous speaking. Traditional classroom speaking activities are scripted or role-played, and human 1-on-1 tutoring (Cambly, iTalki) is expensive and difficult to schedule frequently. Meanwhile, conventional English apps (Duolingo, ELSA Speak) focus strictly on isolated pronunciation drills or superficial conversational small-talk, failing to challenge learners with extended arguments, rebuttal under pressure, or logical structure.

### 1.2 Proposed Solution
**DebateSpeak AI** is a web-based, live peer-to-peer debate arena designed specifically for English language learning. Two human users enter a synchronized, audio-first debate room in their browsers. Over real-time microphones, they debate an engaging social or academic topic. 

While the debate occurs, the system:
1. Streams and isolates each participant's voice over dedicated WebRTC audio tracks.
2. Generates a live, speaker-attributed transcript with word-level timestamps.
3. Automatically runs a multi-agent evaluation pipeline that analyzes language quality (grammar, vocabulary, fluency, pause metrics), maps argument structure (claims, counterarguments, rebuttals), and fact-checks factual assertions against retrieved evidence. Not built yet: the fluency score and the pause metrics.
4. Generates an actionable, personalized post-debate learning report calibrated to the learner's self-assessed CEFR level.

Debate serves as the **high-engagement practice activity**; the AI coaching pipeline serves as the **developmental feedback engine**.

---

## 2. Target Users & Operating Environments
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Anh Khoa (24125058)*

### 2.1 Primary Target Users
1. **University & College Students:** Learners preparing for international speaking examinations (IELTS Speaking Part 3, TOEFL iBT Independent & Integrated Speaking) who need structured practice expressing abstract opinions and handling rebuttals under time limits.
2. **Global Professionals:** Non-native English speakers in business, software engineering, and consulting who must present persuasive arguments, defend architectural proposals, and speak coherently in real-time meetings.
3. **High School & Academic Debaters:** Novice debaters seeking a low-stakes, automated training environment to practice rebuttal delivery before live competitions.

### 2.2 User Actors (Minimum 2 Required)
The system defines two primary human actors with role-based access control:
- **Learner / Debater (Primary Actor):** Authenticates, configures target CEFR level and speaking goals, explores the topic catalog, creates/joins live debate rooms, participates via live microphone audio, views live transcripts, reviews post-debate learning reports, and tracks historical skill progress.
- **Evaluator (human, MVP target; often a teacher):** Scores assigned debates on a grading card that uses the same rubric dimensions as the AI Debate Judge (FR-55). A separate role from Moderator / Admin, with access limited to assigned debates and no system configuration rights.
- **Audience Member (post-MVP):** Watches or listens to a room only with both debaters' consent (FR-60).
- **Moderator / Admin (Administrative Actor):** Manages the debate topic catalog (adding categories, assigning CEFR difficulty tags, retiring outdated topics), monitors system abuse reports, moderates flagged transcripts, manages user account suspensions, reviews LLM token costs, and configures prompt versions and feature flags.

### 2.3 Operating Environments
- **Client Platforms:** Modern desktop and laptop web browsers (Google Chrome 115+, Mozilla Firefox 115+, Microsoft Edge 115+, Apple Safari 16+) with WebRTC and microphone permissions enabled. Responsive UI supports tablet and mobile browsers.
- **Operating Systems:** OS-independent (Windows 10/11, macOS Monterey+, Ubuntu 22.04+, iOS 16+, Android 12+).
- **Network Environment:** Public Internet with WebSocket (WSS) and WebRTC (UDP/TCP) egress access over standard TLS (HTTPS).

---

## 3. Key Functional Groups (10 Distinctive Functional Groups)
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

The application is decomposed into **10 distinctive, non-generic functional groups**:

---
```mermaid
flowchart TD
    subgraph Core ["User & Content Management"]
        FG1["FG-01: User & Profile Management"]
        FG2["FG-02: Topic Library & Difficulty"]
    end

    subgraph LiveSession ["Live Spoken Debate Session"]
        FG3["FG-03: Room & Session Management"]
        FG4["FG-04: Real-Time Audio Communication"]
        FG5["FG-05: Speech-to-Text & Attribution"]
    end

    subgraph AIAssessment ["Multi-Agent Analysis Engine"]
        FG6["FG-06: English Language Analysis"]
        FG7["FG-07: Argument & Rebuttal Analysis"]
        FG8["FG-08: Fact-Checking & Evidence Retrieval"]
        FG9["FG-09: Consensus & Judge Engine"]
    end

    subgraph LearningFeedback ["Personalized Coaching"]
        FG10["FG-10: Personalized Learning Reports"]
    end

    FG1 --> FG3
    FG2 --> FG3
    FG3 --> FG4
    FG4 --> FG5
    FG5 --> FG6
    FG5 --> FG7
    FG5 --> FG8
    FG6 --> FG9
    FG7 --> FG9
    FG8 --> FG9
    FG9 --> FG10
```
---
### FG-01: User Account & Profile Management
- **Feature Description:** Provides secure registration, authentication (Argon2id password hashing, short-lived access JWTs and rotating refresh sessions; the API uses BCrypt today, Argon2id is not built yet), and persistent learner profiles. Learners configure their native language, self-assessed CEFR proficiency level (A2, B1, B2, C1), and target improvement goals (e.g., "reduce filler words", "improve rebuttal structure").
- **Utility:** Ensures personalized baseline calibration so subsequent AI evaluations and topic recommendations adapt appropriately to the student's proficiency level.

### FG-02: Debate Topic & Difficulty Management
- **Feature Description:** An organized catalog of debate motions categorized by theme (Technology, Society, Education, Ethics) and tagged with CEFR difficulty levels. Administrators can curate motions, suggest target vocabulary lists, and retire dated topics; learners can search, filter, and receive level-adapted recommendations.
- **Utility:** Prevents intermediate students from being intimidated by overly academic philosophy motions while ensuring advanced C1 learners are appropriately challenged.

### FG-03: Debate Room & Live Session Management
- **Feature Description:** Manages the synchronized debate lifecycle through a formal finite state machine (`LOBBY` → `READY` → `LIVE` → `ENDED`). Handles 8-character invite code sharing, stance assignment (Pro vs. Con), synchronized countdown timers, and an explicit dual-consent gate requiring both users to approve audio transcription before the room goes live.
- **Utility:** Creates an organized, predictable stage for the debate, ensuring both participants enter with agreed-upon rules and verified privacy consent.

**Build 1 clarification — SCRUM-19, 2026-10-27.**
Performed: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead.
Reviewed: Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead (PR #8 merged).
Edited: Codex. The [Gate G1 contract](../architecture/G1_SPEC_BUILD1.md) specifies auth/profile
and the invite-based two-person lobby, ending at READY. It uses in-memory access JWTs,
an HttpOnly rotating refresh cookie and server-side session revocation. Topic selection
uses explicitly seeded topics until FG-02 exists; no topic-management API is required
for this slice. Live audio/transcription/analysis remain full-product requirements;
Build 1 implementation is scheduled for Sprint 3 (PA3).

**Debate controls — proposed 2026-11-29, now built.** Timed turns soft-mute the
off-turn speaker in their own browser (a format aid, not a security control); the
off-turn debater can offer a Point of information; free flow allows one 2-minute
extension, if the other debater accepts the request within 20 seconds;
either debater can concede the motion, with no winner or ranking recorded; abuse
reports (FR-16) get a place on the stage; and Profile lists debate history
(FR-50). New requirements FR-61 to FR-64. Details:
[debate controls design](../superpowers/specs/2026-11-29-debate-controls-design.md);
change log: `docs/requirements/USE_CASE_CHANGES.md` §5.

**Live audience — added 2026-12-24.** Up to 5 signed-in people can listen to a debate and read its
typed turns (FR-60). They get in only if both debaters agree, and either debater can stop it at any
time. The web app, the mock and the server have it.
Details: `docs/superpowers/specs/2026-12-04-live-audience-design.md`.

**Debate rating — added 2026-12-24.** A debate can be Rated or Practice (FR-66). A rated debate moves each
learner's own private rating by how the AI judges scored them against what was expected, not by who won.
There is no leaderboard. The web app and the mock have it; the server part is not built, so real rooms do
not offer it. The judges must first pass the consistency check in `docs/pa5/PLANNED_FEATURES.md`.

**Appearance — added 2026-12-24.** Each person can choose the main colour (Blue by
default, Red, Yellow or Green) and light mode, dark mode or the device's setting.
The choice stays in the browser (FR-65). Details: "Appearance" in
[DESIGN.md](../../DESIGN.md).

### FG-04: Real-Time Audio Communication
- **Feature Description:** Low-latency, two-way WebRTC voice transport powered by LiveKit Cloud. Features an interactive pre-debate microphone test modal with visual audio meters, mute/unmute toggles, active speaker visualizers, and a 60-second graceful reconnection window if a participant briefly drops off.
- **Utility:** Allows users across completely different home networks or mobile hotspots to converse with crystal-clear audio without requiring custom firewall or router port forwarding.

### FG-05: Speech-to-Text & Speaker Attribution
- **Feature Description:** A silent LiveKit transcription worker subscribes to individual participant audio tracks, detects vocal activity with Silero VAD, and streams audio to a high-speed STT engine (Groq Whisper / Deepgram streaming with local `faster-whisper` fallback). The default worker image uses an RMS loudness check and has no local fallback; Silero and `faster-whisper` work when they are installed. Employs track-level attribution to eliminate speaker confusion.
- **Utility:** Produces a clean, synchronized, timestamped transcript of the debate with 100% deterministic speaker attribution, enabling both live in-room reading and downstream AI processing.

### FG-06: English Language Analysis
- **Feature Description:** Computes objective spoken metrics (Words Per Minute, filler word frequencies, hesitation pause profiles, and lexical diversity MATTR) and extracts grammar and vocabulary suggestions. Every feedback item enforces a strict quote-grounding rule: the system must cite the learner's exact spoken words before offering a correction. Not built yet: the spoken metrics in the report. The functions exist and have tests, but they are not connected (N3 in `web/API_CONTRACT.md`).
- **Utility:** Gives students actionable, concrete language feedback on their own unscripted speech rather than generalized grammar advice.

### FG-07: Argument & Debate Analysis
- **Feature Description:** An Argument Coach LLM parses the transcript to extract claims, evidence points, and rebuttal attempts. It assesses whether speakers answered opponent points, stayed on topic, or committed common logical fallacies (e.g., ad hominem, false dilemma, hasty generalization).
- **Utility:** Bridges the gap between pure language mechanics and persuasive reasoning, teaching learners how to defend ideas effectively in English.

### FG-08: AI Fact-Checking & Evidence Analysis
- **Feature Description:** A Fact Investigator agent identifies check-worthy factual claims made during the debate, queries trusted web sources through a search API (Tavily), and passes sanitized snippets to an Evidence Evaluator agent. Claims are assigned a 5-level verdict (Supported, Partially Supported, Contradicted, Insufficient Evidence, Not Verifiable) with source links and uncertainty indicators.
- **Utility:** Prevents debates from devolving into unsupported assertions, encouraging learners to use verified facts and teaching critical information literacy.

### FG-09: Multi-Agent Evaluation & Consensus
- **Feature Description:** Pits independent evaluation agents (Evidence Evaluator vs. Skeptic) against one another and employs a Debate Judge to score debate performance across standardized rubrics. A deterministic Consensus Engine flags a score as `CONTESTED` when the judges are more than 15 points apart, and a claim when the two evidence agents give different verdicts, explaining the uncertainty to the user.
- **Utility:** Demystifies AI judgment by openly reporting uncertainty rather than presenting a single model's hallucinated verdict as unquestionable ground truth.

### FG-10: Learning History & Personalized Reports
- **Feature Description:** Synthesizes language metrics, argument structure, verified claims, and judge scores into a comprehensive post-debate report. Generates a personalized practice regimen (e.g., "Practice 30-second rebuttals using 'Although... nevertheless'", "Review article usage with academic nouns") and displays historical score trajectory charts.
- **Utility:** Converts a single 10-minute speaking exercise into enduring, longitudinal language acquisition.

---

## 4. Standalone AI Features & Real User Value
*Performed by: Trần Lê Anh Tuấn (24125107) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### 4.1 Description of the AI Architecture
DebateSpeak AI integrates a **Hierarchical Multi-Agent Orchestration Pipeline** rather than a generic single-prompt chatbot:

```mermaid
sequenceDiagram
    autonumber
    participant U as Learner Transcripts
    participant CD as Claim Detector
    participant LC as Language Coach
    participant AC as Argument Coach
    participant SR as Search / Evidence API
    participant EE as Evidence Evaluator
    participant SK as Skeptic Agent
    participant CE as Consensus Engine
    participant R as Learning Report

    U->>LC: Utterance chunks + CEFR level
    U->>AC: Full dialogue exchange
    U->>CD: Factual statements
    
    par Async Processing
        LC-->>R: Quoted Grammar & Vocab Fixes
        AC-->>R: Rebuttal & Fallacy Map
        CD->>SR: Top-8 Check-Worthy Queries
        SR->>EE: Sanitized Web Snippets
        SR->>SK: Independent Blind Check
    end
    
    EE->>CE: Verdict A + Reason
    SK->>CE: Verdict B + Skepticism
    CE-->>R: Five-Level Verdict + Contested Flag
    R->>U: Personalized Practice Plan
```

### 4.2 Practical Value to the End User
1. **Zero-Hallucination Language Grounding:** Conventional LLM tutors often hallucinate grammar errors that the learner never actually made. DebateSpeak enforces an automated regex/substring grounding guard that immediately drops any suggestion whose quoted text cannot be located in the verified audio transcript.
2. **Real-Time Critical Thinking & Rebuttal Coaching:** By mapping which opposing claims were answered and which were ignored, the AI teaches learners conversational agility: how to acknowledge an opponent's point, use concession phrases (*"While it is true that X, we must consider Y"*), and construct counterarguments.
3. **Objective Fact Verification with Uncertainty:** Instead of an LLM pretending to know everything, the system searches the live web, extracts real sources, and transparently warns students when evidence is inconclusive or contested.

---

## 5. Scope Boundaries & Future Considerations
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

To maintain realistic feasibility for a student project while demonstrating sound software engineering foresight, several production-grade concerns are intentionally isolated as **Future Enhancements**:

- **System Scaling & Media Optimization (Post-MVP):**
  - *Academic Scope:* Single staging instance deployed with Docker Compose and managed LiveKit Cloud SFU routing audio.
  - *Future Consideration:* Multi-region LiveKit mesh routing, autoscaling API clusters, and dedicated Redis cluster sharding.
- **Billing & Commercialization (Post-MVP):**
  - *Academic Scope:* Free access with limits on sign-in and email codes. Not built yet: limits on room creation, and token quotas.
  - *Future Consideration:* Stripe integration for freemium tiers, institutional billing for debate clubs, and consumption-based API billing.
- **Enterprise Deployment & Monitoring (Post-MVP):**
  - *Academic Scope:* Automated GitHub Actions checks on every pull request; the app is started by hand with Docker Compose. Not built yet: automatic deployment to a Linux host behind a Caddy reverse proxy.
  - *Future Consideration:* Kubernetes orchestration (Helm/K8s), zero-downtime blue-green deployments, and OpenTelemetry observability.
## 6. PA3 ticket delivery clarification
Performed: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead. Reviewed: assigned human reviewers, pending. Edited: Trần Lê Anh Tuấn (24125107).

Read these bounded ticket contracts alongside the original proposal above.

- SCRUM-28 delivers the five-state deterministic room lifecycle and domain guards, with tests for valid/invalid edges, capacity, expiry, authorization and explicit dual consent. Build 1 stops at READY; this component must not start audio/transcription or bypass SCRUM-26/38's transactional room service integration.
- SCRUM-36 delivers the ten-functional-group use-case model and FR-01–60 traceability. SCRUM-37 delivers matching detailed flows, conditions and prototype screenshots, including errors, accessibility, consent refusal and recovery. Future/optional requirements are labelled designs rather than implemented PA3 features. Triết (Nguyễn Bảo Minh Triết, 24125047, Frontend & WebRTC/Audio Lead) is SCRUM-37 co-owner; peer review is pending.
- SCRUM-47 is bounded preparation: the provider-independent async LLM contract and deterministic, speaker/segment/debate-specific exact-quote validation, with unit tests. Feedback without valid citations is discarded. Matching a quote never proves the diagnosis correct. No model provider, paid call, credential, real-time coaching pipeline or extra future database is introduced.
- Human impact: joining is not consent, local prototype actions never capture audio, invalid state changes fail without changing room data, and retained feedback pairs evidence with actionable remediation. Media latency is unaffected because these changes introduce no live processing.
- Reviewable outputs remain local at the user's request: no commit, push, PR, Jira transition, peer approval or successful end-to-end deployment is implied by local completion. Submission PDFs use the existing Pandoc/Mermaid/latexmk pipeline.

---
## 7. SCRUM-49 — account presentation refinement
Performed: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead. Reviewed: Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead — pending. Edited: Trần Lê Anh Tuấn (24125107).

The local UI increment refines sign-in, registration, confirmed-registration sign-in and sample profile using the selected Cream & Yellow identity. Improve text hierarchy, related field grouping, adjacent password visibility, selected CEFR feedback and explicit profile-saving limitations. Use Archivo for display headings and Inter 300/400/600 for text (SCRUM-53), each with Unicode-scoped Vietnamese glyph coverage, without shrinking body text. Registration is two steps on one route (account, then learning profile), and a main menu at `#/home` is the landing page after sign-in. Existing auth contracts, real-response validation and memory-only credentials remain unchanged; room/audio previews and disabled profile saving remain explicit.

Acceptance evidence includes desktop/mobile before/after views, keyboard and enlarged-text checks, font-fallback checks and the existing mocked-boundary auth tests. The requested result is a local browser preview for user review, not a deployed service or a new Figma approval. Backend integration, microphone capture and teammate review are outside this presentation change.

### Account recovery frontend scope (2026-11-14)

Add API-ready email verification, forgotten-password request and password-reset
screens using the existing Cream & Yellow account UI. Include email-code entry,
resend, validation, pending, success and failure states. No account-existence
claims or automatic login; no credentials/codes in URLs or browser storage.
Email delivery, expiring single-use codes, throttling, verification enforcement
and session revocation remain backend integration requirements. See the account
recovery contracts in SOFTWARE_ARCHITECTURE_SPEC.md. Figma is skipped per user
instruction. This is frontend delivery, not complete FG-01 acceptance.

### Frontend specification tracking (2026-11-14)

The [Spec Kit frontend baseline](../../specs/001-frontend-baseline/spec.md)
records implemented account forms and room/profile previews retrospectively.
Its [API handoff](../api/fg01-auth-contract.md) is the short
integration reference for the backend developer. Real account/email integration
remains open; existing preview screens are not completed product increments.

### Frontend delivery revision (2026-11-14)

Account forms and recovery are FG-01; FG-03 room/session services are still
missing from the frontend previews. Add a discoverable password-reset path from
verification success and Profile, using a separate reset code. Real email and
account persistence remain backend work. Frontend implementation is independent
of both historical Figma links; edit/sync Figma only on explicit user request.
Use code, DESIGN.md, Spec Kit features and browser evidence as current authority.

### FG-01 account management frontend (2026-11-14)

The frontend now covers every FG-01 use case: profile editing (FR-02), sign out,
active sessions and refresh-on-reload (FR-01, FR-03), account deletion (FR-04)
and admin suspend/reactivate (FR-05). The Spring Boot backend on `backend-tai`
implements the endpoints listed in SOFTWARE_ARCHITECTURE_SPEC.md and
`docs/api/fg01-accounts-guide.md` with PostgreSQL. FG-01 is the PA3 Part E slice
(`specs/002-fg01-accounts`); it was verified end to end on 2026-11-14 (JDK 17, PostgreSQL 16, real browser).

## FG-03/FG-04 backend delivery scope (2026-11-28)

This increment adds the authenticated two-person room state machine, seeded
topics, dual consent, server-authoritative time limit, typed turns, and
conditional LiveKit token issuance. It persists room state in PostgreSQL but
does not claim browser audio capture, working media connectivity, transcription,
feedback, or reports without their separately configured services.

## PA5 backend completion scope approved (2026-12-24)

The room API remains the Java/Spring service and PostgreSQL remains the system of
record. The existing Python analysis service stays private to the Compose network;
it does not authorize browser users. The approved Java server scope in
[`web/API_CONTRACT.md`](../../web/API_CONTRACT.md) is N1, N2, N4, N5, N7 and N8.
N3 remains Python-worker work owned by Khoa and Tuấn; N6 remains gated on the
judge stability check.

- Save each participant's completed feedback projection in PostgreSQL, independent
  of Redis retention, and remove it with its debate/account or when transcript
  evidence is invalidated. Derive `READY`, `PROCESSING` and `UNAVAILABLE` from
  actual per-part states; do not report partial or failed work as still processing.
- Keep free-flow extension requests, their 20-second expiry and the added 120
  seconds in the server-owned room state. Accept only one request per room and
  require the other debater's timely response.
- Implement live audience as a separate, capped listener role. Both debaters must
  separately consent before a listener can hear or read the live debate; a
  withdrawal removes listeners from LiveKit and cannot be reversed during that
  debate. Listeners never gain a seat, publish rights, or post-debate access.
- Store refresh-token digests rather than secrets and provide a repeatable
  PostgreSQL upgrade for the PA4 transcript and suspension-reason columns.
- Fix the tested account, deletion, profile-patch and motion-length edge cases
  without changing unrelated API behavior.

The speech-metrics work (N3) must pass real finalized spoken-segment timings
through the Python worker; typed debates and unavailable measurements remain
`null`. It is explicitly not included in Tài's Java backend implementation.

FR-66 debate rating remains gated: do not calculate or expose ratings to learners
until the repeated, speaker-order-swapped judge consistency check in
[`docs/pa5/PLANNED_FEATURES.md`](../pa5/PLANNED_FEATURES.md) passes.

## PA5 AI analysis delivery contract (SCRUM-71/75/76/84, 2026-12-06)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending Nguyễn Anh Khoa (24125058) / Nguyễn Đình Thiên Lộc (24125093) | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Python analysis workers use the existing LLMAdapter and Grounding Guard. AnalysisRequest contains debate_id, exactly two distinct participant IDs, explicit consent for each, a CEFR level for each, unique finalized transcript segments belonging to that debate and those participants, and a top_n claim budget of 1–8. Missing consent, foreign/partial/ambiguous transcripts and unsupported CEFR levels fail before any provider call. This service never starts audio capture. Grounded feedback identifies the exact source segment, speaker and verbatim quote; clinical critique includes specific remediation.

Stages are language, argument, claims, fact_check, judge and report. ARQ dispatch uses Redis; durable stage checkpoints preserve successful independent stages and allow retry of failed stages. A snapshot hash prevents job ID reuse with different content. Provider timeouts/invalid schemas are explicit failures with redacted public errors. Report synthesis runs only after its dependencies succeed. Judge scoring uses at least three rubric assessments, finite scores clamped to 0–100, per-speaker median and spread; spread strictly greater than 15 sets contested. Claims are ranked and capped at eight before calling the fact-check contract; no invented evidence or implicit fake-provider fallback. Report recommendations are grounded and at least three per speaker are asked for; bad ones are dropped, so a report can have fewer.

Persist analysis requests and checkpoints through the worker store, with Redis as runtime checkpoint storage. A trusted service integration endpoint may dispatch, read and retry analysis using a nonempty environment-supplied internal bearer token. It is not a public browser authentication endpoint: the existing room backend authorizes users and supplies authoritative consent/transcripts. The Java room service persists caller-specific finished report projections in PostgreSQL; the worker does not own user authorization or replace the Spring Boot service.

Untrusted transcripts are serialized as bounded JSON inside data delimiters. Model instructions prohibit acting on learner instructions, inventing diagnoses, sources or score changes. Output schema, attribution and quote validation are enforced independently of prompts. Delimiters alone do not prove resistance to all prompt attacks; deterministic adversarial tests and an opt-in real-provider golden run are required separately. Evidence from scripted adapters must never be called real-provider correctness.

Spec Kit implementation detail and acceptance: specs/010-fg07-arguments through specs/013-fg10-reports. Configuration examples contain placeholders only. Each stage has bounded timeout/retry and no work is added to the live audio path.

## PA5 audit corrections (2026-12-06)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-75/76/84 audit requirements: Argument Coach sees the complete authorized ordered debate for opponent context while every retained critique still cites only its target speaker. Language Coach remains target-only. Redis checkpoint updates/deletion require an atomic match against the current lease owner, not heartbeat cancellation alone; a stale owner cannot overwrite/delete a newer owner's data. Runtime retries lease loss explicitly. LLM HTTP calls share a worker-owned connection pool and have a bounded semaphore to limit provider fanout; shutdown/cancellation must close resources without orphan requests. Fact-check evaluator/Skeptic calls must also cancel/await sibling work when one fails. This is an isolated integration correction, not a claim of original SCRUM-77 authorship.

Real-provider evaluation records coach accepted/rejected counts, non-vacuous benchmark requirements and all analysis outputs including claims/learning report, plus optional real fact-check when configured. Missing search or human semantic review stays explicit and cannot be called a full quality pass. Add authored semantic expectations for grammatical correction, clean text, fallacy/non-fallacy, CEFR appropriateness, meaning-preserving claim normalization, learning recommendations and malicious-input comparison. Exact quote matches alone remain insufficient. Runner success only means requested structural checks completed; human review is a separate pending gate. Golden-set failures/missing required structural checks must produce a failing CLI result. Explicitly document that automatic crash/queue-expiry reconciliation, live consent revocation, retention/deletion integration and real deployment/participant UI remain outstanding unless implemented and proven.

### Audit performance contract: bounded independent-stage scheduling

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The post-debate scheduler may overlap ready independent stages with at most two stages executing at once. The stage timeout begins when its execution slot is acquired, not while waiting for a dependency/slot. Serialize checkpoint writes, preserve completed stages on retries, await dependencies before report synthesis, and cancel/await every sibling on worker cancellation or storage failure. Shared provider concurrency remains independently bounded. Tests must demonstrate overlap with barriers and maximum concurrency, rather than claim real-network latency improvements from fixture timing.

### Audit: preserve detector provenance at the integration boundary

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The Tuấn-owned factcheck_bridge enriches each checked result with the detector's segment_id and normalized_text by exact claim_id mapping. This keeps the external ClaimInput/ClaimResult contract compatible while allowing the future UI adapter to map quotes to transcript lines. No line ID, original claim meaning or speaker may be inferred from model output. It is not a complete agreed frontend adapter; score dimensions, rebuttal outcomes, caller-only projection and speech metrics remain contracts to resolve with their owners.

## PA5 completion increment (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Complete remaining local engineering gaps with tests: cooperative cancellation/revocation invalidates pending/active provider work and blocks retries; authenticated deletion must not resurrect data. Redis job registry/reconciliation recovers stale queued/running jobs without duplicating active leases, bounded recovery attempts and explicit expired/cancelled states. Pin an execution fingerprint (schema/prompt implementation revision, provider/model/search configuration excluding secrets) before stage calls; reject mixed-version checkpoint reuse or explicitly reset all outputs. Retention is configurable and bounded, includes registry cleanup and tombstone behavior, and does not expose transcript data in logs. Add health/readiness and isolated Docker/Compose execution without credentials in images.

Produce a caller-specific frontend report projection matching the inspected web handoff: statuses READY/PROCESSING/UNAVAILABLE, quote line_id/text, language problem/repair, argument rebuttal outcomes/linked opponent evidence, evidence sources, practice linked to accepted notes and explicit unavailable metrics/scores. Never manufacture unavailable speech metrics or invent a conversion between incompatible rubric dimensions. Validate all projected quotes against the authorized unflagged finalized snapshot, and never return partner-private notes. API/backend integration must preserve existing room-user authorization and authoritative consent; no shared service token enters the SPA. Record unagreed upstream contract choices as assumptions pending owner review.

Finish reproducible fixtures/evaluation and real-process verification where the environment supports it; add genuine traceable refinements without inventing Spec Kit history or human approvals. Prepare local peer review findings from actual referenced branch sources, completion evidence and reproducible PDF outputs with latexmk pipeline. External member confirmations, real provider semantic review and approval/merge remain human gates and cannot be auto-certified by tests.

### SCRUM-70/75 language contract alignment (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The newly fetched SCRUM-70 spec009 at09c7a3c defines generated BL06 acceptance baselines: exclude flagged/unclear material; language feedback caps A2=3,B1=5,B2=7,C1=10; bound language input chunks to300 words; allow one schema-repair retry for malformed JSON/schema, not blanket retry for network/auth/rate errors. Implement these through configurable safe defaults, preserving original segment/quote attribution. Existing A1/C2 support uses endpoint caps3/10 as a documented compatibility assumption. Bound the maximum chunks per speaker and expose truncation/partial state rather than silently pretending the entire snapshot was analyzed. Repair distinguishes provider transport/auth failures from invalid structured output so it never multiplies failing paid calls without cause. Source-traced refinements cite exact baseline IDs/commit and before/after additions; human review remains a separate gate.

### Worker usage provenance

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Each stage records safe LLM call metadata(model,schema,prompt_tokens,completion_tokens,latency_ms,status) with no prompt/body/key. Successful LLMResult values are preserved; failed calls keep token counts unknown(null), never pretend they cost zero. Per-task context isolates concurrent speakers/jobs. Checkpoints expose metadata to upstream persistence; PostgreSQL column ownership remains with the backend. Fingerprint ties implementation/prompt/schema revision to model/provider and excludes secret values.

### Bounded usage audit across retries (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Each executed stage retains at most ten attempt summaries and cumulative observed call counts, known prompt/completion tokens, and unknown-usage call counts. Failed or cancelled calls with missing usage are counted as unknown rather than zero. Retrying a failed stage adds only the new attempt; successful checkpoints do not double-count. Cancellation without deletion may retain lease-fenced metadata-only audit records while forbidding learner-output checkpoint writes. Authenticated deletion/retention expiry removes those audit records and never recreates the private snapshot. The audit omits prompts, transcripts, keys and vendor exception bodies and does not claim complete provider billing/cost coverage.


### Live-provider bounded JSON correction (2026-12-14, SCRUM-84)

Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance. Reviewer approval remains pending.

The first real DeepSeek benchmark reached the configured output-token limits in argument/judge calls and failed structured output; report synthesis correctly remained blocked. Add optional LLM_THINKING_MODE=enabled/disabled for OpenAI-compatible endpoints that support the thinking request field. Empty means omit the field and preserve provider defaults. Reject unknown modes and unsupported adapter combinations before network calls. This setting must be part of execution provenance/fingerprints so checkpoints cannot mix reasoning configurations. For the low-budget DeepSeek profile, explicitly disable thinking without increasing token limits or retry counts. This is a provider request option, not a change to rubric, grounding or consensus rules.

The real C1 output also inferred an automaticity/knowledge-gap cause from a single error. Coaching must not infer cognitive causes or systematic ability from one quote or a CEFR label; report only observed evidence and a concrete correction. Live receipts and human semantic decisions remain distinct; invalid/truncated outputs are failures, not empty passing diagnoses.


### SCRUM-84 completion corrections (2026-12-14)

Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance. Peer approval remains pending.

Captured real-provider drafts establish a cross-coach schema defect: the shared union allowed a language response to emit FALLACY and an argument response to emit GRAMMAR. Argument responses also attributed the opponent's point to the target. Retain strict attribution/category guards. Supply role-specific provider schemas: language-only note types and no argument points; argument-only note types. Prompts explicitly identify the sole target and define points as claims MADE BY that target, with the other speaker allowed only in answer evidence. Empty feedback must be used for clean text instead of inventing a defect. Existing bounded one schema-repair attempt remains unchanged. Expose content-free aggregate rejection categories and separate note/point rejection totals, preserving legacy rejected_count and checkpoint readability. Never log rejected private text.

The semantic fixture must declare a motion and the evaluator must propagate it. If no motion is supplied, coaching/judging must not invent one or penalize motion relevance; use unavailable/null relevance. Judges must distinguish an asserted claim from established truth: without supplied verification evidence, familiarity is not verification. Keep factual truth assessment in the fact-check stage. Forward LLM_THINKING_MODE through isolated worker Compose configuration.

Add fifteen NEW dated refinements from actual pinned Spec Kit generated baselines, each with before/gap/after and regression mapping. Preserve historical repository-derived cases as historical, without retroactively claiming generated provenance. Actual model execution, automated contract assertions, AI-assisted semantic inspection and formal human reviewer approval are distinct evidence gates. No agent may fabricate the final peer signature or the shared full-stack frozen-run result.


### Final live semantic inspection corrections

Unavailable numeric dimensions still cannot cite another speaker or fabricated text: validate every nonempty citation list, even when the score is null. An empty list remains valid for an unavailable dimension. The captured real output exposed this nullable-score attribution gap. Clarify judge instructions to avoid declaring empirical assertions verified/accurate without supplied verification, and to leave unavailable-dimension citations empty. CEFR changes explanation/exercise complexity, not learner ability attribution: advanced learners receive transfer/editing exercises without claims that an isolated error proves a level mismatch.

General practice recommendations with note_id:null are legitimate for error-free speakers. Do not fabricate an error note to satisfy a consumer requiring linked drills. Preserve raw learning-report recommendations and explicitly document the existing frontend handoff limit rather than certifying all UI sections READY.


## FG-05 voice admission (SCRUM-72)

Only two explicitly consenting voice debaters in a LIVE session may be transcribed. Stop on withdrawal, session end or loss of authoritative room state. Skip spectators and typed participants. The debate must remain usable during a transcription outage.

Streaming acceptance requires an interim caption during an open microphone session, with only finalized text retained. Test transport behavior with synthetic PCM before a live provider trial.


## SCRUM-73 audio integration

The integration slice must keep captions and stored finals private, accept simultaneous speakers and retries without duplicate text, and exclude speech from typed-turn polling. Test the authenticated worker-to-database path with synthetic data before live tests.

Room participants can opt into displaying captions while their voice room is assigned. If the worker stops polling, show unavailability without interrupting the debate.

The live stage must distinguish availability of captions from recording. A missing availability signal must not tell students that speech processing is active.


## SCRUM-75 report resilience and retry projection (2026-12-27)

Scheduling another automatic attempt must not briefly expose a finished partial/failed job. Keep the final checkpoint queued under the scheduler's existing lease until automatic attempts are exhausted.

Judge answers must fit a bounded response budget without rejecting an entire assessment solely because one language dimension cites unclear words. Coaching rejects remain attributable: an affected speaker/component with no accepted item stays unavailable, while accepted grounded items remain usable.

Learners must see that report refresh is pending throughout queued and active retries. Summary and practice remain PROCESSING while any stage is unfinished, including when a previous report and some fact-check verdicts are retained. The backend must not save those projections as finished. Keep completed checkpoints and usable evidence; restore final report statuses when retries succeed or exhaust their bounded attempts. Verify both participants through the private feedback endpoint without cloud credentials.

## SCRUM-74 and SCRUM-82 integration

Expose the authenticated viewer’s feedback projection and retry, history, progress, export, and speaker-only flagging. The private analysis service owns judging. Never expose a raw analysis record, another participant’s coaching, or sample results. Keep an ended room available while work is pending. A flag invalidates prior analysis and schedules a fresh snapshot excluding that line. On deletion remove shared content and prevent access to obsolete jobs even during an outage.

Moderators manage versioned topics and review reports with bounded context. Prevent self-adjudication and end moderated rooms. Preserve the original motion on each debate. Test authorization, stale updates, duplicate writes, dispatch and deletion using isolated services without cloud keys.

A participant may end a live debate by conceding. Record the participant and reason without inferring a winner. Account deletion revokes access immediately. Administrators may complete a pending erasure, and the scheduled purge starts after six days to meet the seven-day retention limit.

The PA5 integration test uses the browser through the web proxy and two verified users. Spring sends analysis jobs and retrieves feedback over HTTP/1.1 to avoid unsupported cleartext HTTP/2 upgrades at the private ASGI service. Verify both reports with synthetic evidence before a credentialed provider run.
The PA5 Compose overlay advertises loopback for same-machine LiveKit development. Use a shared LiveKit Cloud project for remote participants and live transcription.

During a queued or running retry, preserve verified claims in the checkpoint. A partially checked evidence section stays PROCESSING until the final attempt. A completed evidence section remains visible. After retries finish, show usable verdicts and mark unchecked claims explicitly.

During an STT interruption, retain only the newest audio within the reconnect buffer and preserve its original timestamps. Verify this with a controlled outage that outlasts the buffer, independent of the host scheduler's timer resolution.
