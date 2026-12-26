# Bug Scan Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 1 Critical, 11 High and 18 of the 29 Medium faults found by the scan of 26 December 2026.

**Architecture:** No new services. The API (`api/authify`), the two Python workers and the web app keep their roles. The API stays the only judge of who may be transcribed and which report is current; workers get a little more information from it and give up less easily.

**Tech Stack:** Java 17, Spring Boot, PostgreSQL 16, Python 3.11, Redis 7, React, TypeScript, Playwright.

**Spec:** `docs/pa5/triet/BUG_SCAN_2026-12-26.md` (finding IDs and decisions)

## Global Constraints

- Start from `pa5` after #124, #129, #127 and #128 are merged. Never commit to `pa5`, `dev` or `main`.
- Update the spec named in a task before its code. No AI credit in commits. Never commit `.env*`.
- Transcription needs consent from both people. When a moderator ends a debate or the API gives a valid answer without the room, the worker stops at once.
- Every new database column is nullable: `ddl-auto=update` does not fill old rows.
- Java tests: from `api/authify`, `./mvnw -o -B test -Dtest=<Class>`. Without Java 17, use CI.
- Python tests: `python -m pytest <file> -q`. On a computer without pytest, run it in the `debatespeak-analysis-worker` image with the repo mounted read-only.
- Web tests: from `web`, `npx playwright test <file>`. **Stop the demo's web container first.** Playwright reuses whatever answers on port 5173, so it would test the old build.
- Before each pull request: the whole suite of every part it touches, `npm run lint` and `npm run build` in `web`, and `ruff check .`

## Status, 27 December 2026

All 16 tasks are done, in three rounds, each with one independent review. Everything is in one pull request from `feature/SCRUM-xx-bug-scan-fixes`, instead of the five branches in the table below. It contains Tài's `feature/SCRUM-60-room-expiry`, because Tasks 14 and 15 change the same code.

Three checks still need people: Task 4 Step 7 (two real voices), Task 6 Step 10 (old rows in the demo database) and Task 12 Step 8 (one paid run with the new prompts; no real model has seen them yet).

Tasks 1 to 5 are done on `feature/SCRUM-xx-account-limits` (Task 1) and `feature/SCRUM-xx-live-audio` (Tasks 2 to 5, built on the first). One independent review found five more faults; they are fixed on the second branch. Task 4 still needs the check with two real people and the real speech service.

Small points left from the review:

- Two code requests at the same moment can leave two working codes. Call `consumeAll` after a successful code too.
- Someone who knows an email can also use up its five code requests per hour. The auth contract names only the sign-in block.
- `AttemptLimiter` checks its whole map on every call above 10,000 entries. Clean it at most once a minute.
- Update the API before the speech worker: a new worker with an old API transcribes nothing.
- Spec 008 says a line is tried three times. A 4xx answer is not tried again.
- `process_live` is long. Split it when it is next changed.

The second review found three more faults, now fixed: a report was saved as final while a failed fact check was still being tried again; "Try the missing parts again" could stay on the page after nothing was left to try; and the wrap-up offered a report that could never be made.

Changes from the plan: Redis saves a snapshot every 10 seconds, because append-only files came up empty on existing data. Task 6 Step 10 still waits for a backup and the user's agreement. The API sends `report_can_retry`, and "Check the report" follows it instead of `has_transcript`.

Small points left from the second review:

- Rebuild `analysis-service` and `analysis-worker` together. The old service cannot read the new worker's `assessed_by`.
- Learners who lost a report to `execution_conflict` before Task 6 still cannot ask for it again.
- A retry in the same moment as `reconcile` can be marked finished too early. `finish` could also compare `retry_at`.
- An empty `JWT_SECRET=` hides a filled `APP_JWT_SECRET` outside Docker.
- After a crash of Redis within 10 seconds of a deletion, the deleted transcript can be back in Redis for up to 7 days. The app cannot show it.
- `./mvnw test` with the demo running changes the demo's database, because `AuthifyApplicationTests` uses port 5432. Set `DATABASE_URL` to another database first.

The third review (Tasks 11 to 16) found three more faults, now fixed: a typed debate ended after 70 seconds when the typing partner never joined the call; a claim in short words passed as "said" without being said; and forgotten old debates would all have started a paid report at the first start. Six smaller faults from that review are fixed too.

Changes from the plan: words of the motion do not count as said (Task 13). A typing partner who never joins the call is not shown as gone, and a typed turn stops the 60-second wait (Task 16). A debate whose time ran out more than a day ago gets its report only when a debater asks (Task 14).

Small points left from the third review:

- True claims with "twenty-first", "eighties", "COVID-19", "10k" or "1.000.000" are not fact-checked.
- A judge's second try often has no time left inside the 60-second limit of its stage.
- Suspending someone in the same moment as they delete their account can make one of the two fail. It can be repeated.
- A claim that drops a "not" is not noticed. The quote next to it shows what was said.

## Branches and order

| Order | Branch (`feature/SCRUM-<nn>-…`) | Tasks | Areas |
|---|---|---|---|
| 1 | `account-limits` | 1, 8, 9 | API |
| 2 | `live-audio` | 2, 3, 4, 5 | Speech worker, API, web |
| 3 | `report-saving` | 6, 7 | API, analysis worker, web |
| 4 | `ai-results` | 10, 11, 12, 13 | Analysis worker, small API and web parts |
| 5 | `rooms` | 14, 15, 16 | API, web |

