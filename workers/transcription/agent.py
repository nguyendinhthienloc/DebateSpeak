"""LiveKit hidden-participant room session for FG-05 live transcription."""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from typing import Literal

from app.adapters.stt import STTAdapter

from workers.audio_pipeline import (
    AudioPipelineManager,
    SpeakerAudioTrack,
    SpeakerTranscriptSegment,
    Stance,
    STTUnavailableError,
)
from workers.transcription.config import TranscriptionConfig, build_livekit_worker_token
from workers.transcription.publisher import (
    CaptionTransport,
    LiveKitDataCaptionTransport,
    SegmentPublisher,
    TranscriptSink,
)
from workers.transcription.vad import (
    FRAME_BYTES,
    SilenceInterval,
    SileroVADSegmenter,
    VADConfig,
)

logger = logging.getLogger(__name__)

TranscriptHealth = Literal["ACTIVE", "PARTIAL", "UNAVAILABLE"]


class TranscriptionRoomSession:
    """Manages per-speaker track consumption and live captioning for one LIVE room."""

    def __init__(
        self,
        *,
        room_id: str,
        session_id: str,
        primary_adapter: STTAdapter,
        caption_transport: CaptionTransport,
        transcript_sink: TranscriptSink,
        fallback_adapter: STTAdapter | None = None,
        vad_config: VADConfig | None = None,
        low_confidence_threshold: float = 0.65,
        hints: list[str] | None = None,
    ) -> None:
        self.room_id = room_id
        self.session_id = session_id
        self.hints = hints or []
        self.vad_config = vad_config or VADConfig()
        self.pipeline = AudioPipelineManager(
            room_id=room_id,
            default_adapter=primary_adapter,
            fallback_adapter=fallback_adapter,
        )
        self.publisher = SegmentPublisher(
            session_id=session_id,
            caption_transport=caption_transport,
            transcript_sink=transcript_sink,
            low_confidence_threshold=low_confidence_threshold,
        )
        self._vads: dict[str, SileroVADSegmenter] = {}
        self._speaker_tracks: dict[str, str] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._failed_tracks: set[str] = set()
        self._persisted_any = False
        self._closed = False

    @property
    def status(self) -> TranscriptHealth:
        """Honest session transcript availability status."""
        if not self._failed_tracks:
            return "ACTIVE"
        return "PARTIAL" if self._persisted_any else "UNAVAILABLE"

    def speaker_silences(self, speaker_id: str) -> list[SilenceInterval]:
        """Return VAD-recorded silence gaps (>= min_pause_ms) for a speaker."""
        vad = self._vads.get(speaker_id)
        return vad.silences if vad is not None else []

    def register_track(
        self,
        *,
        speaker_id: str,
        speaker_stance: Stance,
        track_sid: str,
    ) -> SpeakerAudioTrack:
        """Bind a LiveKit audio track to an isolated VAD and STT stream."""
        if speaker_id not in self._vads:
            self._vads[speaker_id] = SileroVADSegmenter(self.vad_config)
        self._speaker_tracks[track_sid] = speaker_id
        return self.pipeline.register_speaker_track(
            speaker_id=speaker_id,
            speaker_stance=speaker_stance,
            track_sid=track_sid,
            hints=self.hints,
        )

    async def push_pcm16(self, track_sid: str, pcm16_chunk: bytes) -> None:
        """Run VAD on incoming PCM16 audio and forward detected speech frames to STT."""
        if self._closed:
            return
        track = self.pipeline.get_track(track_sid)
        if track is None:
            raise KeyError(f"Unknown track_sid: {track_sid}")

        vad = self._vads[track.speaker_id]
        speech_frames = vad.push_pcm16(pcm16_chunk)
        for frame in speech_frames:
            try:
                await track.push_audio(frame)
            except STTUnavailableError as exc:
                self._failed_tracks.add(track_sid)
                logger.error(
                    "STT unavailable for room=%s speaker=%s track=%s: %s",
                    self.room_id,
                    track.speaker_id,
                    track_sid,
                    exc,
                )
                return

    async def consume_track_events(self, track_sid: str) -> None:
        """Stream STT events for `track_sid` through SegmentPublisher until track closes."""
        track = self.pipeline.get_track(track_sid)
        if track is None:
            return
        try:
            async for segment in track.events():
                await self.publisher.handle_segment(segment)
                if segment.is_final and segment.text.strip():
                    self._persisted_any = True
        except STTUnavailableError as exc:
            self._failed_tracks.add(track_sid)
            logger.error("Transcription halted for track %s: %s", track_sid, exc)
        except Exception as exc:  # noqa: BLE001 - isolate single track failure
            self._failed_tracks.add(track_sid)
            logger.exception(
                "Unexpected transcription error on track %s: %s", track_sid, exc
            )

    async def process_pcm_stream(
        self,
        *,
        speaker_id: str,
        speaker_stance: Stance,
        track_sid: str,
        pcm_chunks: AsyncIterator[bytes],
    ) -> None:
        """End-to-end helper to register, push audio frames, close, and flush events."""
        track = self.register_track(
            speaker_id=speaker_id,
            speaker_stance=speaker_stance,
            track_sid=track_sid,
        )
        consumer = asyncio.create_task(self.consume_track_events(track_sid))
        self._tasks[track_sid] = consumer
        try:
            async for chunk in pcm_chunks:
                if track_sid in self._failed_tracks or self._closed:
                    break
                await self.push_pcm16(track_sid, chunk)

            vad = self._vads.get(speaker_id)
            if vad is not None and track_sid not in self._failed_tracks:
                for tail_frame in vad.flush():
                    try:
                        await track.push_audio(tail_frame)
                    except STTUnavailableError:
                        self._failed_tracks.add(track_sid)
                        break
        finally:
            await track.close()
            await consumer
            self._tasks.pop(track_sid, None)

    async def process_live(
        self,
        speaker: str,
        stance: Stance,
        sid: str,
        chunks: AsyncIterator[bytes],
        offset_ms: int,
    ):
        """Stream one microphone. Never replay submitted speech on provider failure."""
        vad = await asyncio.to_thread(SileroVADSegmenter, self.vad_config)
        self._vads[speaker] = vad
        stream = None
        sent_ms = 0
        delivery_failed = False

        async def receive():
            nonlocal delivery_failed
            async for event in stream.events():
                words = [
                    w.model_copy(
                        update={
                            "start_ms": w.start_ms + offset_ms,
                            "end_ms": w.end_ms + offset_ms,
                        }
                    )
                    for w in event.words
                ]
                segment = SpeakerTranscriptSegment(
                    room_id=self.room_id,
                    speaker_id=speaker,
                    speaker_stance=stance,
                    track_sid=sid,
                    text=event.text,
                    is_final=event.is_final,
                    start_ms=words[0].start_ms if words else offset_ms + sent_ms,
                    end_ms=words[-1].end_ms if words else offset_ms + sent_ms,
                    confidence=event.confidence,
                    words=words,
                )
                try:
                    await self.publisher.handle_segment(segment)
                except Exception:
                    delivery_failed = True
                    raise
                if event.is_final and event.text.strip():
                    self._persisted_any = True

        reader = None
        try:
            stream = await self.pipeline.default_adapter.open_stream(
                language="en", hints=self.hints
            )
            reader = asyncio.create_task(receive())
            pending = bytearray()
            async for chunk in chunks:
                if reader.done():
                    await reader
                    break
                pending.extend(chunk)
                while len(pending) >= FRAME_BYTES:
                    frame = bytes(pending[:FRAME_BYTES])
                    del pending[:FRAME_BYTES]
                    speech = vad.push_pcm16(frame)
                    await stream.send_audio(frame if speech else bytes(FRAME_BYTES))
                    sent_ms += FRAME_BYTES // 32
            if pending and vad.push_pcm16(
                bytes(pending) + bytes(FRAME_BYTES - len(pending))
            ):
                await stream.send_audio(bytes(pending))
            await stream.close()
            await asyncio.wait_for(reader, timeout=5)
            return
        except Exception as exc:
            self._failed_tracks.add(sid)
            logger.warning("Live recognition interrupted (%s)", type(exc).__name__)
            if delivery_failed:
                return
        finally:
            if reader:
                reader.cancel()
                await asyncio.gather(reader, return_exceptions=True)
            if stream:
                await stream.abort()
        if self.pipeline.fallback_adapter is not None:
            await self.process_windows(
                speaker, stance, sid, chunks, offset_ms + sent_ms, fallback_only=True
            )

    async def process_windows(
        self,
        speaker: str,
        stance: Stance,
        sid: str,
        chunks: AsyncIterator[bytes],
        offset_ms: int,
        *,
        fallback_only: bool = False,
    ) -> None:
        """Bound buffered providers to four seconds, preserving pauses and room timing."""
        if speaker not in self._vads:
            self._vads[speaker] = await asyncio.to_thread(
                SileroVADSegmenter, self.vad_config
            )
        vad = self._vads[speaker]
        window = bytearray()
        voiced = False
        quiet = 0

        async def flush():
            nonlocal offset_ms, voiced, quiet
            if voiced and not self._closed:
                adapters = (
                    None if fallback_only else self.pipeline.default_adapter,
                    self.pipeline.fallback_adapter,
                )
                for adapter in adapters:
                    if adapter is None:
                        continue
                    track = SpeakerAudioTrack(
                        room_id=self.room_id,
                        speaker_id=speaker,
                        speaker_stance=stance,
                        track_sid=sid,
                        adapter=adapter,
                        hints=self.hints,
                    )
                    try:
                        await track.push_audio(bytes(window))
                        await track.close()
                        events = [seg async for seg in track.events()]
                    except Exception as exc:
                        logger.warning("Recognition failed (%s)", type(exc).__name__)
                        continue
                    for seg in events:
                        words = [
                            w.model_copy(
                                update={
                                    "start_ms": w.start_ms + offset_ms,
                                    "end_ms": w.end_ms + offset_ms,
                                }
                            )
                            for w in seg.words
                        ]
                        await self.publisher.handle_segment(
                            seg.model_copy(
                                update={
                                    "words": words,
                                    "start_ms": seg.start_ms + offset_ms,
                                    "end_ms": seg.end_ms + offset_ms,
                                }
                            )
                        )
                        if seg.is_final and seg.text.strip():
                            self._persisted_any = True
                    break
                else:
                    self._failed_tracks.add(sid)
            offset_ms += len(window) // 32
            window.clear()
            voiced = False
            quiet = 0

        async for chunk in chunks:
            if self._closed:
                return
            window.extend(chunk)
            if vad.push_pcm16(chunk):
                voiced = True
                quiet = 0
            else:
                quiet += len(chunk)
            if len(window) >= 4000 * 32 or quiet >= 800 * 32:
                await flush()
        # Cancellation on withdrawn consent skips this normal end-of-track flush.
        await flush()

    async def close(self) -> None:
        """Stop all active streams immediately (room ended or consent revoked)."""
        if self._closed:
            return
        self._closed = True
        await self.pipeline.close_all()
        for task in list(self._tasks.values()):
            if not task.done():
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
        self._tasks.clear()


