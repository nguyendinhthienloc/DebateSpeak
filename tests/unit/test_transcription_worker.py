"""Unit tests for FG-05 transcription worker modules (workers/transcription/)."""

import asyncio
import base64
import json
import struct
from collections.abc import AsyncIterator

import httpx
import pytest
from app.adapters.stt import (
    LocalMockSTTAdapter,
    STTAdapter,
    STTEvent,
    STTStream,
    WordTiming,
)

from workers.audio_pipeline import (
    SpeakerAudioTrack,
    STTUnavailableError,
    compute_unclear_spans,
)
from workers.transcription import agent
from workers.transcription.agent import TranscriptionRoomSession
from workers.transcription.config import TranscriptionConfig, build_livekit_worker_token
from workers.transcription.publisher import (
    FinalTranscriptPayload,
    HttpTranscriptSink,
    InMemoryCaptionTransport,
    InMemoryTranscriptSink,
)
from workers.transcription.stt_providers import (
    DeepgramSTTAdapter,
    WhisperAPISTTAdapter,
    build_stt_adapters,
)
from workers.transcription.vad import FRAME_SAMPLES, SileroVADSegmenter, VADConfig


def _decode_jwt_payload(token: str) -> dict:
    payload_b64 = token.split(".")[1]
    padded = payload_b64 + "=" * (-len(payload_b64) % 4)
    return json.loads(base64.urlsafe_b64decode(padded))


def _pcm_silence(samples: int) -> bytes:
    return b"\x00\x00" * samples


def _pcm_tone(samples: int, amplitude: int = 3000) -> bytes:
    return struct.pack(f"<{samples}h", *([amplitude] * samples))


class _BrokenSTTAdapter(STTAdapter):
    async def open_stream(
        self, *, language: str = "en", hints: list[str] | None = None
    ) -> STTStream:
        raise ConnectionError("STT upstream offline")


class _ScriptedStream(STTStream):
    def __init__(self, events: list[STTEvent]) -> None:
        self._events = events

    async def send_audio(self, pcm16: bytes) -> None:
        return None

    async def close(self) -> None:
        return None

    async def events(self) -> AsyncIterator[STTEvent]:
        for ev in self._events:
            yield ev


class _ScriptedSTTAdapter(STTAdapter):
    def __init__(self, events: list[STTEvent]) -> None:
        self._events = events

    async def open_stream(
        self, *, language: str = "en", hints: list[str] | None = None
    ) -> STTStream:
        return _ScriptedStream(self._events)


def test_hidden_livekit_worker_token_claims() -> None:
    token = build_livekit_worker_token(
        room_id="11111111-1111-1111-1111-111111111111",
        api_key="devkey",
        api_secret="secret",
        now_epoch=1700000000,
    )
    claims = _decode_jwt_payload(token)
    assert claims["iss"] == "devkey"
    assert claims["exp"] == 1700001800
    assert claims["video"] == {
        "roomJoin": True,
        "room": "11111111-1111-1111-1111-111111111111",
        "hidden": True,
        "canSubscribe": True,
        "canPublish": False,
        "canPublishData": True,
    }


def test_compute_unclear_spans_marks_low_confidence_words() -> None:
    text = "Um, the city can pay for night buses."
    words = [
        WordTiming(word="Um,", start_ms=0, end_ms=200, confidence=0.95),
        WordTiming(word="night", start_ms=1000, end_ms=1200, confidence=0.45),
        WordTiming(word="buses.", start_ms=1250, end_ms=1500, confidence=0.52),
    ]
    spans = compute_unclear_spans(text, words, confidence_threshold=0.65)
    assert spans == [[25, 30], [31, 37]]
    assert text[25:30] == "night"
    assert text[31:37] == "buses."


def test_vad_segments_speech_and_records_pause_intervals() -> None:
    # 512 samples = 32 ms. 30 silent frames = 960 ms (>= 800 ms pause).
    vad = SileroVADSegmenter(VADConfig(min_pause_ms=800, rms_fallback_threshold=350.0))
    speech_1 = vad.push_pcm16(_pcm_tone(FRAME_SAMPLES * 4))
    assert len(speech_1) == 4

    silent = vad.push_pcm16(_pcm_silence(FRAME_SAMPLES * 30))
    assert silent == []

    speech_2 = vad.push_pcm16(_pcm_tone(FRAME_SAMPLES * 2))
    assert len(speech_2) == 2

    assert len(vad.silences) == 1
    assert vad.silences[0].duration_ms >= 800


