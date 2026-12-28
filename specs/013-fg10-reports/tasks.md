# FG-10 task breakdown

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Scope: SCRUM-71 specifies the contract and implementation plan only. SCRUM-75/76 implement it and SCRUM-84 supplies execution evidence in separate dependent changes. No implementation or test completion is claimed by this PR.

## Planned implementation and verification

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

SCRUM-71 supplies the report contract and plan only. SCRUM-75/76/84 provide the following implementation and evidence in separate dependent changes; no result is accepted by this planning checklist.

- [ ] T10-01 Define per-speaker report schema and enclosing stage provenance, partial/demo and lifecycle states (SCRUM-76).
- [ ] T10-02 Implement a grounded summary, key issues derived solely from accepted feedback and at least three distinct evidence-anchored practices where supported (SCRUM-76).
- [ ] T10-03 Implement durable storage, bounded retention, lease-fenced retry/idempotency, cancellation/recovery and authenticated internal retrieval (SCRUM-75).
- [ ] T10-04 Verify empty/sparse feedback, wrong-speaker output, provider failure, duplicate jobs, retention/cancellation/retry and real-process persistence; record actual receipts (SCRUM-84).
- [ ] T10-05 Agree the report projection with Tài/Triết and measured speech inputs with Khoa; prove the authorized PostgreSQL/API/SPA slice without invented scores/metrics (SCRUM-76/84).
- [ ] T10-06 Obtain human review, execute real-provider semantic cases and compile the requested submission PDFs with the existing latexmk pipeline; keep those gates separate from local fixture passes.

See [spec.md](spec.md) and [plan.md](plan.md). This PR includes no deferred AI-usage-report work.
