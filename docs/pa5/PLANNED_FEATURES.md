# PA5 — Planned features

*Performed by: to be recorded | Reviewed by: pending | Edited by: to be recorded*

Date: 2026-12-24. Status: **features 1 to 3 are built in the web app and the mock on `feature/SCRUM-xx-appearance`, and not merged. Features 2 and 3 do nothing on a real server until its part is built.** The server work is in one list: "Backend work needed" in [web/API_CONTRACT.md](../../web/API_CONTRACT.md). Checked on `pa5` at `ea2e66d` by reading the code and by running a typed and a voice debate on the full Docker stack, without AI keys.

| # | Feature | Status | Who it involves |
|---|---|---|---|
| 1 | Colour choice and light/dark mode | Built on a branch, not merged | Frontend |
| 2 | Debate rating (FR-66) | Web app and mock built; no server part; judge check not done | Tài, Tuấn, frontend |
| 3 | Live audience (FR-60) | Web app and mock built; no server part | Tài, frontend |
| 4 | Report fixes that the rating depends on | Found, not fixed | Tài, Khoa, Tuấn |

## 1. Colour choice and light/dark mode

**Goal:** each user picks the app's main colour, and light or dark mode. Blue is the default.

| Colour | Main | Hover | Links (light mode) | Main against Ink `#1C201E` |
|---|---|---|---|---|
| **Blue (default)** | `#5AA9FF` | `#3D94F2` | `#0B4F9E` | 6.7:1 |
| Red | `#FF7F73` | `#F2665A` | `#9C2A20` | 6.7:1 |
| Yellow (today's colour) | `#FFD000` | `#E6B900` | `#665000` | 11.2:1 |
| Green | `#3FCB7E` | `#2FB56C` | `#14603A` | 7.9:1 |

- A new **Appearance** page in the account menu has four labelled swatches and Light / Dark / Match my device (the default).
- The choice applies at once, is saved in the browser and updates other open tabs. It does not follow the account to other devices, which would need a backend field.
- Text on the main colour is Ink. Today's muted text is too faint on blue, red and green (3.6:1 to 4.3:1).
- Error, success and warning keep their own colours and always have words.
- Ink is used today for text, borders and dark panels. These must become separate colours before dark mode can work.
- The live debate stage stays dark in both modes.

**Rule change:** replaced "Preserve the existing Cream & Yellow identity" in `AGENTS.md` and the single-hue rules in `DESIGN.md`.

**Done when:** all 8 combinations pass 4.5:1 for text and 3:1 for control edges, the choice survives a reload with no flash of the old colours, and the existing web tests pass.

## 2. Debate rating

**Goal:** show learners how their own debating is developing, together with their English level. It is based on performance, not on winning or losing.

### Approaches considered

| Approach | Trade-off |
|---|---|
| **Performance against an expected score (chosen)** | Names no winner, and both people can gain. Depends on the judge scoring consistently. |
| Elo from win or lose | Familiar, but names a loser, and friends can trade wins through invite links. |
| Keep English level only | Nothing to build, but shows no movement between debates. |

### How it is calculated

The three AI judges already give each speaker a combined score from 0 to 100 (`workers/analysis/judging.py`). The rating compares that score with what is expected at the learner's current rating.

```text
expected = 50 + (rating - 1000) / 20 + partner adjustment
partner adjustment = (rating - partner rating) / 100, kept between -4 and +4
change = score - expected, rounded and kept between -20 and +20
```

Both ratings are the values before the debate. Starting ratings are A2 = 800, B1 = 1000, B2 = 1200 and C1 = 1400.

Examples with the same score of 62:

| Your rating | Partner's rating | Expected | Change |
|---|---|---|---|
| 1000 | 1400 | 46 | +16 |
| 1000 | 1000 | 50 | +12 |
| 1400 | 1400 | 70 | −8 |
| 1400 | 1000 | 74 | −12 |

A higher rating needs a better score to keep rising, and a stronger partner makes it easier to gain. All of these numbers are starting guesses to tune on real debates.

### Rules

- **Rated or Practice** is chosen when the room is created. Practice is the default. The partner sees the choice before agreeing.
- **Not rated:** debates where either speaker has fewer than 100 words, debates stopped by a moderator, and debates with no judge result. If the judges disagree strongly on one speaker (more than 15 points, the existing `contested` flag), that speaker's rating does not move.
- **Conceding** has no penalty of its own.
- **Rated once.** A regenerated report never changes a rating already given.
- **Private.** Only the learner sees their rating. There is no leaderboard and no win or lose wording.
- **English level** stays the learner's choice. Changing it does not reset the rating.
- **Moving up a level** is only suggested, when the rating reaches the next level's starting value and the middle language score of the last 3 rated debates reaches that level's expected score (60 for B2). The app never suggests moving down.

### What people see

- Profile: "B1 · Rating 1012".
- Feedback report: "Rating +12", with one sentence saying why.
- A debate that was not rated says so, with the reason.

### Work needed

| Part | Work |
|---|---|
| Analysis | Return each speaker's combined score and `contested` flag to the API. Stop sending English levels to the judge, so they cannot affect the score. |
| API and PostgreSQL | Store the rating, each change and the Rated/Practice choice. Apply each change once. Erase ratings with the account. |
| Web | Room setting, partner notice, Profile, report line and level suggestion. |

### Check before showing it to anyone

**Not done yet.** The mock uses two fixed scores, so it proves the screens and the sums, not the judges.

Score 10 saved debates 5 times each, then again with the speaker order swapped. Proposed limit: a speaker's score moves by no more than 5 points. If it moves more, do not release the rating. A harsh or unstable judge would push both speakers' ratings the wrong way.

### Rules this changed

The frontend owner reported the team's full agreement on 2026-12-24. `DESIGN.md` and `PRODUCT.md` now allow a private rating. What they said before, and two documents that still say it:

- `DESIGN.md` banned score wording on Profile, and `PRODUCT.md` puts learning ahead of rankings (still true: nobody is ranked).
- The progress design (`docs/superpowers/specs/2026-12-04-progress-trends-design.md`) avoids "score" and "rank".
- `docs/testing/TESTING_PLAN.md` lists rankings/ELO as a stretch goal, not to be started until all MVP acceptance criteria pass.

## 3. Live audience (FR-60)

**The web app and the mock are built; the server part is not.** The design and the implementation plan, both dated 2026-12-04, are on the same branch:

- `docs/superpowers/specs/2026-12-04-live-audience-design.md`
- `docs/superpowers/plans/2026-12-04-live-audience.md`

What it does:

- The creator can switch on a separate listener link for up to 5 signed-in people.
- Listeners get in only if **both** debaters tick a separate consent box.
- Debaters see who is listening, and either one can stop it at any time.
- Listeners hear both voices and see typed turns. They cannot speak, type, or see the report.

### Why the plan was sent back

Tuấn (24125107) reviewed pull request #110 on 2026-12-23 and chose **Changes requested**. The review asks for fixes to the plan. It does not reject the feature itself.

1. **Missing ending.** The plan lets listeners wait while the room is in `LOBBY` or `READY`, but covers only `ENDED`, `stopped_by`, waiting and `LIVE`. If the creator cancels or the room expires, the listener gets no closing message and no way back to Home.
2. **Missing document.** The "specs before code" task must also list `docs/requirements/PROJECT_PROPOSAL.md`, as `AGENTS.md` §5.1 requires.

Tuấn noted that the first point is a mistake in the plan, not a bug in the app, because the pull request only adds two documents.

**Fixed in the plan on 2026-12-24, then built and tested:**

- [x] Handle `CANCELLED`, with end reasons `CANCELLED` and `EXPIRED`.
- [x] Write the closing message for each, with Back to home.
- [x] Remove the listener in both cases. No audio is connected before a debate starts.
- [x] Test each case (`web/tests/room-watch.spec.ts`).
- [x] Add `docs/requirements/PROJECT_PROPOSAL.md` to the plan's first task.

The pull request closed on 2026-12-24, when the branch it was based on was deleted. The work needs a new pull request into `pa5`, and Tuấn has not reviewed the fixes.

### Other limits

Real users cannot use this until Tài builds the server part (N5). FR-60 is a Could item, and audience rooms are deferred in the Vision Document.

## 4. Report fixes needed first

| Problem | Effect | Where |
|---|---|---|
| Reports are kept only in Redis, for 7 days by default | History can still say "Report ready", but the report opens with every part unavailable | `workers/analysis/lifecycle.py`, `ReportController.java` |
| Speaking measurements are always sent empty | Speed, fillers and pauses show "Not enough data", and their progress trends never appear | `workers/analysis/projection.py`; the calculation exists in `workers/transcription/metrics.py` |
| Partial and failed reports count as "in progress" | History never shows that they stopped | `DebateSessionEntity.java` |

## Suggested order

1. Report fixes (section 4).
2. Review and merge the web branch. Listeners and the rating stay hidden until the server sends them.
3. The judge check.
4. The rating's server part, only if the check passes.
5. The live audience's server part.

Each feature updates its specs before code and gets its own Jira issue and branch.