def test_build_stt_adapters_never_returns_mock_for_live_mode() -> None:
    cfg = TranscriptionConfig(
        livekit_url="wss://example.livekit.cloud",
        livekit_api_key="key",
        livekit_api_secret="sec",
        stt_provider="deepgram",
        stt_api_key="dg-key",
        stt_model="nova-2",
        stt_fallback_provider="",
        api_base_url="http://localhost:8000/api/v1",
        internal_worker_secret="shared",
        redis_url="redis://localhost:6379/0",
    )
    primary, fallback = build_stt_adapters(cfg)
    assert isinstance(primary, DeepgramSTTAdapter)
    assert fallback is None
    assert not isinstance(primary, LocalMockSTTAdapter)


@pytest.mark.asyncio
async def test_live_track_does_not_fabricate_text_when_stt_fails() -> None:
    """Specs 008 Edge Case: without an explicit real fallback, STT failure raises STTUnavailableError."""
    track = SpeakerAudioTrack(
        room_id="room-1",
        speaker_id="user-a",
        speaker_stance="AFFIRMATIVE",
        track_sid="track-a",
        adapter=_BrokenSTTAdapter(),
    )
    with pytest.raises(STTUnavailableError):
        await track.push_audio(_pcm_tone(FRAME_SAMPLES * 2))
    await track.close()


@pytest.mark.asyncio
async def test_segment_publisher_streams_captions_and_persists_final_only() -> None:
    captions = InMemoryCaptionTransport()
    sink = InMemoryTranscriptSink()
    adapter = _ScriptedSTTAdapter(
        [
            STTEvent(text="Um I think", is_final=False, words=[], confidence=None),
            STTEvent(
                text="Um I think cars cause pollution.",
                is_final=True,
                words=[
                    WordTiming(word="Um", start_ms=0, end_ms=200, confidence=0.92),
                    WordTiming(
                        word="pollution.", start_ms=800, end_ms=1100, confidence=0.50
                    ),
                ],
                confidence=0.84,
            ),
        ]
    )
    session = TranscriptionRoomSession(
        room_id="room-1",
        session_id="sess-1",
        primary_adapter=adapter,
        caption_transport=captions,
        transcript_sink=sink,
    )

    async def _chunks() -> AsyncIterator[bytes]:
        yield _pcm_tone(FRAME_SAMPLES * 4)

    await session.process_pcm_stream(
        speaker_id="user-linh",
        speaker_stance="AFFIRMATIVE",
        track_sid="track-linh",
        pcm_chunks=_chunks(),
    )

    assert session.status == "ACTIVE"
    assert len(captions.messages) == 2
    assert captions.messages[0].model_dump() == {
        "user_id": "user-linh",
        "segment": 1,
        "text": "Um I think",
        "final": False,
    }
    assert captions.messages[1].model_dump() == {
        "user_id": "user-linh",
        "segment": 1,
        "text": "Um I think cars cause pollution.",
        "final": True,
    }
    # Partial hypothesis was NOT persisted; only final segment was sent to sink.
    assert len(sink.segments) == 1
    saved = sink.segments[0]
    assert saved.seq == 1
    assert saved.source == "SPOKEN"
    assert saved.unclear == [[22, 32]]  # "pollution."


@pytest.mark.asyncio
async def test_session_handles_stt_failure_honestly() -> None:
    captions = InMemoryCaptionTransport()
    sink = InMemoryTranscriptSink()
    session = TranscriptionRoomSession(
        room_id="room-1",
        session_id="sess-1",
        primary_adapter=_BrokenSTTAdapter(),
        caption_transport=captions,
        transcript_sink=sink,
    )

    async def _chunks() -> AsyncIterator[bytes]:
        yield _pcm_tone(FRAME_SAMPLES * 4)

    await session.process_pcm_stream(
        speaker_id="user-a",
        speaker_stance="AFFIRMATIVE",
        track_sid="track-a",
        pcm_chunks=_chunks(),
    )

    assert session.status == "UNAVAILABLE"
    assert captions.messages == []
    assert sink.segments == []


