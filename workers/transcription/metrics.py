"""FG-06 deterministic speaking metrics computed without LLM calls.

Follows SOFTWARE_ARCHITECTURE_SPEC.md §10.2, UC-06-02, and specs/009-fg06-language/spec.md:
- WPM excludes inter-word silences > 2,000 ms
- Pauses count silences >= 800 ms
- MATTR lexical diversity uses window 50 (returns None when words < 50)
- Uncomputable metrics return None (JSON null), never 0
"""

import re
from collections.abc import Sequence
from typing import Literal

from app.adapters.stt import WordTiming
from pydantic import BaseModel, ConfigDict, Field

from workers.transcription.vad import SilenceInterval

MATTR_WINDOW = 50
MIN_PAUSE_MS = 800
LONG_SILENCE_MS = 2000

_UNAMBIGUOUS_FILLERS = frozenset({"uh", "um", "er", "ah", "hmm", "erm", "uhh", "umm"})
_MULTIWORD_FILLERS = ("you know", "i mean")
_WORD_RE = re.compile(r"[A-Za-z0-9']+")
_SENTENCE_SPLIT_RE = re.compile(r"[.!?]+")


class SpokenSegmentInput(BaseModel):
    """Normalized segment input for deterministic speech metric computation."""

    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)

    text: str
    source: Literal["SPOKEN", "TYPED"] = "SPOKEN"
    flagged: bool = False
    start_ms: int = Field(default=0, ge=0)
    end_ms: int = Field(default=0, ge=0)
    words: list[WordTiming] = Field(default_factory=list)


class SpeechMetrics(BaseModel):
    """Deterministic `language.metrics` payload matching `web/contract/feedback.json`."""

    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)

    words: int | None = None
    words_per_minute: float | None = None
    fillers_per_100_words: float | None = None
    pauses: int | None = None
    longest_pause_ms: int | None = None
    talk_share: float | None = None
    lexical_diversity: float | None = None
    words_per_sentence: float | None = None


def _tokenize_words(text: str) -> list[str]:
    return [tok.lower() for tok in _WORD_RE.findall(text)]


def _count_fillers(text: str, tokens: list[str]) -> int:
    if not tokens:
        return 0

    count = sum(1 for tok in tokens if tok in _UNAMBIGUOUS_FILLERS)
    lowered = text.lower()
    for phrase in _MULTIWORD_FILLERS:
        # Count multi-word discourse fillers bordered by punctuation or spacing.
        count += len(
            re.findall(rf"(?<![a-z0-9']){re.escape(phrase)}(?![a-z0-9'])", lowered)
        )

    # Context rules for "like" and "so" so lexical uses ("looks like", "so that") are not penalized:
    # count sentence-initial "So," / "Like," and parenthetical ", like,".
    count += len(re.findall(r"(?:^|[.!?]\s+)(?:like|so)\s*,", lowered))
    count += len(re.findall(r",\s*like(?:\s*,|[.!?]|$)", lowered))
    return count


def _count_sentences(text: str, word_count: int) -> int:
    if word_count == 0:
        return 0
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(text) if _WORD_RE.search(p)]
    return max(1, len(parts))


def _compute_mattr(tokens: list[str], window: int = MATTR_WINDOW) -> float | None:
    if len(tokens) < window:
        return None
    total_windows = len(tokens) - window + 1
    ttr_sum = 0.0
    for idx in range(total_windows):
        slice_tokens = tokens[idx : idx + window]
        ttr_sum += len(set(slice_tokens)) / window
    return round(ttr_sum / total_windows, 3)


def _has_valid_word_timings(words: Sequence[WordTiming]) -> bool:
    if not words:
        return False
    prev_start = -1
    for w in words:
        if w.end_ms < w.start_ms or w.start_ms < prev_start:
            return False
        prev_start = w.start_ms
    return True