Create the Jira issues first and use their numbers. Tasks 1 to 5 should be in before the public link is used with people outside the team. Merge the branches in this order, because several of them edit `AnalysisDispatch`, `AuthService` or the analysis pipeline. `feature/SCRUM-60-room-expiry` (Tài) also edits `RoomService.lookup`; merge it, or build on it, before Tasks 14 and 15.

## Review Focus

- A wrong code must still be counted when the request fails, because the failure rolls the transaction back. Pinned in Task 1.
- Behind the tunnel every visitor has the same address, so a limit per address would lock out everyone. Limits are per email. Pinned in Task 1.
- The profile update receives a user that was loaded earlier, so locking alone is not enough: it must load the row again. Pinned in Task 8.
- The web page shows a quote only if it is inside one stored line. Merging lines before analysis would hide good notes. Pinned in Task 12.
- Turning on Redis append-only files by restarting with the flag can ignore the existing data. Handled in Task 6.

---

### Task 1: Limit guesses on codes and passwords (ACC-1, part of ACC-4)

**Files:**
- Create: `api/authify/src/main/java/org/debatespeak/authify/service/AttemptLimiter.java`
- Modify: `entity/VerificationCodeEntity.java`, `repository/VerificationCodeRepository.java`, `service/AuthService.java`, `docs/api/fg01-auth-contract.md`
- Test: create `api/authify/src/test/java/org/debatespeak/authify/AccountLimitTests.java`

**Interfaces:**
- Produces: `boolean AttemptLimiter.allow(String key, int limit, Duration window, Instant now)`, `void clear(String key)`; column `auth_codes.failed_attempts` (nullable integer, null means 0).

- [x] **Step 1: Write the limits in the auth contract**

  5 wrong tries end a code. Only the newest code works. 5 code requests per email per hour, for each purpose. 10 wrong passwords per email in 15 minutes. Over a limit: 429 with code `slow_down`, the same for known and unknown emails.

- [x] **Step 2: Write the failing tests**

  Set the class up like `PostDebateTests` (random port, H2). Replace the mail service with `@MockitoBean EmailService` and read codes from `sendPasswordResetCode`. The helpers `reset`, `forgot` and `login` call the real endpoints and return the status code; `requestReset` returns the code that was mailed.

```java
@Test void fiveWrongCodesEndTheCode() {
    String code = requestReset(email);
    for (int i = 0; i < 5; i++) assertThat(reset(email, wrong(code), NEW)).isEqualTo(400);
    assertThat(reset(email, code, NEW)).isEqualTo(400);
    assertThat(login(email, OLD)).isEqualTo(200);
}
@Test void onlyTheNewestCodeWorks() {
    String first = requestReset(email), second = requestReset(email);
    assertThat(reset(email, first, NEW)).isEqualTo(400);
    assertThat(reset(email, second, NEW)).isEqualTo(200);
    assertThat(reset(email, first, OLD)).isEqualTo(400);
}
@Test void theSixthCodeRequestInAnHourIsRefusedForAnyEmail() {
    for (String who : List.of(email, "nobody@example.test")) {
        for (int i = 0; i < 5; i++) assertThat(forgot(who)).isEqualTo(202);
        assertThat(forgot(who)).isEqualTo(429);
    }
}
@Test void tenWrongPasswordsBlockSignIn() {
    for (int i = 0; i < 10; i++) assertThat(login(email, "wrong password 1")).isEqualTo(401);
    assertThat(login(email, OLD)).isEqualTo(429);
}
```

- [x] **Step 3: Run them.** `./mvnw -o -B test -Dtest=AccountLimitTests`. Expected: all four fail.
- [x] **Step 4: Implement `AttemptLimiter`** as a `@Component` with an in-memory map. One API process runs, so this is enough. Drop expired keys when the map passes 10,000.
- [x] **Step 5: Count failures on the code.** In `consumeValidCode`, load the row through a new locked query, add 1 to `failed_attempts` on a wrong code, and set `consumed_at` at 5. `resetPassword` and `verifyEmail` need `@Transactional(noRollbackFor = ResponseStatusException.class)`.
- [x] **Step 6: Make older codes useless.** `issueCode` sets `consumed_at` on every open code for that email and purpose before it saves the new one.
- [x] **Step 7: Use the limiter** in `login` (clear the key after a correct password), `forgotPassword` and `resendVerification`.
- [x] **Step 8: Run the class again, then the whole backend suite.** Expected: all pass.
- [x] **Step 9: Commit** `fix(auth): limit guesses on codes and passwords`

---

### Task 2: One slow poll must not stop transcription or reset the clock (CAP-2)

