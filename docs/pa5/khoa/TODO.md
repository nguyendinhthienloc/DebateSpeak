# TODO — Khoa (AI Audio & Speech Pipeline Lead)

Sprint 5 (PA5). Branch from `pa5`, PR into `pa5`. Only the owner edits this file.

| Task | Jira | Status |
|---|---|---|
| Spec Kit artifacts for FG-05 and FG-06 | SCRUM-70 | Done (PR #119) |
| FG-05 audio worker: LiveKit subscriber, VAD, STTAdapter, metrics | SCRUM-72 | Done (PR #120) |
| STT, attribution and metrics test cases | SCRUM-83 | Done |
| Sync PA1–PA5 architecture and spec docs to final code | SCRUM-90 | Done |

## Reflection
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

In Sprint 5, I authored the FG-05 and FG-06 Spec Kit specifications (`SCRUM-70`), built the LiveKit hidden-participant transcription worker, VAD segmentation, STT provider adapters, and deterministic speaking metrics (`SCRUM-72`), verified them through the STT test suite (`SCRUM-83`), and synchronized the PA1–PA5 architecture diagrams and specifications with the shipped codebase (`SCRUM-90`). I also helped integrate the audio worker, backend persistence, analysis dispatch, and end-to-end pipeline verification across the Spring Boot and React layers. One key challenge was preventing silent fallback to mock transcripts and ensuring exact character-level alignment between spoken segments, `unclear` spans, and the frontend contract. Through this sprint, I learned how critical strict interface contracts and deterministic testing are for keeping real-time audio, backend APIs, and AI coaching reliable together.
