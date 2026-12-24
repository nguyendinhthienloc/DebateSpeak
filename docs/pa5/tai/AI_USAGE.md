# AI Usage Report — PA5 — Nguyễn Hồng Tấn Tài

*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

Role: Backend & Real-Time Media Lead

## 1. Usage log
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-10 | ChatGPT Codex | SCRUM-73, PR #[number] | Drafted PostgreSQL/Spring Boot entity schema for transcript persistence/sync and boilerplate for Redis job dispatch | Adjusted foreign-key constraints and timestamp indexing to match the existing DebateSpeak schema; changed Redis queue payload keys to align with the FG-05 worker contract | Ran local Spring Boot migrations, tested transcript sync endpoint via Postman/curl, and verified queued jobs appeared in Redis |
| 2026-12-15 | ChatGPT Codex | SCRUM-74, PR #[number] | Suggested REST controller skeletons, DTOs, and error-handling flow for FG-09/FG-10 reports, history, retry, deletion, and moderation APIs | Added stricter ownership/role authorization checks, rejected a soft-delete shortcut in favor of explicit privacy-compliant deletion behavior, and refined HTTP status codes for invalid state transitions | Tested all endpoints locally with valid, unauthorized, and invalid-state payloads and verified DB updates |
| 2026-12-20 | ChatGPT Codex | SCRUM-82, PR #[number] | Brainstormed edge cases and drafted test-case outlines for backend API, auth, and privacy testing (>= 10 cases) | Removed redundant happy-path cases, added negative cases for cross-user report access and deleted-data leakage, and adapted steps to actual API routes | Executed all test cases against the running backend and logged pass/fail results |

## 2. Key prompts
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| "Design Spring Boot entities and a Redis job dispatch payload for FG-05 transcript persistence and async processing based on our existing room/session schema." | Generated JPA entities, repository interfaces, and a basic Redis producer service | Edited — renamed fields/keys to match the team's worker contract and tightened DB constraints |
| "Outline REST endpoints, DTOs, and edge cases for FG-09/FG-10 reports, history, retry, deletion, and moderation with strict user authorization." | Provided endpoint table, DTO structures, and sample service methods | Edited — enforced stricter ownership checks and aligned status codes and deletion flow with project privacy rules |
| "Suggest at least 10 backend test cases covering auth, room/report API authorization, retry limits, and privacy/deletion behavior." | Returned a structured list of functional and negative test cases | Edited — removed duplicates and customized payloads/assertions to actual DebateSpeak routes |

## 3. Spec Kit
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Artifacts I worked on (`specs/...`): [list your exact PA5 spec files, e.g., `specs/fg-05/...`, `specs/fg-09-10/...`]
- What AI generated and what I corrected: AI helped draft initial API contract descriptions and payload examples. I corrected field names, Redis job payload conventions, authorization rules, and error codes to match the shared backend contract and Sprint 5 implementation.

## 4. Mistakes and limits
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- Where AI was wrong, and how I found out: AI initially proposed generic Redis payload fields and omitted strict ownership checks on report retry/deletion endpoints. I caught both issues when cross-checking against the team's worker contract and running unauthorized-access tests locally.
- What I did without AI, and why: Final database migration verification, real-time/Redis integration debugging, end-to-end API testing, and final authorization decisions were done manually because AI did not have live access to our local Docker/Redis state or final team review decisions.

## 5. Confirmation
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: [reviewer name (ID)] | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

- [x] I reviewed all AI output listed here and can explain it.
- [x] This report is complete and accurate.

Confirmed by: Nguyễn Hồng Tấn Tài, 2026-12-24