**Files:**
- Modify: `workers/transcription/runtime.py`, `workers/transcription/agent.py`, `workers/transcription/README.md`, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md` ("Transcription control plane"), `service/TranscriptionService.java`
- Test: `tests/unit/test_transcription_runtime.py`, `SpeechIntegrationTests.java`

**Interfaces:**
- Produces (JSON and Java): `Assignment(UUID room_id, UUID session_id, String status, long elapsed_ms, List<Speaker> speakers)`. `elapsed_ms` is the time since `started_at` when the API answered. Sending a length, not a time of day, avoids trouble when two clocks differ.
- Produces (Python): `Assignment.elapsed_ms: int`; `run_livekit_room_agent(..., elapsed_ms: int)`; `SNAPSHOT_GRACE_S = 5.0`.

- [x] **Step 1: Update the architecture spec and the worker README.** After a network error, a timeout or a 5xx answer, the worker keeps its rooms for up to 5 seconds. A valid answer without the room, a 4xx answer or a malformed answer stops the room at once. The API still refuses lines it does not allow.
- [x] **Step 2: Write the failing tests.** Add `elapsed_ms=0` to the `room` fixture.

```python
async def test_one_failed_poll_keeps_the_room(monkeypatch, room):
    # polls: valid, ReadTimeout, valid, then stop
    assert launches == 1
    assert cancelled_before_stop == 0

async def test_a_malformed_snapshot_stops_the_room_at_once(monkeypatch, room):
    # polls: valid, ValueError
    assert cancelled_before_stop == 1

async def test_times_count_from_the_start_of_the_debate(monkeypatch, room):
    # agent started with elapsed_ms=14_000, one track subscribed
    assert 14_000 <= offset_passed_to_processor < 15_000
```

  Keep `test_snapshot_loss_cancels_room`, with `SNAPSHOT_GRACE_S` set to 0 in it. In `SpeechIntegrationTests.consentAndAccess`, assert that `elapsed_ms` is between 3,000 and 10,000 for a room started 3 seconds ago.

- [x] **Step 3: Run them.** Expected: the new tests fail.
- [x] **Step 4: Implement.** Raise the poll timeout from 1 to 3 seconds. In `supervise`, keep the last good `wanted` while less than `SNAPSHOT_GRACE_S` has passed since it arrived. In the agent, `origin = loop.time() - elapsed_ms / 1000`.
- [x] **Step 5: Run both test files.** Expected: pass.
- [x] **Step 6: Commit** `fix(captions): keep rooms through a failed poll and time lines from the debate start`

---

### Task 3: Reconnect to the speech service (CAP-1)

**Files:**
- Modify: `workers/transcription/agent.py`, `workers/transcription/runtime.py`, `controller/TranscriptionController.java`, `service/TranscriptionService.java`, `specs/008-fg05-transcription/spec.md` (the "STT Provider Failure" case)
- Test: `tests/unit/test_transcription_worker.py`, `SpeechIntegrationTests.java`

**Interfaces:**
- Consumes: `origin` from Task 2.
- Produces: `process_live(speaker, stance, sid, chunks, now_ms: Callable[[], int])`, replacing `offset_ms`; `RECONNECT_DELAYS_S = (0.5, 1.0, 2.0, 5.0)`, the last value repeats; `GET /internal/transcription/rooms?interrupted=<room id>` (repeatable); `TranscriptionService.assignments(Set<UUID> interrupted)`.

- [x] **Step 1: Update spec 008:** the worker reconnects until the room ends, never sends the same audio twice, and reports the room as interrupted meanwhile.
- [x] **Step 2: Write the failing tests** with a scripted adapter:

```python
async def test_a_dropped_stream_is_reopened_and_later_speech_is_saved():
    assert adapter.streams_opened == 2
    assert [s.text for s in sink.segments] == ["before the drop", "after the drop"]
    assert sink.segments[1].at_ms > sink.segments[0].at_ms

async def test_a_failed_first_connection_is_tried_again():
    assert adapter.streams_opened == 2 and len(sink.segments) == 1

async def test_audio_is_never_sent_twice():
    # every test frame is a tone with its own loudness, so frames can be told apart
    assert len(set(adapter.received_frames)) == len(adapter.received_frames)

async def test_a_line_that_cannot_be_saved_restarts_the_room_job():
    assert session.needs_restart.is_set()
```

  In Java: when a room is in `interrupted`, its snapshot has `captions: "UNAVAILABLE"`; the next poll without it gives `"ON"`.

- [x] **Step 3: Run them.** Expected: fail.
- [x] **Step 4: Implement the reconnect.** The audio queue holds only 5 seconds, so keep reading it while disconnected:

```text
stream = none; connecting = open_stream task
for chunk in chunks:
    if stream is none:
        if connecting finished well: stream = result; offset = now_ms(); start reader
        else if it failed: start a new open_stream task after the next delay
        else: drop this chunk; continue
    if reader ended early: close stream; stream = none; mark interrupted; continue
    send the chunk
```

  Word times are `offset` plus the provider's time, with a new `offset` for each stream.

- [x] **Step 5: Handle a line that cannot be saved.** Set `session.needs_restart` and let the room job end. The next poll starts it again with the right `next_seq` from the API. Without this, the API refuses every later line from that speaker.
- [x] **Step 6: Run both test files.** Expected: pass.
- [x] **Step 7: Commit** `fix(captions): reconnect after the speech service drops`

---

### Task 4: Keep the last sentence (CAP-3)

Uses decision 1.

**Files:**
- Modify: `specs/008-fg05-transcription/spec.md` line 85, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md`, `web/API_CONTRACT.md`, `runtime.py`, `agent.py`, `service/TranscriptionService.java`, `service/AnalysisDispatch.java`, `repository/RoomRepository.java`
- Test: `test_transcription_runtime.py`, `test_transcription_worker.py`, `SpeechIntegrationTests.java`, `PostDebateTests.java`

