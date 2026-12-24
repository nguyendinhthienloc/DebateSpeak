# TODO — Lộc (DevOps & QA / Fact-Checking Lead)

Sprint 5 (PA5). Branch from `pa5`, PR into `pa5`. Only the owner edits this file.

| Task | Jira | Status |
|---|---|---|
| Sprint 5 setup, CI/CD overhaul, Docker full profile | SCRUM-69 | Done (PR #89, #92) |
| FG-08 fact-checking pipeline (search, evidence, skeptic) | SCRUM-77 | Done (PR #94). TC-08-01-11 with real keys not run |
| Test plan and fact-check / security test cases | SCRUM-80 | Done (PR #90, #96) |
| Test execution matrix and linked bug reports | SCRUM-85 | In Review (PR #122) |
| Final reflective report | SCRUM-87 | In Progress: waiting for three members' reflections |
| Weekly report, meetings, Jira screenshots | SCRUM-89 | In Review (PR #122) |
| BUG-01: ready/unready returns 409 instead of 403 to non-participant | SCRUM-99 | Done (PR #114) |
| Review Tuấn's five real-provider cases | SCRUM-84 | To Do |
| Final freeze, PDFs, git log, package PA5-Group02.zip | SCRUM-91 | To Do |

## Reflection

_Draft, to be confirmed by Lộc._

In PA5 I set up the sprint documents and the CI for Spring Boot, Python and Playwright, built the FG-08 fact-check stage, and wrote the test plan with 19 fact-check and access-control cases. My first version of FG-08 was a Spring Boot service with its own page. It did not match how Jira had split the work, so I closed it and built the Python stage that the analysis pipeline uses today. My access tests found that a stranger could learn the state of a room, and I fixed that bug. I relied heavily on Claude Code for code, tests and drafts, and I learned to check Jira and the merged code before I let it start. Next time I would hold the sprint meeting in the first days and ask for small merges every week, because most of the backend and speech work reached `pa5` only on the last day.
