"""Offline worker-to-Spring acceptance run, launched by SpeechIntegrationTests."""

import asyncio
import json
import os
import struct
from uuid import UUID, uuid4

import httpx
from websockets.asyncio.server import serve

from workers.transcription.agent import TranscriptionRoomSession
from workers.transcription.config import TranscriptionConfig
from workers.transcription.publisher import HttpTranscriptSink, InMemoryCaptionTransport
from workers.transcription.runtime import fetch_assignments
from workers.transcription.stt_providers import DeepgramLiveAdapter
from workers.transcription.vad import FRAME_SAMPLES


async def recognize(socket):
    """Use distinct synthetic amplitudes to test speaker attribution without human audio."""
    frame = await socket.recv()
    text = {2000: "First argument.", 4000: "Second argument."}[
        struct.unpack_from("<h", frame)[0]
    ]
    event = {
        "type": "Results",
        "is_final": False,
        "channel": {
            "alternatives": [
                {
                    "transcript": text,
                    "words": [
                        {
                            "word": text.split()[0],
                            "start": 0,
                            "end": 0.02,
                            "confidence": 0.55,
                        }
                    ],
                }
            ]
        },
    }
    await socket.send(json.dumps(event))
    assert json.loads(await socket.recv()) == {"type": "CloseStream"}
    event["is_final"] = event["speech_final"] = True
    await socket.send(json.dumps(event))


async def audio(amplitude):
    yield struct.pack("<h", amplitude) * FRAME_SAMPLES


async def main():
    config = TranscriptionConfig.from_env()
    room = UUID(os.environ["TEST_ROOM"])
    headers = {"Authorization": "Bearer " + os.environ["TEST_BEARER"]}
    path = f"{config.api_base_url}/rooms/{room}"
    async with (
        httpx.AsyncClient(trust_env=False) as client,
        serve(recognize, "127.0.0.1", 0) as listener,
    ):
        assignment = (await fetch_assignments(client, config))[room]
        a, b = assignment.identities
        sink = HttpTranscriptSink(
            api_base_url=config.api_base_url,
            internal_secret=config.internal_worker_secret,
        )
        captions = InMemoryCaptionTransport()
        port = listener.sockets[0].getsockname()[1]

        def session(snapshot):
            worker = TranscriptionRoomSession(
                room_id=str(room),
                session_id=str(snapshot.session_id),
                primary_adapter=DeepgramLiveAdapter(
                    uuid4().hex, base_url=f"ws://127.0.0.1:{port}"
                ),
                transcript_sink=sink,
                caption_transport=captions,
            )
            worker.publisher.resume(
                {str(s.user_id): s.next_seq for s in snapshot.speakers}
            )
            return worker

        worker = session(assignment)
        await asyncio.gather(
            worker.process_live(
                a, assignment.identities[a], "track-a", audio(2000), lambda: 232
            ),
            worker.process_live(
                b, assignment.identities[b], "track-b", audio(4000), lambda: 132
            ),
        )
        assert worker.status == "ACTIVE"
        await worker.close()
        updated = (await fetch_assignments(client, config))[room]
        assert [s.next_seq for s in updated.speakers] == [2, 2]
        resumed = session(updated)
        await resumed.process_live(
            a, updated.identities[a], "new-track", audio(2000), lambda: 332
        )
        assert resumed.status == "ACTIVE"
        await resumed.close()
        assert len(captions.messages) == 6
        assert {(m.user_id, m.segment) for m in captions.messages if m.final} == {
            (a, 1),
            (b, 1),
            (a, 2),
        }
        assert (
            await client.get(path + "/turns", headers=headers)
        ).raise_for_status().json()["turns"] == []
        (
            await client.post(path + "/end", headers=headers, json={"reason": "MANUAL"})
        ).raise_for_status()
        assert (await fetch_assignments(client, config))[room].status == "ENDING"
        result = (
            (await client.get(path + "/transcript", headers=headers))
            .raise_for_status()
            .json()
        )
        assert [
            (line["user_id"], line["text"], line["at_ms"]) for line in result["lines"]
        ] == [
            (b, "Second argument.", 100),
            (a, "First argument.", 200),
            (a, "First argument.", 300),
        ]
        assert all(
            line["source"] == "SPOKEN" and line["unclear"] for line in result["lines"]
        )
        assert len({line["id"] for line in result["lines"]}) == 3


if __name__ == "__main__":
    asyncio.run(main())
