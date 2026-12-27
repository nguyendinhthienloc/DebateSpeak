import asyncio
from uuid import uuid4

import httpx
import pytest

from workers.transcription.config import TranscriptionConfig
from workers.transcription.runtime import fetch_assignments, reconcile


@pytest.fixture
def room():
    return dict(
        room_id=str(uuid4()),
        session_id=str(uuid4()),
        status="LIVE",
        elapsed_ms=0,
        speakers=[
            dict(
                user_id=str(uuid4()),
                stance=side,
                consent=True,
                input="VOICE",
                next_seq=1,
            )
            for side in ("AFFIRMATIVE", "NEGATIVE")
        ],
    )


async def snapshot(rows):
    config = TranscriptionConfig.from_env()

    def respond(request):
        assert request.url.path.endswith("/internal/transcription/rooms")
        assert request.headers["X-Internal-Secret"] == config.internal_worker_secret
        return httpx.Response(200, json=rows)

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        return await fetch_assignments(client, config)


@pytest.mark.asyncio
async def test_start_once_and_stop_on_revocation(room):
    jobs = {}
    started = []
    stopped = []

    async def launch(assignment):
        started.append(assignment)
        try:
            await asyncio.Event().wait()
        finally:
            stopped.append(assignment)

    await reconcile(jobs, await snapshot([room]), launch)
    await asyncio.sleep(0)
    room["speakers"][0]["next_seq"] = 3
    await reconcile(jobs, await snapshot([room]), launch)
    assert len(jobs) == len(started) == 1
    room["speakers"][1]["consent"] = False
    await reconcile(jobs, await snapshot([room]), launch)
    assert started == stopped and not jobs


@pytest.mark.asyncio
async def test_no_ineligible_rooms(room):
    assert not await snapshot([dict(room, status="ENDED")])
    room["speakers"][0]["input"] = "TYPE"
    assert not await snapshot([room])
    room["speakers"][0]["input"] = "VOICE"
    room["speakers"][0]["user_id"] = room["speakers"][1]["user_id"]
    assert not await snapshot([room])


@pytest.mark.asyncio
async def test_invalid_snapshots(room):
    with pytest.raises(ValueError):
        await snapshot([room, room])
    room["speakers"][0]["consent"] = "true"
    with pytest.raises(ValueError):
        await snapshot([room])


async def supervise(monkeypatch, polls, *, agent=None, crash=False, asked=None):
    """Run the real supervisor over scripted polls: (rooms started, rooms stopped before the last poll).

    `asked` collects the interrupted rooms that each poll names.
    """
    from dataclasses import replace

    from workers.transcription import runtime

    stop = asyncio.Event()
    started, stopped = [], []
    script = iter(polls)

    async def poll(client, config, interrupted=()):
        if asked is not None:
            asked.append(set(interrupted))
        result = next(script, None)
        if result is None:
            stop.set()
            return {}
        if isinstance(result, Exception):
            raise result
        return result

    async def run(**kwargs):
        started.append(kwargs)
        if agent:
            return await agent(**kwargs)
        if crash:
            return  # Ends at once, as after a lost LiveKit connection.
        try:
            await asyncio.Event().wait()
        finally:
            if not stop.is_set():
                stopped.append(kwargs)

    monkeypatch.setattr(runtime, "run_livekit_room_agent", run)
    monkeypatch.setattr(runtime, "fetch_assignments", poll)
    monkeypatch.setattr(runtime, "build_stt_adapters", lambda config: (None, None))
    monkeypatch.setattr(runtime, "POLL_INTERVAL_S", 0.01)
    dummy = uuid4().hex
    config = replace(
        TranscriptionConfig.from_env(),
        stt_provider="deepgram",
        livekit_url="wss://example.invalid",
        livekit_api_key=dummy,
        livekit_api_secret=dummy,
        internal_worker_secret=dummy,
    )
    await asyncio.wait_for(runtime.supervise(config, stop), timeout=4)
    return len(started), len(stopped)