@pytest.mark.asyncio
async def test_http_transcript_sink_posts_expected_contract() -> None:
    captured: list[httpx.Request] = []

    def _handler(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        return httpx.Response(201, json={"status": "saved"})

    sink = HttpTranscriptSink(
        api_base_url="http://localhost:8000/api/v1",
        internal_secret="worker-secret-xyz",
        transport=httpx.MockTransport(_handler),
    )
    payload = FinalTranscriptPayload(
        session_id="sess-1",
        room_id="room-1",
        speaker_id="user-a",
        seq=1,
        text="Um, public transport should be free.",
        at_ms=4000,
    )
    await sink.save_final_segment(payload)

    assert len(captured) == 1
    req = captured[0]
    assert req.url.path == "/api/v1/internal/rooms/room-1/transcript/segments"
    assert req.headers["X-Internal-Secret"] == "worker-secret-xyz"
    body = json.loads(req.content)
    assert body["source"] == "SPOKEN"
    assert body["seq"] == 1
    assert body["speaker_id"] == "user-a"


@pytest.mark.asyncio
async def test_deepgram_and_whisper_adapters_with_mock_transport() -> None:
    def _dg_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "results": {
                    "channels": [
                        {
                            "alternatives": [
                                {
                                    "transcript": "Um yes we agree.",
                                    "confidence": 0.91,
                                    "words": [
                                        {
                                            "word": "Um",
                                            "start": 0.0,
                                            "end": 0.2,
                                            "confidence": 0.9,
                                        },
                                        {
                                            "word": "yes",
                                            "start": 0.3,
                                            "end": 0.6,
                                            "confidence": 0.92,
                                        },
                                    ],
                                }
                            ]
                        }
                    ]
                }
            },
        )

    dg = DeepgramSTTAdapter("dg-key", transport=httpx.MockTransport(_dg_handler))
    dg_stream = await dg.open_stream(language="en", hints=["transport"])
    await dg_stream.send_audio(_pcm_tone(FRAME_SAMPLES * 2))
    await dg_stream.close()
    dg_events = [e async for e in dg_stream.events()]
    assert len(dg_events) == 1
    assert dg_events[0].is_final is True
    assert dg_events[0].text == "Um yes we agree."

    def _whisper_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "text": "Like, buses matter.",
                "words": [{"word": "Like,", "start": 0.0, "end": 0.3}],
            },
        )

    groq = WhisperAPISTTAdapter(
        "groq-key", provider="groq", transport=httpx.MockTransport(_whisper_handler)
    )
    w_stream = await groq.open_stream()
    await w_stream.send_audio(_pcm_tone(FRAME_SAMPLES * 2))
    await w_stream.close()
    w_events = [e async for e in w_stream.events()]
    assert len(w_events) == 1
    assert w_events[0].text == "Like, buses matter."
    assert w_events[0].confidence is None


@pytest.mark.asyncio
async def test_window_finalizes_before_disconnect_and_resumes_sequence():
    sink = InMemoryTranscriptSink()
    captions = InMemoryCaptionTransport()
    session = TranscriptionRoomSession(
        room_id="r",
        session_id="s",
        primary_adapter=_BrokenSTTAdapter(),
        fallback_adapter=_ScriptedSTTAdapter(
            [STTEvent(text="hello", is_final=True, words=[], confidence=None)]
        ),
        caption_transport=captions,
        transcript_sink=sink,
    )
    session.publisher.resume({"a": 6})

    async def chunks():
        yield _pcm_tone(64000)
        assert len(sink.segments) == 1
        yield _pcm_tone(1024)

    await session.process_windows("a", "NEGATIVE", "mic", chunks(), 200)
    assert [(seg.seq, seg.at_ms) for seg in sink.segments] == [(6, 200), (7, 4200)]
    assert [msg.segment for msg in captions.messages] == [6, 7]


