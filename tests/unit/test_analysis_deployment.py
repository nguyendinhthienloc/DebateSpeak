"""Render the real deployment contract without a Docker daemon or credentials."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def compose_command():
    standalone = shutil.which("docker-compose")
    if standalone:
        return [standalone]
    docker = shutil.which("docker")
    if docker:
        return [docker, "compose"]
    pytest.skip("Docker Compose CLI is needed to render the deployment contract")


def render(tmp_path, changes):
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("LLM_", "SEARCH_", "ANALYSIS_", "COMPOSE_"))
    }
    env.update(
        {
            "ANALYSIS_SERVICE_TOKEN": "synthetic-compose-token",
            "LLM_PROVIDER": "openai-compatible",
            "LLM_MODEL": "synthetic-model",
            "LLM_BASE_URL": "https://provider.example",
            "LLM_API_KEY": "synthetic-compose-key",
            "SEARCH_PROVIDER": "tavily",
            "SEARCH_API_KEY": "synthetic-search-key",
        }
    )
    env.update(changes)
    empty_env = tmp_path / "empty.env"
    empty_env.write_text("", encoding="utf-8")
    return subprocess.run(
        [
            *compose_command(),
            "--project-name",
            "analysis-deployment-test",
            "--env-file",
            str(empty_env),
            "-f",
            str(ROOT / "compose.analysis.yml"),
            "config",
            "--format",
            "json",
        ],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


@pytest.mark.parametrize("mode", [None, "", "enabled", "disabled"])
def test_compose_preserves_worker_reasoning_mode_without_exposing_it_to_api(
    tmp_path, mode
):
    changes = {} if mode is None else {"LLM_THINKING_MODE": mode}
    result = render(tmp_path, changes)
    assert result.returncode == 0, result.stderr
    services = json.loads(result.stdout)["services"]
    worker = services["analysis-worker"]["environment"]
    assert worker["LLM_THINKING_MODE"] == (mode or "")
    assert worker["LLM_MODEL"] == "synthetic-model"
    assert worker["LLM_API_KEY"] == "synthetic-compose-key"
    api = services["analysis-service"]["environment"]
    assert "LLM_API_KEY" not in api
    assert "SEARCH_API_KEY" not in api
    assert "LLM_THINKING_MODE" not in api


def test_compose_missing_model_fails_before_deployment(tmp_path):
    result = render(tmp_path, {"LLM_MODEL": ""})
    assert result.returncode != 0
    assert "LLM_MODEL" in result.stderr
