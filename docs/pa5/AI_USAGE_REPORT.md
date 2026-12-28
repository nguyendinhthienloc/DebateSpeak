# DebateSpeak AI — Group 02 | AI Usage Report
*Performed by: Group 02 (individual records below) | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex, at Nguyễn Anh Khoa's request*

This report covers AI assistance in planning, development, testing and documentation. It also describes the team's evaluation of the models inside DebateSpeak. Each contributor confirmed their own PA5 log on 24 December 2026. Those confirmations apply to the individual logs. The correctness of the model's feedback was judged separately (section 7).

## 1. How AI use changed across the project
*Performed by: Group 02 | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

The [PA3 log](../pa3/AI_USAGE_LOG.md) preserves two early disclosures. In October, Tuấn used Codex to draft the Build 1 API, state machine and token contract and to outline the project plan. He revised both drafts. During PA3, Lộc used Claude Code to draft a migration and seed job. The team recorded that it could only verify the job against a real database after the prerequisite work landed. The available logs do not establish a separate PA1 usage history. The recovered PA2 log records ChatGPT for UI layout ideas and QA checklist wording, and Gemini for sprint planning. The full records of all sprints are in [AI_USAGE_RECORDS.md](AI_USAGE_RECORDS.md).

In [PA4](../pa4/AI_USAGE_LOG.md), the team used Codex and Claude for implementation and Jira coordination. For example, Claude Code read the Compose configuration and drafted the deployment diagram and port table. Lộc corrected the backend description and ticket references. This same comparison between generated documents and running services became part of PA5 test design.

In PA5, each student recorded the tool, task, prompt examples, changes and verification in a personal log. The following summaries link to those records. Codex also consolidated the records, prepared the PDF conversions, checked account seeding on an isolated database and revised the timing-dependent outage regression at Khoa's request. The test now controls when reconnection succeeds and checks the final three timestamps. On 28 December, Triết used Claude Code to check the submission package, run the page's report check on a real debate, update the statuses in the reports and rebuild the PDFs. Triết supplied the facts that only a person could know, such as the test decisions and the confirmations.

## 2. Nguyễn Đình Thiên Lộc (24125093) — DevOps & QA / Fact-Checking Lead
*Performed by: Nguyễn Đình Thiên Lộc | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

Lộc used Claude Code and Codex for sprint planning, CI, the Compose worker and fact-checking. He used the Atlassian and Google Drive integrations to coordinate tickets and evidence. For SCRUM-77 he chose post-debate verification and replaced PR #93 with the Python stage in PR #94 to match the agreed ownership split. He recorded 26 new tests and a passing Python suite.

Review of generated specifications exposed two mistakes. The room readiness operation uses PUT and DELETE, and the proposed audio-status endpoint did not exist. Lộc recorded both corrections in the test refinement log. He also retained the inconsistent Playwright outcomes from PR #92. [Lộc's usage log](loc/AI_USAGE.md)

## 3. Nguyễn Bảo Minh Triết (24125047) — Frontend & WebRTC/Audio Lead
*Performed by: Nguyễn Bảo Minh Triết | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

Triết used Claude Code with Claude Opus 5.5 to implement debate controls, live captions, moderation, history and report views. He chose the frontend architecture, ordered the changes and asked for layout alternatives before selecting the profile design. Claude Code ran Playwright tests for the changes.

The browser translation feature exposed a gap in those tests. Selecting an option could blank the entire application even though the suite had passed. The 24 December bug search documented this failure. It illustrates why a scripted browser run alone cannot establish that the interface works under every browser setting. [Triết's usage log](triet/AI_USAGE.md)

## 4. Nguyễn Hồng Tấn Tài (24125078) — Backend & Real-Time Media Lead
*Performed by: Nguyễn Hồng Tấn Tài | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

Tài used ChatGPT Codex to draft persistence entities, Redis dispatch, controllers and API tests for SCRUM-73, SCRUM-74 and SCRUM-82. He revised foreign keys, timestamps and queue keys to match the worker. He tightened ownership checks and rejected a soft-delete shortcut because it failed to meet the deletion requirement.

Tài reports checking migrations, transcript synchronization, Redis jobs and authorized and unauthorized requests. His log distinguishes his drafts from the versions Khoa committed to the shared branch. The linked commits in the log preserve that distinction for all three tickets. [Tài's usage log](tai/AI_USAGE.md)

## 5. Nguyễn Anh Khoa (24125058) — AI Audio & Speech Pipeline Lead
*Performed by: Nguyễn Anh Khoa | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

Khoa used Antigravity with Gemini and Codex for transcription and language specifications, voice activity detection, provider adapters and speech metrics. One prompt requested edge cases for speech rate, lexical diversity, contextual fillers and provider failures. Khoa revised the rules for short transcripts and pauses, corrected overlapping filler matches and removed silent substitution of mock transcripts in live rooms.

He checked the Spec Kit prerequisites, reviewed speaker and quotation constraints, ran Python tests and verified streaming over loopback sockets. These checks cover deterministic behavior. Khoa and Triết later checked speaker attribution and reconnection in five live debates with real microphones. [Khoa's usage log](khoa/AI_USAGE.md)

## 6. Trần Lê Anh Tuấn (24125107) — AI Orchestrator & Analysis Lead
*Performed by: Trần Lê Anh Tuấn | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

Tuấn used Codex for four Spec Kit packages, analysis stages, checkpoint recovery and evaluation tooling. He revised speaker grounding, cancellation, source provenance and handling of unavailable results. For SCRUM-84 he distinguished 15 refinements traced to earlier cases from newly designed cases. He also separated the 48 named cases from the larger counts produced by automated test runners.

On 14 December, the evaluation used synthetic transcripts with DeepSeek Flash and Tavily. All eight requested stage runs completed. The retained quotations passed structural checks. On 28 December, Triết judged the five cases for Lộc: four pass, and the fact-check case fails because of weak sources. [Tuấn's usage log](tuan/AI_USAGE.md)

## 7. Verification and limits
*Performed by: Group 02 | Reviewed by: Nguyễn Anh Khoa (24125058) | Edited by: Codex*

The team checked generated work against API behavior, database state, source code, browser behavior and saved provider responses. Each check answers a different question. A verbatim quotation shows that a student spoke those words. It cannot establish whether the coach interpreted them correctly. Likewise, a successful search does not establish that the returned source supports a verdict.

The [execution report](TEST_EXECUTION_REPORT.md) records 130 executed cases: 128 passed and 2 failed. One person judged the five AI cases on one synthetic debate, so they do not show that the feedback is always right. On 28 December, Codex tested two public claims using DeepSeek Flash and Tavily. Both verdicts matched expectations, but an inaccessible citation caused the case to fail. The [bug report](BUG_REPORT.md) tracks defects separately. The personal logs preserve the prompt examples and the contributors' decisions to accept, revise or reject the generated work.
