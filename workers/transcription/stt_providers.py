"""Cloud streaming/chunked STTAdapter implementations and optional local Whisper fallback.

Preserves disfluencies ("uh", "um", "like") as FG-06 learning signals and never
substitutes fabricated mock text in live rooms.
"""

import asyncio
import io
import json
import logging
import wave
from collections.abc import AsyncIterator
from urllib.parse import urlencode

import httpx
from app.adapters.stt import STTAdapter, STTEvent, STTStream, WordTiming

from workers.transcription.config import TranscriptionConfig

logger = logging.getLogger(__name__)

SAMPLE_RATE_HZ = 16000
CHANNELS = 1
BYTES_PER_SAMPLE = 2

# Where a line of a live provider ends: at a short pause after a finished sentence,
# at a long pause inside one. A long line does not wait for a pause.
LINE_PAUSE_MS = 800
OPEN_SENTENCE_PAUSE_MS = 2000
LONG_LINE_WORDS = 30
MAX_LINE_WORDS = 60


def _pcm16_to_wav_bytes(pcm16: bytes, sample_rate_hz: int = SAMPLE_RATE_HZ) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(BYTES_PER_SAMPLE)
        wf.setframerate(sample_rate_hz)
        wf.writeframes(pcm16)
    return buf.getvalue()


class _DeepgramBufferedStream:
    """Buffers VAD-segmented PCM16 audio and transcribes via Deepgram REST API.

    If `websockets` streaming is desired later, this shares the exact STTStream
    contract. Preserves filler words (`filler_words=true`) and word timings.
    """

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        language: str,
        hints: list[str],
        base_url: str,
        transport: httpx.AsyncBaseTransport | None = None,
        partial_interval_bytes: int = SAMPLE_RATE_HZ * BYTES_PER_SAMPLE * 2,
    ) -> None:
        self._api_key = api_key
        self._model = model or "nova-2"
        self._language = language
        self._hints = hints
        self._base_url = base_url.rstrip("/")
        self._transport = transport
        self._partial_interval_bytes = partial_interval_bytes
        self._buffer = bytearray()
        self._bytes_since_partial = 0
        self._closed = False
        self._queue: asyncio.Queue[STTEvent | None] = asyncio.Queue()

    async def _transcribe_chunk(self, pcm16: bytes, *, is_final: bool) -> None:
        if not pcm16:
            return
        params: list[tuple[str, str]] = [
            ("model", self._model),
            ("language", self._language),
            ("encoding", "linear16"),
            ("sample_rate", str(SAMPLE_RATE_HZ)),
            ("channels", "1"),
            ("punctuate", "true"),
            ("filler_words", "true"),
            ("smart_format", "false"),
        ]
        for hint in self._hints[:20]:
            if hint.strip():
                params.append(("keywords", hint.strip()))

        headers = {
            "Authorization": f"Token {self._api_key}",
            "Content-Type": "audio/raw",
        }
        async with httpx.AsyncClient(timeout=20.0, transport=self._transport) as client:
            resp = await client.post(
                f"{self._base_url}/v1/listen",
                params=params,
                headers=headers,
                content=pcm16,
            )
            resp.raise_for_status()
            payload = resp.json()

        channels = payload.get("results", {}).get("channels", [])
        if not channels:
            return
        alt = channels[0].get("alternatives", [{}])[0]
        transcript = (alt.get("transcript") or "").strip()
        if not transcript:
            return

        words = [
            WordTiming(
                word=str(w.get("word", "")).strip(),
                start_ms=max(0, int(float(w.get("start", 0.0)) * 1000)),
                end_ms=max(0, int(float(w.get("end", 0.0)) * 1000)),
                confidence=min(1.0, max(0.0, float(w.get("confidence", 0.0)))),
            )
            for w in alt.get("words", [])
            if str(w.get("word", "")).strip()
        ]
        raw_conf = alt.get("confidence")
        confidence = None if raw_conf is None else min(1.0, max(0.0, float(raw_conf)))
        await self._queue.put(
            STTEvent(
                text=transcript, is_final=is_final, words=words, confidence=confidence
            )
        )

    async def send_audio(self, pcm16: bytes) -> None:
        if self._closed:
            raise RuntimeError("Cannot send audio to closed Deepgram stream")
        if not pcm16:
            return
        self._buffer.extend(pcm16)
        self._bytes_since_partial += len(pcm16)
        if (
            self._bytes_since_partial >= self._partial_interval_bytes
            and len(pcm16) < self._partial_interval_bytes
        ):
            self._bytes_since_partial = 0
            await self._transcribe_chunk(bytes(self._buffer), is_final=False)

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            if self._buffer:
                await self._transcribe_chunk(bytes(self._buffer), is_final=True)
        finally:
            self._buffer.clear()
            await self._queue.put(None)

    async def events(self) -> AsyncIterator[STTEvent]:
        while True:
            item = await self._queue.get()
            if item is None:
                break
            yield item


