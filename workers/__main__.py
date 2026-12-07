"""Container entrypoint (`python -m workers`) serving the worker health probe on :8001."""

import json
import logging
import signal
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

from workers.health import get_worker_status
from workers.transcription.config import TranscriptionConfig

logger = logging.getLogger(__name__)


class _HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler interface
        if self.path != "/health":
            self.send_response(404)
            self.end_headers()
            return
        body = json.dumps(get_worker_status()).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        logger.debug(format, *args)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    config = TranscriptionConfig.from_env()
    server = HTTPServer(("0.0.0.0", config.worker_health_port), _HealthHandler)
    stop_event = threading.Event()

    def _shutdown(_signum: int, _frame: object) -> None:
        stop_event.set()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    logger.info("DebateSpeak worker health endpoint listening on :%d", config.worker_health_port)
    server.serve_forever()


if __name__ == "__main__":
    main()
