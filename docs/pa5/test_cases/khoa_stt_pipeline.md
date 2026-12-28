# Test Cases — FG-05 Speech-to-Text Pipeline and FG-06 Speaking Metrics

*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: pending (assigned to Nguyễn Đình Thiên Lộc, 24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Jira: SCRUM-83. Format and IDs: [TEST_PLAN.md §4](../TEST_PLAN.md#4-test-case-format-and-ids).

**What "Auto" proves here.** Cases marked `Auto` run under `pytest` against the Python worker and speech-metrics modules (`tests/unit/test_audio_pipeline.py`, plus `tests/unit/test_transcription_worker.py` and `tests/unit/test_speech_metrics.py` from `SCRUM-72`). Networked HTTP calls to Deepgram, Groq Whisper, and Spring Boot use `httpx.MockTransport`, and LiveKit room events use in-memory PCM16 streams, so `Auto` tests prove deterministic speaker attribution, VAD segmentation, caption/persistence contracts, no-fabrication failure handling, and metric math. Real WebRTC media delivery and database persistence with Spring Boot require manual verification in `TC-05-01-11` and `TC-05-01-12`.

Install the API development dependencies and the LiveKit and WebSocket packages listed in [worker setup](../../../workers/transcription/README.md). Verify zero skips. Run from the repository root with `pytest tests/unit/test_audio_pipeline.py tests/unit/test_transcription_worker.py tests/unit/test_transcription_runtime.py tests/unit/test_speech_metrics.py -v`.

## 1. UC-05-01 — View speaker-attributed live transcript
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: pending (assigned to Nguyễn Đình Thiên Lộc, 24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Source: [UC-05-01](../../requirements/USE_CASE_SPECIFICATIONS.md#uc-05-01--view-speaker-attributed-live-transcript), [specs/008-fg05-transcription/spec.md](../../../specs/008-fg05-transcription/spec.md) (`SCRUM-70`), and `workers/transcription/README.md` (`SCRUM-72`).

| ID | Title | Preconditions | Steps | Test data | Expected result | Type | Origin |
|---|---|---|---|---|---|---|---|
| TC-05-01-01 | Worker LiveKit token is hidden and subscribe-only | `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` configured | Mint worker JWT with `build_livekit_worker_token` and decode claims | `room_id`: `11111111-1111-1111-1111-111111111111` | `video.room` equals `room_id`; `hidden: true`, `canSubscribe: true`, `canPublish: false`, `canPublishData: true` | Auto: `test_transcription_worker.py::test_hidden_livekit_worker_token_claims` | Refined |
| TC-05-01-02 | Single speaker track binds deterministically to speaker identity | `SpeakerAudioTrack` initialized for `user-alex-123` and `track-mic-alex` | Stream 16 kHz mono PCM16 chunks from `tests/fixtures/sample_debate.wav` and close track | `mock_transcript`: `"Universities should offer four-day weeks"` | Emits >= 1 final `SpeakerTranscriptSegment` with `speaker_id == "user-alex-123"`, `track_sid == "track-mic-alex"`, and non-empty `words` timings | Auto: `test_audio_pipeline.py::test_single_speaker_track_attribution` | Refined |
| TC-05-01-03 | Overlapping speech on two tracks keeps 100% speaker isolation | Two `SpeakerAudioTrack` instances for Affirmative and Negative debaters | Interleave PCM16 chunks onto Track A and Track B concurrently, then consume events | Track A (`debater-affirmative-alex`) vs Track B (`debater-negative-jordan`) | Every segment from Track A carries only Affirmative's ID and text; Track B carries only Negative's ID and text; zero cross-talk | Auto: `test_audio_pipeline.py::test_deterministic_speaker_isolation_two_speakers` | Refined (UC A1) |
| TC-05-01-04 | VAD segments speech and records pauses >= 800 ms | `SileroVADSegmenter` with `min_pause_ms=800` | Push 4 tone frames, then 30 silent frames (960 ms), then 2 tone frames | 16 kHz PCM16 tone (amp 3000) and silence frames (512 samples/frame) | Returns 6 active speech frames total, skips silent frames, and records 1 `SilenceInterval` with `duration_ms >= 800` | Auto: `test_transcription_worker.py::test_vad_segments_speech_and_records_pause_intervals` | New |
| TC-05-01-05 | Partial captions stream live and only final segments persist | `TranscriptionRoomSession` with `InMemoryCaptionTransport` and `InMemoryTranscriptSink` | Process stream emitting `is_final=false` (`"Um I think"`) then `is_final=true` (`"Um I think cars cause pollution."`) | `speaker_id`: `user-linh`, `seq`: 1 | Topic `caption` receives 2 messages (`final: false`, then `final: true`) with `segment: 1`; sink stores only 1 `SPOKEN` row (`is_final=true`) | Auto: `test_transcription_worker.py::test_segment_publisher_streams_captions_and_persists_final_only` | Refined |
| TC-05-01-06 | Disfluencies ("um", "like") are preserved verbatim by STT adapters | `DeepgramSTTAdapter` and `WhisperAPISTTAdapter` with mocked HTTP responses | Open stream, push PCM16 tone, close, and read `STTEvent` | Responses `"Um yes we agree."` and `"Like, buses matter."` | Final `STTEvent.text` retains `"Um"` and `"Like,"` verbatim without stripping learning signals; Whisper leaves `confidence=None` | Auto: `test_transcription_worker.py::test_deepgram_and_whisper_adapters_with_mock_transport` | New (UC Special Req) |
| TC-05-01-07 | Low-confidence words produce accurate `unclear` character spans | Threshold `0.65` | Run `compute_unclear_spans` on text with word confidences `[0.95, 0.45, 0.52]` | `"Um, the city can pay for night buses."` | Returns `[[25, 30], [31, 37]]` slicing exact substrings `"night"` and `"buses."` | Auto: `test_transcription_worker.py::test_compute_unclear_spans_marks_low_confidence_words` | New |
| TC-05-01-08 | Live STT failure never fabricates mock text | `SpeakerAudioTrack` / `TranscriptionRoomSession` with failing primary STT and `fallback_adapter=None` | Push speech frames when `open_stream()` raises `ConnectionError` | Failing primary STT adapter | `SpeakerAudioTrack` raises `STTUnavailableError`; session marks `status == "UNAVAILABLE"`, emits 0 captions, and persists 0 lines | Auto: `test_transcription_worker.py::test_live_track_does_not_fabricate_text_when_stt_fails`, `test_session_handles_stt_failure_honestly` | Refined (UC E1) |
| TC-05-01-09 | Final spoken segment posts idempotent payload with shared secret | `HttpTranscriptSink` pointed at mock Spring Boot ingestion endpoint | Post `FinalTranscriptPayload` (`source="SPOKEN"`, `seq=1`, `> 500` chars supported) | `X-Internal-Secret`: `worker-secret-xyz` | Sends `POST /api/v1/internal/rooms/{room_id}/transcript/segments` with `X-Internal-Secret` header and `(session_id, speaker_id, seq)` body | Auto: `test_transcription_worker.py::test_http_transcript_sink_posts_expected_contract` | Refined |
| TC-05-01-10 | Factory never falls back to `LocalMockSTTAdapter` in live config | `TranscriptionConfig` with `stt_provider="deepgram"` | Call `build_stt_adapters(config)` | `stt_fallback_provider=""` | Primary is `DeepgramSTTAdapter`; `fallback` is `None`; `LocalMockSTTAdapter` is never returned | Auto: `test_transcription_worker.py::test_build_stt_adapters_never_returns_mock_for_live_mode` | New |
| TC-05-01-11 | Two-browser live voice debate streams captions and saves transcript | `SCRUM-72` worker, `SCRUM-73` backend, LiveKit Cloud, and real `STT_API_KEY` running | Two testers join room in two browsers with dual voice consent, speak alternating and overlapping turns, then end debate | Spoken English debate turns with `"um"` / `"uh"` | Worker stays hidden from roster; both browsers show speaker-attributed captions; `GET /rooms/{id}/transcript` lists `SPOKEN` lines in `at_ms` order; `GET /rooms/{id}/turns` shows `TYPED` only | Manual (2 testers, real mics) | Refined |
| TC-05-01-12 | Disconnect and reconnect within 60s avoids duplicate lines | Live voice room as in `TC-05-01-11` | Tester A drops network / refreshes tab during `LIVE`, reconnects within 60s, and continues speaking | Room in `LIVE` state | New track attaches to `user_id` A; `seq` continues monotonically; finished transcript has zero duplicate segments | Manual (2 testers) | New (UC A2) |

## 2. UC-06-02 — Review deterministic speaking metrics (FG-06)
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: pending (assigned to Nguyễn Đình Thiên Lộc, 24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

Source: [UC-06-02](../../requirements/USE_CASE_SPECIFICATIONS.md#uc-06-02--review-speaking-metrics) and [specs/009-fg06-language/spec.md](../../../specs/009-fg06-language/spec.md).

| ID | Title | Preconditions | Steps | Test data | Expected result | Type | Origin |
|---|---|---|---|---|---|---|---|
| TC-06-02-01 | WPM excludes > 2s silences and counts >= 800ms pauses | Valid `WordTiming` list with 1000 ms and 5000 ms gaps | Run `compute_speech_metrics` with `partner_speaking_ms=3000` | 4 words across 3000 ms active speech + 5000 ms long gap | `words=4`, `words_per_minute=80.0`, `pauses=2`, `longest_pause_ms=5000`, `talk_share=0.5`, `lexical_diversity=None` (`< 50` words) | Auto: `test_speech_metrics.py::test_wpm_excludes_long_silences_and_counts_pauses` | New |
| TC-06-02-02 | Filler context rules skip lexical "like" and "so" | Transcript with `"looks like"`, `"so that"`, `"Um,"`, `", like,"`, `"So,"` | Run `compute_speech_metrics` | 14-word spoken segment | Counts exactly 3 fillers (`21.43` per 100 words), ignoring `"looks like"` and `"so that"` | Auto: `test_speech_metrics.py::test_filler_context_rules_do_not_penalize_lexical_like_or_so` | New (UC Special Req) |
| TC-06-02-03 | Empty speech, typed-only, or flagged segments yield `null` or exclude flagged lines | Typed-only segments, or spoken segment marked `flagged=True` | Run `compute_speech_metrics` | Typed-only fixture; mixed valid + flagged fixture | Typed-only returns `None` (`null`) for all 8 fields, never `0`; flagged segment is excluded from word and filler counts | Auto: `test_speech_metrics.py::test_empty_or_typed_only_returns_all_null`, `test_flagged_segments_are_excluded` | New (UC A1) |
| TC-06-02-04 | Absent word timings return `null` timing metrics and MATTR computes at >= 50 words | Segment without `words` vs 60 unique words with timings | Run `compute_speech_metrics` on each fixture | Empty `words=[]` vs 60 unique words | Missing timings yield `words=4`, `words_per_minute=None`, `pauses=None`, `talk_share=None`; 60 unique words yield `lexical_diversity=1.0` | Auto: `test_speech_metrics.py::test_missing_word_timings_yields_null_timing_metrics`, `test_mattr_computed_when_at_least_50_words` | New (UC E1) |

## 3. Refinement log
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: pending (assigned to Nguyễn Đình Thiên Lộc, 24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

| Case | Generated source | What was wrong or missing | Change |
|---|---|---|---|
| TC-05-01-01 | `specs/008-fg05-transcription/spec.md` BL-05-01 & `UC-05-01` step 1 ("subscribes the worker") | Did not specify the exact LiveKit JWT contract (`room` = room UUID matching `RoomService.liveKitToken`, `hidden: true`, `canPublish: false`) | Added exact JWT claim checks; if `hidden` is omitted, the frontend treats the worker as a third participant/partner (`web/AI_HANDOFF.md`) |
| TC-05-01-08, 10 | `specs/007-fg04-audio/tasks.md` T3.2 ("using `LocalMockSTTAdapter` as offline fallback") | Silent fallback to `LocalMockSTTAdapter` in a live room fabricates fake learner speech and hardcoded `0.95` confidence (`web/API_CONTRACT.md` Q6) | Changed expectation to `STTUnavailableError` with zero persisted lines and `status == "UNAVAILABLE"`, restricting `LocalMockSTTAdapter` to explicit unit-test injection |
| TC-05-01-09 | `specs/008-fg05-transcription/spec.md` BL-05-06, 07 & `TranscriptSegmentEntity.java` | Existing entity in `api/authify` has `length=500` and unique `(room_id, seq)`, which would reject long spoken turns and collide across speakers | Refined case to test `POST /api/v1/internal/rooms/{room_id}/transcript/segments` with `(session_id, speaker_id, seq)` idempotency and turns `> 500` characters |
| TC-05-01-06, 07 | `UC-05-01` Special Requirements & step 4 | Stated "preserve fillers" and "inspect low-confidence words" without a concrete machine-verifiable assertion | Added exact filler preservation checks (`"Um"`, `"Like,"`) and character-offset checks for `unclear: [[start, end]]` |
| TC-06-02-01..04 | `specs/009-fg06-language/spec.md` BL-06-01, 02 & `UC-06-02` | Did not test disambiguation of `"like"` / `"so"` vs discourse fillers or missing-timestamp partial degradation | Split into concrete unit assertions verifying `null` (never `0`) on missing data and non-penalization of lexical `"looks like"` / `"so that"` |

## 4. Execution record
*Performed by: Nguyễn Anh Khoa (24125058) | Reviewed by: pending (assigned to Nguyễn Đình Thiên Lộc, 24125093) | Edited by: Nguyễn Anh Khoa (24125058)*

| ID | Date | Tester | Status | Actual result | Bug |
|---|---|---|---|---|---|
| TC-05-01-01 | 2026-12-22 | Automated (pytest) | Pass | `test_hidden_livekit_worker_token_claims` | — |
| TC-05-01-02 | 2026-12-22 | Automated (pytest) | Pass | `test_single_speaker_track_attribution` | — |
| TC-05-01-03 | 2026-12-22 | Automated (pytest) | Pass | `test_deterministic_speaker_isolation_two_speakers` | — |
| TC-05-01-04 | 2026-12-22 | Automated (pytest) | Pass | `test_vad_segments_speech_and_records_pause_intervals` | — |
| TC-05-01-05 | 2026-12-22 | Automated (pytest) | Pass | `test_segment_publisher_streams_captions_and_persists_final_only`, `test_live_interim_before_track_end_and_final_persistence` | — |
| TC-05-01-06 | 2026-12-22 | Automated (pytest) | Pass | `test_deepgram_and_whisper_adapters_with_mock_transport` | — |
| TC-05-01-07 | 2026-12-22 | Automated (pytest) | Pass | `test_compute_unclear_spans_marks_low_confidence_words` | — |
| TC-05-01-08 | 2026-12-22 | Automated (pytest) | Pass | `test_live_track_does_not_fabricate_text_when_stt_fails`, `test_session_handles_stt_failure_honestly` | — |
| TC-05-01-09 | 2026-12-22 | Automated (pytest) | Pass | `test_http_transcript_sink_posts_expected_contract` | — |
| TC-05-01-10 | 2026-12-22 | Automated (pytest) | Pass | `test_build_stt_adapters_never_returns_mock_for_live_mode` | — |
| TC-05-01-11 | — | — | Not run | Requires SCRUM-73 assignment, ingestion and transcript APIs, caption UI, two consenting testers and real microphones. | — |
| TC-05-01-12 | — | — | Not run | Requires SCRUM-73 assignment, ingestion and transcript APIs, caption UI, two consenting testers and real microphones. | — |
| TC-06-02-01 | 2026-12-22 | Automated (pytest) | Pass | `test_wpm_excludes_long_silences_and_counts_pauses` | — |
| TC-06-02-02 | 2026-12-22 | Automated (pytest) | Pass | `test_filler_context_rules_do_not_penalize_lexical_like_or_so` | — |
| TC-06-02-03 | 2026-12-22 | Automated (pytest) | Pass | `test_empty_or_typed_only_returns_all_null`, `test_flagged_segments_are_excluded` | — |
| TC-06-02-04 | 2026-12-22 | Automated (pytest) | Pass | `test_missing_word_timings_yields_null_timing_metrics`, `test_mattr_computed_when_at_least_50_words` | — |

### Run evidence for 2026-12-22

[Sanitized test results](../khoa/STT_RESULTS.json) cover worker revision `4c095b0` on test branch revision `ad654e8`. All 30 Python checks passed, covering 14 of 16 documented cases. The additional checks include assignment withdrawal, snapshot failure, authorized microphone selection, sequence cursor recovery and discarding buffered audio on cancellation. A loopback WebSocket test confirmed interim delivery before microphone closure and final-only storage with room-relative word timing. The RTC test used the SDK with a simulated room. Two manual cases remain open.

For TC-05-01-11 record both speakers’ consent, caption attribution during overlap and the ordered final segments after ending the session. For TC-05-01-12 compare the ordered speaker and sequence pairs before and after a reconnect within 60 seconds. Record duplicate counts, omit credentials and raw audio, and link failures to the QA owner. Do not infer these results from the automated suite.
