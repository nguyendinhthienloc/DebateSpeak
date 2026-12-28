# PA5 Reflective Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-87. Status: **submitted version, 28 December 2026**. Sections 1–4 use facts from the repository, pull requests, Jira and sprint retrospectives up to 2026-12-24. Section 5 is written by each member, except Tài's entry, which Lộc wrote. Each member confirmed their entry by 28 December 2026.

## 1. Team experience
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

### What went well
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- **Contract-first frontend work.** In PA4 Triết wrote `web/API_CONTRACT.md` and a local mock API before the backend existed. With it the room and audio screens were built and covered by about 190 Playwright tests while Tài was still writing `RoomController`. When the backend merged, it implemented all 13 endpoints in the contract, so the two halves met with few surprises.
- **One owner per file, one checklist owner.** After the PA2 feedback (missing files and missing Spec Kit entries), we gave each member a `TODO.md` and one person a checklist with one row per required file. PA3 and PA4 were then submitted with every PDF, meeting note and Jira screenshot. The same rule cut merge conflicts, because two people never edited the same document.
- **Reviews caught real defects.** Review of PR #72 found that a revision had cut the use-case diagrams from 11 to 3 and removed Triết's credits; both were restored before merge. Review of the C4 drafts (PR #78, #79) found components drawn as live that did not exist yet.
- **Deterministic speaker attribution.** Choosing one audio track per speaker (FG-04) instead of separating speakers from mixed audio made speaker labels exact. It also made the transcription worker easy to test with fakes (PR #81, #83).

### Challenges
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

- **Uneven contribution in the repository.** On `pa5` at `ea2e66d`, without merges and with `.mailmap` applied, Lộc and Triết wrote most commits (150 and 137). Khoa wrote 39, Tuấn 11 and Tài 5. The raw count understates Tài, whose PA4 backend code was merged through PR #78. Still, the gap is real: much of the work, and much of the risk, sat with two people. A missing person on those two would have stopped a sprint.
- **A late change of backend stack.** The proposal planned a Python FastAPI backend. On 2026-11-14 the team moved to Java Spring Boot, which Tài knew better. The switch was right for delivery, but the old Python API (`api/app/`) stayed in the repository. CI kept testing it for a sprint, and some diagrams still described it.
- **Too much scope for the time.** We defined 10 functional groups in PA1. By PA3 we had to cut Build 1 to what FG-03 needed (2026-11-03). Sprint 5 then had to build FG-05 to FG-10 in nine days (2026-12-03 to 12-11). Every AI report depends on the backend schema, which was committed only on 22 December. The last feature branches reached `pa5` on 24 December, 13 days after the planned end.
- **Process slips under deadline.** In PA4 a backend commit pushed to a documentation branch deleted all 20 files under `api/app/` (PR #78). PR #81 merged with 7 lint errors because `pa4` did not require green CI. The PA4 demo video was still missing at the sprint review. In PA5 the team held its sprint meeting only on 24 December, and Jira showed tasks as Done while their documents were still missing.

## 2. Spec Kit experience
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

We used Spec Kit from PA2: a constitution in `.specify/memory/`, then one folder per feature in `specs/` (`001` frontend baseline to `007` FG-04 audio, and `008`–`013` for Build 4). Each folder holds `spec.md`, `plan.md`, `tasks.md` and usually `quickstart.md`.

**Benefits compared with how we worked before**

- **It forced decisions before code.** `specs/006-fg03-rooms/spec.md` fixed the room states, the 8-character invite code and the error for a full room (`409 ROOM_FULL`) before anyone wrote the controller. The frontend and backend then agreed on behaviour without meetings.
- **Tasks made progress visible.** `tasks.md` split FG-03 into 36 lines of small, checkable steps, which we copied into Jira and member TODOs.
- **It gave us test cases to start from.** The acceptance criteria became the first draft of our PA5 cases, for example AC-1.4 in `specs/007-fg04-audio/spec.md` ("non-participants requesting a token receive 403").

**Limitations**

- **Specs drift once code changes.** In PA5 we checked the generated specs against the code. Spec 006 lists `POST /rooms/{id}/ready`, but the code uses `PUT` to mark ready and `DELETE` to withdraw. Spec 007 lists `GET /rooms/{id}/audio-status`, which was never built. Nothing in the workflow warns when this happens; we found both by hand (see `test_cases/loc_factcheck_security.md`, refinement log).
- **Generated text promises more than it proves.** Spec 007 says speaker attribution is "100% deterministic". That is true for labels, but it reads like a measured result. A reviewer has to separate design intent from evidence.
- **Generated tests are not run tests.** The acceptance criteria are prose. Turning them into Playwright, JUnit or pytest tests was still manual work, and the frontend tests run against a mock API, so a passing suite says nothing about the real backend.
- **Overhead on small changes.** "Spec before code" is right for features but heavy for a one-line fix. We ended up updating specs after small fixes, which is the drift above.

## 3. AI tools usage
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Tools used: Claude Code, Codex, Antigravity, and graphify (a code knowledge graph). Each sprint's use is logged in `AI_USAGE_LOG.md`.

**Where AI helped**

- **Drafting from real files.** The deployment diagram (SCRUM-59) was drafted from `docker-compose.yml`, so it showed only the containers that existed. This worked best when the AI read the source of truth instead of planning notes.
- **Reviewing pull requests.** AI-assisted review of PR #72 found the dropped diagrams and credits, and review of PR #78 and #79 found diagram-to-code drift. A human checked every finding before posting it.
- **CI and build fixes.** AI found and fixed the 7 `ruff` errors on `pa4` (PR #83) and the Jackson 3 JWT serialization problem during the backend merge.
- **Frontend tests.** Most of the ~190 Playwright tests were written with AI help, then run by Triết in two real browsers.

**Limitations we hit**

- **It drafts plans as if they were facts.** The first C4 drafts drew Caddy, WebSocket sync, Redis and the VAD processor as live, and used old state names (`WAITING/IN_DEBATE` instead of `LOBBY/READY/LIVE`). The AI had read planning notes, not merged code.
- **It acts on the context it is given.** In PA5 an AI planning session first agreed on an FG-08 design (a Spring Boot service with its own UI) before checking Jira. Jira already split FG-08 between Tuấn (claim detection) and Lộc (search and verdicts) and gave the UI to Triết. That version was already coded (PR #93) when the mismatch was found. We closed it and built the agreed stage instead (PR #94).
- **It does not see the whole branch.** The commit that deleted `api/app/` came from a tool-assisted push to the wrong branch. AI made the change quickly; nobody read `git status` first.
- **Confident wording.** AI text tends to say "fully", "100%" and "complete". We added a rule to `AGENTS.md` (§8, brutal honesty) and still had to edit these words out of specs and reports.

## 4. SDLC feedback
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

1. **Start testing in PA3, not PA5.** The PA5 test plan asks us to refine tests Spec Kit generated in PA3 and PA4, but no PA asked us to run them until now. *Suggestion:* each build PA (PA3, PA4) should require a short execution record for its own feature, so PA5 consolidates instead of starting from zero.
2. **Ask teams to size their scope early.** "All functional groups fully implemented" combined with self-chosen scope rewards teams that promised less. We defined 10 FGs in PA1 without knowing our speed. *Suggestion:* at PA2, ask each team to mark FGs as core or stretch, and grade the final demo against the core set plus any stretch delivered.
3. **Make generated tests executable.** Spec Kit output is prose, and grading looks at documents. *Suggestion:* give credit when acceptance criteria are linked to an automated test that runs in CI, and ask for the CI link in the submission.
4. **Cut duplicate PDF work.** Every Markdown file must also be submitted as a PDF, and documents are rebuilt every PA. In PA4 a large share of the last day went to rebuilding PDFs and fixing table overflow. *Suggestion:* accept Markdown rendered on GitHub at a tagged commit, or require PDFs only at the final submission.
5. **Give the last sprint more time.** Sprint 5 holds the hardest technical work (all AI features), the test campaign, the reflective report and the final package, in about nine days. *Suggestion:* move the test plan to PA4, or make PA5 three full weeks.
6. **Show contribution through reviews, not only commits.** Commit counts missed real work in our team (code merged through another member's PR, reviews, meetings). *Suggestion:* ask for a per-member list of PRs authored and reviewed, which GitHub already records.

## 5. Individual contributions
*Performed by: each member as named, except Tài's entry (Nguyễn Đình Thiên Lộc, 24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Each member writes 3–5 sentences in their `docs/pa5/<member>/TODO.md` under "Reflection". Lộc copies them here unchanged, and asks each member to confirm their entry; the line under each name shows the status. Tài was unavailable, so Lộc wrote that entry from the Git history.

### Nguyễn Đình Thiên Lộc (24125093) — DevOps & QA / Fact-Checking Lead
*Performed by: Nguyễn Đình Thiên Lộc (24125093) (source contribution) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093), confirmed through Triết | Edited by: Codex (compilation)*

I was Scrum Master for most of the project and passed the role to Khoa in Sprints 3 and 4, so that Khoa could contribute more and practise leading; I also set up the CI, built the FG-08 fact-check stage and wrote the access tests that found BUG-01. The hardest moment was a conflict: the team had not reviewed work I had asked them to check, a mistake got through, and I was too harsh about it, but we all apologised and settled it a day later, and I learned not to rush and to raise problems calmly. I also learned to manage risk: when key backend work fell behind, Triết, Khoa and I helped to finish it, partly through pair programming, and after missing files first cost us half of the PA2 marks, our teacher let us make up for it and we ended with about 44 out of 50. I relied heavily on AI for code, tests and drafts, so I learned to coordinate AI tools, MCP servers and skills as well as to develop software; this saved us a lot of time, but I still had to check the results against Jira and the merged code. Next time I would hold more meetings in person, because they worked much better for us than meeting only online.

### Nguyễn Bảo Minh Triết (24125047) — Frontend & WebRTC/Audio Lead
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Bảo Minh Triết (24125047), confirmed through Lộc | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

I set up the first version of the frontend, decided its architecture and chose the websites we used as design references. In PA5 my work covered the live transcript, moderation, report, history and progress pages (SCRUM-78, SCRUM-79) and the frontend test cases (SCRUM-81). I relied on Claude Code for most of the PA5 code and tests, while I decided the order of the work, chose between layouts and reviewed the screens visually. The hardest lesson came on 24 December: almost all our tests passed, but a wider bug search still found that browser translation could blank the whole app and that a slow connection froze the room page. Next time I would test on slow connections and against the real backend much earlier, not mainly against a mock.

### Nguyễn Hồng Tấn Tài (24125078) — Backend & Real-Time Media Lead
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078), confirmed through Triết | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

_Written by Nguyễn Đình Thiên Lộc (24125093) from the Git history, because Tài was unavailable at the time. Tài has since read and confirmed it._

Tài built the Java Spring Boot sign-in backend in November (`3f585e0`, `3f5e8f1`) and wrote the PA4 room API (`e9601d9`, merged through PR #78). In PA5 Tài fixed expired rooms (SCRUM-60, `c9f24fb`) and added debate controls, stored reports, live audience endpoints and sign-in fixes, with backend tests (PR #118, #124). According to Tài's AI usage report, Tài also drafted the transcript schema, the report APIs and the backend test cases (SCRUM-73, 74, 82); Khoa integrated and committed the final versions. Most of Tài's PA5 commits came on 24 December, 13 days after the planned end of the sprint, which left little time for review and testing with the other parts. The lesson for the team is to merge backend work in smaller pieces and to name a backup owner early.

### Nguyễn Anh Khoa (24125058) — AI Audio & Speech Pipeline Lead
*Performed by: Nguyễn Anh Khoa (24125058) (source contribution) | Reviewed by: Nguyễn Anh Khoa (24125058), confirmed through Triết | Edited by: Codex (compilation)*

In Sprint 5, I authored the FG-05 and FG-06 Spec Kit specifications (`SCRUM-70`), built the LiveKit hidden-participant transcription worker, VAD segmentation, STT provider adapters, and deterministic speaking metrics (`SCRUM-72`), verified them through the STT test suite (`SCRUM-83`), and synchronized the PA1–PA5 architecture diagrams and specifications with the shipped codebase (`SCRUM-90`). I also helped integrate the audio worker, backend persistence, analysis dispatch, and end-to-end pipeline verification across the Spring Boot and React layers. One key challenge was preventing silent fallback to mock transcripts and ensuring exact character-level alignment between spoken segments, `unclear` spans, and the frontend contract. Through this sprint, I learned how critical strict interface contracts and deterministic testing are for keeping real-time audio, backend APIs, and AI coaching reliable together.

### Trần Lê Anh Tuấn (24125107) — AI Orchestrator & Analysis Lead
*Performed by: Trần Lê Anh Tuấn (24125107) (source contribution) | Reviewed by: Trần Lê Anh Tuấn (24125107), confirmed through Triết | Edited by: Codex (compilation)*

At the beginning of DebateSpeak, I found it difficult to turn the project idea into a clear architecture and decide how the frontend, backend, audio and AI components should work together. When developing and revising the use cases and prototypes, I struggled to cover exceptional situations such as a full room, disconnection or missing consent, and to translate those requirements into screens and messages that users could understand. Later, my AI work depended on other members' transcript, backend and frontend components, so progress on my own module did not mean that the complete user flow was ready to test. Even when individual modules passed their tests, integration still required extra work, and leaving documentation, PDFs and verification until the final phase made the workload harder to manage. I learned that I need to agree on interfaces and dependencies earlier, test small end-to-end flows throughout the project, and schedule documentation and review alongside implementation rather than leaving them until the deadline.
