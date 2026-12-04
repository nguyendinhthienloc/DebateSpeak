# Progress over time (FR-51)

Date: 2026-12-04. Branch: `feature/SCRUM-xx-progress-trends`. Owner: the frontend (web/). Backend: question 8 in
[`web/API_CONTRACT.md`](../../../web/API_CONTRACT.md), for Tài, Khoa and Tuấn. Nothing on the server is agreed.

## What the learner sees

A section **Your progress** at the top of the Debate history page, above the list.

- **Under 3 reports:** "Trends appear after 3 debates with a feedback report. You have N so far."
- **3 or more:** one sentence per measure, oldest report to newest:
  - Filler words: down from 9.1 to 6.0 per 100 words.
  - Speaking speed: up from 112 to 131 words per minute.
  - Longest pause: about the same, 2.6 to 2.3 seconds.
  - Different words: up from 41% to 46% of all words.
- A measure needs a value in at least 3 of the reports. A change under 5% of the first value is "about the same".
- **Comes up again:** at most 3 kinds of note that appeared in 2 or more reports, as the server's plain sentence, with
  "In N of your last M debates" and a link to each report, so the learner can read the quotes there.
- A note under it: "These compare your own debates only. The motion, your partner and nerves all move these numbers,
  and a few debates is a small sample. They are not a level or a grade."

## Rules

- Up, down or about the same; never better, worse, improved, level, grade, score or rank (DESIGN.md, No winners).
- No charts: a handful of points does not support a line, and sentences read the same on a screen reader.
- **No score trends.** FR-51 says "score trends", but whether learners see scores at all is still open (the report
  keeps them closed under Show scores). Score trends wait for that decision.
- Recurring patterns come from the server, which must count only notes whose quote passed the §20.3 check and must
  skip flagged lines. The browser cannot check quotes from other debates here, so each pattern links to its reports.
- A 404 hides the section; a failure says "Your progress could not be loaded." with Try again.
- A recurring entry whose reports are not in `reports` is dropped.

## Not in it

Score trends, charts, comparisons with other learners, goals tracking against the profile's goals, Home.
