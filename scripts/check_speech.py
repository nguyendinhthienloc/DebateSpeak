"""Run synthetic speech integration tests without using a personal .env or microphone."""

import argparse
import os
import re
import secrets
import subprocess
import sys
from contextlib import ExitStack
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rtc",
        action="store_true",
        help="Use temporary local LiveKit and PostgreSQL 16 containers.",
    )
    args = parser.parse_args()
    env = os.environ.copy()
    env["ANALYSIS_SERVICE_URL"] = ""
    env["ANALYSIS_SERVICE_TOKEN"] = ""
    env["STT_API_KEY"] = ""
    command = [
        "mvnw.cmd" if os.name == "nt" else "./mvnw",
        "test",
        "-Dtest=SpeechIntegrationTests,AccessControlTests,PostDebateTests",
        f"-Dspeech.python={sys.executable}",
    ]
    api = ROOT / "api" / "authify"
    if os.name == "nt":
        command[0] = str(api / command[0])

    with ExitStack() as cleanup:

        def start(*parameters):
            cid = subprocess.check_output(
                ["docker", "run", "--rm", "-d", *parameters], env=env, text=True
            ).strip()
            if not re.fullmatch("[0-9a-f]{64}", cid):
                raise RuntimeError("Expected a Docker container ID")
            cleanup.callback(
                subprocess.run,
                ["docker", "stop", cid],
                check=False,
                stdout=subprocess.DEVNULL,
            )
            return cid

        if args.rtc:
            env["POSTGRES_PASSWORD"] = secrets.token_urlsafe(32)
            database = start(
                "-p",
                "127.0.0.1::5432",
                "-e",
                "POSTGRES_PASSWORD",
                "-e",
                "POSTGRES_DB=speech_test",
                "postgres:16-alpine",
            )
            port = int(
                subprocess.check_output(["docker", "port", database, "5432"], text=True)
                .strip()
                .split(":")[-1]
            )
            start(
                "-p",
                "127.0.0.1:7880:7880",
                "-p",
                "127.0.0.1:7881:7881",
                "-p",
                "127.0.0.1:7882:7882/udp",
                "livekit/livekit-server:latest",
                "--dev",
                "--bind",
                "0.0.0.0",
                "--node-ip",
                "127.0.0.1",
            )
            env["LIVEKIT_URL"] = "ws://127.0.0.1:7880"
            compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
            for key in ("LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"):
                default = re.search(
                    re.escape("$" + "{" + key + ":-") + r"([^}]+)", compose
                )
                if not default:
                    raise RuntimeError("Missing local development setting " + key)
                env[key] = default.group(1)
            command += [f"-Dspeech.pgPort={port}", "-Dspeech.rtc=true"]
        subprocess.run(command, cwd=api, env=env, check=True)


if __name__ == "__main__":
    main()
