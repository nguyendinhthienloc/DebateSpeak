# AI features: what the web pages need from the backend

For Khoa, Tuấn, Lộc and Tài. The web pages for live captions, the transcript, the
feedback report and progress are built, and they run on the mock API. This page
says who sends what, in what order, and how to check an answer before you open a
PR. The field-by-field shapes are in [API_CONTRACT.md](API_CONTRACT.md) (questions 6
to 9). **Nothing there is agreed until its owner says so.**

The page computes nothing: every number, note, verdict and quote comes from the
backend. What the page does is check each quote against the transcript and hide
what does not match, so a wrong answer shows up as missing feedback, not as an
error.

## 1. Who sends what

Owners and tickets are from the PA5 TODO files.

| Piece | Owner | What the page reads | Where it shows | Question | Example |
| --- | --- | --- | --- | --- | --- |
| Captions while speaking | Khoa, SCRUM-72 | LiveKit data on topic `caption`, from a **hidden** participant; `captions` in the room | Live stage | 6 | [captions.json](contract/captions.json) |
| Transcript of a finished debate | Khoa saves the lines (SCRUM-72); Tài serves them (SCRUM-73, 74) | `GET /rooms/{id}/transcript`; `has_transcript` in the room | Transcript page, report | 6 | [transcript.json](contract/transcript.json), [room-ended.json](contract/room-ended.json) |
| Speech numbers | Khoa, SCRUM-72 | `language.metrics` | Report, Language | 7 | [feedback.json](contract/feedback.json) |
| Summary, language and argument notes, scores, drills | Tuấn, SCRUM-75, 76 | `summary`, `language`, `argument`, `practice` | Report | 7 | feedback.json |
| Fact-check | Lộc, SCRUM-77 | `evidence` | Report, Evidence | 7, 9 | feedback.json |
| Report endpoints, status, retry, flags | Tài, SCRUM-74 | `GET /rooms/{id}/feedback`, `…/retry`, `…/flag`; `report_status` in the room and history | Wrap-up, history, report | 7 | [feedback-processing.json](contract/feedback-processing.json) |
| Progress | Tài, SCRUM-74 | `GET /me/progress` | Debate history | 8 | [progress.json](contract/progress.json) |

The examples in [contract/](contract/) are complete answers for one short debate
between Linh (speaking) and Sam (typing). A test checks that the page accepts every
one of them and hides nothing, so they stay true. Copy them into your own tests.
Their ids are readable placeholders; real ones are UUIDs.

## 2. Order

1. **Transcript first (question 6).** Every quote in a report points at a
   transcript line by its `id`, so no report can show anything without it.
