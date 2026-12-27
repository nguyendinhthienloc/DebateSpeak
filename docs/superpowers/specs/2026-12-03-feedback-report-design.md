# The feedback report — design

Date: 2026-12-03. Ticket: SCRUM-xx (no Jira ID yet). Branch: `feature/SCRUM-xx-feedback-report`.
Covers the screen for UC-06-01, UC-06-02, UC-07-01, UC-07-02, UC-08-01, UC-09-01, UC-10-01 and UC-10-04, and
flagging a wrong line (architecture §7.5). **No AI analysis runs today.** The report stays hidden until the server
says there is one.

## One page, `#/feedback/{room id}`

Opened from the wrap-up and from a history row when `report_status` is `READY` or `PROCESSING`. The path says
"feedback" because "reports" already means abuse reports in the API. The page shows the caller's own report only.

| Part | What it shows |
|---|---|
| Summary | What the judge says in plain words. Scores only after **Show scores**, with the reason for each |
| Language | Measured numbers with their unit and meaning; notes on the learner's own words |
| Argument | Points and the answers they got; notes |
| Evidence | Checked claims, verdict, what each checker said, sources with the quoted snippet |
| Practice next | One to three drills, each tied to a note above |
| Transcript | The same list as the transcript page |

Each part is `READY`, `PROCESSING` or `UNAVAILABLE` and says so. A missing part never disappears and is never
filled in. `Check again` re-reads; `Try the missing parts again` shows only when the server sends `can_retry`.

## Rules

1. **The browser checks every quote again.** A note is shown only if its words are in the named transcript line,
   letter for letter, and the line is the learner's own. Points and claims may quote either person; an answer must come
   from the other person. Anything else is left out and counted: "2 items were left out because their quotes are not in
   the transcript." A drill whose note was left out goes too. This proves the words, not that the criticism is right.
2. **A note is quote, what happened, try this.** Language and argument use the same card.
3. **Scores** (decision to confirm): own scores only, closed by default, never a total, never the partner's, no
   winner. With them: "Scores are one aid to reflection. They do not measure you or certify your English level." One
   judge is named as one judge. A contested score says so.
4. **Verdicts** are words and an icon, never colour alone. Without a source, the page says "Insufficient evidence"
   whatever the server sent. When the checkers disagree it says Contested and shows both.
   Source links open only `http` and `https` addresses. The page says only some claims are checked and asks people to
   read the source themselves.
5. **No finding is not praise:** "No notes that a quote could back up. That does not mean there were no mistakes."
6. **No number is not zero:** "Not enough data".
7. **A wrong line.** On your own spoken lines: **Not what I said**. Items that quote the line disappear at once and the
   page says why. The server then writes the report again without the line, for both
   people, so the scores can change; the page says so before the press. It can be undone. Only for the speaker: nobody
   can take back the partner's words.
8. A quote jumps to its line; the line has a way back.

Not in this step: trends (FR-51), recurring patterns (FR-32), PDF (FR-53), human grades (FR-55, FR-56), deleting a
debate.

## Needs from the backend

In `web/API_CONTRACT.md`, question 7, for Tài, Khoa and Tuấn.