**Interfaces:**
- Consumes: `Assignment` from Task 2.
- Produces: assignment `status` is `"LIVE"` or `"ENDING"`. A room is `ENDING` for 8 seconds after a normal end (`TIMER`, `MANUAL`, `CONCEDED`, `DISCONNECT`). `List<RoomEntity> findByStatusAndEndedAtAfter(String status, Instant after)`.

- [x] **Step 1: Make both specs agree:** on a normal end the worker stops listening, lets the provider finish, and has up to 5 seconds to save. On `MODERATED`, or when the room is missing from the answer, it stops at once without saving.
- [x] **Step 2: Write the failing tests.**

```java
@Test void aLineSpokenBeforeTheEndIsSavedJustAfterIt()     // End, then ingest at_ms before ended_at: 200
@Test void aLineSpokenAfterTheEndIsRefused()               // at_ms after ended_at: 409
@Test void nothingIsSavedAfterAModeratorEndsTheDebate()    // MODERATED: 409, room not in the snapshot
@Test void analysisWaitsForTheLastVoiceLines()             // sendPending at once: PENDING; ended 11 s ago: ACCEPTED
```

```python
async def test_an_ending_room_finishes_its_stream_and_is_not_started_again():
    assert "last sentence" in [s.text for s in sink.segments]
    assert launches == 1
```

- [x] **Step 3: Run them.** Expected: fail.
- [x] **Step 4: API.** `eligible` also returns `ENDING` rooms, including a room that is still `LIVE` in the database but past its time. `ingest` refuses lines that start after the end. `sendPending` leaves a voice debate `PENDING` until 10 seconds after `ended_at`. The helper `finishedDebate()` in `PostDebateTests` must set `ended_at` 11 seconds back.
- [x] **Step 5: Worker.** Accept `ENDING` in `Assignment.authorized`. For such a room, never start a job; tell a running one to stop through `stop_event`. The agent then closes its audio streams, which ends the loop in `process_live` the normal way, and waits up to 6 seconds before cleaning up.
- [x] **Step 6: Run all four test files.** Expected: pass.
- [ ] **Step 7: Check by hand** with two people: say a sentence, press End at once, and find it in the transcript.
- [x] **Step 8: Commit** `fix(captions): save the last sentence after a normal end`

---

### Task 5: A muted microphone stays muted (WEB-1)

**Files:**
- Modify: `web/src/rooms/debateAudio.ts` (the `createTracks` wrapper in `connect`), `web/tests/helpers/fakeLiveKit.ts`
- Test: `web/tests/room-audio.spec.ts`

- [x] **Step 1: Extend the fake.** Its tracks get `mute()`, which adds 1 to `window.__lk.tracksMuted`. `createTracks` waits for `window.__lk.prompt` when a test sets it.
- [x] **Step 2: Write the failing test.**

```ts
test('a microphone allowed after Mute is muted before it is published', async ({ page }) => {
  // open a live room with the prompt pending, press Mute, then answer the prompt
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
  expect(await page.evaluate(() => window.__lk.tracksMuted)).toBe(1);
});
```

- [x] **Step 3: Run it.** `npx playwright test tests/room-audio.spec.ts`. Expected: 0 instead of 1.
- [x] **Step 4: Implement.** In the wrapper, if `muted` is true when the tracks arrive, await `mute()` on each one before returning them. This also covers the turn mute, and no sound leaves before the mute.
- [x] **Step 5: Run the audio, turn-mute and speaking specs.** Expected: pass.
- [x] **Step 6: Check by hand** with a real browser and LiveKit: press Mute, wait 12 seconds, allow the microphone. The partner hears nothing. Then Unmute works.
- [x] **Step 7: Commit** `fix(room): keep the microphone muted when it is allowed late`

---

### Task 6: Never lose a good report (REP-1, REP-3, REP-4, REP-5, REP-7)

Uses decision 2.

