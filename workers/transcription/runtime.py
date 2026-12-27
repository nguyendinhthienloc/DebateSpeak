"""Reconcile authorized Spring room snapshots with isolated LiveKit jobs."""

import asyncio
import logging
from typing import Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, Field, StrictBool

from workers.health import set_transcription_status
from workers.transcription.agent import ROOM_FAULT, run_livekit_room_agent
from workers.transcription.config import TranscriptionConfig
from workers.transcription.publisher import HttpTranscriptSink
from workers.transcription.stt_providers import build_stt_adapters

logger = logging.getLogger(__name__)

POLL_INTERVAL_S = 1.0
POLL_TIMEOUT_S = 2.0
# How long running rooms go on when the API cannot be asked.
SNAPSHOT_GRACE_S = 5.0


class Seat(BaseModel):
    user_id: UUID
    stance: Literal["AFFIRMATIVE", "NEGATIVE"]
    consent: StrictBool
    input: str
    next_seq: int = Field(strict=True, ge=1)


class Assignment(BaseModel):
    room_id: UUID
    session_id: UUID
    status: str
    elapsed_ms: int = Field(strict=True, ge=0)
    speakers: tuple[Seat, Seat]

    @property
    def authorized(self):
        a, b = self.speakers
        return (
            self.status in ("LIVE", "ENDING")
            and a.user_id != b.user_id
            and a.stance != b.stance
            and all(s.consent and s.input == "VOICE" for s in self.speakers)
        )

    @property
    def identities(self):
        return {str(s.user_id): s.stance for s in self.speakers}


async def fetch_assignments(client, config, interrupted=()):
    async with asyncio.timeout(POLL_TIMEOUT_S):
        response = await client.get(
            config.api_base_url + "/internal/transcription/rooms",
            params={"interrupted": [str(room_id) for room_id in interrupted]},
            headers={
                "X-Internal-Secret": config.internal_worker_secret,
                "Cache-Control": "no-store",
            },
        )
        response.raise_for_status()
        rows = response.json()
        if not isinstance(rows, list):
            raise ValueError("Expected a list of assignments")
        assignments = [Assignment.model_validate(row) for row in rows]
        if len({a.room_id for a in assignments}) != len(rows):
            raise ValueError("Conflicting room assignments")
        return {a.room_id: a for a in assignments if a.authorized}


def unreachable(exc):
    """No answer, or a server in trouble: the last snapshot may still hold."""
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code >= 500
    return isinstance(exc, (httpx.TransportError, TimeoutError))


async def reconcile(jobs, wanted, launch):
    retired = []
    for key, (old, task) in list(jobs.items()):
        new = wanted.get(key)
        if (
            task.done()
            or not new
            or (old.session_id, old.identities) != (new.session_id, new.identities)
        ):
            del jobs[key]
            task.cancel()
            retired.append(task)
    if retired:
        for result in await asyncio.gather(*retired, return_exceptions=True):
            if isinstance(result, Exception):
                logger.error("Room worker failed (%s)", type(result).__name__)
    for key, room in wanted.items():
        if key not in jobs and room.status == "LIVE":
            jobs[key] = room, asyncio.create_task(launch(room))


async def supervise(config: TranscriptionConfig, stop: asyncio.Event):
    if not config.stt_provider:
        set_transcription_status("disabled")
        logger.info("STT disabled. Serving health only.")
        await stop.wait()
        return
    if not all(
        (
            config.internal_worker_secret,
            config.livekit_url,
            config.livekit_api_key,
            config.livekit_api_secret,
        )
    ):
        raise ValueError("Missing internal worker or LiveKit configuration")
    primary, fallback = build_stt_adapters(config)
    sink = HttpTranscriptSink(
        api_base_url=config.api_base_url, internal_secret=config.internal_worker_secret
    )

    interrupted: dict[UUID, set[str]] = {}  # What is broken in each room now.
    endings: dict[UUID, asyncio.Event] = {}  # Tells a running room to finish.

    async def launch(room):
        faults = interrupted.setdefault(room.room_id, set())
        ending = endings[room.room_id] = asyncio.Event()
        try:
            await run_livekit_room_agent(
                room_id=str(room.room_id),
                session_id=str(room.session_id),
                elapsed_ms=room.elapsed_ms,
                speakers=room.identities,
                next_seq={str(s.user_id): s.next_seq for s in room.speakers},
                config=config,
                primary_adapter=primary,
                fallback_adapter=fallback,
                transcript_sink=sink,
                stop_event=ending,
                interrupted=faults,
            )
        except Exception:
            faults.add(ROOM_FAULT)
            raise
        finally:
            del endings[room.room_id]

    set_transcription_status("starting")
    jobs = {}
    loop = asyncio.get_running_loop()
    good_at = loop.time()
    async with httpx.AsyncClient(trust_env=False) as client:
        try:
            while not stop.is_set():
                try:
                    wanted = await fetch_assignments(
                        client,
                        config,
                        [key for key, faults in interrupted.items() if faults],
                    )
                    for key in interrupted.keys() - wanted.keys():
                        del interrupted[key]
                    good_at = loop.time()
                    set_transcription_status("assigned" if wanted else "idle")
                except (
                    httpx.HTTPError,
                    TimeoutError,
                    ValueError,
                ) as exc:
                    logger.warning(
                        "No authoritative room snapshot (%s)", type(exc).__name__
                    )
                    set_transcription_status("unavailable")
                    # Running rooms go on for a while. None starts: the snapshot is old.
                    recent = loop.time() - good_at < SNAPSHOT_GRACE_S
                    wanted = None if unreachable(exc) and recent else {}
                if stop.is_set():
                    break
                if wanted is not None:
                    for key, room in wanted.items():
                        if room.status == "ENDING" and key in endings:
                            endings[key].set()
                    await reconcile(jobs, wanted, launch)
                try:
                    await asyncio.wait_for(stop.wait(), timeout=POLL_INTERVAL_S)
                except TimeoutError:
                    continue
        finally:
            await reconcile(jobs, {}, launch)
            set_transcription_status("disabled")
