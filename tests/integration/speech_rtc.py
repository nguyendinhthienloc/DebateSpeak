"""Loopback-only two-speaker LiveKit test with synthetic tones and a local STT double."""

import asyncio
import json
import math
import os
import struct
from uuid import UUID, uuid4

import httpx
from livekit import rtc
from websockets.asyncio.server import serve

from workers.transcription.agent import run_livekit_room_agent
from workers.transcription.config import TranscriptionConfig
from workers.transcription.publisher import HttpTranscriptSink
from workers.transcription.runtime import fetch_assignments
from workers.transcription.stt_providers import DeepgramLiveAdapter


async def recognize(socket):
    # Classify the incoming tone by zero crossings after Opus transcoding.
    samples = []
    async for frame in socket:
        if isinstance(frame, str):
            break
        if samples is None:
            continue
        values = struct.unpack("<512h", frame)
        if max(values) < 500:
            continue
        samples.extend(values)
        if len(samples) < 4096:
            continue
        crossings = sum(x < 0 <= y for x, y in zip(samples, samples[1:], strict=False))
        text = "low." if crossings < 170 else "high."
        for final in (False, True):
            await socket.send(
                json.dumps(
                    {
                        "type": "Results",
                        "is_final": final,
                        "speech_final": final,
                        "channel": {
                            "alternatives": [
                                {
                                    "transcript": text,
                                    "words": [
                                        {
                                            "word": text,
                                            "start": 0.01,
                                            "end": 0.25,
                                            "confidence": 0.95,
                                        }
                                    ],
                                }
                            ]
                        },
                    }
                )
            )
        samples = None


async def publish(room, frequency, stop):
    source = rtc.AudioSource(16000, 1, queue_size_ms=100)
    track = rtc.LocalAudioTrack.create_audio_track("synthetic", source)
    options = rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE)
    await room.local_participant.publish_track(track, options)
    try:
        frame = struct.pack(
            "<320h",
            *(
                int(11000 * math.sin(2 * math.pi * frequency * n / 16000))
                for n in range(320)
            ),
        )
        while not stop.is_set():
            await source.capture_frame(rtc.AudioFrame(frame, 16000, 1, 320))
    finally:
        await source.aclose()


async def main():
    config = TranscriptionConfig.from_env()
    assert config.livekit_url == "ws://127.0.0.1:7880"
    room_id = UUID(os.environ["TEST_ROOM"])
    path = f"{config.api_base_url}/rooms/{room_id}"
    stop = asyncio.Event()
    peers = [rtc.Room(), rtc.Room()]
    captions = [[], []]
    tasks = []
    async with (
        httpx.AsyncClient(trust_env=False) as client,
        serve(recognize, "127.0.0.1", 0) as listener,
    ):
        assignment = (await fetch_assignments(client, config))[room_id]
        a, b = assignment.identities
        try:
            for index, key in enumerate(("TEST_BEARER", "TEST_OTHER")):
                header = {"Authorization": "Bearer " + os.environ[key]}
                token = (
                    (await client.post(path + "/token", headers=header))
                    .raise_for_status()
                    .json()
                )
                assert token["url"] == config.livekit_url

                def receive(packet, target=captions[index]):
                    if packet.topic == "caption":
                        target.append(json.loads(packet.data))

                peers[index].on("data_received", receive)
                await peers[index].connect(config.livekit_url, token["token"])
            port = listener.sockets[0].getsockname()[1]
            tasks.append(
                asyncio.create_task(
                    run_livekit_room_agent(
                        room_id=str(room_id),
                        session_id=str(assignment.session_id),
                        elapsed_ms=assignment.elapsed_ms,
                        config=config,
                        speakers=assignment.identities,
                        next_seq={a: 1, b: 1},
                        stop_event=stop,
                        primary_adapter=DeepgramLiveAdapter(
                            uuid4().hex, base_url=f"ws://127.0.0.1:{port}"
                        ),
                        transcript_sink=HttpTranscriptSink(
                            api_base_url=config.api_base_url,
                            internal_secret=config.internal_worker_secret,
                        ),
                    )
                )
            )
            for peer, freq in zip(peers, (300, 1200), strict=True):
                tasks.append(asyncio.create_task(publish(peer, freq, stop)))
            latest = assignment
            for _ in range(180):
                await asyncio.sleep(0.1)
                for task in tasks:
                    if task.done():
                        task.result()
                        raise AssertionError("RTC task stopped early")
                if all(len(rows) >= 4 for rows in captions):
                    latest = (await fetch_assignments(client, config))[room_id]
                    if all(s.next_seq == 2 for s in latest.speakers):
                        break
            assert [len(c) for c in captions] == [4, 4], captions
            for rows in captions:
                assert {(c["user_id"], c["text"], c["final"]) for c in rows} == {
                    (a, "low.", False),
                    (a, "low.", True),
                    (b, "high.", False),
                    (b, "high.", True),
                }
            assert all(len(peer.remote_participants) == 1 for peer in peers)
            # Replace the first peer and its microphone while the other peer stays connected.
            tasks[1].cancel()
            await asyncio.gather(tasks[1], return_exceptions=True)
            await peers[0].disconnect()
            peers[0] = rtc.Room()

            def resumed(packet):
                if packet.topic == "caption":
                    captions[0].append(json.loads(packet.data))

            peers[0].on("data_received", resumed)
            creator = {"Authorization": "Bearer " + os.environ["TEST_BEARER"]}
            fresh = (
                (await client.post(path + "/token", headers=creator))
                .raise_for_status()
                .json()
            )
            await peers[0].connect(config.livekit_url, fresh["token"])
            tasks.append(asyncio.create_task(publish(peers[0], 300, stop)))
            for _ in range(120):
                await asyncio.sleep(0.1)
                if all(len(rows) >= 6 for rows in captions):
                    latest = (await fetch_assignments(client, config))[room_id]
                    if [s.next_seq for s in latest.speakers] == [3, 2]:
                        break
            for rows in captions:
                assert [
                    (c["user_id"], c["segment"], c["text"], c["final"])
                    for c in rows[4:]
                ] == [(a, 2, "low.", False), (a, 2, "low.", True)]
            assert [s.next_seq for s in latest.speakers] == [3, 2]
            (
                await client.post(
                    path + "/end", headers=header, json={"reason": "MANUAL"}
                )
            ).raise_for_status()
            ending = await fetch_assignments(client, config)
            assert ending[room_id].status == "ENDING"
            lines = (
                (await client.get(path + "/transcript", headers=header))
                .raise_for_status()
                .json()["lines"]
            )
            assert len({line["id"] for line in lines}) == 3
            assert len(lines) == 3 and {
                (line["user_id"], line["text"]) for line in lines
            } == {
                (a, "low."),
                (b, "high."),
            }
        finally:
            stop.set()
            print(
                "RTC shutdown. Caption counts", [len(c) for c in captions], flush=True
            )
            await asyncio.gather(*(p.disconnect() for p in peers))
            _, pending = (
                await asyncio.wait(tasks, timeout=6) if tasks else (set(), set())
            )
            for task in pending:
                task.print_stack()
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            assert not pending, "LiveKit teardown stalled"
            print("RTC teardown completed", flush=True)


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(main(), timeout=50))