**Files:**
- Modify: `service/FeedbackReportStore.java`, `service/AnalysisDispatch.java`, `service/ReportController.java`, `workers/analysis/pipeline.py`, `docker-compose.yml`, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md`, `web/API_CONTRACT.md`
- Test: `PostDebateTests.java`, `tests/unit/test_analysis_lifecycle.py`

**Interfaces:**
- Produces: `FeedbackReportStore.read(UUID roomId, UUID userId)` and `status(UUID roomId, UUID userId, String dispatch)`, both without the job id. `saveIfFinished(...)` keeps its signature, becomes `@Transactional`, and returns whether the stored report has a ready part.

- [x] **Step 1: Update the two documents:** after a code or model change, a retry runs every part again. The last good report is shown until a better one is saved. An expired job can be sent again.
- [x] **Step 2: Write the failing tests.**

```java
@Test void aFailedRetryKeepsTheSavedReport()              // READY saved, retry gives UNAVAILABLE: still READY
@Test void thePartnerKeepsTheirReportWhenAJobIsSentAgain() // retry answers 404, new job fails: B still READY
@Test void anExpiredJobCanBeSentAgain()                   // EXPIRED: can_retry true, retry gives PENDING
@Test void oneBrokenJobDoesNotStopTheOthers()             // job 1 answers 500: job 2 is saved in the same round
@Test void aDeletedDebateGetsNoReport()                   // delete, then saveIfFinished: false and no row
@Test void aReportFromBeforeAMarkedLineIsNotSaved()       // mark a line, save with the old job id: no row
```

  In Python, replace `test_mixed_execution_fingerprint_never_reuses_old_checkpoints_or_calls_provider` with `test_a_retry_after_a_code_change_runs_every_stage_again`: status `completed`, fingerprint `new`, and every stage called once by the new pipeline.

- [x] **Step 3: Run them.** Expected: fail.
- [x] **Step 4: `saveIfFinished`.** Lock the session with `findLockedByRoomId`. Save nothing if it is gone or its `jobId()` differs. Replace a saved report only when the new one has at least as many ready parts.
- [x] **Step 5: `reconcile`.** Catch `RuntimeException` for each session and go on. Stop the round after 3 failures in a row, so a dead service is not asked for every debate.
- [x] **Step 6: `project`.** `EXPIRED` gives `can_retry: true`. `retry()` already sends a new job on 404 or 410.
- [x] **Step 7: `pipeline.run`.** When the fingerprint differs, reset `stages` to a fresh set and continue with the new fingerprint, instead of saving `execution_conflict`. Completed jobs still return early.
- [x] **Step 8: Redis.** Add `command: ["redis-server", "--appendonly", "yes", "--appendfsync", "everysec"]` to `redis` in `docker-compose.yml`. On a computer that already has data, run `redis-cli config set appendonly yes` in the running container **first**, wait until `redis-cli info persistence` shows `aof_rewrite_in_progress:0`, then recreate it. Try this on a copy of the volume.
- [x] **Step 9: Run both suites.** Expected: pass.
- [ ] **Step 10: Clean old data once,** after a backup and with the user's agreement. Look at the rows with `SELECT` before deleting: `DELETE FROM feedback_reports f WHERE NOT EXISTS (SELECT 1 FROM debate_rooms r WHERE r.id = f.room_id);`
- [x] **Step 11: Commit** `fix(report): never replace a good report with a worse one`

---

### Task 7: Keep trying, and always show the way to the report (REP-2, WEB-6, CAP-9)

**Files:**
- Modify: `entity/DebateSessionEntity.java`, `repository/DebateSessionRepository.java`, `service/AnalysisDispatch.java`, `web/src/pages/rooms/WrapUp.tsx`, `web/src/pages/DebateHistory.tsx`, `web/src/rooms/useRoom.ts`, `web/src/rooms/transcriptFile.ts`
- Test: `PostDebateTests.java`, `web/tests/room-wrap.spec.ts`, `web/tests/profile-history.spec.ts`, `web/tests/transcript.spec.ts`

**Interfaces:**
- Produces: column `debate_sessions.next_attempt_at` (nullable); `void DebateSessionEntity.scheduleNextAttempt(Instant now)`. The wait is `min(5 × 2^(attempts − 1), 300)` seconds. After 12 attempts, about 35 minutes, the state is `FAILED`.

- [x] **Step 1: Write the failing tests.**

```java
@Test void anAnalysisOutageOfAMinuteDoesNotLoseTheReport()   // 5 refused sends: still PENDING; then 202: ACCEPTED
@Test void aWaitingDebateDoesNotBlockNewerOnes()             // 10 waiting, 1 new: the new one is sent
```

```ts
test('a finished debate without a report still links to the report page')  // UNAVAILABLE + has_transcript: link "Check the report"
test('the wrap-up page shows the report when it becomes ready')            // PROCESSING, then READY on the next poll
test('a voice transcript says some words may be missing')
```

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: API.** The pending query takes only sessions whose `next_attempt_at` is null or past. `updateDispatch` also saves `next_attempt_at`. `invalidate` clears it.
- [x] **Step 4: Web.** In both pages, show "Check the report" when the status is `UNAVAILABLE` and `has_transcript` is true. In `useRoom`, poll an `ENDED` room every 10 seconds while `report_status` is `PROCESSING`. The `PARTIAL` text becomes "Some words may be missing."
- [x] **Step 5: Run the four test files.** Expected: pass.
- [x] **Step 6: Commit** `fix(report): retry for longer and keep the report reachable`

---

### Task 8: Stop old copies from undoing a suspension or reset (ACC-2, ACC-4, ACC-7, WEB-2)

**Files:**
- Modify: `repository/UserRepository.java`, `service/AuthService.java`, `service/JwtService.java`, `entity/UserEntity.java`, `docs/api/fg01-auth-contract.md`
- Test: `AccountLimitTests.java`, `AuthServicePasswordTests.java`, `AccessControlTests.java`

**Interfaces:**
- Produces: `Optional<UserEntity> findLockedById(UUID id)` and `findLockedByEmailAndDeletedAtIsNull(String email)`, both `PESSIMISTIC_WRITE`; column `users.password_reset_at` (nullable); `Instant JwtService.extractIssuedAt(String token)`.

- [x] **Step 1: Write the failing tests.** Pass a copy loaded before the change, so no threads are needed:

```java
@Test void anOldProfileCopyCannotUndoASuspension() {
    UserEntity old = users.findById(id).orElseThrow();
    auth.suspendUser(admin, id, new SuspendRequest("test"));
    assertThatThrownBy(() -> auth.updateProfile(old, rename("New name")));
    assertThat(users.findById(id).orElseThrow().isSuspended()).isTrue();
}
@Test void anOldProfileCopyCannotUndoAPasswordReset()     // reset, then updateProfile(old): NEW signs in, OLD does not
@Test void aTokenFromBeforeAResetIsRefused()              // GET /users/me with the old token: 401
@Test void aSecondRegistrationOfTheSameEmailIs409()       // existsByEmail misses it, the unique key catches it
```

  In `AccessControlTests.refreshTokenReuseCommitsSessionRevocation`, change 11 seconds to 31, and add a test that a reuse after 20 seconds still works.

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: Load the row again, locked,** at the start of `login`, `verifyEmail`, `resetPassword`, `updateProfile`, `deleteAccount`, `suspendUser` and `reactivateUser`, and change that copy only. `updateProfile` answers 401 if the row is suspended or deleted. Update the mocks in `AuthServicePasswordTests`.
- [x] **Step 4: Old tokens.** `resetPassword` sets `password_reset_at`. `requireCurrentUser` refuses tokens issued before it, compared in whole seconds.
- [x] **Step 5: Registration.** Use `saveAndFlush`, turn `DataIntegrityViolationException` into 409 "Email already registered", and send the code only after that.
- [x] **Step 6: Refresh.** Raise the reuse window from 10 to 30 seconds. The browser waits 15 seconds and tries again after 5. A stolen token can also be reused for 20 seconds longer; write that trade-off in the contract.
- [x] **Step 7: Run the whole backend suite.** Expected: pass.
- [x] **Step 8: Commit** `fix(auth): lock the user row for account changes`

---

### Task 9: No built-in signing key (ACC-3)

**Files:**
- Modify: `service/JwtService.java`, `docs/api/fg01-accounts-guide.md`, `web/DEV_GUIDE.md`
- Test: create `api/authify/src/test/java/org/debatespeak/authify/JwtServiceTests.java`

- [x] **Step 1: Write the failing test.**

```java
@Test void aMissingSecretStopsTheStart() {
    assertThatThrownBy(() -> new JwtService("", 900))
        .isInstanceOf(IllegalStateException.class).hasMessageContaining("JWT_SECRET");
}
```

- [x] **Step 2: Run it.** Expected: a different error, about key length.
- [x] **Step 3: Implement.** Read `${JWT_SECRET:${APP_JWT_SECRET:}}` with no default, and refuse a value under 32 bytes with a clear message.
- [x] **Step 4: Run the whole backend suite.** A test class that relied on the default sets its own secret.
- [x] **Step 5: Commit** `fix(auth): refuse to start without a signing key`

---

### Task 10: Two judges are enough for a score (AI-1, part of AI-7)

**Files:**
- Modify: `specs/012-fg09-consensus/spec.md` (score rule), `workers/analysis/models.py`, `judging.py` `consensus`, `projection.py`, `web/src/pages/FeedbackPage.tsx`
- Test: `tests/unit/test_analysis_projection.py`, `web/tests/feedback.spec.ts`

**Interfaces:**
- Produces: `DimensionConsensus.assessed_by: int = 0`. The default keeps old saved records valid.

- [x] **Step 1: Update spec 012:** a score is the median of the judges who gave one, and needs at least 2 of 3. The Summary text shows whenever it exists.
- [x] **Step 2: Write the failing tests.** Replace `test_dimension_consensus_requires_whole_panel_and_uses_own_dimension_medians`:

```python
def test_a_score_needs_two_of_three_judges():
    assert score_of([70, None, 80]) == 75 and assessed_by([70, None, 80]) == 2
    assert score_of([70, None, None]) is None