def _speaking_time_and_pauses(
    segments: Sequence[SpokenSegmentInput],
) -> tuple[int | None, list[int] | None]:
    """Compute active speaking time (excluding >2000ms silences) and pause durations (>=800ms)."""
    all_words: list[WordTiming] = []
    pauses: list[int] = []
    had_segments_with_words = False

    for seg in segments:
        if not seg.words:
            # UC-06-02 E1: missing word timestamps -> timing-dependent metrics unavailable.
            return None, None
        if not _has_valid_word_timings(seg.words):
            return None, None
        had_segments_with_words = True
        all_words.extend(seg.words)
        for idx in range(len(seg.words) - 1):
            gap = seg.words[idx + 1].start_ms - seg.words[idx].end_ms
            if gap >= MIN_PAUSE_MS:
                pauses.append(gap)

    if not had_segments_with_words or not all_words:
        return None, None

    all_words.sort(key=lambda w: (w.start_ms, w.end_ms))
    speaking_ms = max(0, all_words[0].end_ms - all_words[0].start_ms)
    for idx in range(len(all_words) - 1):
        curr = all_words[idx]
        nxt = all_words[idx + 1]
        gap = nxt.start_ms - curr.end_ms
        word_dur = max(0, nxt.end_ms - nxt.start_ms)
        if gap <= 0:
            # Overlapping words on same stream: add only non-overlapped tail.
            speaking_ms += max(0, nxt.end_ms - curr.end_ms)
        elif gap <= LONG_SILENCE_MS:
            speaking_ms += gap + word_dur
        else:
            # Exclude silences > 2000 ms (and cross-turn gaps).
            speaking_ms += word_dur

    if speaking_ms <= 0:
        return None, None
    return speaking_ms, pauses


def compute_speech_metrics(
    speaker_segments: Sequence[SpokenSegmentInput],
    *,
    partner_speaking_ms: int | None = None,
    vad_silences: Sequence[SilenceInterval] | None = None,
) -> SpeechMetrics:
    """Compute deterministic FG-06 metrics for one speaker from finalized non-flagged segments."""
    eligible = [
        seg
        for seg in speaker_segments
        if seg.source == "SPOKEN" and not seg.flagged and seg.text.strip()
    ]
    if not eligible:
        return SpeechMetrics()

    combined_text = " ".join(seg.text.strip() for seg in eligible)
    tokens = _tokenize_words(combined_text)
    word_count = len(tokens)
    if word_count == 0:
        return SpeechMetrics()

    filler_count = _count_fillers(combined_text, tokens)
    fillers_per_100 = round((filler_count / word_count) * 100.0, 2)
    sentence_count = _count_sentences(combined_text, word_count)
    words_per_sentence = (
        round(word_count / sentence_count, 2) if sentence_count > 0 else None
    )
    lexical_diversity = _compute_mattr(tokens)

    speaking_ms, word_pauses = _speaking_time_and_pauses(eligible)
    if speaking_ms is None:
        return SpeechMetrics(
            words=word_count,
            words_per_minute=None,
            fillers_per_100_words=fillers_per_100,
            pauses=None,
            longest_pause_ms=None,
            talk_share=None,
            lexical_diversity=lexical_diversity,
            words_per_sentence=words_per_sentence,
        )

    wpm = round(word_count / (speaking_ms / 60000.0), 1)

    pause_durations = list(word_pauses or [])
    if vad_silences is not None:
        for interval in vad_silences:
            if interval.duration_ms >= MIN_PAUSE_MS:
                pause_durations.append(interval.duration_ms)

    pause_count = len(pause_durations)
    longest_pause_ms = max(pause_durations) if pause_durations else 0

    talk_share: float | None = None
    if partner_speaking_ms is not None and partner_speaking_ms >= 0:
        total_ms = speaking_ms + partner_speaking_ms
        if total_ms > 0:
            talk_share = round(speaking_ms / total_ms, 3)

    return SpeechMetrics(
        words=word_count,
        words_per_minute=wpm,
        fillers_per_100_words=fillers_per_100,
        pauses=pause_count,
        longest_pause_ms=longest_pause_ms,
        talk_share=talk_share,
        lexical_diversity=lexical_diversity,
        words_per_sentence=words_per_sentence,
    )
