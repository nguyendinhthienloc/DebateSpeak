# PA5 pull-request verification — 2026-12-10

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058) / Nguyễn Đình Thiên Lộc (24125093) — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

## Revision and review order

These are fresh local results after integration with `pa5` at [0bedf64e](https://github.com/nguyendinhthienloc/DebateSpeak/tree/0bedf64e0dd75388f9be7a10334a90781125a271). They supersede historical December 6/8 receipts for the current PR submission. They are not GitHub CI results, peer approval, a live Jira transition or a final product acceptance certificate.

1. [SCRUM-71, PR #115](https://github.com/nguyendinhthienloc/DebateSpeak/pull/115): twelve specifications and their PDF counterparts; implementation checklists remain plans.
2. [SCRUM-75/76, PR #116](https://github.com/nguyendinhthienloc/DebateSpeak/pull/116): one runnable private analysis increment, including an explicitly attributed SCRUM-77 dependency and separate hardening changes.
3. SCRUM-84: dependent draft QA PR containing the named cases, evaluation tools and the evidence below.

All three branches target `pa5`; review and merge them in this order. Each later branch carries its prerequisites. SCRUM-88 is deferred by the user: its AI usage log remains local and is excluded from every submitted branch. Khoa's SCRUM-70 specifications are referenced at their inspected revision, rather than republished as Tuấn's deliverables.

## Fresh measured checks

| Scope | Observed result | Raw receipt |
|---|---|---|
| Implementation, Windows Python 3.12 | 379 passed; 1 process-test skip | [Implementation Windows](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR75_76_WINDOWS.xml) |
| Implementation, Linux Python 3.12 | 380 passed; no skips | [Implementation Linux](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR75_76_LINUX.xml) |
| Full QA, Windows Python 3.12 | 393 passed; 2 opt-in skips | [QA Windows](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR84_WINDOWS.xml) |
| Full QA, Windows Python 3.11 | 393 passed; 2 opt-in skips | [QA Python 3.11](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR84_PY311_WINDOWS.xml) |
| Full QA, Linux Python 3.12 | 394 passed; 1 real-provider skip | [QA Linux](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR84_LINUX.xml) |
| Deterministic grounding oracle | 17 of 17 expected outcomes | [Golden receipt](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR84_GOLDEN_SET.json) |

Ruff lint and formatting passed for the implementation's 60 Python files and the complete QA scope's 64 files. Twelve SCRUM-71 PDFs were rebuilt through the repository's Pandoc/latexmk pipeline on December 10; all 19 pages passed text/date/page-bound checks. Revised QA PDFs are rebuilt from the submitted Markdown separately.

The implementation receipt identifies [a3f9719](https://github.com/nguyendinhthienloc/DebateSpeak/commit/a3f9719c48d6a587b574d8acd7c8f68508c15e1e). Full QA ran on that parent plus the new QA working-tree files before the evidence commit. The [source manifest](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR_SOURCE_MANIFEST.json) records 68 source/configuration files with normalized-line-ending hashes and aggregate digest `0b8e84819241`. Evidence/documentation commits do not change those tested sources. The final checks verify the same manifest before publication; this avoids attributing an uncommitted QA run solely to its parent commit.

## What the tests establish

Unit and service tests cover request consent/identity validation, exact quote and speaker grounding, flagged/unclear exclusions, CEFR limits and chunking, bounded schema repair, claim ranking/caps, judge median and strict spread boundary, report provenance, caller privacy, redacted failures, retries and cancellation/deletion fencing. The 26 imported SCRUM-77 tests remain Lộc's dependency evidence; three fact-check hardening regressions are separate integration additions.

Linux additionally starts separate Redis 7, HTTP service, ARQ worker and synthetic HTTP-provider processes. The integration test checks completion, caller projection, active cancellation/deletion and AOF restart persistence. It makes no external LLM or search calls. Worker fixtures do not establish the room backend's membership/consent authority or PostgreSQL persistence.

The [case matrix](../test_cases/tuan_ai_analysis.md) contains 34 named cases: 29 automatic cases with contract evidence and 5 manual semantic/provider cases still pending. Pytest assertion counts are not substituted for named-case counts. Seventeen oracle outcomes establish grounding contracts, not semantic diagnosis accuracy or universal resistance to prompt injection. Older refinement-generation provenance and human approval remain explicitly unconfirmed where no source establishes them.

Four upstream deprecation warnings remain in ordinary test runs. The first Linux implementation run additionally warned about an ignored pytest-cache directory permission; tests, lint and format passed. The QA Linux runner places its cache in local tooling. An initial Linux wrapper failed only during its post-test Git metadata lookup because this Windows worktree uses a Windows Git pointer; the host Git revision was verified separately, as recorded in the [implementation runner receipt](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa5/tuan/PR75_76_LINUX_RECEIPT.json).

## Reproduction and remaining gates

Use Python 3.11 or later, install `api/[dev]`, and set `DEBUG=false` with the target repository's `api` and root on `PYTHONPATH`. No real-provider opt-in variable or local credential file is loaded for these tests.

```powershell
python -m pytest tests/ -q
python -m ruff check api/ workers/ tests/ scripts/analysis_evaluate.py scripts/analysis_review.py
python -m ruff format --check api/ workers/ tests/ scripts/analysis_evaluate.py scripts/analysis_review.py
python -m scripts.analysis_evaluate --output local-golden-results.json
```

For the Linux process test, set `ANALYSIS_REDIS_BINARY` to a locally installed Redis 7 executable; keep the loopback ports available. Real LLM/search execution is a separate explicit opt-in, followed by human review of diagnoses, CEFR differences, recommendations and hostile-input behavior. Five manual cases, actual deployment/image build, owning backend/SPA/PostgreSQL integration, owner review and final frozen-build acceptance remain open. SCRUM-84 therefore stays Draft. Neither PR creation nor a valid quote closes those gates.
