# Tasks: FG-08 Fact-Checking
*Performed: Nguyễn Đình Thiên Lộc (24125093) | Reviewed: pending PR review | Edited: Nguyễn Đình Thiên Lộc (24125093)*

Target Feature: `008-fg08-fact-check`
Jira: `SCRUM-xx` (key to be added). Owner: Lộc (24125093).

## 1. Spec

- [x] T1.1 `spec.md`, `plan.md`, `tasks.md`, `quickstart.md`.
- [x] T1.2 Endpoint and example in `web/API_CONTRACT.md`.
- [x] T1.3 FG-08 build note in `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md`.

## 2. Backend (`api/authify/`)

- [x] T2.1 `SearchAdapter`, `LLMAdapter` and fake, Tavily, Gemini and unavailable implementations.
- [x] T2.2 `FactCheckConfig` reads `SEARCH_*` and `LLM_*`.
- [x] T2.3 `FactCheckEntity` and `FactCheckRepository`.
- [x] T2.4 `FactCheckService`: checks, pipeline, grounding guard, verdict mapping.
- [x] T2.5 `POST` and `GET /api/v1/rooms/{id}/fact-check`.
- [x] T2.6 JUnit tests with fakes and mocks.

## 3. Frontend (`web/src/`)

- [x] T3.1 `rooms/factCheck.ts` client and guard.
- [x] T3.2 `pages/rooms/FactCheckPanel.tsx` with loading, unavailable, no claims, claim list and demo notice.
- [x] T3.3 Playwright `web/tests/fact-check.spec.ts`.
- [ ] T3.4 Triết confirms or moves the panel's place on the wrap-up screen.

## 4. Follow-ups

- [ ] FG-09 Skeptic and `CONTESTED` flag.
- [ ] Try Tavily and Gemini with real keys on the demo machine.