2. **The report (question 7), one part at a time.** Each part has its own
   `status`. Send a part that is not built yet as `{"status":"UNAVAILABLE"}`, and
   switch it to `READY` only when all of it is real. Do not send an empty
   list to fill a gap: the page would tell the learner "No notes that a quote
   could back up" or "No claims were checked" about analysis that never ran.
   Evidence is the part that is furthest along (PR #93, #94).
3. **Progress (question 8)**, once reports exist. It reuses each report's
   `metrics`; there is no new analysis.

Until the server sends a piece, the page leaves it out: no `captions` field means
no captions toggle, a 404 hides progress, and no `report_status` means no report
link. So a backend PR and the frontend can merge in either order.

## 3. What makes the page hide something

| Rule | What happens otherwise |
| --- | --- |
| A quote is copied from its line **letter for letter**: same case, same spaces, same punctuation (architecture §20.3) | The item is left out and the page says how many were |
| `quote.line_id` is the `id` of a line in the transcript of the same debate | Left out |
| A language or argument note quotes the reader's own line; a point's answer quotes the other person | Left out |
| A drill's `note_id` names a note that is shown | The drill is left out with its note |
| A line its speaker marked "Not what I said" (`flagged: true`) | Everything quoting it is hidden. Leave flagged lines out of the next analysis or retry |
| A number the analysis could not work out is `null`, never `0` | `0` is shown as a real zero |
| A verdict other than `NOT_VERIFIABLE` needs at least one source | Shown as "Insufficient evidence", whatever was sent |
| Source links start with `http://` or `https://` | The title shows without a link |
| `progress.reports` is oldest first | Every trend reads backwards |
| A caption comes from a hidden participant, not from a debater | It is ignored. A worker that is not hidden is taken for the partner |
| A report holds only the caller's own notes and scores | The partner's would be on screen. The page cannot tell |

## 4. From FG-08's output to `evidence`

Lộc's fact-check exists in two shapes, neither of them merged: the Python stage
(PR #94, `workers/analysis/fact_check/contract.py`) and a Java endpoint with a
wrap-up panel (PR #93, `POST /rooms/{id}/fact-check`). The report's Evidence part
already accepts what they produce: `confidence` as a number, a word or nothing, no
`publisher`, and an empty `snippet`. What is left is mapping the fields:

| `evidence.claims[]` | From the Python stage (`ClaimResult`) | From PR #93's `FactCheck` |
| --- | --- | --- |
| `id` | `claim_id` | any unique text, for example `seq` |
| `quote.line_id` | **Not there.** The claim detector (Tuấn) must pass the line id through `ClaimInput` | `seq`, if transcript line ids are segment numbers |
| `quote.text` | `quote` | `quote` |
| `claim` | `normalized_text` from the claim's input | `claim` |
| `verdict` | `verdict` in capitals with underscores: `Partially Supported` → `PARTIALLY_SUPPORTED` | `verdict` |
| `contested` | `contested` | `false` (it has no second checker) |
| `assessments` | one `EVALUATOR` (`evaluator_verdict`, `evaluator_rationale`) and one `SKEPTIC` (`skeptic_verdict`, `skeptic_rationale`), each only when set; no `confidence` | one `EVALUATOR` with `verdict`, `confidence` (`LOW`, `MEDIUM`, `HIGH`) and `explanation` as `reason` |
| `sources` | `title`, `url`, `snippet` | `title`, `url`, `snippet: ""` |
| `checked` | `false` when `reason` is `search unavailable` or `evaluator unavailable`; otherwise leave it out | leave it out |
| A result with `status: "not_selected"` | Leave it out | — |

Question 9 in API_CONTRACT.md asks Lộc and Tài to pick one of the two shapes.
If both merge as they are, a learner sees the same claims checked twice: once
on the wrap-up and once in the report.

## 5. Check your answer before the PR

`npm run check:contract` runs the page's own checking code on your answers and
says what it would refuse or hide. From `web/`, after `npm ci`:

```powershell
# Saved answers. --me is the user id of the person the report is for.
npm run check:contract -- --me <user id> --room room.json --transcript transcript.json --feedback feedback.json --progress progress.json

# A running server: it signs in, then reads the room, transcript, report and progress.
$env:CHECK_PASSWORD = "<password>"
npm run check:contract -- --api http://localhost:8000/api/v1 --email learner@example.com --room-id <room id>
```

- `accepted` or `refused`: whether the page takes the answer at all. A refused
  answer shows as an error, and the checker names the field or list item.
- `!` is a problem: something the page would hide or get wrong. Any `!` ends with
  exit code 1, so it can run in CI.
- `?` is worth a look but hides nothing.
- A 404 is reported as "not on this server yet" and is not a problem.

To see it work first, run it on the mock. The mock's sample report has one
invented quote on purpose, and the checker reports it:

```powershell
npm run dev -- --config mock-local/vite.mock.config.ts
# In another terminal. For a room id, open a report from Linh's Debate history: it is the end of the address.
npm run check:contract -- --api http://localhost:5174/api/v1 --email linh@example.com --password debate-practice --room-id <room id>
```

Then try it in the browser: [DEV_GUIDE.md](DEV_GUIDE.md) section 7 runs the page
against your server. Play one debate in two browsers, end it, and open the report
from the wrap-up.

## 6. Done when

| Question | Done when |
| --- | --- |
| 6 | In a real two-person voice debate, each person's words appear on the other's stage as they speak. The transcript page lists both people's lines in time order. The checker has no `!` for the room and the transcript. |
| 7 | For a real debate, the checker has no `!` for the report. A part that failed shows as unavailable, with Try again. Pressing Try again twice starts one job. |
| 8 | After three real reports, Debate history shows one sentence per measure, and the checker has no `!` for progress. |
