"""Opt-in real Redis/HTTP/ARQ subprocess tests using synthetic provider outputs."""

import asyncio
import os
import secrets
import socket
import subprocess
import sys
from pathlib import Path

import httpx
import pytest
from redis.asyncio import Redis

pytestmark = [
    pytest.mark.asyncio,
    pytest.mark.skipif(
        not os.environ.get("ANALYSIS_REDIS_BINARY"),
        reason="Set ANALYSIS_REDIS_BINARY for real-process test",
    ),
]
ROOT = Path(__file__).resolve().parents[2]


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


async def ready(url, processes):
    async with httpx.AsyncClient() as client:
        for _ in range(200):
            if any(process.poll() is not None for process in processes):
                raise AssertionError("subprocess exited; inspect local test logs")
            try:
                response = await client.get(url)
                if response.status_code in (200, 404):
                    return
            except httpx.HTTPError:
                pass
            await asyncio.sleep(0.1)
    raise AssertionError("subprocess readiness deadline exceeded")


async def test_real_redis_service_worker_provider_persistence_and_private_projection(
    tmp_path,
):
    redis_port, provider_port, service_port = free_port(), free_port(), free_port()
    token = secrets.token_urlsafe(32)
    env = {
        **os.environ,
        "DEBUG": "false",
        "REDIS_URL": f"redis://127.0.0.1:{redis_port}/0",
        "ANALYSIS_SERVICE_TOKEN": token,
        "LLM_PROVIDER": "openai-compatible",
        "LLM_MODEL": "synthetic-process-test",
        "LLM_BASE_URL": f"http://127.0.0.1:{provider_port}/v1",
        "LLM_API_KEY": "",
        "SEARCH_PROVIDER": "",
        "SEARCH_API_KEY": "",
    }
    processes, logs = [], []

    def start(name, args):
        log = (tmp_path / f"{name}.log").open("w", encoding="utf-8")
        logs.append(log)
        process = subprocess.Popen(
            args, cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT
        )
        processes.append(process)
        return process

    redis_args = [
        os.environ["ANALYSIS_REDIS_BINARY"],
        "--bind",
        "127.0.0.1",
        "--port",
        str(redis_port),
        "--dir",
        str(tmp_path),
        "--appendonly",
        "yes",
        "--appendfsync",
        "always",
        "--save",
        "",
    ]
    redis = Redis.from_url(env["REDIS_URL"])
    try:
        server = start("redis", redis_args)
        for _ in range(100):
            try:
                if await redis.ping():
                    break
            except Exception:  # noqa: BLE001 - bounded readiness retry for test subprocess
                await asyncio.sleep(0.1)
        info = await redis.info("server")
        assert info["redis_version"].startswith("7.")
        start(
            "provider",
            [
                sys.executable,
                "-m",
                "uvicorn",
                "tests.fixtures.analysis_provider_stub:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(provider_port),
            ],
        )
        await ready(f"http://127.0.0.1:{provider_port}/openapi.json", processes)
        start(
            "service",
            [
                sys.executable,
                "-m",
                "uvicorn",
                "workers.analysis.service:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(service_port),
            ],
        )
        await ready(f"http://127.0.0.1:{service_port}/openapi.json", processes)
        start(
            "worker",
            [sys.executable, "-m", "arq", "workers.analysis.worker.WorkerSettings"],
        )
        headers = {"Authorization": f"Bearer {token}"}
        snapshot = {
            "debate_id": "process-debate",
            "participants": ["a", "b"],
            "consent": {"a": True, "b": True},
            "cefr_levels": {"a": "A2", "b": "C1"},
            "segments": [
                {
                    "segment_id": f"s-{s}",
                    "debate_id": "process-debate",
                    "speaker_id": s,
                    "text": text,
                    "is_final": True,
                }
                for s, text in (
                    ("a", "He go to school by bus."),
                    ("b", "Frequent buses can reduce traffic."),
                )
            ],
        }
        async with httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{service_port}"
        ) as client:
            assert (
                await client.put(
                    "/internal/analysis/process-job", headers=headers, json=snapshot
                )
            ).status_code == 202
            for _ in range(200):
                response = await client.get(
                    "/internal/analysis/process-job", headers=headers
                )
                record = response.json()
                if record.get("status") == "completed":
                    break
                await asyncio.sleep(0.1)
            assert record["status"] == "completed", record
            assert all(stage["attempts"] == 1 for stage in record["stages"].values())
            assert (
                await client.get("/internal/analysis/process-job")
            ).status_code == 401
            assert (
                await client.get(
                    "/internal/analysis/process-job/feedback?viewer_id=outsider",
                    headers=headers,
                )
            ).status_code == 403
            own = await client.get(
                "/internal/analysis/process-job/feedback?viewer_id=a", headers=headers
            )
            assert own.status_code == 200
            assert own.json()["language"]["status"] == "UNAVAILABLE"
            async with httpx.AsyncClient() as provider:
                await provider.put(
                    f"http://127.0.0.1:{provider_port}/control", json={"delay": 20}
                )
            response = await client.put(
                "/internal/analysis/cancel-job", headers=headers, json=snapshot
            )
            assert response.status_code == 202
            for _ in range(100):
                cancelled = (
                    await client.get("/internal/analysis/cancel-job", headers=headers)
                ).json()
                if cancelled.get("status") == "running":
                    break
                await asyncio.sleep(0.1)
            assert cancelled["status"] == "running"
            response = await client.post(
                "/internal/analysis/cancel-job/cancel",
                headers=headers,
                json={"reason": "consent_revoked"},
            )
            assert response.status_code == 200
            assert (
                await client.post(
                    "/internal/analysis/cancel-job/retry", headers=headers
                )
            ).status_code == 409
            assert (
                await client.delete("/internal/analysis/cancel-job", headers=headers)
            ).status_code == 204
            await asyncio.sleep(0.5)
            assert await redis.get("analysis:job:cancel-job") is None
            server.terminate()
            server.wait(timeout=5)
            await redis.aclose()
            start("redis-restarted", redis_args)
            redis = Redis.from_url(env["REDIS_URL"])
            for _ in range(100):
                try:
                    if await redis.ping():
                        break
                except Exception:  # noqa: BLE001 - bounded restart readiness retry
                    await asyncio.sleep(0.1)
            saved = await redis.get("analysis:job:process-job")
            assert saved is not None  # actual AOF restart, not fakeredis
            response = await client.get(
                "/internal/analysis/process-job", headers=headers
            )
            assert response.status_code == 200
            assert response.json()["status"] == "completed"
    finally:
        await redis.aclose()
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
        for log in logs:
            log.close()
