# Quickstart & Verification Guide: FG-06 English Language Analysis

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Target Feature: `009-fg06-language`

---

## 1. Environment Variables
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

For real-provider runs (never commit `.env`), configure `.env` matching `.env.example`:

```env
LLM_PROVIDER=gemini
LLM_API_KEY=...
LLM_MODEL=gemini-2.5-flash
```

Unit tests run deterministically with fake `LLMAdapter` instances when keys are absent.

---

## 2. Automated Unit & Lint Checks
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run from the repository root:

```powershell
ruff check api/ workers/ tests/
ruff format --check api/ workers/ tests/
pytest
```

---

## 3. Contract Verification Against Feedback UI
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: Trần Lê Anh Tuấn (24125107) | Edited by: Nguyễn Anh Khoa (24125058)*

Run the frontend contract checker from `web/` against saved JSON or a running server:

```powershell
npm run check:contract -- --api http://localhost:8000/api/v1 --email <learner-email> --room-id <room-id>
```

Confirm zero `!` errors (which catch non-verbatim quotes, wrong-speaker citations, flagged-line references, or `0` placeholders instead of `null`).