@pytest.mark.asyncio
async def test_revocation_discards_unsubmitted_audio():
    import asyncio

    sink = InMemoryTranscriptSink()
    session = TranscriptionRoomSession(
        room_id="r",
        session_id="s",
        primary_adapter=_ScriptedSTTAdapter(
            [STTEvent(text="hello", is_final=True, words=[], confidence=None)]
        ),
        caption_transport=InMemoryCaptionTransport(),
        transcript_sink=sink,
    )

    async def chunks():
        yield _pcm_tone(1024)
        raise asyncio.CancelledError

    with pytest.raises(asyncio.CancelledError):
        await session.process_windows("a", "NEGATIVE", "mic", chunks(), 0)
    assert not sink.segments


@pytest.mark.asyncio
async def test_live_interim_before_track_end_and_final_persistence():
    import asyncio
    from uuid import uuid4

    from workers.transcription.stt_providers import DeepgramLiveAdapter

    server = pytest.importorskip("websockets.asyncio.server")
    credential = uuid4().hex
    connected = asyncio.Event()
    interim = asyncio.Event()

    class Captions(InMemoryCaptionTransport):
        async def publish_caption(self, payload, *, topic="caption"):
            await super().publish_caption(payload, topic=topic)
            interim.set()

    async def provider(socket):
        assert socket.request.headers["Authorization"] == f"Token {credential}"
        assert "interim_results=true" in socket.request.path
        connected.set()
        assert await socket.recv() == _pcm_tone(FRAME_SAMPLES)
        result = {
            "type": "Results",
            "is_final": False,
            "channel": {
                "alternatives": [
                    {
                        "transcript": "um",
                        "words": [
                            {
                                "word": "um",
                                "start": 0.01,
                                "end": 0.03,
                                "confidence": 0.88,
                            }
                        ],
                    }
                ]
            },
        }
        await socket.send(json.dumps(result))
        assert await socket.recv() == _pcm_silence(FRAME_SAMPLES)
        assert json.loads(await socket.recv()) == {"type": "CloseStream"}
        result["is_final"] = True
        await socket.send(json.dumps(result))

    captions = Captions()
    sink = InMemoryTranscriptSink()

    async def audio():
        yield b""  # The microphone runs while the connection opens.
        await asyncio.wait_for(connected.wait(), timeout=3)
        await asyncio.sleep(0.05)
        yield _pcm_tone(FRAME_SAMPLES)
        await asyncio.wait_for(interim.wait(), timeout=3)
        assert not sink.segments
        yield _pcm_silence(FRAME_SAMPLES)

    async with server.serve(provider, "127.0.0.1", 0) as listener:
        port = listener.sockets[0].getsockname()[1]
        session = TranscriptionRoomSession(
            room_id="r",
            session_id="s",
            primary_adapter=DeepgramLiveAdapter(
                credential, base_url=f"ws://127.0.0.1:{port}"
            ),
            caption_transport=captions,
            transcript_sink=sink,
        )
        await session.process_live("a", "NEGATIVE", "mic", audio(), lambda: 232)
    assert session.status == "ACTIVE"
    # The open line is shown again when its words are certain, and ends with the track.
    assert [(msg.segment, msg.final) for msg in captions.messages] == [
        (1, False),
        (1, False),
        (1, True),
    ]
    assert len(sink.segments) == 1
    assert sink.segments[0].at_ms == 210
    assert sink.segments[0].speaker_id == "a"


class _FlakySTT(STTAdapter):
    """Scripts one connection per entry: an exception refuses it, a number is how many frames it takes before it drops."""

    live_streaming = True

    def __init__(self, *script) -> None:
        self.script = list(script)
        self.opened = 0
        self.frames: list[bytes] = []

    async def open_stream(self, *, language="en", hints=None) -> STTStream:
        self.opened += 1
        step = self.script.pop(0) if self.script else 10_000
        if isinstance(step, Exception):
            raise step
        return _FlakyStream(self, step)


