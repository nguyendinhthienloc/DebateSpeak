"""Voice Activity Detection (Silero VAD with deterministic RMS fallback) and pause tracking."""

import logging
import math
import struct
from collections.abc import Callable
from dataclasses import dataclass

logger = logging.getLogger(__name__)

SAMPLE_RATE_HZ = 16000
FRAME_SAMPLES = 512  # 32 ms at 16 kHz (Silero VAD standard window)
BYTES_PER_SAMPLE = 2  # PCM16
FRAME_BYTES = FRAME_SAMPLES * BYTES_PER_SAMPLE


@dataclass(frozen=True)
class VADConfig:
    sample_rate_hz: int = SAMPLE_RATE_HZ
    speech_threshold: float = 0.5
    min_pause_ms: int = 800
    long_silence_ms: int = 2000
    rms_fallback_threshold: float = 350.0


@dataclass(frozen=True)
class SilenceInterval:
    start_ms: int
    end_ms: int

    @property
    def duration_ms(self) -> int:
        return max(0, self.end_ms - self.start_ms)


def _pcm16_rms(frame_bytes: bytes) -> float:
    sample_count = len(frame_bytes) // BYTES_PER_SAMPLE
    if sample_count == 0:
        return 0.0
    samples = struct.unpack(
        f"<{sample_count}h", frame_bytes[: sample_count * BYTES_PER_SAMPLE]
    )
    energy = sum(sample * sample for sample in samples) / sample_count
    return math.sqrt(energy)


def _load_silero_detector(threshold: float) -> Callable[[bytes], bool] | None:
    """Load Silero VAD if `silero_vad` and `torch` are available in the runtime."""
    try:
        import torch  # type: ignore[import-not-found]
        from silero_vad import load_silero_vad  # type: ignore[import-not-found]
    except ImportError:
        return None

    try:
        model = load_silero_vad()
    except Exception as exc:  # noqa: BLE001 - fall back to energy gate if model init fails
        logger.warning(
            "Failed to initialize Silero VAD model; using energy VAD: %s", exc
        )
        return None

    def _detect(frame_bytes: bytes) -> bool:
        sample_count = len(frame_bytes) // BYTES_PER_SAMPLE
        if sample_count == 0:
            return False
        samples = struct.unpack(
            f"<{sample_count}h", frame_bytes[: sample_count * BYTES_PER_SAMPLE]
        )
        tensor = torch.tensor(samples, dtype=torch.float32) / 32768.0
        prob = float(model(tensor, SAMPLE_RATE_HZ).item())
        return prob >= threshold

    return _detect


class SileroVADSegmenter:
    """Segments 16 kHz PCM16 audio into speech chunks and tracks pause intervals."""

    def __init__(
        self,
        config: VADConfig | None = None,
        *,
        detector: Callable[[bytes], bool] | None = None,
    ) -> None:
        self.config = config or VADConfig()
        if detector is not None:
            self._detector = detector
            self.backend = "custom"
        else:
            silero = _load_silero_detector(self.config.speech_threshold)
            if silero is not None:
                self._detector = silero
                self.backend = "silero"
            else:
                self._detector = lambda frame: (
                    _pcm16_rms(frame) >= self.config.rms_fallback_threshold
                )
                self.backend = "rms_fallback"

        self._buffer = bytearray()
        self._cursor_ms = 0
        self._has_spoken = False
        self._silence_start_ms: int | None = None
        self._silences: list[SilenceInterval] = []

    @property
    def silences(self) -> list[SilenceInterval]:
        """Recorded inter-speech silences meeting `min_pause_ms`."""
        return list(self._silences)

    @property
    def total_audio_ms(self) -> int:
        return self._cursor_ms

    def push_pcm16(self, pcm16: bytes) -> list[bytes]:
        """Consume PCM16 frames and return frames detected as active speech."""
        if not pcm16:
            return []

        self._buffer.extend(pcm16)
        speech_frames: list[bytes] = []
        frame_ms = int((FRAME_SAMPLES * 1000) / self.config.sample_rate_hz)

        while len(self._buffer) >= FRAME_BYTES:
            frame = bytes(self._buffer[:FRAME_BYTES])
            del self._buffer[:FRAME_BYTES]
            is_speech = self._detector(frame)

            if is_speech:
                if self._has_spoken and self._silence_start_ms is not None:
                    gap = SilenceInterval(
                        start_ms=self._silence_start_ms, end_ms=self._cursor_ms
                    )
                    if gap.duration_ms >= self.config.min_pause_ms:
                        self._silences.append(gap)
                self._has_spoken = True
                self._silence_start_ms = None
                speech_frames.append(frame)
            elif self._has_spoken and self._silence_start_ms is None:
                self._silence_start_ms = self._cursor_ms

            self._cursor_ms += frame_ms

        return speech_frames

    def flush(self) -> list[bytes]:
        """Flush any trailing partial frame padded to PCM16 boundary."""
        if not self._buffer:
            return []
        remaining = bytes(self._buffer)
        self._buffer.clear()
        is_speech = _pcm16_rms(remaining) >= self.config.rms_fallback_threshold
        frame_ms = max(
            1,
            int(
                (len(remaining) // BYTES_PER_SAMPLE * 1000) / self.config.sample_rate_hz
            ),
        )
        self._cursor_ms += frame_ms
        if is_speech:
            if self._has_spoken and self._silence_start_ms is not None:
                gap = SilenceInterval(
                    start_ms=self._silence_start_ms, end_ms=self._cursor_ms
                )
                if gap.duration_ms >= self.config.min_pause_ms:
                    self._silences.append(gap)
            self._has_spoken = True
            self._silence_start_ms = None
            return [remaining]
        return []
