"""
PA5 Jira Issue Creator
======================
Creates all Sprint 5 (PA5) Jira issues for the DebateSpeak project.

Usage:
    python docs/pa5/create_pa5_jira_issues.py --list-sprints
    python docs/pa5/create_pa5_jira_issues.py --sprint-id <SPRINT_ID>
    python docs/pa5/create_pa5_jira_issues.py --dry-run

Required environment variables (set in your shell before running):
    JIRA_EMAIL=your-atlassian-email@example.com
    JIRA_API_TOKEN=your-atlassian-api-token
    JIRA_SITE=ndtloc0304.atlassian.net
    JIRA_PROJECT_KEY=SCRUM

This script will NEVER delete or modify existing issues in previous sprints.
It only creates new Sprint 5 (PA5) issues and optionally moves them into the
specified new Sprint ID.
"""

import base64
import json
import os
import sys
import urllib.error
import urllib.request

SITE = os.environ.get("JIRA_SITE", "ndtloc0304.atlassian.net")
EMAIL = os.environ.get("JIRA_EMAIL", "")
TOKEN = os.environ.get("JIRA_API_TOKEN", "")
PROJECT_KEY = os.environ.get("JIRA_PROJECT_KEY", "SCRUM")

BASE_URL = f"https://{SITE}/rest/api/3"
AGILE_URL = f"https://{SITE}/rest/agile/1.0"

# Verified Atlassian account IDs from PA4 setup
ASSIGNEES = {
    "khoa":  "712020:6a6f9de7-dcf2-4624-bf62-cc7d6df57ad6",   # 24125058 - Nguyễn Anh Khoa
    "loc":   "712020:cdb370c9-eb05-40cd-bcef-8e3d06e97a33",   # 24125093 - Nguyễn Đình Thiên Lộc
    "triet": "712020:81a2cf28-73d9-4ba2-a56b-4a49e7182e70",   # 24125047 - Nguyễn Bảo Minh Triết
    "tai":   "6122b540ec0a83006a162b82",                      # 24125078 - Nguyễn Hồng Tấn Tài
    "tuan":  "712020:ac502ed8-bf45-4dd6-81f2-f72a113b3ebb",   # 24125107 - Trần Lê Anh Tuấn
}

