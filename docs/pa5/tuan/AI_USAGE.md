# AI Usage Report — PA5 — Trần Lê Anh Tuấn

*Performed by: Trần Lê Anh Tuấn (24125107)*

Role: AI Orchestrator & Analysis Lead. Prepared with Codex assistance; Tuấn reviewed and accepted the document wording on 2026-12-24. This personal entry follows Lộc's template in [PR #122](https://github.com/nguyendinhthienloc/DebateSpeak/pull/122). The coding-assistant model version is not established by the cited records and is therefore reported as not recorded.

Scope: Tuấn's AI assistance used for PA5 work only. Lộc handles the group AI usage report. Earlier assignments keep their own AI usage records; the project-wide reflection is in TODO.md.

## 1. Usage log

*Performed by: Trần Lê Anh Tuấn (24125107)*

One row describes a task or a dated verification session. Verification below was AI-assisted and executed through tools; it is not a claim that I manually wrote or independently inspected every generated line. Historical results retain their original runtime and scope.

| Date | Tool and model | Task (Jira / PR) | What AI did | What I changed or rejected | How I checked it |
|---|---|---|---|---|---|
| 2026-12-06 to 10 | Codex; assistant model not recorded | SCRUM-71; PR #115 | Helped inspect task boundaries and draft four Spec Kit sets for argument analysis, fact-check handoff, consensus and learning reports, with architecture/proposal updates and PDFs | Revisions kept exact transcript/speaker grounding, bounded claims and explicit unavailable states; planned work was not marked implemented | Artifact inventory, relative links, diff checks and latexmk PDFs are recorded in the PR and verification record |
| 2026-12-06 to 10 | Codex; assistant model not recorded | SCRUM-75/76; PR #116 | Helped implement coaches, claims, consensus, learning synthesis, ARQ/Redis checkpoints, a private analysis API and caller-specific projection | AI-assisted audit revisions addressed opponent context, lease-fenced writes, cancellation, retry, source provenance and safe provider failure; Lộc's fact-check source remained attributed to its owner | December 10 receipts recorded 379 passed/1 skip on Windows and 380 passed/0 skipped on Linux with Redis/HTTP/ARQ processes; these were not real-model quality tests |
| 2026-12-08 to 14 | Codex; assistant model not recorded | SCRUM-84; PR #117 | Helped refine test cases, create semantic fixtures, collect actual provider responses and correct defects exposed by the campaign | Separated language/argument schemas and rejected-note/point counts; validated null-score citations; reclassified older repository-derived cases as New and supplied 15 actual source-traced refinements | Published JUnit receipts recorded 437 passed/7 skipped on each Windows runtime and 443 passed/1 skipped on Linux; the case matrix has 48 named cases, not 443 use-case cases |
| 2026-12-14 | Codex-assisted evaluation tooling; application model recorded as `deepseek-flash` through the compatible adapter; Tavily search | SCRUM-84 real-provider campaign; PR #117 | Collected language A2/C1, argument, claims/evidence, baseline/adversarial judge panels and learning outputs using synthetic transcript inputs | Kept human semantic decisions Pending; preserved null/unavailable fields and the general-practice display limitation instead of inventing errors or note IDs | Saved outputs show all eight requested stage runs completed, zero rejected coaching/claim candidates and exact retained grounding; these structural results do not prove universal correctness |
| 2026-12-14 | Codex-assisted review; assistant model not recorded | Assigned reviews: SCRUM-85/87/89; PRs #95, #91, #97 | Helped inspect the test/bug, reflective and weekly reports and prepare review findings | Draft completeness was distinguished from final acceptance, individual declarations and real-stack evidence | GitHub records approvals by `tuantran2406` on the three PRs; shared reports still have their own final-completion requirements |
| 2026-12-22 to 23 | Codex; assistant model not recorded | Peer PR reviews #110, #111, #112, #118, #119, #120, #121 | Read diffs/contracts and used tests and reproductions to investigate transcript streaming, consent, failover, timestamps, persistence and UI behavior | An initially narrow requested-reviewer query was expanded to include assignees; inherited E2E failures were separated from PR-specific regressions | December 23 local checks recorded 22 Python tests, 48 targeted Playwright tests and one mock walk passing on the reviewed revisions; those tests did not certify real media/database integration |
| 2026-12-23 | Codex tool execution under my explicit request; assistant model not recorded | GitHub reviews/merges #110, #111, #112, #119, #120 | Submitted five reviews; approved and merged #111/#112 after checking SHA, checks and mergeability; requested changes on the other three | My recorded request authorized review and merge; findings were retained despite no textual conflict, and existing feature targets were preserved | GitHub review and merge receipts identify the actual targets; merging feature branches was not described as release to pa5 |
| 2026-12-24 | Codex; assistant model not recorded | Task audit, personal reflection and PA5 AI usage | Refreshed GitHub status, compared stale TODOs with merged evidence and drafted my personal entry and reflection using Lộc's forms | I selected the difficulties that matched my experience, limited AI usage to PA5, reviewed the wording and assigned group consolidation to Lộc | Cross-checked PRs #115–#117 and PR #122's templates; rebuilt the personal PDFs with latexmk; this documentation session ran no new provider calls or product acceptance tests |

### Evidence index