async def test_the_summary_survives_a_missing_argument_score():
    assert feedback["summary"]["status"] == "READY"
    assert "COUNTERARGUMENTS" not in [s["name"] for s in feedback["summary"]["scores"]]
```

```ts
test('the summary says when some scores are missing')  // 5 of 6 scores: "Some scores are missing because there was too little evidence."
```

- [x] **Step 3: Run them.** Expected: fail.
- [x] **Step 4: Implement.** `reason` is the text of the one judge whose score is closest to the median (the first one if two are equal), followed by "Scored by 2 of 3 judges." when one is missing. This also ends the joined, conflicting reasons in AI-7.
- [x] **Step 5: Run both files.** Expected: pass.
- [x] **Step 6: Commit** `fix(judge): keep a score when two judges agree to give one`

---

### Task 11: One small AI mistake must not remove a section (AI-2)

**Files:**
- Modify: `workers/analysis/models.py`, `judging.py`, `learning.py`, `pipeline.py`, `projection.py`
- Test: `test_analysis_projection.py`, `test_analysis_pipeline.py`

**Interfaces:**
- Produces: `speakers_without_items(payload: dict) -> set[str] | None`, replacing `lost_all_items`. `None` means it is not known whose items were rejected.

- [x] **Step 1: Write the failing tests.**

```python
async def test_an_extra_field_in_a_judge_answer_is_ignored()        # stage succeeded
async def test_a_wrong_citation_removes_only_that_dimension()       # that score None for this judge, others kept
async def test_a_judge_gets_one_chance_to_repair_an_invalid_answer()  # 4 calls in total, stage succeeded
async def test_a_bad_recommendation_is_dropped_not_the_report()     # 2 of 3 left, stage succeeded
async def test_only_the_speaker_who_lost_every_note_loses_the_section()
    # A: language UNAVAILABLE and can_retry True; B: language READY; both: summary READY
