# FG-07 implementation plan

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR. Update 2026-12-27: the feature is now built in `workers/analysis/`.

Jira: SCRUM-71, SCRUM-75, SCRUM-84. Requirements: [spec.md](spec.md). Execution checklist: [tasks.md](tasks.md).

## Components and boundaries

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Use Python 3.11+, Pydantic schemas and the existing async `LLMAdapter.complete_json`; provider SDKs stay outside coach business logic. `workers/analysis/` is the proposed location for validated models, coach execution and prompt construction. Reuse the existing pure `ground_feedback` guard rather than implementing fuzzy matching. Run language and argument stages through the durable pipeline, outside the audio callback.

The supplied invariants describe FastAPI while the fetched application contains a Spring Boot room backend. This feature does not migrate either application. A Python analysis service/worker boundary can be invoked by the existing backend after membership/consent validation; final room API/database integration must remain explicit.

## Processing sequence

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. Validate snapshot, unique identities, finality, exactly two consented speakers and CEFR values.
2. Build prompts from serialized transcript data; include target speaker, feedback kind and CEFR. Preserve opponent context without accepting opponent citations as learner errors.
3. Invoke the adapter with schema, timeout and bounded output budget; parse and validate again at the domain boundary.
4. Ground every returned item, retain only accepted items, record rejection reasons without exposing secret/provider exception bodies.
5. Persist typed stage output and status. A bounded retry reuses the snapshot and overwrites that stage atomically; retries cannot create duplicate feedback.
6. Expose completed/failed stages to the report synthesizer, retaining demo provenance.

## Validation strategy

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Use scripted providers for exact case coverage, golden fixtures for expected grounding outcomes, and at least one separately recorded real-provider run before PA5 acceptance. Assert speaker/debate attribution, finality, rejection reasons, remediation presence, prompt boundary handling and distinct A2/C1 guidance. Keep CI free of paid-provider requirements. Execute existing adapter/grounding tests alongside new coach tests to catch regression.
