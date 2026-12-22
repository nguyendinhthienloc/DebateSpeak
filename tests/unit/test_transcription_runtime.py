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


@pytest.mark.asyncio
async def test_snapshot_loss_cancels_room(monkeypatch, room):
    from dataclasses import replace

    from workers.transcription import runtime

    stop = asyncio.Event()
    began = asyncio.Event()
    ended = asyncio.Event()
    valid = await snapshot([room])

    async def poll(client, config):
        if not began.is_set():
            return valid
        raise httpx.ReadTimeout("offline")

    async def agent(**kwargs):
        began.set()
        try:
            await asyncio.Event().wait()
        finally:
            ended.set()
            stop.set()

    monkeypatch.setattr(runtime, "run_livekit_room_agent", agent)
    monkeypatch.setattr(runtime, "fetch_assignments", poll)
    monkeypatch.setattr(runtime, "build_stt_adapters", lambda config: (None, None))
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
    assert began.is_set() and ended.is_set()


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