```

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: Ignore extra fields** (`extra="ignore"`) on what the AI returns: `Evidence`, `CoachItem`, `ArgumentPoint`, `CoachDraft`, `ClaimCandidate`, `ClaimDraft`, `JudgeScore`, `DimensionAssessment`, `JudgeDraft`, `GroundedText`, `SpeakerLearningReport`, `LearningReport`. `AnalysisRequest` stays strict.
- [x] **Step 4: Judges.** An invalid citation sets that dimension to `None`. For the overall score, drop invalid citations and fail only if none is left. Repair once after `InvalidOutputError`, `ValidationError` or `GroundingError`, as `coaches.py` does.
- [x] **Step 5: Learning report.** Drop recommendations that are blank, repeated, badly quoted or linked to someone else's note.
- [x] **Step 6: Pipeline.** A coach stage with one speaker lost stays `partial`, so Retry remains, but `dependency_ready` accepts it. With both lost, or `None`, it blocks as today. `projection` hides the section only for the speaker who lost it.
- [x] **Step 7: Run every analysis test.** `python -m pytest tests/unit -q -k "analysis or fact_check"`. Expected: pass. Change older tests only where they expect the old strict rule.
- [x] **Step 8: Commit** `fix(analysis): drop the bad item, not the whole section`

---

### Task 12: Give the AI whole turns, short ids and sides (AI-5, part of AI-7)

**Files:**
- Create: `workers/analysis/turns.py`
- Modify: `workers/analysis/models.py`, `judging.py`, `claims.py`, `learning.py`, `coaches.py` (argument coach only), `service/AnalysisDispatch.java`, `docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md`
- Test: create `tests/unit/test_analysis_turns.py`; `PostDebateTests.java`

**Interfaces:**
- Produces: `prompt_turns(request) -> tuple[list[dict], dict[str, str]]`: turns like `{"speaker": "A", "side": "FOR", "lines": [{"id": "s1", "text": "…"}]}` and a map from short ids to real ids; `restore_ids(draft: BaseModel, ids: dict[str, str]) -> BaseModel`; `AnalysisRequest.sides: dict[str, Literal["FOR", "AGAINST"]] = {}`.

- [x] **Step 1: Write the failing tests.**

```python
def test_neighbouring_lines_of_one_speaker_form_one_turn():
    # lines: A "eight hour", A "sleep.", B "No."
    assert [len(t["lines"]) for t in turns] == [2, 1]

def test_citations_come_back_with_real_line_ids():
    assert restored.segment_id == request.segments[1].segment_id

def test_a_quote_with_the_wrong_line_id_moves_to_its_only_match():
    # quote is in exactly one line of that speaker
    assert restored.segment_id == right_line

async def test_judges_get_sides_and_no_long_ids():
    assert '"side": "AGAINST"' in prompt and request.participants[0] not in prompt

async def test_the_second_judge_reads_the_speakers_in_the_other_order():
    assert participants_sent_to(judge=2) == list(reversed(participants_sent_to(judge=1)))
