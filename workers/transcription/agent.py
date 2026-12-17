"""LiveKit hidden-participant room session for FG-05 live transcription."""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from typing import Literal

from app.adapters.stt import STTAdapter

from workers.audio_pipeline import (
    AudioPipelineManager,
    STTUnavailableError,
    SpeakerAudioTrack,
    Stance,
)
from workers.transcription.config import TranscriptionConfig, build_livekit_worker_token
from workers.transcription.publisher import (
    CaptionTransport,
    LiveKitDataCaptionTransport,
    SegmentPublisher,
    TranscriptSink,
)
from workers.transcription.vad import SilenceInterval, SileroVADSegmenter, VADConfig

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
            logger.exception("Unexpected transcription error on track %s: %s", track_sid, exc)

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
    config: TranscriptionConfig,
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
        caption_transport=LiveKitDataCaptionTransport(lk_room),
        transcript_sink=transcript_sink,
        fallback_adapter=fallback_adapter,
        low_confidence_threshold=config.low_confidence_threshold,
        hints=hints,
    )
    track_tasks: set[asyncio.Task[None]] = set()

    async def _pump_audio_track(track: object, participant: object) -> None:
        speaker_id = str(getattr(participant, "identity", ""))
        track_sid = str(getattr(track, "sid", ""))
        if not speaker_id or not track_sid:
            return
        audio_stream = rtc.AudioStream(track, sample_rate=16000, num_channels=1)

        async def _pcm_iter() -> AsyncIterator[bytes]:
            async for frame_event in audio_stream:
                yield bytes(frame_event.frame.data)

        await session.process_pcm_stream(
            speaker_id=speaker_id,
            speaker_stance="AFFIRMATIVE",
            track_sid=track_sid,
            pcm_chunks=_pcm_iter(),
        )

    @lk_room.on("track_subscribed")
    def _on_track_subscribed(track: object, _pub: object, participant: object) -> None:
        if getattr(track, "kind", None) != rtc.TrackKind.KIND_AUDIO:
            return
        task = asyncio.create_task(_pump_audio_track(track, participant))
        track_tasks.add(task)
        task.add_done_callback(track_tasks.discard)

    await lk_room.connect(config.livekit_url, token)
    try:
        if stop_event is not None:
            await stop_event.wait()
        else:
            disconnected = asyncio.Event()
            lk_room.on("disconnected", lambda *_args: disconnected.set())
            await disconnected.wait()
    finally:
        await session.close()
        for task in list(track_tasks):
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
        await lk_room.disconnect()

    return session
