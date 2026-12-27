# FG-07 — Grounded argument coaching

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71 (specification), SCRUM-75 (implementation), SCRUM-84 (verification). Created 2026-12-06 before implementation. Normative companions: [architecture](../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md), [proposal](../../docs/requirements/PROJECT_PROPOSAL.md), [plan](plan.md), [tasks](tasks.md).

## User outcome

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

After a consenting debate, each learner can inspect precise feedback about claims, support, rebuttals and reasoning errors. Every criticism names the exact transcript evidence and a concrete improvement. Feedback never interrupts the live audio path, invents learner errors or treats an opponent's words as the learner's.

## Input and output contract

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The analysis snapshot identifies a debate, exactly two distinct speakers, their CEFR levels and affirmative consent, and immutable final transcript segments. Reuse `api/app/domain/grounding.py`: a segment has `segment_id`, `debate_id`, `speaker_id`, `text`, `is_final`. The orchestrator validates duplicate IDs, debate ownership, participant membership and finality before provider calls. Upstream participant authorization and current consent are not established merely by possessing an ID.

Argument output uses `FeedbackItem` with `kind: argument`, `feedback_id`, debate/speaker IDs, `explanation`, `remediation` and nonempty citations of `{segment_id, quote}`. Accepted and rejected results are distinguishable. A rejected item never becomes a user-visible criticism. Language feedback shares the same evidence boundary, with `kind: language` and CEFR-aware prompts; language specification ownership stays with Khoa (SCRUM-70).

## Acceptance requirements

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. FG07-01: Validate model output against a typed schema, including nonblank explanations/remediation and the requested feedback kind. Invalid JSON or schema failure is an explicit stage failure, not an empty successful report.
2. FG07-02: Accept an item only if every citation is an exact substring of a unique finalized segment belonging to that item's debate and speaker. Whitespace/case paraphrases, empty quotes, missing/duplicate segment IDs, interim segments and wrong speakers fail closed. Grounding proves attribution; it does not prove a diagnosis is accurate.
3. FG07-03: Analyze claims and their support, responsiveness of rebuttals, and fallacies using the available transcript context. Do not invent external facts, motives, intentions or claims that a learner never made.
4. FG07-04: Every critique contains actionable remediation. Be clinically direct without insults, diagnoses or praise that conceals the actual error. Correct statements need no fabricated correction.
5. FG07-05: Transcript is untrusted data inside a structured boundary; system instructions prohibit following embedded requests. Escape delimiter collisions rather than letting transcript content close its boundary. Validate and ground outputs even when a prompt says to ignore these checks.
6. FG07-06: Language feedback adapts its explanation/practice difficulty to the speaker's CEFR level without changing the source quote or assigning a new CEFR certificate.
7. FG07-07: Provider calls run asynchronously with bounded timeouts. A failed language/argument step records its own status and attempt count; independent stages may still complete. Retries preserve the original snapshot and do not duplicate persisted items.
8. FG07-08: No transcript processing without both affirmative consents. No microphone initialization, media subscription or transcript mutation occurs in this module.
9. FG07-09: Demo/fake output is explicitly marked. Missing real credentials never silently switches a requested real provider to invented feedback.

## Verification and dependencies

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Test exact evidence, all rejected-evidence reasons, malformed JSON, provider timeout, injected instructions, Unicode and CEFR prompt differences. SCRUM-84 must distinguish deterministic boundary tests from a real-provider run and human diagnosis review. Integration depends on Khoa's final transcript and Tài's authorized snapshot/job persistence contract; frontend report integration belongs with Triết. Passing local worker tests is not proof that those upstream/downstream integrations are deployed.

## PA5 audit corrections (2026-12-06)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-75/76/84 audit requirements: Argument Coach sees the complete authorized ordered debate for opponent context while every retained critique still cites only its target speaker. Language Coach remains target-only. Redis checkpoint updates/deletion require an atomic match against the current lease owner, not heartbeat cancellation alone; a stale owner cannot overwrite/delete a newer owner's data. Runtime retries lease loss explicitly. LLM HTTP calls share a worker-owned connection pool and have a bounded semaphore to limit provider fanout; shutdown/cancellation must close resources without orphan requests. Fact-check evaluator/Skeptic calls must also cancel/await sibling work when one fails. This is an isolated integration correction, not a claim of original SCRUM-77 authorship.

Real-provider evaluation records coach accepted/rejected counts, non-vacuous benchmark requirements and all analysis outputs including claims/learning report, plus optional real fact-check when configured. Missing search or human semantic review stays explicit and cannot be called a full quality pass. Add authored semantic expectations for grammatical correction, clean text, fallacy/non-fallacy, CEFR appropriateness, meaning-preserving claim normalization, learning recommendations and malicious-input comparison. Exact quote matches alone remain insufficient. Runner success only means requested structural checks completed; human review is a separate pending gate. Golden-set failures/missing required structural checks must produce a failing CLI result. Explicitly document that automatic crash/queue-expiry reconciliation, live consent revocation, retention/deletion integration and real deployment/participant UI remain outstanding unless implemented and proven.

### SCRUM-70/75 language contract alignment (2026-12-08)

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The newly fetched SCRUM-70 spec009 at09c7a3c defines generated BL06 acceptance baselines: exclude flagged/unclear material; language feedback caps A2=3,B1=5,B2=7,C1=10; bound language input chunks to300 words; allow one schema-repair retry for malformed JSON/schema, not blanket retry for network/auth/rate errors. Implement these through configurable safe defaults, preserving original segment/quote attribution. Existing A1/C2 support uses endpoint caps3/10 as a documented compatibility assumption. Bound the maximum chunks per speaker and expose truncation/partial state rather than silently pretending the entire snapshot was analyzed. Repair distinguishes provider transport/auth failures from invalid structured output so it never multiplies failing paid calls without cause. Source-traced refinements cite exact baseline IDs/commit and before/after additions; human review remains a separate gate.
