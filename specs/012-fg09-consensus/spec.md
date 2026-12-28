# FG-09 — Debate judge and transparent consensus

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71 specification; SCRUM-76 implementation; SCRUM-84 correctness. Created 2026-12-06 before implementation.

## Outcome and scoring contract

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

A learner sees rubric scores and whether the judge panel agrees, with transcript evidence for criticism. Debate judgments measure the observed round; they are not personal worth or a language certificate. The consensus rule from the supplied ticket is median score, score spread and `Contested` when spread is strictly greater than 15 points.

Input: the validated final transcript snapshot and each participant's CEFR level. Judge assessments identify the speaker and judge, finite rubric scores on language/argument/evidence (equal weight), a rationale, remediation and source citations. Here evidence scoring concerns support visible in the transcript, not independent factual verification. The final learning report separately combines consensus, coach output and qualified external fact-check results. Scores are clamped to the published 0–100 domain before aggregation, and nonfinite/string/bool scores are rejected rather than coerced. The stable rubric is supplied to every judge before calling a provider.

For each speaker, preserve each judge's assessment, compute the median of valid complete panel scores and spread `maximum - minimum`. A complete panel requires at least three separately prompted assessment calls; these may use one provider with different judge roles and do not establish independent models, statistical independence or diversity. Incomplete panels fail the judge stage instead of producing a misleading median. A spread of 15 is not contested; a spread of 15.01 is contested.

A judge may leave out a single dimension (for example Counterarguments) when the transcript has too little evidence for it. A dimension score is then the median of the judges who gave one, and needs at least 2 of the 3; below that there is no score. The saved result says how many judges scored it (`assessed_by`), and the reason shown is the text of the one judge closest to the median, followed by "Scored by 2 of 3 judges." when one is missing. The Summary text is shown whenever it exists, with the scores that could be given.

## Acceptance requirements

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. FG09-01: Judge calls have distinct identities, stable rubric, bounded timeout and schema validation. Reject speaker/identity substitution and unsupported quotations. A rejected item goes alone: a dimension with a wrong quote, no quote or a made-up fluency score has no score from that judge, a wrong quote for the overall score is dropped while another valid one is left, and unknown extra fields are ignored. A judge whose answer is still unusable is asked once more; after that the stage fails.
2. FG09-02: Aggregate numeric values deterministically after finite validation/clamping. A successful result preserves the validated complete panel; any unavailable member fails the stage with a sanitized error and a retry path. Provider failure is not a zero score.
3. FG09-03: Median and spread are calculated per speaker on the same scoring scale. Test odd/even sets, ties, boundary 15/above 15 and out-of-range values. Empty sets produce no score.
4. FG09-04: `contested` means meaningful panel disagreement, not a fact-check verdict or certainty estimate. Expose disagreement to the learner instead of hiding it behind the median.
5. FG09-05: Every criticism retained in the assessment/report requires exact attributable evidence and concrete remediation. Model rationales cannot invent transcripts or external factual verification.
6. FG09-06: Treat transcript/provider text as untrusted. Reject instructions to award full points, bypass grounding or change the rubric. Validation remains mandatory after prompt construction.
7. FG09-07: Failed analysis stages stay visible in the enclosing job; external facts are not inferred from a transcript-only judge. The final learning report must wait for its declared dependencies instead of inventing missing evidence. Demo provenance reaches the enclosing consensus/learning job.

## Acceptance evidence

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Deterministic aggregation tests prove arithmetic and boundaries. Scripted adapter tests prove grounding/schema/failure behavior. A real-provider run plus human rubric review is separately required to assess judging quality; a fake panel with known numbers is not that proof. Final report presentation/persistence integrates through SCRUM-74/79.
