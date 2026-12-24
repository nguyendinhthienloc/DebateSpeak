"""LiveKit `caption` DataPacket publisher and idempotent backend transcript sink."""

import asyncio
import json
import logging
from typing import Literal, Protocol, runtime_checkable

import httpx
from app.adapters.stt import WordTiming
from pydantic import BaseModel, ConfigDict, Field

from workers.audio_pipeline import SpeakerTranscriptSegment, compute_unclear_spans

logger = logging.getLogger(__name__)


class CaptionMessage(BaseModel):
    """Live caption payload published on LiveKit data topic `caption`."""

    model_config = ConfigDict(strict=True, extra="forbid")

    user_id: str = Field(min_length=1)
    segment: int = Field(ge=1)
    text: str
    final: bool


class FinalTranscriptPayload(BaseModel):
    """Idempotent final spoken segment posted to Backend API (`SCRUM-73`)."""

    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)

    session_id: str = Field(min_length=1)
    room_id: str = Field(min_length=1)
    speaker_id: str = Field(min_length=1)
    seq: int = Field(ge=1)
    source: Literal["SPOKEN"] = "SPOKEN"
    text: str = Field(min_length=1)
    at_ms: int = Field(ge=0)
    words: list[WordTiming] = Field(default_factory=list)
    unclear: list[list[int]] = Field(default_factory=list)


@runtime_checkable
class CaptionTransport(Protocol):
    async def publish_caption(
        self, payload: bytes, *, topic: str = "caption"
    ) -> None: ...


@runtime_checkable
class TranscriptSink(Protocol):
    async def save_final_segment(self, segment: FinalTranscriptPayload) -> None: ...


class InMemoryCaptionTransport:
    """Test/dev transport recording emitted caption messages in order."""

    def __init__(self) -> None:
        self.messages: list[CaptionMessage] = []

    async def publish_caption(self, payload: bytes, *, topic: str = "caption") -> None:
        if topic != "caption":
            raise ValueError(f"Unexpected caption topic: {topic}")
        self.messages.append(CaptionMessage.model_validate_json(payload))


class InMemoryTranscriptSink:
    """Test/dev sink enforcing `(session_id, speaker_id, seq)` idempotency."""

    def __init__(self) -> None:
        self._by_key: dict[tuple[str, str, int], FinalTranscriptPayload] = {}

    @property
    def segments(self) -> list[FinalTranscriptPayload]:
        return list(self._by_key.values())

    async def save_final_segment(self, segment: FinalTranscriptPayload) -> None:
        key = (segment.session_id, segment.speaker_id, segment.seq)
        self._by_key.setdefault(key, segment)


class LiveKitDataCaptionTransport:
    """Publishes JSON captions via a connected LiveKit Room's local participant."""

    def __init__(self, room: object, recipients: list[str]) -> None:
        self._room = room
        self._recipients = recipients

    async def publish_caption(self, payload: bytes, *, topic: str = "caption") -> None:
        local = getattr(self._room, "local_participant", None)
        if local is None:
            raise RuntimeError("LiveKit room has no local_participant")
        await local.publish_data(
            payload, reliable=True, topic=topic, destination_identities=self._recipients
        )


class HttpTranscriptSink:
    """Posts finalized spoken segments to Spring Boot internal ingestion API (`SCRUM-73`).

    Endpoint: POST {api_base_url}/internal/rooms/{room_id}/transcript/segments
    Header:   X-Internal-Secret: <INTERNAL_WORKER_SECRET>
    """

    def __init__(
        self,
        *,
        api_base_url: str,
        internal_secret: str,
        max_attempts: int = 3,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_base_url = api_base_url.rstrip("/")
        self._internal_secret = internal_secret
        self._max_attempts = max_attempts
        self._transport = transport

    async def save_final_segment(self, segment: FinalTranscriptPayload) -> None:
        url = (
            f"{self._api_base_url}/internal/rooms/{segment.room_id}/transcript/segments"
        )
        headers = {"Content-Type": "application/json"}
        if self._internal_secret:
            headers["X-Internal-Secret"] = self._internal_secret
        body = segment.model_dump()

        last_exc: Exception | None = None
        async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
            for attempt in range(1, self._max_attempts + 1):
                try:
                    resp = await client.post(url, headers=headers, json=body)
                    resp.raise_for_status()
                    return
                except (
                    httpx.TimeoutException,
                    httpx.HTTPStatusError,
                    httpx.RequestError,
                ) as exc:
                    if (
                        isinstance(exc, httpx.HTTPStatusError)
                        and 400 <= exc.response.status_code < 500
                        and exc.response.status_code != 429
                    ):
                        raise
                    last_exc = exc
                    if attempt < self._max_attempts:
                        await asyncio.sleep(0.25 * attempt)

        assert last_exc is not None
        raise last_exc


class SegmentPublisher:
    """Coordinates monotonic segment numbering, live captions, and final persistence."""

    def __init__(
        self,
        *,
        session_id: str,
        caption_transport: CaptionTransport,
        transcript_sink: TranscriptSink,
        low_confidence_threshold: float = 0.65,
    ) -> None:
        self.session_id = session_id
        self.caption_transport = caption_transport
        self.transcript_sink = transcript_sink
        self.low_confidence_threshold = low_confidence_threshold
        self._active_segment_num: dict[str, int] = {}

    def resume(self, next_seq: dict[str, int]) -> None:
        self._active_segment_num.update(next_seq)

    def _current_segment_num(self, speaker_id: str) -> int:
        if speaker_id not in self._active_segment_num:
            self._active_segment_num[speaker_id] = 1
        return self._active_segment_num[speaker_id]

    async def handle_segment(self, seg: SpeakerTranscriptSegment) -> None:
        """Emit live caption and persist only finalized, non-blank utterances."""
        text = seg.text.strip()
        if not text:
            return

        seg_num = self._current_segment_num(seg.speaker_id)
        caption = CaptionMessage(
            user_id=seg.speaker_id,
            segment=seg_num,
            text=text,
            final=seg.is_final,
        )
        payload_bytes = json.dumps(caption.model_dump(), separators=(",", ":")).encode(
            "utf-8"
        )
        await self.caption_transport.publish_caption(payload_bytes, topic="caption")

        if not seg.is_final:
            return

        unclear = compute_unclear_spans(
            text,
            seg.words,
            confidence_threshold=self.low_confidence_threshold,
        )
        final_payload = FinalTranscriptPayload(
            session_id=self.session_id,
            room_id=seg.room_id,
            speaker_id=seg.speaker_id,
            seq=seg_num,
            source="SPOKEN",
            text=text,
            at_ms=seg.start_ms,
            words=seg.words,
            unclear=unclear,
        )
        await self.transcript_sink.save_final_segment(final_payload)
        self._active_segment_num[seg.speaker_id] = seg_num + 1
