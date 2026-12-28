# PA4 — Changes from the PA3 Submission
*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Trần Lê Anh Tuấn (24125107), Nguyễn Bảo Minh Triết (24125047)*

Ticket: **SCRUM-54**, PA4 Part A. Revision date: **2026-11-23** (finalized **2026-11-28**). Owner: **Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead**. Assigned reviewer: **Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead**.

This is the **single Changes.md for PA4**. The original PA3 files remain unchanged so the comparison can be reproduced. Retained PA3 sections preserve original authorship and review credits from **Nguyễn Bảo Minh Triết (24125047)** and **Nguyễn Hồng Tấn Tài (24125078)**.

> **PENDING CHANGES: read before the final submission.** On 2026-11-29 the debate
> controls in [§5](#5-pending-debate-controls-proposed-2026-11-29-not-built) changed
> written decisions (turn muting, motion rules, new FR-61 to FR-64, Concede instead of
> forfeit, history on Profile). **P-01 to P-07 and P-09 to P-11 are built in the frontend but not merged;
> P-04 to P-07 and P-09 to P-11 also need backend changes that their owners have not agreed to yet.** Before the freeze,
> each row in §5 must be either built and marked Done, or reverted in every listed
> document. Branches: `feature/SCRUM-xx-debate-features`,
> `feature/SCRUM-xx-turn-mute-poi`, `feature/SCRUM-xx-concede`,
> `feature/SCRUM-xx-extend-time`, `feature/SCRUM-xx-debate-history`,
> `feature/SCRUM-xx-report-problem`, `feature/SCRUM-xx-topics`,
> `feature/SCRUM-xx-transcript` and `feature/SCRUM-xx-feedback-report` (rename when the Jira IDs exist).

## 1. Revision basis and TA-feedback status
*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Trần Lê Anh Tuấn (24125107)*

Baseline: [PA3 use-case model](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/USE_CASE_MODEL.md), [specifications](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/USE_CASE_SPECIFICATIONS.md) and [54-entry catalogue](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/use_cases.json). Revisions incorporate the [2026-11-19 room design](../superpowers/specs/2026-11-19-room-flow-design.md), [PA4 scope](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa4/README.md), [Vision](VISION_DOCUMENT.md), [Room API contract](../../web/API_CONTRACT.md), and source inspection of merged `pa4` commits (PR #70, #71, #73, #78, #80, #82).

**TA-feedback status:** No PA3 TA feedback received as of 2026-11-28 (checked Moodle). Revisions below therefore address documented contract gaps and current PA4 design decisions without fabricating TA comments.

## 2. Revised document: Use-Case Model
*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Trần Lê Anh Tuấn (24125107)*

Document: [USE_CASE_MODEL.md](USE_CASE_MODEL.md). Compared with the [PA3 model](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/USE_CASE_MODEL.md).

| # | Document | Change | Why | Status |
|---|---|---|---|---|
| M-01 | Model §§1, 4 | Preserve all 54 PA3 IDs and FR-01–60 links; add UC-04-05 rather than reusing an existing ID. | Keep traceability stable and distinguish new typed debate content. | Done |
| M-02 | Model §§1, 4 | Name FG-01 as the PA3 baseline and FG-03/FG-04 as PA4's graded target; mark eleven core room/audio cases revised. | Older roadmap/PA3 wording conflicts with actual sprint scope. | Done |
| M-03 | Model §§2–3 | Retain role boundaries and redraw current FG-03/FG-04 actor-goal diagrams in Mermaid. | Separate users/external systems from internal components and avoid claiming future roles are implemented. | Done |
| M-04 | Model §§3.1, 5 | Keep UC-03-05 include UC-03-13, now triggered by the second Ready in the same atomic decision. | Start is no longer a separate UI/API action; stale permits cannot authorize media. | Done |
| M-05 | Model §3.2 | Model typed participation as independent of audio; keep optional video and private side chat deferred. | Both learners may type without invoking voice; FR-58 side chat has different processing semantics. | Done |
| M-06 | Model §3.3 | Add explicit LOBBY, READY, LIVE, ENDED and CANCELLED state constraints and pre-/post-start exit behavior. | Presence is not consent; READY withdrawal, expiry and terminal states need one consistent meaning. | Done |
| M-07 | Model §§4–5 | Retain complete ten-group catalogue, actor mappings and all nine original include/extend relationships; label future scope. | A focused PA4 revision must not silently remove later-product requirements or imply they shipped. | Done |
| M-08 | Model §6 | Record source evidence and integration status separately from the goal model. | Diagrams and mocked tests do not establish working end-to-end functionality. | Done |
| M-09 | Model §§3–4 | Restore PA3 System Overview diagram and all 8 retained FG Mermaid diagrams (`FG-01`, `FG-02`, `FG-05`–`FG-10`); remove raw `\clearpage` text; restore PA3 credits. | Ensure the second submission retains full model coverage without shrinking diagrams or dropping co-author attribution. | Done |

## 3. Revised document: Use-Case Specifications
*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Trần Lê Anh Tuấn (24125107), Nguyễn Bảo Minh Triết (24125047)*

Document: [USE_CASE_SPECIFICATIONS.md](USE_CASE_SPECIFICATIONS.md). Compared with the [PA3 specifications](https://github.com/nguyendinhthienloc/DebateSpeak/blob/9f04172e70d0963ed24e19ca78326904bd850ef3/docs/pa3/USE_CASE_SPECIFICATIONS.md). All 55 detailed entries are included; 43 retain PA3 functional content and priority, eleven are revised and one is new.

| # | Document | Change | Why | Status |
|---|---|---|---|---|
| S-01 | Specs §1 | Define current sources, scope, base commit, Moodle TA-feedback check, and PA3 credits. | Make the revision reproducible and avoid invented feedback/completion claims. | Done |
| S-02 | Specs §§2.1–2.2; UC-03-01 | Replace broad legacy duration wording with current setup options: FREE_FLOW 5/10/15/20 minutes or fixed TIMED_TURNS (`390 s`); seeded motion and side selection. | Match the current design/client and contract. | Done |
| S-03 | Specs §§2.1, 2.4; UC-03-02 | Add limited invite lookup, explicit join modal, preserved sign-in destination, existing-member return and concurrent-seat rejection. | Preview is not a seat reservation; own invitations must not duplicate membership. | Done |
| S-04 | Specs §2.2; UC-03-03 | Specify room-ID route, two-/five-second polling, stale-view handling and terminal cleanup. | Keep one authoritative room view without treating stale snapshots as consent. | Done |
| S-05 | Specs §2.3; UC-03-04 | Make consent independent, unchecked, noncoercive and input-specific; add withdrawal/start race recovery. | Being in READY and browser permission do not authorize processing. | Done |
| S-06 | Specs §§2.2–2.4; UC-03-05, UC-03-13 | Replace separate Start with PUT ready; second current Ready starts once, three seconds ahead using server time. | Align the current room contract and prevent duplicate sessions/early publication. | Done |
| S-07 | Specs §2.3; UC-03-13, UC-04-01 | Distinguish local mic-test gating from server checks; acknowledge no mic-attestation field in the current request. | Do not claim the backend can verify a browser-only quality check. | Done |
| S-08 | Specs §2.2; UC-03-06 | Define guest leave/reset, creator cancellation, either-participant End, unconfirmed ending and route-exit cleanup. | Preserve safe exit and stable terminal outcomes without waiting for AI. | Done |
| S-09 | Specs §2.2; UC-03-07 | Specify shared clock/expiry and non-enforced turn markers. *Turn markers superseded by P-01 (§5), pending.* | Keep timing aligned across client and server. | Done |
| S-10 | Specs §2.3; UC-04-01 | Require explicit local Test, selected-device validation, track/context release and permission-recovery alternatives. | Prevent unintended capture and false readiness; support a dignified way to decline voice. | Done |
| S-11 | Specs §2.4; UC-04-02 | Restrict tokens to current LIVE members, use room ID for LiveKit, prohibit TYPE publication and require actual active-speaker/track-state indicators. | Supersede token-on-create/invite-code-room wording and avoid pretending STT is connected. | Done |
| S-12 | Specs §2.2; UC-04-03 | Separate poll failure from media disconnect, preserve healthy audio and restore the same seat/time within server-owned 60-second grace; reload muted. | Recovery must not duplicate identity, restart time or turn a temporary control-plane failure into dropped audio. | Done |
| S-13 | Specs §§2.3, 2.6; UC-04-05 | Add typed debate turns with 1–500 characters, consent, attributed TYPED persistence and ordered reload recovery. | Implement the approved alternative to speech without redefining FR-58 or claiming text proves speaking fluency. | Done |
| S-14 | Specs §§2.5–2.7; retained entries | Carry forward account, security and grounding contracts, correct shared-section references and link historical prototypes rather than presenting old images as new UI evidence. | Preserve baseline behavior and original contributions while keeping the second submission readable and honest. | Done |
| S-15 | Specs §4 | Add AC-01–AC-26 covering normal flows, races, invalid states, consent, cleanup, recovery and typing. | Provide observable acceptance scenarios across FG-03 and FG-04. | Done |
| S-16 | Specs §§5–7 | Record source inspection, README state-name mapping (`WAITING/READY/IN_DEBATE` to `LOBBY/READY/LIVE`), and cross-owner contract confirmations. | Distinguish specified behavior, source inspection and runtime evidence. | Done |
| S-17 | Specs §§2.2, 7; UC-03-07 | Align `TIMED_TURNS` duration (`390 s`), `Token expiry` wording, and `active speaker` terminology with PR #73 and PR #78. | Resolve PR #72 review comments cleanly before merging into `pa4`. | Done |
| S-18 | Specs §2.3; UC-04-01, UC-04-02; AC-10, AC-11, AC-27 | VOICE Ready needs the microphone allowed in a local Test, not a passed speech check; no microphone shows a notice offering Type instead; during LIVE, audio settings switch microphone/speaker, show a live meter and set the partner's volume, and a stopped microphone is announced with Unmute. Matching edits in the architecture spec (FR-19, READY→LIVE guard), FG-04 spec (AC-4.4, AC-4.5) and DESIGN.md. Built in `feature/SCRUM-63-audio-settings`. | Device failures mid-debate were silent and a strict pre-test added friction; the in-debate settings are the fallback. | Done |

## 4. Validation & Build Handoff
*Performed: Trần Lê Anh Tuấn (24125107) | Reviewed: Nguyễn Đình Thiên Lộc (24125093) | Edited: Trần Lê Anh Tuấn (24125107), Nguyễn Đình Thiên Lộc (24125093)*

All 55 use-case IDs, FR-01–60 traceability, 11+ Mermaid diagrams, and 27 acceptance criteria (AC-01–AC-27) compile cleanly to PDF via `report/pdf/build.py`: [USE_CASE_MODEL.pdf](USE_CASE_MODEL.pdf), [USE_CASE_SPECIFICATIONS.pdf](USE_CASE_SPECIFICATIONS.pdf), and [Changes.pdf](USE_CASE_CHANGES.pdf).

## 5. Pending: debate controls (proposed 2026-11-29, not built)
*Performed: to be recorded by the branch owner | Reviewed: pending | Edited: —*

Requested by the user on 2026-11-29. Design: [debate controls](../superpowers/specs/2026-11-29-debate-controls-design.md). Status values: **Spec only** means the documents are changed and no code exists. Each row lists every document it touched, so a revert is mechanical. The §4 statement "FR-01–60 traceability" is now FR-01–64.

| # | Document | Change | Why | Status |
|---|---|---|---|---|
| P-01 | Room-flow spec (Debate); architecture spec §6.4 and FR-61; Specs §2.2, UC-03-07 step 3 and A1, UC-04-02 A6, AC-19; S-09 note; proposal FG-03 | **Reverses** "Nobody is muted when a turn ends", "no audio enforcement" and "never auto-mutes". In Opening, Rebuttal and Closing the off-turn voice debater's own browser mutes its track, with a 5-second warning; a self-muted debater stays muted when the turn returns; nobody can send a typed turn off-turn. Added 2026-12-03: "Your mic opens in 5 seconds" before the mute lifts, a status when cross-talk opens the mic, and a Stay muted toggle off-turn (user's decision) instead of a disabled Mute. Client-side only (user's choice): a modified client can bypass it. | Requested by the user so the turn format holds; no learner research backs it. Soft mute needs no backend change. | Built (frontend) on `feature/SCRUM-xx-turn-mute-poi`; `room-turn-mute.spec.ts`. Not merged. |
| P-02 | DESIGN.md (new section, Motion); UC-04-02 A5 | Speaking level mark (three bars from the real track) on the partner chip, spotlight and own Mute button. **Changes** DESIGN.md's "only two loops" motion rule by adding a third live element; frozen with the word "Speaking" under reduced motion. | FR-20 already asks for speaking status visible to both; only the motion rule conflicted. | Built (frontend) on `feature/SCRUM-xx-debate-features`; `room-speaking.spec.ts`. Not merged. |
| P-03 | Architecture spec FR-62; UC-03-07 A3; design spec §3 | New: Point of information in timed turns. One offer per opponent Opening or Rebuttal turn; accept gives 15 s of speech or one typed turn; auto-decline at 10 s. Sent as LiveKit data messages, not saved. | A standard debate move; pairs with P-01 so the off-turn debater still has a voice. | Built (frontend) on `feature/SCRUM-xx-turn-mute-poi`; `room-poi.spec.ts`. Not merged. |
| P-04 | Architecture spec FR-63; UC-03-07 A4 and minimum guarantee; API contract (Proposed) | New: in free flow, one request per debate for 2 more minutes, added if the partner accepts. Needs `POST /rooms/{id}/extension` and a snapshot field (backend owner Tài, not agreed). | The clock is server-owned, so extra time must come from the server. | Built (frontend) on `feature/SCRUM-xx-extend-time`; `room-extend.spec.ts`. Not merged. Hidden until the backend sends `extension`. Backend change not agreed: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-05 | Architecture spec FR-64; UC-03-06 A5; API contract (Proposed); DESIGN.md | New: **Concede**, renamed from the requested "forfeit". `end_reason = CONCEDED`; no winner, loss, score or ranking anywhere. | "Forfeit" implies a loser, which conflicts with PRODUCT.md principle 5 and the Vision's deferred rankings. Conceding is a debate skill FG-07 already tracks. | Built (frontend) on `feature/SCRUM-xx-concede`; `room-concede.spec.ts`. Not merged. Backend change not agreed: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-06 | Design spec §6; DESIGN.md; API contract (Proposed) | Placement for the existing abuse report (UC-03-08, FR-16) and moderator queue (UC-03-09, FR-17): in audio settings and on the wrap-up, never in the dock. Added 2026-12-03: a moderator can also end a live debate (new `end_reason` `MODERATED`). | Already required; no requirement change. | Built (frontend) on `feature/SCRUM-xx-report-problem`; `room-report.spec.ts`, `admin-reports.spec.ts`. Not merged. Backend change not agreed: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-07 | DESIGN.md (Layout, new section); API contract `GET /me/debates` | Debate history on Profile; Home keeps the latest three. **Changes** DESIGN.md's Profile layout. No wins, scores or streaks in the list. | FR-50 had no place in the UI. | Built (frontend) on `feature/SCRUM-xx-debate-history`; `profile-history.spec.ts`. Not merged. Rows open the transcript (P-10) and the report (P-11) when the server has them. Backend change not agreed: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-08 | Architecture spec traceability line | 60 → 64 requirements (34 Must, 17 Should, 13 Could). FR-61 to FR-64 are Should. | Keep the count honest. | Spec only |
| P-09 | [Motions design](../superpowers/specs/2026-12-03-topics-design.md); architecture spec endpoint rows; API contract (Proposed) | Added 2026-12-03: browse and filter motions (UC-02-01, FR-06) and the moderator's motion list (UC-02-02, FR-07). The filters run in the browser, so `GET /topics` takes no filter parameters. New `GET /admin/topics`. Edits carry a `version`. | Both were Must requirements with no screen. | Built (frontend) on `feature/SCRUM-xx-topics`; `topics.spec.ts`, `admin-topics.spec.ts`. Not merged. Browsing needs no backend change; managing does, not agreed: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-10 | [Transcript design](../superpowers/specs/2026-12-03-transcript-design.md); architecture spec endpoint rows and §14.2; API contract (Proposed) | Added 2026-12-03: live captions (UC-05-01, FR-26), off by default, and the transcript page with text and Markdown download (UC-05-02, FR-27). **Changes** §14.2: captions come as LiveKit data, not a second WebSocket, and the path is `/rooms/{id}/transcript`. | Both screens were missing. The LiveKit connection is already open and signed in. | Built (frontend) on `feature/SCRUM-xx-transcript`; `room-captions.spec.ts`, `transcript.spec.ts`. Not merged. **No speech-to-text runs in any room yet**, so it stays hidden. Not agreed by Tài or Khoa: see Questions for Tài in `web/API_CONTRACT.md`. |
| P-11 | [Feedback report design](../superpowers/specs/2026-12-03-feedback-report-design.md); architecture spec endpoint rows; DESIGN.md; API contract (Proposed) | Added 2026-12-03: the feedback report page (screens for FG-06 to FG-10) and marking a wrong transcript line. **Changes** the endpoint paths: one `GET /rooms/{id}/feedback` replaces the analysis and report endpoints. Only the speaker can flag a line, where the spec said any participant. The learner sees only their own scores, closed until opened. | None of these groups had a screen. "Reports" already means abuse reports. | Built (frontend) on `feature/SCRUM-xx-feedback-report`; `feedback.spec.ts`. Not merged. **No AI analysis runs in the product yet**, so it stays hidden. Not agreed by Tài, Khoa or Tuấn: see question 7 in `web/API_CONTRACT.md`. The scores choice is also open. |

**Before the freeze:** the documents listed in P-01 to P-07 and P-09 to P-11 still say "not built" beside each change; update those notes when the branches merge. PDFs for `USE_CASE_SPECIFICATIONS.md` and this file were not rebuilt on this branch. Rebuild them with `python report/pdf/build.py <file.md>` after the team accepts or reverts §5. The checklist owner (Lộc) should know that A1 and A2 changed after being marked Complete.