- Merged deliverables: [PR #115](https://github.com/nguyendinhthienloc/DebateSpeak/pull/115), [PR #116](https://github.com/nguyendinhthienloc/DebateSpeak/pull/116), [PR #117](https://github.com/nguyendinhthienloc/DebateSpeak/pull/117).
- Dated verification: [PR_VERIFICATION_2026-12-10.md](PR_VERIFICATION_2026-12-10.md), [LOCAL_COMPLETION_2026-12-14.md](LOCAL_COMPLETION_2026-12-14.md), [case matrix](../test_cases/tuan_ai_analysis.md).
- Actual December 14 results: [Windows Python 3.12](completion_2026-12-14/REGRESSION_WINDOWS.xml), [Windows Python 3.11](completion_2026-12-14/REGRESSION_PY311.xml), [Linux](completion_2026-12-14/REGRESSION_LINUX.xml), [provider results](completion_2026-12-14/REAL_PROVIDER_RESULTS.json), [frontend receipt](completion_2026-12-14/frontend-contract/CHECK_RECEIPT.json).
- Review approvals on December 14: [#95](https://github.com/nguyendinhthienloc/DebateSpeak/pull/95#pullrequestreview-6335735077), [#91](https://github.com/nguyendinhthienloc/DebateSpeak/pull/91#pullrequestreview-6335737485), [#97](https://github.com/nguyendinhthienloc/DebateSpeak/pull/97#pullrequestreview-6335740579).
- December 23 submitted reviews: [#110](https://github.com/nguyendinhthienloc/DebateSpeak/pull/110#pullrequestreview-6478143177), [#119](https://github.com/nguyendinhthienloc/DebateSpeak/pull/119#pullrequestreview-6478143991), [#120](https://github.com/nguyendinhthienloc/DebateSpeak/pull/120#pullrequestreview-6478144895), [#111](https://github.com/nguyendinhthienloc/DebateSpeak/pull/111#pullrequestreview-6478145762), [#112](https://github.com/nguyendinhthienloc/DebateSpeak/pull/112#pullrequestreview-6478146646).

## 2. Key prompts

*Performed by: Trần Lê Anh Tuấn (24125107)*

These are shortened English translations or explicit paraphrases of recorded requests, not a reconstructed verbatim prompt archive. The initial implementation request is described in the dated preparation record; the later requests are present in the current session.

| Prompt (short) | Result | Used as is, edited or rejected |
|---|---|---|
| Paraphrase: fetch the current project, explain my task dependencies, implement the assigned work and test multiple cases | Specs, worker/service implementation and correctness evidence, later published through #115–#117 | Iteratively edited through audits and regressions; incomplete integration and human acceptance remained explicit |
| Translation: review all PRs requesting my review; then review the five assigned/requested PRs and merge if there is no conflict | Diff review, runtime reproductions, five posted reviews and two merges | Merge decisions also considered the identified defects and checks; no-conflict status did not erase findings |
| Translation: complete my PA5 AI usage and the reflection using Lộc's form; Lộc handles the group report | Personal AI usage and a five-sentence reflection in TODO.md | I selected the difficulty themes, reviewed the wording and removed the group report from this change |

## 3. Spec Kit

*Performed by: Trần Lê Anh Tuấn (24125107)*

- Artifacts I worked on: [010-fg07-arguments](../../../specs/010-fg07-arguments/), [011-fg08-factcheck](../../../specs/011-fg08-factcheck/), [012-fg09-consensus](../../../specs/012-fg09-consensus/) and [013-fg10-reports](../../../specs/013-fg10-reports/), delivered through SCRUM-71 and PR #115.
- Codex assisted with the feature specifications, plans, task breakdowns, contract reconciliation and document builds. Implementation was delivered separately through #116 and corrected further in #117.
- The December 14 refinement campaign traced fifteen cases to a pinned SCRUM-70 baseline and recorded before/gap/after/assertion mappings. Fourteen older repository-derived cases were corrected to New instead of claiming unverified Spec Kit provenance.
- Neither a generated acceptance criterion nor a passed schema/grounding check was treated as a human decision that a diagnosis or final product was correct.

## 4. Mistakes and limits

*Performed by: Trần Lê Anh Tuấn (24125107)*

- **Overstated refinement provenance:** earlier material labeled fourteen repository-derived cases Refined without establishing the required generated baseline. The final case matrix preserves the correction and supplies fifteen genuinely source-traced refinements.
- **Coach schema and attribution defects:** the shared schema admitted cross-category output, rejected-point totals could be confused with rejected notes, and a null-score dimension citation needed stronger ownership checking. The provider campaign and subsequent regressions drove the corrections in #117.
- **Accepted shape did not mean a complete UI result:** saved reports included five/four recommendations, but the pinned projection/UI contract displayed only two for learner A and no practice section for learner B. General recommendations were not assigned fabricated error-note IDs to make the UI appear complete.
- **Stale status summaries:** earlier TODOs and prepublication records still described already-merged work as unpublished. December 24 status was checked against GitHub; dated historical evidence was kept rather than rewritten as a later event.
- **Independent judgement is still required:** exact quotes establish attribution, not the correctness of the criticism; same-provider judge perspectives are not independent external authorities. The saved eight-item semantic review remains Pending until an actual reviewer decides.
- **What I did without AI:** the available records do not establish an implementation task completed entirely without AI. I supplied task scope and publication/review requests in the recorded conversation, while drafting, code review and tool-driven verification used AI assistance. This report makes no unsupported claim of unaided coding or independent manual testing.
- AI-assistant use is distinct from the product's LLM/search calls. The latter were part of software evaluation on synthetic data, not evidence that a coding assistant independently validated itself.

## 5. Confirmation

*Performed by: Trần Lê Anh Tuấn (24125107)*

- [x] I reviewed and accepted the wording of this PA5 AI usage report.
- [x] I reviewed and accepted my reflection in [TODO.md](TODO.md).

Owner review recorded: Trần Lê Anh Tuấn (24125107), 2026-12-24, through his explicit confirmation in the working conversation. This records review of these documents, not an independent review of every generated output, the separate semantic acceptance decisions, a Jira transition or publication approval.
