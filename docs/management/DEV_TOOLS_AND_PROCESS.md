# Part E: Development Tools & Process Setup — DebateSpeak AI

> **Course record.** Paths under `docs/pa2`, `docs/pa3` and `docs/pa4` refer to folders that are now only in the Git history: [version of 28 December 2026](https://github.com/nguyendinhthienloc/DebateSpeak/tree/9f04172e70d0963ed24e19ca78326904bd850ef3/docs).

| Field            | Description                                                                   |
| ---------------- | ----------------------------------------------------------------------------- |
| Course           | CS300 / CSC13002 — Introduction to Software Engineering                      |
| Document         | **Part E: Scrum Process, Engineering Tooling Setup & Multi-Sprint WBS** |
| Score Allocation | Part E (5 Points)                                                             |

---

## 1. Scrum Methodology & Incremental Development Strategy (5 Sprints = 5 PAs)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Bảo Minh Triết (24125047) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

Our team adheres strictly to the **Agile Scrum framework combined with an Incremental Development model** structured across **5 Sprints**, corresponding directly to the 5 course Project Assignments (PA1–PA5):

```mermaid
graph TD
    subgraph IncrementalSlices ["5 Vertical Product Increments across 5 Sprints / PAs"]
        S1["Sprint 1 / PA1: Foundation & Project Conception<br/>- Proposal (10 FGs), Survey, Team Contract, Dev Setup<br/>- Baseline monorepo, linters, Docker Compose skeleton"]
        S2["Sprint 2 / PA2: Project Planning & Architecture Foundation<br/>- Project Plan, Vision Document, Spec Kit Init (/src)"]
        S3["Sprint 3 / PA3: Use-Case Modeling & First Functional Slice<br/>- Use-Case specs & diagrams, Changes.md<br/>- Build 2: Full-Stack Implementation of 1 FG (Room Lobby + Auth) + Demo"]
        S4["Sprint 4 / PA4: Software Architecture & Second Implementation Slice<br/>- C4 Context, Container, Component & Deployment diagrams<br/>- Build 3: Full-Stack Implementation of 2 FGs (Live Audio + Speech Pipeline) + Demo"]
        S5["Sprint 5 / PA5: Comprehensive Testing, Hardening & Final Product Demo<br/>- Test Plan & refined test cases, Golden set evaluation, Reflective Report<br/>- Build 4 (Release): Final Live 15-min product demo of all 10 FGs"]
    end
    S1 --> S2 --> S3 --> S4 --> S5
```

### Incremental Development Principles

1. **Vertical Slices Over Horizontal Layers:** Each increment integrates frontend UI, backend logic, and database persistence so that the increment is immediately testable by end users.
2. **Continuous Integration & Regression Guarding:** Code from each increment is merged into `pa2` only after automated tests pass, and the sprint branch is merged into `dev` only after Sprint Review. Existing working functionality is never broken to support upcoming increments.
3. **Spec Kit & Traceability:** Starting from PA2 initialization, Spec Kit artifacts guide feature implementations with strict traceability from use cases to tests.

```mermaid
graph LR
    subgraph SprintCadence ["Sprint Cadence (2-3 Weeks)"]
        SP["Sprint Planning<br/>Day 1"] --> S1["Scrum Meeting 1<br/>Mid-Week 1"]
        S1 --> S2["Scrum Meeting 2<br/>Mid-Week 2"]
        S2 --> SR["Sprint Review & Retro<br/>Final Day"]
    end
```

- **Sprint Planning Meeting (Day 1 of Sprint):** Review course PA requirements, decompose backlog into Jira user stories, estimate story points, and commit to the Sprint Backlog.
- **Scrum Check-ins (2 Meetings per Sprint):** Held mid-week to evaluate progress against the sprint burndown chart, identify emerging technical blockers, and coordinate API contracts.
- **Sprint Review & Retrospective (Final Day of Sprint):** Demonstrates working software against acceptance criteria, conducts an honest team retrospective, and compiles PA submission artifacts.

### Team Meeting Evidence & Automated AI Minutes

As part of our Scrum cadence, team meetings are conducted synchronously via Google Meet with automated AI note-taking and minutes extraction (Gemini in Google Meet), generating structured meeting artifacts distributed directly to team members:

|                                    Live Scrum Meeting Session                                    |                                 Automated Gemini Meeting Minutes                                 |
| :----------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------: |
|            Google Meet In-Call Session (screenshot removed for privacy)            |        Gemini Automated Meeting Notes (screenshot removed for privacy)        |
| *Figure 1.1: Live Scrum check-in meeting on Google Meet with Gemini AI note-taking activated.* | *Figure 1.2: Automated meeting notes, concept review, and action items distributed via email.* |

---

## 2. Jira Task Management Standards

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Trần Lê Anh Tuấn (24125107)*

The team utilizes **Jira** for end-to-end task tracking following strict course guidelines:

1. **Complete Project Logging:** All activities—including coding, writing documentation reports, research spikes, self-training, and setting up CI pipelines—are logged as formal Jira issues.
2. **Single Assignee Invariant:** Every Jira issue is assigned to **exactly one team member** (no shared tickets). Collaborative tasks are decomposed into distinct paired sub-tasks.
3. **Strict Date Progression:**
   - Every issue records an explicit **Creation Date**, **Assignment Date**, and **Completion Date**.
   - Tasks are created and assigned *during Sprint Planning before work begins*.
   - Tasks are completed individually as work finishes throughout the sprint—**no batch completions at the end of sprints**.
4. **Task Estimates:** Every task has an initial Story Point estimate (1, 2, 3, 5, 8) and an assigned priority (`BLOCKER`, `CRITICAL`, `MAJOR`, `MINOR`).

---

## 2A. Platforms of Work

Every platform the team uses, who owns its setup, and how it connects. Keep this table in sync with the per-member `docs/pa3/<member>/TODO.md` files.

| Platform | Used for | Connection / location | Owner |
|---|---|---|---|
| GitHub | Repository, branches, PRs, reviews, CI (Actions) | Git remote `origin`; branches per §3 below | Lộc (release custodian) |
| Jira | Tasks, sprints, board, burndown | Project key `SCRUM` (named "DebateSpeak"); Claude connects through the Atlassian MCP connector at `https://mcp.atlassian.com/v2/mcp` | Lộc (creates project, A-6) |
| Google Meet with Gemini notes | Scrum meetings and minutes | Team Meet link | Khoa (SCRUM-23 minutes) |
| VS Code | Local editor; Atlassian extension for viewing Jira | Local install per member | Each member |
| Docker Compose | Local PostgreSQL 16, Redis 7, LiveKit dev | `docker-compose.yml` | Lộc |
| Spec Kit | Specifications, plans and tasks | `.specify/`, `.github/skills/`, generated `specs/` | Lộc (SCRUM-22) |
| LaTeX (`latexmk`) | PDFs converted from Markdown | `report/pdf/build.py` | Lộc |

Each member signs in to Jira and GitHub with their own account. Do not share tokens or passwords in chat or in the repository.

## 3. Git Workflow & Version Control Invariants

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Hồng Tấn Tài (24125078) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

- **Branching Strategy (Git Flow):**
  - `main`: Production-ready, stable releases (tagged `v1.0-pa1`, `v2.0-pa2`, etc.). Protected branch; direct pushes prohibited.
  - `dev`: Shared integration branch. Receives each sprint's branch after Sprint Review.
  - `pa3` (and `pa4`, `pa5` for later sprints): Sprint branch, branched off `dev`. All task PRs for the sprint merge here.
  - `feature/<task-ID-or-jira-key>-<short-description>`: One branch per task and per performer, branched off the sprint branch (`pa3`). PR target is always the sprint branch.
  - `bugfix/<task-ID-or-jira-key>-<short-description>`: Defect fixes, branched off the sprint branch.
  - Merge path: `feature/*` → `pa3` (task PR, one reviewer) → `dev` (one PR per sprint, opened by the release custodian) → `main` (tagged release).
  - Per-member tasks for PA3 are in `docs/pa3/<member>/TODO.md`; branch names follow `feature/SCRUM-nn-short-name`.
- **Sprint 1 Centralized Documentation Custodian Role:**
  - During Sprint 1 (conception & foundation phase), all five team members collaborated in drafting, review, and editing of project deliverables (documented verbatim via per-section headers).
  - To prevent Git merge conflicts during rapid simultaneous drafting of Markdown files and ensure uniform LaTeX compilation via `latexmk`, **Nguyễn Đình Thiên Lộc served as Documentation Custodian & Git Release Manager**, centralizing integration, running linters, and packaging assignment archives.
  - Starting from Sprint 2 (PA2), each team member will independently branch from `pa2`, commit, and open PRs into `pa2` for their assigned vertical slice implementation tasks.
- **Pull Request Rules:**
  - Every PR requires passing automated CI checks (linting, tests, build).
  - Every PR requires at least **one approved code review** from a designated peer reviewer before merging.
- **Environment Agnostic & Secret Invariants:**
  - **Zero Hardcoded Absolute Paths:** Dynamic relative paths or environment configurations only.
  - **Zero Secret Leaks:** `.env` is strictly git-ignored; only sanitized `.env.example` is committed.

---

## 4. Spec-Driven Development & Spec Kit Integration

*Performed by: Trần Lê Anh Tuấn (24125107) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

- In accordance with course guidelines, the team adopts **Specification-Driven Development** starting from PA1 and preparing for **Spec Kit** initialization in PA2 (in `/src`).
- Before code implementation begins on any feature:
  1. A formal specification (data models, Pydantic schemas, API route contracts, and edge cases) is written and reviewed in `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md`.
  2. Test cases and acceptance criteria are authored in `docs/testing/TESTING_PLAN.md`.
  3. AI coding assistants (GitHub Copilot / Cursor) are constrained using these specifications as prompt context, ensuring code generation directly adheres to architecture invariants.

---

## 5. AI Coding Tooling & Educational Accounts

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Trần Lê Anh Tuấn (24125107)*

All 5 team members have registered and verified educational developer accounts:

- **GitHub Copilot for Students:** Activated via the GitHub Student Developer Pack on university email domains (`@hcmus.edu.vn`). Used for inline autocompletion and unit test scaffolding.
- **Codex/ Antigravity:** Configured with local project context (`AGENTS.md`, `.cursorrules`) to assist with full-stack refactoring, FastAPI schema validation, and React component styling under strict quote-grounding constraints.

---

## 6. Sprint 1 Work Breakdown Structure (PA1 Tasks)

*Performed by: Nguyễn Đình Thiên Lộc (24125093) | Reviewed by: Nguyễn Bảo Minh Triết (24125047) | Edited by: Nguyễn Hồng Tấn Tài (24125078)*

*Note: these are the planned PA1 tasks. The PA1 issues in the SCRUM project (for example SCRUM-1, SCRUM-7, SCRUM-9 to SCRUM-11) do not map one-to-one to this table, so no task keys are recorded here.*

| Task Key  | Task Summary                                                    | Assignee                              | Issue Type     | Story Points | Target Completion |
| --------- | --------------------------------------------------------------- | ------------------------------------- | -------------- | ------------ | ----------------- |
| — | Author Project Proposal & 10 Functional Groups                  | Nguyễn Bảo Minh Triết (24125047)   | Documentation  | 5 pts        | Week 1, Day 4     |
| — | Conduct Existing App Survey (ArguFight, Khaos Live, ELSA Speak) | Nguyễn Hồng Tấn Tài (24125078)    | Research/Doc   | 5 pts        | Week 1, Day 6     |
| — | Draft Team Contract & Accountability Guidelines                 | Nguyễn Anh Khoa (24125058)           | Documentation  | 3 pts        | Week 2, Day 2     |
| — | Author Software Architecture & System Spec Document             | Trần Lê Anh Tuấn (24125107)        | Technical Spec | 8 pts        | Week 2, Day 4     |
| — | Initialize Git Monorepo, Directory Hierarchy & CI Linters       | Nguyễn Đình Thiên Lộc (24125093) | DevOps/Setup   | 3 pts        | Week 1, Day 3     |
| — | Setup Docker Compose (PostgreSQL, Redis, LiveKit dev)           | Nguyễn Đình Thiên Lộc (24125093) | DevOps/Setup   | 3 pts        | Week 2, Day 3     |
| — | Verify Educational AI Coding Accounts (Copilot/Cursor)          | All                                   | Administrative | 1 pt         | Week 1, Day 2     |
| — | Setup `latexmk` pipeline & compile academic PA1 report        | Nguyễn Đình Thiên Lộc (24125093) | Management     | 2 pts        | Week 2, Day 5     |
| — | Compile PA1 Markdown Package & Export Submission PDFs           | Nguyễn Bảo Minh Triết (24125047)   | Management     | 2 pts        | Week 2, Day 6     |
