# TODO — Tuấn (AI Orchestrator & Analysis Lead)

Sprint 5 (PA5). Branch from `pa5`, PR into `pa5`. Only the owner edits this file.

| Task | Jira | Status |
|---|---|---|
| Spec Kit artifacts for FG-07 to FG-10 | SCRUM-71 | Code/specifications merged via PR #115 |
| AI orchestrator, FG-06 language coach, FG-07 argument coach | SCRUM-75 | Code merged via PR #116; live coach rejection investigation and integrated acceptance pending |
| FG-08 claim detector, FG-09 judge/consensus, FG-10 learning coach | SCRUM-76 | Code merged via PR #116; real claims/judge outputs collected, report still blocked; acceptance pending |
| AI analysis correctness test cases | SCRUM-84 | Local completion ready: all five real-provider areas executed, 15 sourced refinements; peer review and publication approval pending |
| Personal PA5 AI usage entry | Personal contribution | Completed in AI_USAGE.md; reviewed by the owner on 2026-12-24. Lộc handles the group consolidation. |

## Reflection

At the beginning of DebateSpeak, I found it difficult to turn the project idea into a clear architecture and decide how the frontend, backend, audio and AI components should work together. When developing and revising the use cases and prototypes, I struggled to cover exceptional situations such as a full room, disconnection or missing consent, and to translate those requirements into screens and messages that users could understand. Later, my AI work depended on other members' transcript, backend and frontend components, so progress on my own module did not mean that the complete user flow was ready to test. Even when individual modules passed their tests, integration still required extra work, and leaving documentation, PDFs and verification until the final phase made the workload harder to manage. I learned that I need to agree on interfaces and dependencies earlier, test small end-to-end flows throughout the project, and schedule documentation and review alongside implementation rather than leaving them until the deadline.