```

  In Java, the job body has `sides` with `FOR` and `AGAINST` for the two user ids.

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: Implement `turns.py`.** Group lines in the prompt only. Citations stay on one stored line, because `checkQuote` in `web/src/rooms/feedback.ts` hides any quote that is not inside its line. Do not merge lines in the API.
- [x] **Step 4: Use it** in the judge, claim and learning prompts, with `unclear_segment_ids` as short ids. The argument coach only gets `sides`. For the second judge, reverse the order of `participants`, not of the turns.
- [x] **Step 5: Add to `RUBRIC` and the argument coach task,** exactly: "Skip talk that is not part of the debate, such as greetings, sound checks and agreeing the rules. Do not score it."
- [x] **Step 6: Run every analysis test and `PostDebateTests`.** Expected: pass.
- [x] **Step 7: Release note in the pull request:** the analysis service refuses unknown fields, so start it before, or together with, the new API.
- [ ] **Step 8: One paid check, with the user's agreement:** run one real debate before and after. Compare failed judge answers, and note the token counts.
- [x] **Step 9: Commit** `feat(analysis): send turns, sides and short ids to the judges`

---

### Task 13: Fact-check only what was clearly said (AI-3, AI-6)

**Files:**
- Modify: `workers/analysis/claims.py`, `fact_check/stage.py` `_ground`, `projection.py`, `web/src/rooms/feedback.ts`, `web/src/pages/FeedbackPage.tsx`, `web/API_CONTRACT.md`
- Test: `test_analysis_refinements.py`, `test_fact_check.py`, `test_analysis_projection.py`, `web/tests/feedback.spec.ts`

**Interfaces:**
- Consumes: `prompt_turns` from Task 12.
- Produces: `claim_was_said(request, item) -> bool` in `claims.py`; claim field `why: "OPINION" | "NO_RESULTS" | null` in the report.

- [x] **Step 1: Write the failing tests.**

```python
def test_a_claim_on_unclear_words_is_rejected()         # "fifteen percent", "fifteen" unclear: False
def test_a_number_the_speaker_did_not_say_is_rejected() # said "eight hours", claim "15 hours": False
def test_number_words_and_digits_are_equal()            # said "fifteen", claim "15": True
def test_a_claim_mostly_not_in_the_turn_is_rejected()   # said "sleep.", claim about teenagers getting ill: False
async def test_a_trailing_slash_does_not_cancel_a_verdict()
async def test_an_opinion_says_no_search_was_made()     # why == "OPINION"
```

```ts
test('an opinion card says it was not searched')  // "This is an opinion, so it was not checked."
```

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: Implement `claim_was_said`.** All three must hold:
  1. `language_evidence_allowed` accepts the quote.
  2. Every number in the claim is in the speaker's turn. Treat the words zero to twenty, the tens, hundred, thousand and million as numbers.
  3. At least half of the claim's words of 5 letters or more are in the turn or the motion, comparing the first 5 letters in lower case.
- [x] **Step 4: Evidence cards.** Compare addresses without a final `/`. When a verdict is withdrawn, replace its text with "The checker named no source we could confirm." Send `why`, and show the opinion text above.
- [x] **Step 5: Run the four files.** Expected: pass.
- [x] **Step 6: Commit** `fix(fact-check): check only what was clearly said`

---

### Task 14: Close rooms on time, without freezing the API (ROOM-1, ROOM-2, ROOM-3, ACC-5)

**Files:**
- Modify: `service/RoomService.java`, `service/DebatePrivacy.java`, `service/AuthService.java`, `service/ModerationController.java`, `repository/RoomRepository.java`, `src/main/resources/application.properties`
- Test: `PostDebateTests.java`

**Interfaces:**
- Produces: `void RoomService.closeOverdueRooms()` (every 15 seconds); `void DebatePrivacy.endLiveDebates(UUID user)`; `spring.task.scheduling.pool.size=4`.

- [x] **Step 1: Write the failing tests.** Use a slow local server in place of LiveKit.

```java
@Test void anAbandonedDebateEndsAndIsSentForAnalysis()    // started 11 min ago, nobody reads: ENDED, TIMER, PENDING
@Test void anOldInviteClosesByItself()                    // LOBBY past expires_at: CANCELLED, EXPIRED
@Test void endingADebateDoesNotWaitForLiveKit()           // 3 listeners, 2 s per call: end() returns in under 1 s
@Test void moderatingAFinishedDebateKeepsItsReport()      // time is up, END_DEBATE: 409, reason TIMER
@Test void suspendingSomeoneEndsTheirLiveDebate()         // MODERATED and a "media" purge is queued
```

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: No LiveKit call inside a transaction.** `deactivateListeners` only sets `media_removal_pending`. After the commit, run `reconcileAudienceRemovals` once through the task scheduler, so removal stays quick. That method reads the pending rows, calls LiveKit outside any transaction, then saves each result.
- [x] **Step 4: `closeOverdueRooms`:** one transaction per room, and call `applyTime` under the room lock.
- [x] **Step 5: Moderation:** call `applyTime` before the decision. After a "media" purge is saved, start `cleanup` right after the commit.
- [x] **Step 6: Suspension:** `suspendUser` calls `privacy.endLiveDebates`, which ends every live room of that user as `MODERATED` and queues the media purge.
- [x] **Step 7: Run the whole backend suite.** With 4 scheduler threads, look again at jobs that used to run one after another.
- [x] **Step 8: Commit** `fix(rooms): close overdue rooms and keep LiveKit calls out of transactions`

---

### Task 15: A way back into a live debate (ROOM-5)

**Files:**
- Modify: `service/RoomService.java` `lookup`
- Test: `PostDebateTests.java`, `web/tests/room-invite.spec.ts`

- [x] **Step 1: Write the failing tests.**

```java
@Test void aDebaterFindsTheirLiveRoomWithTheInviteCode()  // LIVE, seated: 200 with room_id
@Test void aStrangerStillCannotFindALiveRoom()            // LIVE, not seated: 404
```

```ts
test('the invite link takes a debater back to their live debate')  // ends on #/rooms/<id>
```

- [x] **Step 2: Run them.** Expected: the first Java test fails with 404.
- [x] **Step 3: Implement.** Check the caller's seat before the state, and allow `LIVE` for a seated caller. `API_CONTRACT.md` line 84 already promises this.
- [x] **Step 4: Run both files.** Expected: pass.
- [x] **Step 5: Commit** `fix(rooms): let a debater return with the invite link`

---

### Task 16: Show correctly whether the partner is there (WEB-3, WEB-4)

**Files:**
- Modify: `web/src/rooms/debateAudio.ts`
- Test: `web/tests/room-audio.spec.ts`, `web/tests/helpers/fakeLiveKit.ts`

- [x] **Step 1: Write the failing tests** with Playwright's clock:

```ts
test('a partner who never connects gets the 60-second limit')      // absent 10 s after connecting: "lost connection"
test('after Try again, a partner who left is shown as gone')
test('my own reconnect does not blame the partner')                // Reconnecting, ParticipantDisconnected: no notice
test('after my reconnect, a partner who really left is shown as gone')
```

- [x] **Step 2: Run them.** Expected: fail.
- [x] **Step 3: Implement.** While our own link is not connected, ignore `ParticipantDisconnected`. After `connect` and after `Reconnected`, report the partner at once if present. If not, look again after 10 seconds and report `present: false` if still absent. Clear that timer in `disconnect`.
- [x] **Step 4: Run every `room-*` spec.** Expected: pass.
- [x] **Step 5: Commit** `fix(room): check who is really in the call`

---

## After the last task

- [ ] Run the full demo script once with two real people and one listener, through the public link.
- [ ] Lộc enters each fixed fault in `BUG_REPORT.md` with its pull request, and marks it Verified only after the case is run again.
- [ ] Remove the six demo rules in the scan report that no longer apply.
