import json
from http.server import ThreadingHTTPServer
from threading import Thread
from urllib.error import HTTPError
from urllib.request import urlopen

import pytest
from app.main import app
from fastapi.testclient import TestClient

from workers.__main__ import HealthHandler
from workers.health import get_worker_status

client = TestClient(app)


def test_api_health_endpoint():
    """Verify that the FastAPI /health endpoint returns 200 OK and healthy status."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "debatespeak-api"
    assert "version" in data


def test_worker_status_probe():
    """Verify worker health probe returns ready status."""
    status = get_worker_status()
    assert status["status"] == "ready"
    assert status["service"] == "debatespeak-worker"


def test_worker_process_serves_health():
    """The worker container's /health endpoint returns the worker status."""
    server = ThreadingHTTPServer(("127.0.0.1", 0), HealthHandler)
    Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        with urlopen(f"{base}/health") as response:
            assert response.status == 200
            assert json.load(response) == get_worker_status()
        with pytest.raises(HTTPError) as missing:
            urlopen(f"{base}/other")
        assert missing.value.code == 404
    finally:
        server.shutdown()
        server.server_close()
