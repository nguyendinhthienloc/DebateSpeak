# FG-08 — Claim detection and evidence integration

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71 specification; SCRUM-76 detector; SCRUM-77 evidence stage owned by Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead. Created 2026-12-06 before implementation.

## Scope and authoritative handoff

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Tuấn detects, grounds, normalizes and ranks check-worthy transcript claims. Lộc searches external evidence and runs the Evidence Evaluator/Skeptic. Do not duplicate the evidence evaluator or represent a detector score as factual truth.

The dependency contract is [SCRUM-77 README at commit 2591475](https://github.com/nguyendinhthienloc/DebateSpeak/blob/259147598c9f1742ab5a05c6852f64b38b551b5e/workers/analysis/fact_check/README.md). SCRUM-76 must reuse that owned evidence module through a provenance-preserving bridge after confirming compatibility. This specification PR imports no evidence implementation and records no approval or passing provider run.

## Detection and evidence contract

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Input is the validated consented transcript snapshot specified by [FG-07](../010-fg07-arguments/spec.md). Each detected claim retains `claim_id`, `speaker_id`, source segment and exact `quote`, a self-contained `normalized_text`, `claim_type` (`factual`, `opinion`, `prediction`) and finite check-worthiness score. Ground source quote before handoff. A normalized claim is for search only and must not replace or alter source evidence.

The evidence adapter receives ranked `ClaimInput` values with `claim_id`, `speaker_id`, `quote`, `normalized_text`, `claim_type`. It returns a `FactCheckReport` containing `demo` and one `ClaimResult` per input, including verdict, contested flag, rationale and retrieved sources. Legal verdicts: `Supported`, `Partially Supported`, `Contradicted`, `Insufficient Evidence`, `Not Verifiable`. A source is `{url, title, snippet}` from the search adapter, never a model-invented URL.

## Acceptance requirements

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. FG08-01: Reject claims with wrong debate/speaker/segment attribution, empty or fabricated quotes and blank normalized text. Also reject a claim that the speaker did not clearly say: its quote is on unclear words, it has a number that is not in the speaker's turn, or fewer than half of its content words are in the turn. Words of the motion do not count, and short words count when the claim has fewer than two long ones. A malformed claim is dropped alone. A rejected claim is not checked; the other claims and the report go on. Dedupe repeated claims deterministically before budget selection.
2. FG08-02: Sort by descending check-worthiness with a deterministic tie-break and cap selected claims at the configured top-N, no more than the evidence stage's eight-claim budget. Record selection rather than pretending every detected claim was checked.
3. FG08-03: Opinions and predictions are distinguishable from empirical claims; the evidence contract returns `Not Verifiable` without search for those types. The card then says that it was not checked, never that no sources were found.
4. FG08-04: Preserve claim IDs, speaker identity and quote unchanged through evidence results. Validate imported results against the submitted claims; never let a provider relabel a source speaker.
5. FG08-05: Missing evidence implementation/provider, timeout and malformed result become explicit unavailable/failed state. No sources means insufficient evidence, never supported. Fake evidence propagates `demo: true` into the final report.
6. FG08-06: In Lộc's contract, disagreement sets contested and chooses the cautious verdict; unsupported source URLs are removed; a final `/` makes no difference. A verdict without a confirmed source is withdrawn together with its text. The DAG preserves this output rather than resolving disagreement by inventing confidence.
7. FG08-07: Both transcript and external snippets are untrusted input. Detection uses structured boundaries and schema validation; evidence snippet sanitization/search budgeting remain in SCRUM-77.
8. FG08-08: One claim whose search or evaluation fails does not hide the others. The stage stays `partial`, so retry is still offered, but finished verdicts are shown and the learning report is written. The failed claim is shown as not checked, never as "no sources found". If no factual claim got an evidence outcome, the evidence part and the report stay unavailable.
9. FG08-09: Retry checks only the claims that failed and never loses a finished result. When a retry changes the evidence, the learning report is written again.

## Verification and dependencies

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Verify ranking, ties, top-N extremes, duplicate claims, fabricated quotes, Unicode and injected instructions. Exercise a compatible fake evidence adapter and an unavailable adapter, and record which ran. Real fact-check acceptance depends on SCRUM-77, real search/provider credentials and Tài's evidence persistence/API, with Triết's evidence cards for the final UI.

### Audit: preserve detector provenance at the integration boundary

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

The bridge (`workers/analysis/factcheck_bridge.py`) must enrich each checked result with the detector's segment_id and normalized_text by exact claim_id mapping. This keeps the external ClaimInput/ClaimResult contract compatible while allowing the future UI adapter to map quotes to transcript lines. No line ID, original claim meaning or speaker may be inferred from model output. It is not a complete agreed frontend adapter; score dimensions, rebuttal outcomes, caller-only projection and speech metrics remain contracts to resolve with their owners. *Status: `workers/analysis/projection.py` is now this adapter, with the scores, the outcomes and the caller-only view. Not built yet: speech metrics.*
