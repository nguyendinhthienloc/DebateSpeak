# Quickstart & Verification Guide: FG-06 English Language Analysis

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Target Feature: `009-fg06-language`

---

## 1. Environment Variables
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

For real-provider runs (never commit `.env`), configure `.env` matching `.env.example`:

```env
LLM_PROVIDER=
LLM_API_KEY=...
LLM_MODEL=
```

Unit tests run deterministically with fake `LLMAdapter` instances when keys are absent.

---

## 2. Automated Unit & Lint Checks
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run from the repository root with the test dependencies installed.

```powershell
ruff check api/ workers/ tests/
ruff format --check api/ workers/ tests/
python -m pytest -q tests/unit/test_grounding.py tests/unit/test_analysis_coach_contracts.py tests/unit/test_analysis_projection.py
```

---

## Integration prerequisites

The following checks depend on the frontend checker from `feature/SCRUM-xx-ai-handoff` and the SCRUM-73/74 APIs. Check for `web/scripts/check-contract.mjs` first. Use the configured Spring API address and a test account. Record missing dependencies as blocked. A passing health probe or mock report cannot verify a live debate.

## 3. Contract Verification Against Feedback UI
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run the frontend contract checker from `web/` against saved JSON or a running server:

```powershell
npm run check:contract -- --api http://localhost:8080/api/v1 --email <learner-email> --room-id <room-id>
```

Confirm zero `!` errors (which catch non-verbatim quotes, wrong-speaker citations, flagged-line references, or `0` placeholders instead of `null`).


## Evidence checks

Use a fixture containing both speakers, a flagged line and an uncertain word. Confirm that a note citing another speaker, a flagged line or the uncertain span is excluded. Check that missing speech timing stays null for typed turns. Compare the same fixture under A2 and C1 and retain the input, output and human review separately.