class _FlakyStream(STTStream):
    """Answers every loud frame with one final line named after the loudness of the frame."""

    def __init__(self, adapter: _FlakySTT, takes: int) -> None:
        self.adapter, self.takes, self.sent = adapter, takes, 0
        self.answers: asyncio.Queue = asyncio.Queue()

    async def send_audio(self, pcm16: bytes) -> None:
        if self.sent == self.takes:
            self.answers.put_nowait(ConnectionError("dropped"))
            raise ConnectionError("dropped")
        start = self.sent * FRAME_MS
        self.sent += 1
        if any(pcm16):
            self.adapter.frames.append(pcm16)
            word = str(int.from_bytes(pcm16[:2], "little", signed=True))
            timing = WordTiming(
                word=word, start_ms=start, end_ms=start + FRAME_MS, confidence=0.9
            )
            self.answers.put_nowait(
                STTEvent(text=word, is_final=True, words=[timing], confidence=0.9)
            )

    async def close(self) -> None:
        self.answers.put_nowait(None)

    async def abort(self) -> None:
        pass

    async def events(self) -> AsyncIterator[STTEvent]:
        while (answer := await self.answers.get()) is not None:
            if isinstance(answer, Exception):
                raise answer
            yield answer


FRAME_MS = FRAME_SAMPLES // 16


class _Microphone:
    """Loud frames, each with its own loudness, on a clock that moves with them."""

    def __init__(self, frames: int) -> None:
        self.frames, self.now_ms = frames, 60_000

    def loudness(self, index: int) -> int:
        return 1000 + index

    async def chunks(self):
        for index in range(self.frames):
            self.now_ms += FRAME_MS
            yield _pcm_tone(FRAME_SAMPLES, self.loudness(index))
            await asyncio.sleep(0.001)

    def spoken_at(self, index: int) -> int:
        return 60_000 + index * FRAME_MS


def _live_session(adapter, sink=None):
    return TranscriptionRoomSession(
        room_id="r",
        session_id="s",
        primary_adapter=adapter,
        caption_transport=InMemoryCaptionTransport(),
        transcript_sink=sink or InMemoryTranscriptSink(),
    )


async def _speak(session, microphone):
    await asyncio.wait_for(
        session.process_live(
            "a", "NEGATIVE", "mic", microphone.chunks(), lambda: microphone.now_ms
        ),
        timeout=5,
    )
    return {seg.text: seg.at_ms for seg in session.publisher.transcript_sink.segments}


@pytest.fixture
def quick_reconnect(monkeypatch):
    monkeypatch.setattr(agent, "RECONNECT_DELAYS_S", (0.01,))


@pytest.mark.asyncio
async def test_a_dropped_stream_is_reopened_and_later_speech_is_saved(quick_reconnect):
    adapter = _FlakySTT(5)
    microphone = _Microphone(40)
    lines = await _speak(_live_session(adapter), microphone)
    assert adapter.opened == 2
    # Only the frame that was on its way when the connection dropped is missing.
    assert set(lines) == {str(microphone.loudness(i)) for i in range(40) if i != 5}
    assert all(
        lines[str(microphone.loudness(i))] == microphone.spoken_at(i)
        for i in range(40)
        if i != 5
    )


@pytest.mark.asyncio
async def test_a_failed_first_connection_is_tried_again(quick_reconnect):
    adapter = _FlakySTT(ConnectionError("refused"), ConnectionError("refused"))
    microphone = _Microphone(40)
    lines = await _speak(_live_session(adapter), microphone)
    assert adapter.opened == 3
    assert len(lines) == 40 and lines["1000"] == microphone.spoken_at(0)


@pytest.mark.asyncio
async def test_audio_is_never_sent_twice(quick_reconnect):
    adapter = _FlakySTT(3, ConnectionError("refused"), 7, 4)
    await _speak(_live_session(adapter), _Microphone(60))
    assert adapter.opened == 5
    assert len(set(adapter.frames)) == len(adapter.frames)


