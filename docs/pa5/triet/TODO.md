# TODO — Triết (Frontend & WebRTC/Audio Lead)

Sprint 5 (PA5). Branch from `pa5`, PR into `pa5`. Only the owner edits this file.

| Task | Jira | Status |
|---|---|---|
| FG-05 live transcript, export/flag, admin and moderation UI | SCRUM-78 | To Do (PRs #103–#105 open) |
| FG-06 to FG-10 report, consensus, history UI | SCRUM-79 | To Do (PRs #102, #107, #109 open) |
| Frontend flow test cases and E2E | SCRUM-81 | To Do (PR #112 open) |
| Final live demo script and rehearsal | SCRUM-86 | In Progress (script drafted, not rehearsed) |
| PA4 narrated demo video (carried over) | SCRUM-65 | In Progress |

## Reflection

_Draft, to be confirmed by Triết. For Section 5 of [REFLECTIVE_REPORT.md](../REFLECTIVE_REPORT.md)._

I set up the first version of the frontend, decided its architecture and chose the websites we used as design references. In PA5 my work covered the live transcript, moderation, report, history and progress pages (SCRUM-78, SCRUM-79) and the frontend test cases (SCRUM-81). I relied on Claude Code for most of the PA5 code and tests, while I decided the order of the work, chose between layouts and reviewed the screens visually. The hardest lesson came on 24 December: almost all our tests passed, but a wider bug search still found that browser translation could blank the whole app and that a slow connection froze the room page. Next time I would test on slow connections and against the real backend much earlier, not mainly against a mock.
