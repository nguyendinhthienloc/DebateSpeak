# SCRUM-82 — Backend API and privacy checks
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093), original record | Edited by: Codex, formatting only*

Backend owner Nguyễn Hồng Tấn Tài (24125078), Backend & Real-Time Media Lead.
Reviewed by Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead.

## Automated execution log
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093), original record | Edited by: Codex, formatting only*

On 2026-12-23 local time, run from the repository root with the project Python environment, Java, Maven wrapper and Docker available. Free ports 7880 to 7882 before the run.

```sh
python scripts/check_speech.py --rtc
```

The runner starts ephemeral PostgreSQL and LiveKit. AccessControlTests uses Spring MockMvc. PostDebateTests and SpeechIntegrationTests use a random HTTP port. The private analysis HTTP fixture uses synthetic sections and checks the service token. Cases below group assertions from 17 passing tests with no skips.

| ID | Date | Action and expectation | Result | Observed |
| --- | --- | --- | --- | --- |
| API01 | 2026-12-23 | Read the profile with missing or tampered JWTs. Reject both. | Pass | Both returned 401. |
| API02 | 2026-12-23 | Read another pair’s room. Deny access. | Pass | The outsider could not read the room. |
| API03 | 2026-12-23 | Request a LiveKit token as a nonparticipant. Reject the grant. | Pass | No token issued. |
| API04 | 2026-12-23 | Change another room’s readiness. Preserve its state. | Pass | Unauthorized readiness changes failed. |
| API05 | 2026-12-23 | Poll speech assignments before both participants consent. Expect no room. | Pass | Room absent. Missing worker credentials returned 401. |
| API06 | 2026-12-23 | Replay an identical final segment and then change its text. Require idempotence and reject conflicting replay. | Pass | Original ID returned, changed text returned 409. |
| API07 | 2026-12-23 | Send a segment after ending. Reject late writes. | Pass | 409 and room absent from assignments. |
| API08 | 2026-12-23 | Fail first analysis submission. Retry with identical evidence. | Pass | Two matching submissions, accepted once. |
| API09 | 2026-12-23 | Sign in, fetch live room and concede. Preserve actor and reconcile history. | Pass | Returned access token worked, actor matched and history reached READY. |
| API10 | 2026-12-23 | Spoof viewer ID and try an outsider. Enforce caller identity. | Pass | Projection used the authenticated participant. No raw fixture field. Outsider received 403. |
| API11 | 2026-12-23 | Read history, progress and export. Expect matching room and text. | Pass | Room appeared in both views and JSON contained saved text. |
| API12 | 2026-12-23 | Retry twice immediately. Throttle the second request. | Pass | 200 followed by 429. |
| API13 | 2026-12-23 | Flag partner speech then repeat an own-line flag. Enforce speaker ownership and idempotence. | Pass | Partner received 403. Repeated flag kept the replacement job ID. |
| API14 | 2026-12-23 | Delete as outsider then participant. Remove shared content only for authorized deletion. | Pass | 403 then 204. Room, session and lines absent. |
| API15 | 2026-12-23 | Purge active account then request deletion with password and process as admin. | Pass | 409, 202 then 204. Room and account removed. |
| API16 | 2026-12-23 | Repeat complaint and moderator decision. Deduplicate and prevent a second decision. | Pass | Same complaint ID, MODERATED end, second decision 409. |
| API17 | 2026-12-23 | Create as learner then admin. Retry stale retirement patch. | Pass | 403, 201, 200 and 409 respectively. |
| API18 | 2026-12-23 | Run the local RTC round trip. Require audio delivery and persisted final segments. | Pass | Python RTC process exited successfully with local test speech recognition. |

## Defects and limits
*Performed by: Nguyễn Hồng Tấn Tài (24125078) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093), original record | Edited by: Codex, formatting only*

Corrected timer history using the scheduled end instant. The first Docker attempt failed because the engine was stopped. The final isolated run passed. The tests verify the moderation state transition. LiveKit Cloud disconnection, SMTP delivery and real provider judgments still need the credentialed web check in the root README. Voice capture can miss late final segments after the room closes. No manual reviewer sign-off is claimed.