class DeepgramSTTAdapter(STTAdapter):
    """Deepgram STTAdapter preserving fillers and word timestamps."""

    def __init__(
        self,
        api_key: str,
        *,
        model: str = "nova-2",
        base_url: str = "https://api.deepgram.com",
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key.strip():
            raise ValueError("STT_API_KEY is required for DeepgramSTTAdapter")
        self._api_key = api_key
        self._model = model
        self._base_url = base_url
        self._transport = transport

    async def open_stream(
        self,
        *,
        language: str = "en",
        hints: list[str] | None = None,
    ) -> STTStream:
        return _DeepgramBufferedStream(
            api_key=self._api_key,
            model=self._model,
            language=language,
            hints=hints or [],
            base_url=self._base_url,
            transport=self._transport,
        )


def _line_ended(text: str, paused: bool) -> bool:
    words = len(text.split())
    finished = text.endswith((".", "?", "!")) and not text.endswith("...")
    return words >= MAX_LINE_WORDS or (
        finished and (paused or words >= LONG_LINE_WORDS)
    )


def _join(pieces: list[STTEvent], *, is_final: bool) -> STTEvent:
    known = [p.confidence for p in pieces if p.confidence is not None]
    return STTEvent(
        text=" ".join(p.text for p in pieces),
        is_final=is_final,
        confidence=min(known, default=None),
        words=[word for p in pieces for word in p.words],
    )


class _LiveSTTStream:
    def __init__(self, socket):
        self.socket = socket
        self.finishing = False

    async def send_audio(self, pcm16: bytes):
        await self.socket.send(pcm16)

    async def close(self):
        self.finishing = True
        await self.socket.send(json.dumps({"type": "CloseStream"}))

    async def abort(self):
        await self.socket.close()

    async def events(self) -> AsyncIterator[STTEvent]:
        """Join the pieces Deepgram sends into whole lines."""
        line: list[STTEvent] = []
        dropped = None
        try:
            async for packet in self.socket:
                response = json.loads(packet)
                if response.get("type") == "Error":
                    raise STTStreamError("Provider rejected stream")
                if response.get("type") == "UtteranceEnd" and line:
                    yield _join(line, is_final=True)
                    line = []
                if response.get("type") != "Results":
                    continue
                piece = self._piece(response)
                if not response["is_final"]:
                    if piece:
                        yield _join([*line, piece], is_final=False)
                    continue
                if piece:
                    line.append(piece)
                if not line:
                    continue
                # The pause can be reported later, in a result without words.
                ended = _line_ended(
                    " ".join(p.text for p in line), response.get("speech_final", False)
                )
                if piece or ended:
                    yield _join(line, is_final=ended)
                if ended:
                    line = []
        except Exception as exc:  # noqa: BLE001 - save the open line first
            dropped = exc
        if line:
            yield _join(line, is_final=True)
        if dropped:
            raise dropped
        if not self.finishing:
            raise STTStreamError("Unexpected speech provider disconnect")

    @staticmethod
    def _piece(response: dict) -> STTEvent | None:
        alternatives = response["channel"]["alternatives"]
        text = alternatives[0]["transcript"].strip() if alternatives else ""
        if not text:
            return None
        return STTEvent(
            text=text,
            is_final=response["is_final"],
            confidence=alternatives[0].get("confidence"),
            words=[
                WordTiming(
                    word=w["word"],
                    start_ms=round(w["start"] * 1000),
                    end_ms=round(w["end"] * 1000),
                    confidence=w["confidence"],
                )
                for w in alternatives[0].get("words", [])
                if w.get("confidence") is not None
            ],
        )


class STTStreamError(RuntimeError):
    """A live recognition session ended prematurely."""


class DeepgramLiveAdapter(DeepgramSTTAdapter):
    live_streaming = True

    async def open_stream(self, *, language="en", hints=None):
        from websockets.asyncio.client import connect

        params = {
            "encoding": "linear16",
            "sample_rate": 16000,
            "channels": 1,
            "language": language,
            "model": self._model,
            "interim_results": "true",
            "endpointing": LINE_PAUSE_MS,
            "utterance_end_ms": OPEN_SENTENCE_PAUSE_MS,
            "punctuate": "true",
            "filler_words": "true",
        }
        if hints:
            params["keywords"] = hints[:20]
        url = self._base_url.replace("https://", "wss://", 1).rstrip("/")
        socket = await connect(
            f"{url}/v1/listen?{urlencode(params, doseq=True)}",
            additional_headers={"Authorization": f"Token {self._api_key}"},
            open_timeout=5,
            close_timeout=1,
            max_queue=16,
        )
        return _LiveSTTStream(socket)


class _OpenAICompatibleWhisperStream:
    """Buffers VAD-segmented audio and calls Groq/OpenAI `/audio/transcriptions`."""

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        language: str,
        hints: list[str],
        endpoint_url: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._language = language
        self._hints = hints
        self._endpoint_url = endpoint_url
        self._transport = transport
        self._buffer = bytearray()
        self._closed = False
        self._queue: asyncio.Queue[STTEvent | None] = asyncio.Queue()

    async def send_audio(self, pcm16: bytes) -> None:
        if self._closed:
            raise RuntimeError("Cannot send audio to closed Whisper stream")
        if pcm16:
            self._buffer.extend(pcm16)

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            if not self._buffer:
                return
            wav_bytes = _pcm16_to_wav_bytes(bytes(self._buffer))
            prompt_hint = "Preserve fillers like uh, um, and like verbatim."
            if self._hints:
                prompt_hint += " Vocabulary: " + ", ".join(self._hints[:15])
            data: dict[str, str] = {
                "model": self._model,
                "language": self._language,
                "response_format": "verbose_json",
                "prompt": prompt_hint,
                "timestamp_granularities[]": "word",
            }
            files = {"file": ("speech.wav", wav_bytes, "audio/wav")}
            headers = {"Authorization": f"Bearer {self._api_key}"}

            async with httpx.AsyncClient(
                timeout=30.0, transport=self._transport
            ) as client:
                resp = await client.post(
                    self._endpoint_url, headers=headers, data=data, files=files
                )
                resp.raise_for_status()
                payload = resp.json()

            text = (payload.get("text") or "").strip()
            if not text:
                return
            words = [
                WordTiming(
                    word=str(w.get("word", "")).strip(),
                    start_ms=max(0, int(float(w.get("start", 0.0)) * 1000)),
                    end_ms=max(0, int(float(w.get("end", 0.0)) * 1000)),
                    confidence=min(1.0, max(0.0, float(w.get("confidence", 0.9)))),
                )
                for w in payload.get("words", [])
                if str(w.get("word", "")).strip()
            ]
            await self._queue.put(
                STTEvent(text=text, is_final=True, words=words, confidence=None)
            )
        finally:
            self._buffer.clear()
            await self._queue.put(None)

    async def events(self) -> AsyncIterator[STTEvent]:
        while True:
            item = await self._queue.get()
            if item is None:
                break
            yield item


class WhisperAPISTTAdapter(STTAdapter):
    """OpenAI / Groq compatible Whisper transcription adapter."""

    def __init__(
        self,
        api_key: str,
        *,
        provider: str = "groq",
        model: str | None = None,
        endpoint_url: str | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key.strip():
            raise ValueError(f"STT_API_KEY is required for {provider} Whisper adapter")
        self._api_key = api_key
        if provider == "groq":
            self._endpoint_url = (
                endpoint_url or "https://api.groq.com/openai/v1/audio/transcriptions"
            )
            self._model = model or "whisper-large-v3-turbo"
        else:
            self._endpoint_url = (
                endpoint_url or "https://api.openai.com/v1/audio/transcriptions"
            )
            self._model = model or "whisper-1"
        self._transport = transport

    async def open_stream(
        self,
        *,
        language: str = "en",
        hints: list[str] | None = None,
    ) -> STTStream:
        return _OpenAICompatibleWhisperStream(
            api_key=self._api_key,
            model=self._model,
            language=language,
            hints=hints or [],
            endpoint_url=self._endpoint_url,
            transport=self._transport,
        )


class FasterWhisperSTTAdapter(STTAdapter):
    """Optional zero-cost local fallback using `faster-whisper` when installed."""

    def __init__(self, *, model_size: str = "base.en") -> None:
        try:
            from faster_whisper import WhisperModel  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "faster-whisper is not installed; install it to use local STT fallback"
            ) from exc
        self._model = WhisperModel(model_size, device="cpu", compute_type="int8")

    async def open_stream(
        self,
        *,
        language: str = "en",
        hints: list[str] | None = None,
    ) -> STTStream:
        return _FasterWhisperStream(self._model, language=language, hints=hints or [])


class _FasterWhisperStream:
    def __init__(self, model: object, *, language: str, hints: list[str]) -> None:
        self._model = model
        self._language = language
        self._hints = hints
        self._buffer = bytearray()
        self._closed = False
        self._queue: asyncio.Queue[STTEvent | None] = asyncio.Queue()

    async def send_audio(self, pcm16: bytes) -> None:
        if self._closed:
            raise RuntimeError("Cannot send audio to closed faster-whisper stream")
        if pcm16:
            self._buffer.extend(pcm16)

    def _run_sync(self, wav_bytes: bytes) -> STTEvent | None:
        segments, _info = self._model.transcribe(  # type: ignore[attr-defined]
            io.BytesIO(wav_bytes),
            language=self._language,
            word_timestamps=True,
            initial_prompt=", ".join(self._hints[:15]) if self._hints else None,
        )
        texts: list[str] = []
        words: list[WordTiming] = []
        for seg in segments:
            seg_text = (seg.text or "").strip()
            if seg_text:
                texts.append(seg_text)
            for w in getattr(seg, "words", None) or []:
                token = (w.word or "").strip()
                if token:
                    words.append(
                        WordTiming(
                            word=token,
                            start_ms=max(0, int(w.start * 1000)),
                            end_ms=max(0, int(w.end * 1000)),
                            confidence=min(1.0, max(0.0, float(w.probability))),
                        )
                    )
        joined = " ".join(texts).strip()
        if not joined:
            return None
        return STTEvent(text=joined, is_final=True, words=words, confidence=None)

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            if self._buffer:
                wav_bytes = _pcm16_to_wav_bytes(bytes(self._buffer))
                event = await asyncio.to_thread(self._run_sync, wav_bytes)
                if event is not None:
                    await self._queue.put(event)
        finally:
            self._buffer.clear()
            await self._queue.put(None)

    async def events(self) -> AsyncIterator[STTEvent]:
        while True:
            item = await self._queue.get()
            if item is None:
                break
            yield item


def build_stt_adapters(
    config: TranscriptionConfig,
) -> tuple[STTAdapter, STTAdapter | None]:
    """Instantiate primary and optional real fallback STTAdapter from environment config.

    Never returns LocalMockSTTAdapter so live rooms cannot fabricate transcripts.
    """
    provider = config.stt_provider
    if provider == "deepgram":
        primary: STTAdapter = DeepgramLiveAdapter(
            config.stt_api_key, model=config.stt_model or "nova-2"
        )
    elif provider in {"groq", "openai"}:
        primary = WhisperAPISTTAdapter(
            config.stt_api_key,
            provider=provider,
            model=config.stt_model or None,
        )
    elif provider == "faster_whisper":
        primary = FasterWhisperSTTAdapter(model_size=config.stt_model or "base.en")
    else:
        raise ValueError(
            f"Unsupported or unconfigured STT_PROVIDER={provider!r}. "
            "Set STT_PROVIDER to 'deepgram', 'groq', 'openai', or 'faster_whisper'."
        )

    fallback: STTAdapter | None = None
    if config.stt_fallback_provider == "faster_whisper":
        try:
            fallback = FasterWhisperSTTAdapter()
        except RuntimeError as exc:
            logger.warning("Configured fallback faster_whisper unavailable: %s", exc)
    elif config.stt_fallback_provider and config.stt_fallback_provider != provider:
        logger.info(
            "Ignoring unsupported STT_FALLBACK_PROVIDER=%s (json=%s)",
            config.stt_fallback_provider,
            json.dumps({"provider": config.stt_fallback_provider}),
        )

    return primary, fallback