async def run_livekit_room_agent(
    *,
    room_id: str,
    session_id: str,
    elapsed_ms: int,
    config: TranscriptionConfig,
    speakers: dict[str, Stance],
    next_seq: dict[str, int],
    primary_adapter: STTAdapter,
    transcript_sink: TranscriptSink,
    fallback_adapter: STTAdapter | None = None,
    stop_event: asyncio.Event | None = None,
    hints: list[str] | None = None,
) -> TranscriptionRoomSession:
    """Connect to LiveKit as a hidden subscribe-only participant and transcribe tracks."""
    try:
        from livekit import rtc  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "livekit Python SDK is required for run_livekit_room_agent"
        ) from exc

    token = build_livekit_worker_token(
        room_id=room_id,
        api_key=config.livekit_api_key,
        api_secret=config.livekit_api_secret,
    )
    lk_room = rtc.Room()
    session = TranscriptionRoomSession(
        room_id=room_id,
        session_id=session_id,
        primary_adapter=primary_adapter,
        caption_transport=LiveKitDataCaptionTransport(lk_room, list(speakers)),
        transcript_sink=transcript_sink,
        fallback_adapter=fallback_adapter,
        low_confidence_threshold=config.low_confidence_threshold,
        hints=hints,
    )
    session.publisher.resume(next_seq)
    disconnected = asyncio.Event()
    lk_room.on("disconnected", lambda *_: disconnected.set())
    loop = asyncio.get_running_loop()
    # Line times count from the start of the debate, also when this job starts late.
    origin = loop.time() - elapsed_ms / 1000
    pumps: dict[str, asyncio.Task] = {}

    def permitted(pub, participant):
        return (
            participant.identity in speakers
            and pub.source == rtc.TrackSource.SOURCE_MICROPHONE
        )

    @lk_room.on("track_published")
    def subscribe(pub, participant):
        if permitted(pub, participant):
            pub.set_subscribed(True)

    async def pump(track, speaker):
        stream = rtc.AudioStream(track, sample_rate=16000, num_channels=1, capacity=500)
        try:
            processor = (
                session.process_live
                if getattr(primary_adapter, "live_streaming", False)
                else session.process_windows
            )
            await processor(
                speaker,
                speakers[speaker],
                track.sid,
                (bytes(event.frame.data) async for event in stream),
                int((loop.time() - origin) * 1000),
            )
        finally:
            await stream.aclose()

    @lk_room.on("track_subscribed")
    def subscribed(track, pub, participant):
        if not permitted(pub, participant) or track.kind != rtc.TrackKind.KIND_AUDIO:
            return
        speaker = participant.identity
        previous = pumps.get(speaker)
        if previous:
            previous.cancel()

        async def replace():
            if previous:
                await asyncio.gather(previous, return_exceptions=True)
            try:
                await pump(track, speaker)
            except Exception as exc:
                session._failed_tracks.add(track.sid)
                logger.error("Microphone transcription failed (%s)", type(exc).__name__)

        pumps[speaker] = asyncio.create_task(replace())

    waiters = []
    try:
        await lk_room.connect(
            config.livekit_url, token, rtc.RoomOptions(auto_subscribe=False)
        )
        for participant in lk_room.remote_participants.values():
            for pub in participant.track_publications.values():
                subscribe(pub, participant)
        waiters.append(asyncio.create_task(disconnected.wait()))
        if stop_event:
            waiters.append(asyncio.create_task(stop_event.wait()))
        await asyncio.wait(waiters, return_when=asyncio.FIRST_COMPLETED)
    finally:
        lk_room.off("track_subscribed", subscribed)
        lk_room.off("track_published", subscribe)
        pending = [*waiters, *pumps.values()]
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
        await session.close()
        await lk_room.disconnect()

    return session
