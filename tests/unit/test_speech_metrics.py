"""Unit tests for FG-06 deterministic speaking metrics (workers/transcription/metrics.py)."""

from app.adapters.stt import WordTiming

from workers.transcription.metrics import (
    SpokenSegmentInput,
    compute_speech_metrics,
)
from workers.transcription.vad import SilenceInterval


def _make_words(
    tokens: list[str],
    *,
    start_ms: int = 0,
    word_ms: int = 300,
    gap_ms: int = 100,
) -> list[WordTiming]:
    out: list[WordTiming] = []
    cursor = start_ms
    for tok in tokens:
        out.append(
            WordTiming(
                word=tok,
                start_ms=cursor,
                end_ms=cursor + word_ms,
                confidence=0.95,
            )
        )
        cursor += word_ms + gap_ms
    return out


def test_empty_or_typed_only_returns_all_null() -> None:
    """UC-06-02 A1: no spoken speech returns null for every metric, never 0."""
    typed_only = [
        SpokenSegmentInput(text="Cities should invest in buses.", source="TYPED"),
    ]
    metrics = compute_speech_metrics(typed_only)
    assert metrics.model_dump() == {
        "words": None,
        "words_per_minute": None,
        "fillers_per_100_words": None,
        "pauses": None,
        "longest_pause_ms": None,
        "talk_share": None,
        "lexical_diversity": None,
        "words_per_sentence": None,
    }


def test_flagged_segments_are_excluded() -> None:
    """Flagged mis-transcribed segments must not count toward speech metrics."""
    seg_ok = SpokenSegmentInput(
        text="Public transport helps commuters.",
        source="SPOKEN",
        flagged=False,
        words=_make_words(["Public", "transport", "helps", "commuters."]),
    )
    seg_flagged = SpokenSegmentInput(
        text="Um uh wrong words here.",
        source="SPOKEN",
        flagged=True,
        words=_make_words(["Um", "uh", "wrong", "words", "here."], start_ms=5000),
    )

    metrics = compute_speech_metrics([seg_ok, seg_flagged])
    assert metrics.words == 4
    assert metrics.fillers_per_100_words == 0.0


def test_wpm_excludes_long_silences_and_counts_pauses() -> None:
    """WPM excludes silences > 2000 ms; pauses count silences >= 800 ms."""
    # Word 0: 0..500
    # Gap 1: 1000 ms (between 800 and 2000 -> counted as pause AND included in speaking time)
    # Word 1: 1500..2000
    # Gap 2: 5000 ms (> 2000 -> counted as pause, EXCLUDED from speaking time)
    # Word 2: 7000..7500
    # Word 3: 7500..8000
    words = [
        WordTiming(word="One", start_ms=0, end_ms=500, confidence=0.95),
        WordTiming(word="two", start_ms=1500, end_ms=2000, confidence=0.95),
        WordTiming(word="three", start_ms=7000, end_ms=7500, confidence=0.95),
        WordTiming(word="four.", start_ms=7500, end_ms=8000, confidence=0.95),
    ]
    seg = SpokenSegmentInput(text="One two three four.", words=words)
    metrics = compute_speech_metrics([seg], partner_speaking_ms=3000)

    # Active speaking_ms = 500 (w0) + 1000 (gap1) + 500 (w1) + 500 (w2) + 500 (w3) = 3000 ms (0.05 min)
    assert metrics.words == 4
    assert metrics.words_per_minute == 80.0
    assert metrics.pauses == 2
    assert metrics.longest_pause_ms == 5000
    assert metrics.talk_share == 0.5
    assert metrics.lexical_diversity is None  # < 50 words


def test_filler_context_rules_do_not_penalize_lexical_like_or_so() -> None:
    """'um'/'uh'/'like,' count as fillers, while 'looks like' and 'so that' do not."""
    text = "Um, it looks like a plan, like, so that buses run. So, we agree."
    tokens = text.replace(",", "").replace(".", "").split()
    seg = SpokenSegmentInput(text=text, words=_make_words(tokens))

    metrics = compute_speech_metrics([seg])
    # Fillers expected: "Um", ", like,", "So," => 3 fillers across 14 words
    assert metrics.words == 14
    assert metrics.fillers_per_100_words == round((3 / 14) * 100, 2)


def test_mattr_computed_when_at_least_50_words() -> None:
    """MATTR window 50 returns a [0, 1] ratio when >= 50 words are present."""
    unique_tokens = [f"word{i}" for i in range(60)]
    text = " ".join(unique_tokens) + "."
    seg = SpokenSegmentInput(text=text, words=_make_words(unique_tokens))

    metrics = compute_speech_metrics([seg])
    assert metrics.words == 60
    assert metrics.lexical_diversity == 1.0


def test_missing_word_timings_yields_null_timing_metrics() -> None:
    """UC-06-02 E1: absent word timings keep timing-dependent metrics null."""
    seg = SpokenSegmentInput(text="Clean speech without timestamps.", words=[])
    metrics = compute_speech_metrics([seg], partner_speaking_ms=1000)

    assert metrics.words == 4
    assert metrics.words_per_sentence == 4.0
    assert metrics.words_per_minute is None
    assert metrics.pauses is None
    assert metrics.longest_pause_ms is None
    assert metrics.talk_share is None


def test_vad_silences_merged_with_pause_count() -> None:
    seg = SpokenSegmentInput(
        text="Short test line.",
        words=_make_words(["Short", "test", "line."]),
    )
    metrics = compute_speech_metrics(
        [seg],
        vad_silences=[
            SilenceInterval(start_ms=1000, end_ms=1900),  # 900ms >= 800ms
            SilenceInterval(start_ms=3000, end_ms=3400),  # 400ms < 800ms (ignored)
        ],
    )
    assert metrics.pauses == 1
    assert metrics.longest_pause_ms == 900
