# PA5 implementation map

Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead · SCRUM-90 · 2026-12-22

Compared `pa5` at `794eef4` with the local SCRUM-70, SCRUM-72 and SCRUM-83 stack through `1a272cc`. The earlier assignment PDFs remain historical snapshots. The PA5 sections in the Markdown diagrams supersede earlier planned labels for this branch.

## Coverage by increment

| Scope | Evidence | Remaining acceptance |
|---|---|---|
| PA1 proposal and architecture | [Proposal](../../requirements/PROJECT_PROPOSAL.md) and [architecture §14](../../architecture/SOFTWARE_ARCHITECTURE_SPEC.md) distinguish goals from HTTP routes | Recheck the final integrated revision |
| PA2 vision and Spec Kit | [Vision](../../requirements/VISION_DOCUMENT.md) and [spec index](../../../specs/README.md) retain requirements and targets | No claim of measured learning outcomes |
| PA3 accounts and rooms | [Auth contract](../../api/fg01-auth-contract.md), Spring controllers and React clients | Additional topic management routes remain proposals |
| PA4 room and voice | [Room contract](../../../specs/006-fg03-rooms/spec.md) and [LiveKit grants](../../../specs/007-fg04-audio/spec.md) | Verify guest departure, expiry and two-browser audio on the release build |
| PA5 FG-05 and FG-06 | [Worker](../../../workers/transcription/README.md) and [test results](STT_RESULTS.json) cover microphone admission, WebSocket and buffered adapters, VAD and deterministic metrics | [SCRUM-73](AUDIO_INTEGRATION.md) adds authenticated assignments, final ingestion and storage with FOR/AGAINST mapping. Run TC-05-01-11 and 12 with two consenting humans. |
| PA5 FG-06 through FG-10 | [Analysis service](../../../workers/analysis/README.md) contains coach, fact-check, judge and report stages. Debate history UI exists. | Spring dispatch is implemented through the private analysis API. Verify the Redis-backed service, public report/history APIs and integrated UI separately. Component evidence cannot establish live delivery. |

## Current diagrams

[System context](../../architecture/ARCHITECTURE_C4_CONTEXT.md) · [Containers](../../architecture/ARCHITECTURE_C4_CONTAINER.md) · [Backend components](../../architecture/ARCHITECTURE_C4_COMPONENTS_BE.md) · [Web components](../../architecture/ARCHITECTURE_C4_COMPONENTS_FE.md) · [Deployment](../../architecture/DEPLOYMENT_DIAGRAM.md)

## Release verification

1. Compare the Spring controller methods with the FG-03 table. Confirm the token grant uses the room UUID. Check that consent withdrawal stops subscriptions at the server.
2. Start the stack using the [root guide](../../../README.md). Confirm the worker can reach Spring and the selected LiveKit service. Local development addresses inside a container must resolve to the intended service.
3. Run the [speech cases](../test_cases/khoa_stt_pipeline.md). Verify timestamps and unique final sequences across microphone reconnect and worker restart. Check that only the intended debater receives private analysis.
4. Once the remaining branches merge, repeat this comparison and record the release commit before the owner generates submission PDFs.