def refused(status):
    request = httpx.Request("GET", "http://api")
    return httpx.HTTPStatusError(
        "refused", request=request, response=httpx.Response(status, request=request)
    )


OFFLINE = [
    httpx.ReadTimeout("offline"),
    httpx.ConnectError("offline"),
    TimeoutError(),
    refused(503),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", OFFLINE)
async def test_snapshot_loss_cancels_room(monkeypatch, room, failure):
    from workers.transcription import runtime

    monkeypatch.setattr(runtime, "SNAPSHOT_GRACE_S", 0)
    valid = await snapshot([room])
    assert await supervise(monkeypatch, [valid, failure, failure]) == (1, 1)


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", OFFLINE)
async def test_one_failed_poll_keeps_the_room(monkeypatch, room, failure):
    valid = await snapshot([room])
    assert await supervise(monkeypatch, [valid, failure, valid, valid]) == (1, 0)


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", [ValueError("malformed"), refused(401), {}])
async def test_a_refused_malformed_or_empty_snapshot_stops_the_room_at_once(
    monkeypatch, room, answer
):
    valid = await snapshot([room])
    assert await supervise(monkeypatch, [valid, answer, answer]) == (1, 1)


@pytest.mark.asyncio
async def test_no_room_starts_from_an_old_snapshot(monkeypatch, room):
    valid = await snapshot([room])
    offline = httpx.ReadTimeout("offline")
    polls = [valid, offline, offline, offline]
    assert await supervise(monkeypatch, polls, crash=True) == (1, 0)


class OpenMicrophone:
    """A LiveKit audio stream that gives one frame, then waits until it is closed."""

    sound = bytes(1024)

    def __init__(self, *args, **kwargs):
        from types import SimpleNamespace

        self.items = asyncio.Queue()
        frame = SimpleNamespace(data=self.sound)
        self.items.put_nowait(SimpleNamespace(frame=frame))

    def __aiter__(self):
        return self

    async def __anext__(self):
        item = await self.items.get()
        if item is None:
            raise StopAsyncIteration
        return item

    async def aclose(self):
        self.items.put_nowait(None)


async def run_agent(monkeypatch, room, process_live, *, microphones=1, **options):
    """Run the real room agent against a stand-in LiveKit room."""
    from dataclasses import replace
    from types import SimpleNamespace
    from unittest.mock import AsyncMock, Mock

    from workers.transcription import agent

    rtc = pytest.importorskip("livekit.rtc")
    assignment = next(iter((await snapshot([room])).values()))
    handlers = {}
    fake = Mock()
    fake.on.side_effect = lambda event, callback=None: (
        callback or (lambda fn: handlers.setdefault(event, fn))
    )
    fake.remote_participants = {}
    fake.disconnect = AsyncMock()

    fake.local_participant.publish_data = AsyncMock()

    async def connect(*args):
        for speaker in list(assignment.identities)[:microphones]:
            handlers["track_subscribed"](
                SimpleNamespace(kind=rtc.TrackKind.KIND_AUDIO, sid="mic " + speaker),
                SimpleNamespace(source=rtc.TrackSource.SOURCE_MICROPHONE),
                SimpleNamespace(identity=speaker),
            )

    fake.connect = connect
    monkeypatch.setattr(rtc, "Room", lambda: fake)
    monkeypatch.setattr(rtc, "AudioStream", OpenMicrophone)
    monkeypatch.setattr(agent.TranscriptionRoomSession, "process_live", process_live)
    return await asyncio.wait_for(
        agent.run_livekit_room_agent(
            room_id=str(assignment.room_id),
            session_id=str(assignment.session_id),
            elapsed_ms=assignment.elapsed_ms,
            speakers=assignment.identities,
            next_seq={},
            config=replace(
                TranscriptionConfig.from_env(),
                livekit_api_key=uuid4().hex,
                livekit_api_secret=uuid4().hex,
            ),
            **{
                "primary_adapter": Mock(live_streaming=True),
                "transcript_sink": Mock(),
                **options,
            },
        ),
        timeout=4,
    )


@pytest.mark.asyncio
async def test_times_count_from_the_start_of_the_debate(monkeypatch, room):
    times = []
    stop = asyncio.Event()

    async def process_live(self, speaker, stance, sid, chunks, now_ms):
        times.append(now_ms())
        stop.set()

    room["elapsed_ms"] = 14_000
    await run_agent(monkeypatch, room, process_live, stop_event=stop)
    assert len(times) == 1 and 14_000 <= times[0] < 15_000


@pytest.mark.asyncio
async def test_a_room_job_ends_when_it_needs_a_restart(monkeypatch, room):
    async def process_live(self, *args):
        self.needs_restart.set()

    await run_agent(monkeypatch, room, process_live)


@pytest.mark.asyncio
async def test_a_restart_lets_the_other_microphone_finish(monkeypatch, room):
    first, second = (speaker["user_id"] for speaker in room["speakers"])
    finished = []

    async def process_live(self, speaker, stance, sid, chunks, now_ms):
        if speaker == first:
            await asyncio.sleep(0.02)
            self.needs_restart.set()  # Its line came just after the end.
            return
        async for _ in chunks:
            pass
        await asyncio.sleep(0.05)  # The provider writes its last line.
        finished.append(speaker)

    await run_agent(monkeypatch, room, process_live, microphones=2)
    assert finished == [second]


@pytest.mark.asyncio
async def test_a_buffered_line_that_cannot_be_saved_restarts_the_room_job(
    monkeypatch, room
):
    from unittest.mock import AsyncMock, Mock

    from app.adapters.stt import STTEvent

    async def heard():
        yield STTEvent(text="hello", is_final=True, words=[], confidence=None)

    stream = Mock(send_audio=AsyncMock(), close=AsyncMock(), events=heard)
    adapter = Mock(live_streaming=False, open_stream=AsyncMock(return_value=stream))
    sink = Mock(save_final_segment=AsyncMock(side_effect=ConnectionError("offline")))
    # Four seconds of a loud tone: one full window.
    monkeypatch.setattr(OpenMicrophone, "sound", b"\x00\x10" * 64_000)
    await run_agent(
        monkeypatch, room, None, primary_adapter=adapter, transcript_sink=sink
    )
    sink.save_final_segment.assert_awaited_once()


@pytest.mark.asyncio
async def test_a_stopped_room_job_lets_the_microphone_finish(monkeypatch, room):
    stop = asyncio.Event()
    finished = []

    async def process_live(self, speaker, stance, sid, chunks, now_ms):
        async for _ in chunks:
            stop.set()
        await asyncio.sleep(0.05)  # The provider writes its last line.
        finished.append(speaker)

    await run_agent(monkeypatch, room, process_live, stop_event=stop)
    assert finished == [room["speakers"][0]["user_id"]]


@pytest.mark.asyncio
async def test_a_stopped_room_job_does_not_wait_for_ever(monkeypatch, room):
    from workers.transcription import agent

    monkeypatch.setattr(agent, "LAST_LINES_S", 0.05)
    stop = asyncio.Event()
    cancelled = []

    async def process_live(self, *args):
        stop.set()
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            cancelled.append(True)
            raise

    await run_agent(monkeypatch, room, process_live, stop_event=stop)
    assert cancelled == [True]


@pytest.mark.asyncio
async def test_an_ending_room_finishes_its_stream_and_is_not_started_again(
    monkeypatch, room
):
    live = await snapshot([room])
    ending = await snapshot([dict(room, status="ENDING")])
    saved = []

    async def agent(*, stop_event, **kwargs):
        await stop_event.wait()
        await asyncio.sleep(0.015)
        saved.append("last sentence")

    polls = [live, live, ending, ending, ending, ending, ending, ending]
    assert await supervise(monkeypatch, polls, agent=agent) == (1, 0)
    assert saved == ["last sentence"]


@pytest.mark.asyncio
async def test_no_job_starts_for_a_room_that_is_already_ending(monkeypatch, room):
    ending = await snapshot([dict(room, status="ENDING")])
    assert ending
    assert await supervise(monkeypatch, [ending, ending]) == (0, 0)


@pytest.mark.asyncio
async def test_a_joined_room_is_no_longer_interrupted(monkeypatch, room):
    interrupted = {"room"}

    async def process_live(self, *args):
        self.needs_restart.set()

    await run_agent(monkeypatch, room, process_live, interrupted=interrupted)
    assert interrupted == set()


@pytest.mark.asyncio
async def test_the_next_poll_names_a_room_without_a_connection(monkeypatch, room):
    valid = await snapshot([room])
    asked = []

    async def agent(*, interrupted, **kwargs):
        interrupted.add("mic")
        await asyncio.sleep(0.015)
        interrupted.discard("mic")
        await asyncio.Event().wait()

    await supervise(monkeypatch, [valid] * 6, agent=agent, asked=asked)
    assert asked[0] == set() and asked[1] == set(valid)
    assert asked[-1] == set()


@pytest.mark.asyncio
async def test_a_room_that_cannot_be_joined_is_named_too(monkeypatch, room):
    valid = await snapshot([room])
    asked = []

    async def agent(**kwargs):
        raise ConnectionError("LiveKit refused")

    await supervise(monkeypatch, [valid, valid, {}, {}], agent=agent, asked=asked)
    assert asked[1] == set(valid)
    assert asked[-1] == set()  # A room that is gone is not named for ever.


@pytest.mark.asyncio
async def test_interrupted_rooms_are_sent_to_the_api():
    first, second = uuid4(), uuid4()

    def respond(request):
        assert request.url.params.get_list("interrupted") == [str(first), str(second)]
        return httpx.Response(200, json=[])

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        await fetch_assignments(client, TranscriptionConfig.from_env(), [first, second])


@pytest.mark.asyncio
async def test_livekit_only_subscribes_to_assigned_microphones(monkeypatch, room):
    from dataclasses import replace
    from types import SimpleNamespace
    from unittest.mock import AsyncMock, Mock

    from workers.transcription.agent import run_livekit_room_agent

    rtc = pytest.importorskip("livekit.rtc")
    assignment = next(iter((await snapshot([room])).values()))
    first, second = assignment.identities

    def participant(identity, source):
        pub = SimpleNamespace(source=source, set_subscribed=Mock())
        return SimpleNamespace(identity=identity, track_publications={"track": pub})

    mic = rtc.TrackSource.SOURCE_MICROPHONE
    people = [
        participant(first, mic),
        participant(second, mic),
        participant(str(uuid4()), mic),
        participant(first, rtc.TrackSource.SOURCE_SCREENSHARE_AUDIO),
    ]
    fake = Mock()
    fake.on.side_effect = lambda event, callback=None: callback or (lambda fn: fn)
    fake.remote_participants = dict(enumerate(people))
    fake.connect = AsyncMock()
    fake.disconnect = AsyncMock()
    monkeypatch.setattr(rtc, "Room", lambda: fake)
    stop = asyncio.Event()
    stop.set()
    config = replace(
        TranscriptionConfig.from_env(),
        livekit_api_key=uuid4().hex,
        livekit_api_secret=uuid4().hex,
    )
    await run_livekit_room_agent(
        room_id=str(assignment.room_id),
        session_id=str(assignment.session_id),
        elapsed_ms=assignment.elapsed_ms,
        speakers=assignment.identities,
        next_seq={first: 1, second: 1},
        config=config,
        primary_adapter=Mock(),
        transcript_sink=Mock(),
        stop_event=stop,
    )
    assert not fake.connect.await_args.args[2].auto_subscribe
    assert [
        person.track_publications["track"].set_subscribed.called for person in people
    ] == [True, True, False, False]
    fake.disconnect.assert_awaited_once()
