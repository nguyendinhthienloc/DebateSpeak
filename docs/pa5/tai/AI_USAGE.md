# AI Usage Report — PA5 — Nguyễn Hồng Tấn Tài

*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

Role: Backend & Real-Time Media Lead

## 1. Usage log
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-10 | ChatGPT Codex | SCRUM-73: my draft. The version in `pa5` was committed by Khoa ([652b76a](https://github.com/nguyendinhthienloc/DebateSpeak/commit/652b76a)) | Drafted PostgreSQL/Spring Boot entity schema for transcript persistence/sync and boilerplate for Redis job dispatch | Adjusted foreign-key constraints and timestamp indexing to match the existing DebateSpeak schema; changed Redis queue payload keys to align with the FG-05 worker contract | Ran local Spring Boot migrations, tested transcript sync endpoint via Postman/curl, and verified queued jobs appeared in Redis |
| 2026-12-15 | ChatGPT Codex | SCRUM-74: my draft. The version in `pa5` was committed by Khoa ([0265332](https://github.com/nguyendinhthienloc/DebateSpeak/commit/0265332)) | Suggested REST controller skeletons, DTOs, and error-handling flow for FG-09/FG-10 reports, history, retry, deletion, and moderation APIs | Added stricter ownership/role authorization checks, rejected a soft-delete shortcut in favor of explicit privacy-compliant deletion behavior, and refined HTTP status codes for invalid state transitions | Tested all endpoints locally with valid, unauthorized, and invalid-state payloads and verified DB updates |
| 2026-12-20 | ChatGPT Codex | SCRUM-82: my draft. The version in `pa5` was committed by Khoa ([bafba24](https://github.com/nguyendinhthienloc/DebateSpeak/commit/bafba24)) | Brainstormed edge cases and drafted test-case outlines for backend API, auth, and privacy testing (>= 10 cases) | Removed redundant happy-path cases, added negative cases for cross-user report access and deleted-data leakage, and adapted steps to actual API routes | Executed all test cases against the running backend and logged pass/fail results |
| 2026-12-19 | GitHub Copilot | SCRUM-60: [c9f24fb](https://github.com/nguyendinhthienloc/DebateSpeak/commit/c9f24fb), no PR yet | Co-author of the commit that returns 404 for an expired room and saves the expired state | Not recorded | Two regression tests are in the same commit |

SCRUM-73, 74 and 82 were shared work. The rows above cover my drafts and checks. Khoa integrated and committed the final code and tests on 22 and 23 December, and his own AI usage report covers that part.

My commits in PA5:

- [c9f24fb](https://github.com/nguyendinhthienloc/DebateSpeak/commit/c9f24fb) (19 December): expired rooms, SCRUM-60.
- [fa5455d](https://github.com/nguyendinhthienloc/DebateSpeak/commit/fa5455d) (24 December): room endpoints and debate controls, PR #118.
- [88bf1d6](https://github.com/nguyendinhthienloc/DebateSpeak/commit/88bf1d6) and [b5c184f](https://github.com/nguyendinhthienloc/DebateSpeak/commit/b5c184f) (24 December): report, audience and sign-in fixes, tests and API documents, PR #124.

## 2. Key prompts
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Design Spring Boot entities and a Redis job dispatch payload for FG-05 transcript persistence and async processing based on our existing room/session schema." | Generated JPA entities, repository interfaces, and a basic Redis producer service | Edited — renamed fields/keys to match the team's worker contract and tightened DB constraints |
| "Outline REST endpoints, DTOs, and edge cases for FG-09/FG-10 reports, history, retry, deletion, and moderation with strict user authorization." | Provided endpoint table, DTO structures, and sample service methods | Edited — enforced stricter ownership checks and aligned status codes and deletion flow with project privacy rules |
| "Suggest at least 10 backend test cases covering auth, room/report API authorization, retry limits, and privacy/deletion behavior." | Returned a structured list of functional and negative test cases | Edited — removed duplicates and customized payloads/assertions to actual DebateSpeak routes |

## 3. Spec Kit
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Artifacts I worked on (`specs/...`): none changed in my PA5 commits. I updated `web/API_CONTRACT.md`, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md` and `docs/requirements/PROJECT_PROPOSAL.md`.
- What AI generated and what I corrected: AI helped draft initial API contract descriptions and payload examples. I corrected field names, Redis job payload conventions, authorization rules, and error codes to match the shared backend contract and Sprint 5 implementation.

## 4. Mistakes and limits
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Where AI was wrong, and how I found out: AI initially proposed generic Redis payload fields and omitted strict ownership checks on report retry/deletion endpoints. I caught both issues when cross-checking against the team's worker contract and running unauthorized-access tests locally.
- What I did without AI, and why: Final database migration verification, real-time/Redis integration debugging, end-to-end API testing, and final authorization decisions were done manually because AI did not have live access to our local Docker/Redis state or final team review decisions.

## 5. Confirmation
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Hồng Tấn Tài, 2026-12-24
