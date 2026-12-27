"""How the pieces from Deepgram become whole transcript lines."""

import json
import sys
from types import ModuleType

import pytest

from workers.transcription.stt_providers import (
    DeepgramLiveAdapter,
    STTStreamError,
    _LiveSTTStream,
)


class _Socket:
    """Plays the messages of one connection. An exception drops it."""

    def __init__(self, *messages) -> None:
        self.messages = messages

    async def __aiter__(self):
        for message in self.messages:
            if isinstance(message, Exception):
                raise message
            yield json.dumps(message)


def _result(text, at=0.0, *, final=True, pause=False):
    words = [
        {
            "word": word.strip(".,?!").lower(),
            "start": at + n * 0.2,
            "end": at + n * 0.2 + 0.1,
            "confidence": 0.9,
        }
        for n, word in enumerate(text.split())
    ]
    alternative = {"transcript": text, "words": words, "confidence": 0.9}
    return {
        "type": "Results",
        "is_final": final,
        "speech_final": pause,
        "channel": {"alternatives": [alternative]},
    }


LONG_PAUSE = {"type": "UtteranceEnd", "channel": [0, 1], "last_word_end": 1.0}


async def _events(*messages, finishing=True):
    stream = _LiveSTTStream(_Socket(*messages))
    stream.finishing = finishing
    return [event async for event in stream.events()]


async def _lines(*messages):
    return [event.text for event in await _events(*messages) if event.is_final]


@pytest.mark.asyncio
async def test_pieces_of_one_sentence_become_one_line():
    # The pieces of a real debate on 2026-12-26, which were saved as five lines.
    events = await _events(
        _result("They are", 66.8, pause=True),
        _result("overwhelmed", 68.4, pause=True),
        _result("with", 69.2, pause=True),
        _result("project", 70.7, pause=True),
        _result("exercises.", 72.4, pause=True),
    )
    (line,) = [event for event in events if event.is_final]
    assert line.text == "They are overwhelmed with project exercises."
    assert len(line.words) == 6
    assert (line.words[0].start_ms, line.words[-1].start_ms) == (66800, 72400)


@pytest.mark.asyncio
async def test_a_finished_sentence_ends_its_line_at_a_pause():
    assert await _lines(
        _result("Right on.", pause=True), _result("Go ahead.", 3, pause=True)
    ) == ["Right on.", "Go ahead."]


@pytest.mark.asyncio
async def test_the_pause_can_come_after_the_words():
    events = await _events(_result("Right on."), _result("", pause=True))
    assert [(event.text, event.is_final) for event in events] == [
        ("Right on.", False),
        ("Right on.", True),
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize("text", ["So the current", "Later than the..."])
async def test_an_open_sentence_ends_its_line_only_at_a_long_pause(text):
    assert await _lines(
        _result(text, pause=True),
        LONG_PAUSE,
        LONG_PAUSE,
        _result("Okay.", 5, pause=True),
    ) == [text, "Okay."]


@pytest.mark.asyncio
async def test_a_long_line_ends_with_its_sentence_without_a_pause():
    long = " ".join(["word"] * 29)
    assert await _lines(_result(long), _result("end.", 6), _result("Next one.", 7)) == [
        f"{long} end.",
        "Next one.",
    ]


@pytest.mark.asyncio
async def test_a_line_without_any_sentence_end_has_a_limit():
    lines = await _lines(*(_result(" ".join(["so"] * 10), n * 2) for n in range(13)))
    assert [len(line.split()) for line in lines] == [60, 60, 10]


@pytest.mark.asyncio
async def test_the_live_caption_shows_the_whole_line_so_far():
    events = await _events(
        _result("But I", final=False),
        _result("But I think", pause=True),
        _result("that", 1, final=False),
        _result("that is fine.", 1, pause=True),
    )
    assert [(event.text, event.is_final) for event in events] == [
        ("But I", False),
        ("But I think", False),
        ("But I think that", False),
        ("But I think that is fine.", True),
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize("ending", [(), (ConnectionError("dropped"),)])
async def test_an_open_line_is_kept_when_the_connection_drops(ending):
    stream = _LiveSTTStream(_Socket(_result("So the current"), *ending))
    lines = []
    with pytest.raises((ConnectionError, STTStreamError)):
        async for event in stream.events():
            if event.is_final:
                lines.append(event.text)
    assert lines == ["So the current"]


@pytest.mark.asyncio
async def test_deepgram_is_asked_to_wait_for_a_real_pause(monkeypatch):
    asked = []

    async def connect(url, **_):
        asked.append(url)

    client = ModuleType("websockets.asyncio.client")
    client.connect = connect
    for name in ("websockets", "websockets.asyncio"):
        monkeypatch.setitem(sys.modules, name, ModuleType(name))
    monkeypatch.setitem(sys.modules, client.__name__, client)
    await DeepgramLiveAdapter("key").open_stream()
    assert "endpointing=800" in asked[0]
    assert "utterance_end_ms=2000" in asked[0]