# Format: (summary, description, assignee_key, story_points, label)
PA5_ISSUES = [
    # --- Sprint 5 Setup & CI/CD ---
    (
        "PA5-00: Sprint 5 setup, CI/CD overhaul (Spring Boot + Postgres + Python + E2E) & Docker full profile",
        (
            "Initialize Sprint 5 environment and harden CI/CD pipelines before feature work.\n\n"
            "Scope:\n"
            "- Replace legacy FastAPI CI with Java 17 Spring Boot + PostgreSQL 16 CI + Python Worker ruff/pytest + Playwright\n"
            "- Configure Docker Compose --profile full (Web, API, Postgres, Redis, LiveKit, Python Workers)\n"
            "- Enforce green CI checks on pa5 PRs and clean up carryover Jira board items\n\n"
            "Reviewer: Nguyễn Hồng Tấn Tài (24125078)"
        ),
        "loc", 3, "pa5-setup",
    ),

    # --- Build 4: Complete Remaining Functional Groups (FG-05 to FG-10) using Spec Kit ---
    (
        "PA5-E1a: Spec Kit artifacts for FG-05 (Transcription) & FG-06 (Language Analysis)",
        (
            "Create full Spec Kit workflow artifacts before implementation.\n\n"
            "Deliverables:\n"
            "- specs/008-fg05-transcription/{spec.md,plan.md,tasks.md}\n"
            "- specs/009-fg06-language/{spec.md,plan.md,tasks.md}\n"
            "- Generated baseline test specs for review & refinement in Part A\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "khoa", 3, "pa5-build4",
    ),
    (
        "PA5-E1b: Spec Kit artifacts for FG-07, FG-08, FG-09 & FG-10",
        (
            "Create full Spec Kit workflow artifacts for argument, fact-check, consensus, and reports.\n\n"
            "Deliverables:\n"
            "- specs/010-fg07-arguments/{spec.md,plan.md,tasks.md}\n"
            "- specs/011-fg08-factcheck/{spec.md,plan.md,tasks.md}\n"
            "- specs/012-fg09-consensus/{spec.md,plan.md,tasks.md}\n"
            "- specs/013-fg10-reports/{spec.md,plan.md,tasks.md}\n\n"
            "Reviewer: Nguyễn Anh Khoa (24125058)"
        ),
        "tuan", 5, "pa5-build4",
    ),
    (
        "PA5-E2: FG-05 Audio Worker — LiveKit subscriber, Silero VAD, STTAdapter & Speech Metrics",
        (
            "Connect LiveKit per-speaker tracks to real streaming STT and deterministic speech metrics.\n\n"
            "Deliverables:\n"
            "- workers/transcription/agent.py (LiveKit hidden participant, per-track isolation)\n"
            "- Silero VAD segmentation + Cloud STTAdapter + faster-whisper / LocalMock fallback\n"
            "- Forward speaker-attributed partial/final segments to Backend API / Redis\n"
            "- FG-06 deterministic speech metrics (WPM, filler rate, pause profile, talk-time share, MATTR)\n\n"
            "Reviewer: Nguyễn Hồng Tấn Tài (24125078)"
        ),
        "khoa", 8, "pa5-build4",
    ),
    (
        "PA5-E3a: Backend Schema, FG-05 Transcript Persistence/Sync & Redis Job Dispatch (Spring Boot)",
        (
            "Implement database schema and real-time transcript/job infrastructure in Spring Boot.\n\n"
            "Deliverables:\n"
            "- PostgreSQL entities & repositories: analysis_jobs, language_analyses, argument_analyses, "
            "claims, evidence_sources, judge_evaluations, learning_reports, abuse_reports\n"
            "- Idempotent transcript ingestion keyed by (session_id, speaker_id, seq)\n"
            "- Real-time transcript & room event sync to Frontend (WebSocket/SSE/polling)\n"
            "- Redis 7 queue dispatch when debate transitions to ENDED\n\n"
            "Reviewer: Nguyễn Anh Khoa (24125058)"
        ),
        "tai", 8, "pa5-build4",
    ),
    (
        "PA5-E3b: Backend APIs for FG-09/FG-10 Reports, History, Retry, Deletion & Moderation",
        (
            "Implement post-debate APIs, privacy cascade delete, and admin moderation endpoints.\n\n"
            "Deliverables:\n"
            "- GET /api/v1/debates/{id}/report, GET /api/v1/debates/history, POST /api/v1/debates/{id}/analysis/retry\n"
            "- Transcript export & mis-transcription flag endpoints (FR-27)\n"
            "- Debate/account deletion cascade (FR-04, FR-54) & IDOR authorization checks\n"
            "- Admin Topic CRUD (FR-07) & Abuse Report / Force-close endpoints (FR-16, FR-17)\n"
            "- Keep web/API_CONTRACT.md synchronized\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "tai", 8, "pa5-build4",
    ),
    (
        "PA5-E4: AI Orchestrator (ARQ DAG), FG-06 Language Coach & FG-07 Argument Coach",
        (
            "Build async analysis worker pipeline and grounded language/argument coaches.\n\n"
            "Deliverables:\n"
            "- workers/analysis/ ARQ worker DAG with per-stage status tracking & retry support\n"
            "- Language Coach (CEFR-aware feedback, schema validation, strict Grounding Guard)\n"
            "- Argument Coach (claim/support, rebuttal analysis, quoted fallacy detection)\n"
            "- Prompt-injection delimiters & score-clamping defenses\n\n"
            "Reviewer: Nguyễn Anh Khoa (24125058)"
        ),
        "tuan", 8, "pa5-build4",
    ),
    (
        "PA5-E5: FG-08 Claim Detector, FG-09 Debate Judge/Consensus & FG-10 Learning Coach",
        (
            "Implement claim selection, judge rubric scoring, consensus logic, and report synthesis.\n\n"
            "Deliverables:\n"
            "- Claim Detector (check-worthiness scoring, normalization, top-N cap)\n"
            "- Debate Judge & Consensus Engine (median, spread, >15pt Contested flag)\n"
            "- Learning Coach report synthesizer (summary, key issues, >=3 practice recommendations)\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "tuan", 8, "pa5-build4",
    ),
    (
        "PA5-E6: FG-08 Fact-Checking Pipeline — SearchAdapter, Evidence Evaluator & Skeptic Pass",
        (
            "Implement bounded external fact-checking with transparent uncertainty.\n\n"
            "Deliverables:\n"
            "- SearchAdapter protocol + provider/mock implementation & snippet sanitizer\n"
            "- Evidence Evaluator + Skeptic pass producing 5-level verdicts + contested flag\n"
            "- Source URL + quoted snippet persistence in evidence_sources (never fabricated URLs)\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "loc", 8, "pa5-build4",
    ),
    (
        "PA5-E7: Frontend FG-05 Live Transcript, Export/Flag & FG-02/03 Admin/Moderation UI",
        (
            "Build live transcript UI during debate and moderation/topic management screens.\n\n"
            "Deliverables:\n"
            "- LiveStage speaker-attributed partial/final transcript stream + overlap indicator\n"
            "- Full transcript viewer, export action, and mis-transcription flag control\n"
            "- Admin Topic CRUD screen & learner Abuse Report modal\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "triet", 5, "pa5-build4",
    ),
    (
        "PA5-E8: Frontend FG-06 to FG-10 — Post-Debate Analysis, Consensus, Report & History UI",
        (
            "Build learner report dashboard, evidence cards, and historical progress views.\n\n"
            "Deliverables:\n"
            "- Personalized Learning Report page (English scores, speech metrics, quoted highlights)\n"
            "- Argument structure, fallacy callouts, fact-check source cards & Contested badges\n"
            "- Analysis stage progress indicator, partial-report view & Retry button\n"
            "- Debate History list, longitudinal progress charts, and delete debate flow\n\n"
            "Reviewer: Nguyễn Hồng Tấn Tài (24125078)"
        ),
        "triet", 8, "pa5-build4",
    ),

    # --- Part A: Test Plan, Refined Test Cases (>= 50), Execution & Bug Reports (30 pts) ---
    (
        "PA5-A1: Test Plan & Security / Fact-Checking Test Cases (>= 10 cases)",
        (
            "Author formal PA5 Test Plan and execute Fact-Checking / Security test suite.\n\n"
            "Deliverables:\n"
            "- docs/pa5/TEST_PLAN.md (objectives, scope, features, env/tools, schedule, entry/exit criteria)\n"
            "- docs/pa5/test_cases/loc_factcheck_security.md (>= 10 refined cases covering FG-08 & security/IDOR)\n"
            "- Review & refine auto-generated Spec Kit tests (document changes made)\n\n"
            "Reviewer: Nguyễn Hồng Tấn Tài (24125078)"
        ),
        "loc", 5, "pa5-part-a",
    ),
    (
        "PA5-A2: Review, Refine & Execute Frontend Flow Test Cases (>= 15 cases) + E2E",
        (
            "Validate Spec Kit frontend tests, add negative/edge cases, and run 2-browser E2E.\n\n"
            "Deliverables:\n"
            "- docs/pa5/test_cases/triet_frontend_flows.md (>= 15 refined cases for FG-03/04/10 UI)\n"
            "- Full Playwright E2E suite passing for login -> room -> debate -> report\n"
            "- Execution log (ID, date, Pass/Fail, actual result) & defects reported\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "triet", 5, "pa5-part-a",
    ),
    (
        "PA5-A3: Review, Refine & Execute Backend API, Auth & Privacy Test Cases (>= 10 cases)",
        (
            "Validate Spec Kit backend tests and verify persistence, concurrency, and privacy.\n\n"
            "Deliverables:\n"
            "- docs/pa5/test_cases/tai_backend_api.md (>= 10 refined cases for Room/Token/Report APIs & cascade delete)\n"
            "- Execution log (ID, date, Pass/Fail, actual result) & defects reported\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "tai", 5, "pa5-part-a",
    ),
    (
        "PA5-A4: Review, Refine & Execute FG-05 STT, Attribution & Metrics Test Cases (>= 10 cases)",
        (
            "Validate audio-to-transcript pipeline, speaker attribution, and STT fallback correctness.\n\n"
            "Deliverables:\n"
            "- docs/pa5/test_cases/khoa_stt_pipeline.md (>= 10 refined cases incl. overlap, reconnect, STT failover)\n"
            "- Execution log (ID, date, Pass/Fail, actual result) & defects reported\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "khoa", 5, "pa5-part-a",
    ),
    (
        "PA5-A5: Review, Refine & Execute AI Analysis Correctness Test Cases (>= 15 cases)",
        (
            "Validate AI Coaches, Grounding Guard, Prompt Injection, and Consensus correctness.\n\n"
            "Deliverables:\n"
            "- docs/pa5/test_cases/tuan_ai_analysis.md (>= 15 refined cases for FG-06/07/09 AI outputs)\n"
            "- Golden-set run verifying 100% quote grounding, CEFR differences, and injection resistance\n"
            "- Execution log (ID, date, Pass/Fail, actual result) & defects reported\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "tuan", 5, "pa5-part-a",
    ),
    (
        "PA5-A6: Consolidate Test Execution Matrix & Linked Bug Reports",
        (
            "Compile team-wide test results (>= 50 cases across >= 5 UCs) and defect tracking.\n\n"
            "Deliverables:\n"
            "- docs/pa5/TEST_EXECUTION_REPORT.md (summary counts per feature + full pass/fail matrix)\n"
            "- docs/pa5/BUG_REPORT.md (bug ID, description, repro steps, expected vs actual, severity, status, linked test IDs)\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "loc", 5, "pa5-part-a",
    ),

    # --- Part B: Final Product Demo (110 pts) ---
    (
        "PA5-B: Final 15-Minute Live Product Demo Script, Rehearsal & Fallback Plan (All 5 Members)",
        (
            "Coordinate and rehearse the 15-minute live demo covering all 10 Functional Groups.\n\n"
            "Requirements (no slides needed):\n"
            "- 1-2 min Intro (problem, positioning, target users)\n"
            "- 10-12 min Live Demo (2-3 complete end-to-end user journeys)\n"
            "- 2-3 min Technical Overview (stack, C4 architecture, Spec Kit workflow)\n"
            "- All 5 members assigned speaking/demo sections; pre-recorded offline fallback prepared\n"
            "- Deliverable: docs/pa5/DEMO_SCRIPT.md\n\n"
            "Reviewer: All members (Lộc, Tài, Khoa, Tuấn)"
        ),
        "triet", 5, "pa5-part-b",
    ),

    # --- Part C: Reflective Report (20 pts) ---
    (
        "PA5-C: Final Reflective Report (Team, Spec Kit, AI, SDLC Feedback & Individual Reflections)",
        (
            "Author the PA5 Reflective Report with concrete examples and individual reflections.\n\n"
            "Deliverable: docs/pa5/REFLECTIVE_REPORT.md\n"
            "Required sections:\n"
            "1. Team experience (wins & challenges)\n"
            "2. Spec Kit experience (benefits & limitations vs traditional dev)\n"
            "3. AI tools usage (effective areas & limitations)\n"
            "4. Constructive SDLC feedback (actionable PA/tooling/workflow improvements)\n"
            "5. Individual contributions (3-5 sentences confirmed by each of the 5 members)\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "loc", 3, "pa5-part-c",
    ),

    # --- Part D: AI Usage Report, Weekly Report, Doc Sync (PA1-PA5) & Final Packaging ---
    (
        "PA5-D1: Final Project-Wide AI Usage Report (PA1-PA5 / Sprint 5)",
        (
            "Compile Sprint 5 AI usage entries from all 5 members and finalize project-wide AI Usage Report.\n\n"
            "Deliverable: docs/pa5/AI_USAGE_LOG.md (and .pdf)\n\n"
            "Reviewer: Nguyễn Đình Thiên Lộc (24125093)"
        ),
        "tuan", 2, "pa5-part-d",
    ),
    (
        "PA5-D2: Sprint 5 Weekly Report, Scrum Meetings & Jira Board Screenshots",
        (
            "Document Sprint 5 Planning, Scrum Check-ins, Sprint Review, and Jira evidence.\n\n"
            "Deliverables:\n"
            "- docs/pa5/WEEKLY_REPORT.md\n"
            "- docs/pa5/MEETINGS/{SPRINT_PLANNING.md,SPRINT_REVIEW.md}\n"
            "- docs/pa5/screenshots/jira-board.png\n\n"
            "Reviewer: Trần Lê Anh Tuấn (24125107)"
        ),
        "loc", 2, "pa5-part-d",
    ),
    (
        "PA5-D3: Sync & Update All PA1-PA5 Architecture & Specification Docs to Final Codebase",
        (
            "Review and update PA1-PA5 documents so zero discrepancies exist against final code.\n\n"
            "Deliverables:\n"
            "- Update C4 Context, Container, Component (BE/FE), and Deployment diagrams (remove [Planned] for shipped FG-05..10)\n"
            "- Update docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md & final Use-Case Specs if adjusted\n"
            "- Ensure root README.md reflects final build/run instructions\n\n"
            "Reviewer: Nguyễn Hồng Tấn Tài (24125078)"
        ),
        "khoa", 3, "pa5-part-d",
    ),
    (
        "PA5-D4: Final Freeze, Build All PDFs (PA1-PA5), Git Log Export & Package PA5-Group02.zip",
        (
            "Execute final release checklist and assemble the clean PA5 submission package.\n\n"
            "Deliverables:\n"
            "- Verify *Performed | Reviewed | Edited* headers on every section of every report\n"
            "- Compile all .md docs to .pdf via report/pdf/build.py\n"
            "- Export git-log.txt; exclude node_modules, .venv, target/, __pycache__, .env\n"
            "- Compress into PA5-Group02.zip and merge pa5 -> dev -> main\n\n"
            "Reviewer: All members (checklist sign-off)"
        ),
        "loc", 3, "pa5-part-d",
    ),
]


def build_headers():
    if not EMAIL or not TOKEN:
        print("ERROR: Set JIRA_EMAIL and JIRA_API_TOKEN environment variables.")
        print("  PowerShell: $env:JIRA_EMAIL='you@example.com'")
        print("              $env:JIRA_API_TOKEN='your-token'")
        sys.exit(1)
    credentials = base64.b64encode(f"{EMAIL}:{TOKEN}".encode()).decode()
    return {
        "Authorization": f"Basic {credentials}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


def api_request(method, url, headers, data=None):
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        error_body = e.read().decode(errors="replace")
        print(f"  HTTP {e.code} for {method} {url}: {error_body[:300]}")
        return None


def list_sprints(headers):
    boards = api_request("GET", f"{AGILE_URL}/board?projectKeyOrId={PROJECT_KEY}", headers)
    if not boards or not boards.get("values"):
        print("No Jira boards found for project", PROJECT_KEY)
        return
    for board in boards["values"]:
        board_id = board["id"]
        print(f"Board {board_id}: {board.get('name')} ({board.get('type')})")
        sprints = api_request("GET", f"{AGILE_URL}/board/{board_id}/sprint", headers)
        if sprints and sprints.get("values"):
            for sp in sprints["values"]:
                print(f"  Sprint id={sp['id']} state={sp['state']:8s} name={sp['name']}")


def create_issues(sprint_id=None, dry_run=False):
    if dry_run:
        print(f"[DRY RUN] {len(PA5_ISSUES)} Sprint 5 (PA5) issues prepared:")
        for idx, (summary, _desc, assignee_key, points, label) in enumerate(PA5_ISSUES, 1):
            print(f"  {idx:02d}. [{assignee_key:5s} | {points}pt | {label:10s}] {summary}")
        return

    headers = build_headers()
    created_keys = []
    failed = []

    for summary, desc, assignee_key, _points, label in PA5_ISSUES:
        assignee_id = ASSIGNEES.get(assignee_key)
        issue_data = {
            "fields": {
                "project": {"key": PROJECT_KEY},
                "summary": summary,
                "description": {
                    "type": "doc",
                    "version": 1,
                    "content": [
                        {
                            "type": "paragraph",
                            "content": [{"type": "text", "text": desc}],
                        }
                    ],
                },
                "issuetype": {"name": "Story"},
                "labels": [label, "pa5"],
            }
        }
        if assignee_id:
            issue_data["fields"]["assignee"] = {"accountId": assignee_id}

        print(f"Creating: {summary[:75]}...")
        result = api_request("POST", f"{BASE_URL}/issue", headers, issue_data)
        if result and "key" in result:
            key = result["key"]
            print(f"  OK Created {key}")
            created_keys.append((key, summary))
        else:
            print("  FAILED to create issue")
            failed.append(summary)

    if sprint_id and created_keys:
        keys_only = [k for k, _ in created_keys]
        print(f"\nMoving {len(keys_only)} created issues into Sprint {sprint_id}...")
        move_res = api_request(
            "POST",
            f"{AGILE_URL}/sprint/{sprint_id}/issue",
            headers,
            {"issues": keys_only},
        )
        if move_res is not None:
            print(f"  OK Assigned issues to Sprint {sprint_id}")
        else:
            print("  FAILED to move issues to sprint; drag them manually from Backlog.")

    print("\n--- Summary ---")
    print(f"Created: {len(created_keys)} issues")
    for key, summary in created_keys:
        print(f"  {key}: {summary}")
    if failed:
        print(f"Failed: {len(failed)}")
        for s in failed:
            print(f"  - {s}")


if __name__ == "__main__":
    if "--list-sprints" in sys.argv:
        list_sprints(build_headers())
    elif "--dry-run" in sys.argv:
        create_issues(dry_run=True)
    else:
        target_sprint = None
        if "--sprint-id" in sys.argv:
            idx = sys.argv.index("--sprint-id")
            if idx + 1 >= len(sys.argv):
                print("ERROR: --sprint-id requires a numeric sprint ID.")
                sys.exit(1)
            target_sprint = int(sys.argv[idx + 1])
        print(f"Creating PA5 Jira issues in project {PROJECT_KEY} on {SITE} (existing sprints untouched)...")
        create_issues(sprint_id=target_sprint)