@pytest.mark.asyncio
async def test_a_long_outage_keeps_only_the_newest_sound(monkeypatch):
    monkeypatch.setattr(agent, "RECONNECT_DELAYS_S", (0,))
    monkeypatch.setattr(agent, "RECONNECT_BUFFER_MS", 3 * FRAME_MS)
    # Gate the retry on audio delivery. A 1 ms sleep can take 16 ms on Windows.
    retry = asyncio.Event()

    class OfflineUntilEnd(_FlakySTT):
        async def open_stream(self, **kwargs):
            if self.opened:
                await retry.wait()
            return await super().open_stream(**kwargs)

    class Burst(_Microphone):
        async def chunks(self):
            for index in range(self.frames):
                self.now_ms += FRAME_MS
                yield _pcm_tone(FRAME_SAMPLES, self.loudness(index))
                await asyncio.sleep(0)
            retry.set()

    adapter = OfflineUntilEnd(ConnectionError("refused"))
    microphone = Burst(120)
    lines = await _speak(_live_session(adapter), microphone)
    assert adapter.opened == 2
    assert set(lines) == {"1117", "1118", "1119"}
    assert all(
        at == microphone.spoken_at(int(text) - 1000) for text, at in lines.items()
    )


@pytest.mark.asyncio
async def test_speech_that_ends_during_an_outage_is_still_saved(quick_reconnect):
    adapter = _FlakySTT(ConnectionError("refused"))
    lines = await _speak(_live_session(adapter), _Microphone(2))
    assert set(lines) == {"1000", "1001"}


@pytest.mark.asyncio
async def test_a_room_is_interrupted_only_while_it_has_no_connection(quick_reconnect):
    seen = []

    class Watched(_FlakySTT):
        async def open_stream(self, **kwargs):
            seen.append(set(session.interrupted))
            return await super().open_stream(**kwargs)

    session = _live_session(Watched(ConnectionError("refused")))
    await _speak(session, _Microphone(40))
    assert seen == [set(), {"mic"}]
    assert session.interrupted == set()
    assert session.status == "PARTIAL"


@pytest.mark.asyncio
async def test_a_line_that_cannot_be_saved_restarts_the_room_job(quick_reconnect):
    class Refusing(InMemoryTranscriptSink):
        async def save_final_segment(self, segment):
            raise ConnectionError("API offline")

    adapter = _FlakySTT()
    session = _live_session(adapter, Refusing())
    await _speak(session, _Microphone(40))
    assert session.needs_restart.is_set()
    assert adapter.opened == 1


@pytest.mark.asyncio
async def test_an_installed_fallback_starts_with_the_sound_that_was_not_sent():
    session = _live_session(_FlakySTT(ConnectionError("refused")))
    session.pipeline.fallback_adapter = _ScriptedSTTAdapter(
        [STTEvent(text="hello", is_final=True, words=[], confidence=None)]
    )
    assert await _speak(session, _Microphone(20)) == {"hello": 60_000}
    assert session.interrupted == set()


class _SlowSink(InMemoryTranscriptSink):
    """Answers late, before and after the line is stored."""

    async def save_final_segment(self, segment):
        await asyncio.sleep(0.01)
        await super().save_final_segment(segment)
        await asyncio.sleep(0.01)


@pytest.mark.asyncio
async def test_lines_on_their_way_to_the_api_survive_a_dropped_stream(quick_reconnect):
    sink = _SlowSink()
    session = _live_session(_FlakySTT(5), sink)
    lines = await _speak(session, _Microphone(40))
    assert set(lines) == {str(1000 + i) for i in range(40) if i != 5}
    assert [line.seq for line in sink.segments] == list(range(1, 40))
    assert not session.needs_restart.is_set()


@pytest.mark.asyncio
async def test_lines_on_their_way_to_the_api_survive_a_failed_close():
    class Stream(_FlakyStream):
        async def close(self):
            await super().close()
            raise ConnectionError("already closed")

    class Adapter(_FlakySTT):
        async def open_stream(self, **kwargs):
            return Stream(self, 10_000)

    lines = await _speak(_live_session(Adapter(), _SlowSink()), _Microphone(20))
    assert len(lines) == 20


@pytest.mark.asyncio
async def test_a_fallback_line_that_cannot_be_saved_restarts_the_room_job():
    class Refusing(InMemoryTranscriptSink):
        async def save_final_segment(self, segment):
            raise ConnectionError("API offline")

    session = _live_session(_FlakySTT(ConnectionError("refused")), Refusing())
    session.pipeline.fallback_adapter = _ScriptedSTTAdapter(
        [STTEvent(text="hello", is_final=True, words=[], confidence=None)]
    )
    await _speak(session, _Microphone(20))
    assert session.needs_restart.is_set()
