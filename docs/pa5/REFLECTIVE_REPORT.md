# PA5 Reflective Report — DebateSpeak

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Jira: SCRUM-87. Status: **draft**. Sections 1–4 use facts from the repository, pull requests, Jira and sprint retrospectives up to 2026-12-04. The team will update them after the demo. Section 5 is written by each member and confirmed by them.

## 1. Team experience
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

### What went well

- **Contract-first frontend work.** In PA4 Triết wrote `web/API_CONTRACT.md` and a local mock API before the backend existed. With it the room and audio screens were built and covered by about 190 Playwright tests while Tài was still writing `RoomController`. When the backend merged, it implemented all 13 endpoints in the contract, so the two halves met with few surprises.
- **One owner per file, one checklist owner.** After the PA2 feedback (missing files and missing Spec Kit entries), we gave each member a `TODO.md` and one person a checklist with one row per required file. PA3 and PA4 were then submitted with every PDF, meeting note and Jira screenshot. The same rule cut merge conflicts, because two people never edited the same document.
- **Reviews caught real defects.** Review of PR #72 found that a revision had cut the use-case diagrams from 11 to 3 and removed Triết's credits; both were restored before merge. Review of the C4 drafts (PR #78, #79) found components drawn as live that did not exist yet.
- **Deterministic speaker attribution.** Choosing one audio track per speaker (FG-04) instead of separating speakers from mixed audio made speaker labels exact. It also made the transcription worker easy to test with fakes (PR #81, #83).

### Challenges

- **Uneven contribution in the repository.** Across all branches, Lộc and Triết wrote most commits (133 and 120). Khoa wrote 19, and Tài and Tuấn about 5 each. The raw count understates Tài, whose backend code was merged through PR #78. Still, the gap is real: much of the work, and much of the risk, sat with two people. A missing person on those two would have stopped a sprint.
- **A late change of backend stack.** The proposal planned a Python FastAPI backend. On 2026-11-14 the team moved to Java Spring Boot, which Tài knew better. The switch was right for delivery, but the old Python API (`api/app/`) stayed in the repository. CI kept testing it for a sprint, and some diagrams still described it.
- **Too much scope for the time.** We defined 10 functional groups in PA1. By PA3 we had to cut Build 1 to what FG-03 needed (2026-11-03). Sprint 5 then had to build FG-05 to FG-10 in nine days (2026-12-03 to 12-11). Every AI feature depends on the analysis pipeline, which nobody could start before the schema existed.
- **Process slips under deadline.** In PA4 a backend commit pushed to a documentation branch deleted all 20 files under `api/app/` (PR #78). PR #81 merged with 7 lint errors because `pa4` did not require green CI. The PA4 demo video was still missing at the sprint review.

## 2. Spec Kit experience
*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

We used Spec Kit from PA2: a constitution in `.specify/memory/`, then one folder per feature in `specs/` (`001` frontend baseline to `007` FG-04 audio, with `008`–`013` planned for Build 4). Each folder holds `spec.md`, `plan.md`, `tasks.md` and usually `quickstart.md`.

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
- **It acts on the context it is given.** In PA5 an AI planning session first agreed on an FG-08 design (a Spring Boot service with its own UI) before checking Jira. Jira already split FG-08 between Tuấn (claim detection) and Lộc (search and verdicts) and gave the UI to Triết. The plan was changed before any code was written, but only because someone checked.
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
*Performed by: each member as named | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Đình Thiên Lộc (24125093)*

Each member writes 3–5 sentences in their `docs/pa5/<member>/TODO.md` under "Reflection". Lộc copies them here unchanged, and each member confirms their entry before submission.

### Nguyễn Đình Thiên Lộc (24125093) — DevOps & QA / Fact-Checking Lead
_Pending._

### Nguyễn Bảo Minh Triết (24125047) — Frontend & WebRTC/Audio Lead
_Pending._

### Nguyễn Hồng Tấn Tài (24125078) — Backend & Real-Time Media Lead
_Pending._

### Nguyễn Anh Khoa (24125058) — AI Audio & Speech Pipeline Lead
_Pending._

### Trần Lê Anh Tuấn (24125107) — AI Orchestrator & Analysis Lead
_Pending._
