# Motions: browse, filter and manage — design

Date: 2026-12-03. Ticket: SCRUM-xx (no Jira ID yet). Branch: `feature/SCRUM-xx-topics`.
Covers FR-06 (UC-02-01) and FR-07 (UC-02-02). FR-08 (recommendations) and FR-09 (proposed topics) are not part of this.

## Browse (`#/topics`)

- Reached from Home ("Browse all motions") and from Create room. Not in the header bar.
- Search, a level row (All, A2, B1, B2, C1) and a category list. All three work in the browser on
  `GET /topics`, which already returns every motion. No backend change.
- Each card is one button: motion, category, level. A card at the learner's own level says
  "B1 · Your level", from their self-assessed profile. It is never called certified or recommended.
- A count is announced ("2 motions"). No match: "No motions match." with Clear filters; the typed
  words stay visible until then.
- Choosing a motion opens Create room with it selected. Length, format and side chosen before
  browsing are kept until a room is created.
- If the chosen motion was retired meanwhile, the server refuses the room (422). The list reloads, the
  page says so, and **no other motion is picked for the learner**. The other choices stay.

## Manage (`#/admin/topics`, admins)

- One list: motions on offer first, then retired. Add, Edit, Retire, Bring back.
- Fields: motion (1–200 characters), category (1–80), level, and up to 10 useful words, one per
  line (each up to 60 characters). Create room shows the useful words under the chosen motion.
- Retire asks once more. It is a state, not a delete: the motion leaves Home, Browse and Create
  room, and finished debates keep it. Bring back undoes it, with no question.
- Every save sends the `version` that was read. A 409 means someone else saved first: the form keeps
  the draft and says to go back to the list.
- A server without these endpoints gives 404, and the page says so.

## Needs from the backend

In `web/API_CONTRACT.md`, question 5. The one thing to get right: a room must keep its own copy of the
motion. Today it reads the topic, so an edit would reword debates that are already finished.
