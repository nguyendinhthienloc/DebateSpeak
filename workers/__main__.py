"""Container entrypoint (`python -m workers`) serving the worker health probe on :8001."""

import asyncio
import json
import logging
import signal
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from workers.health import get_worker_status
from workers.transcription.config import TranscriptionConfig

logger = logging.getLogger(__name__)


class HealthHandler(BaseHTTPRequestHandler):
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
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    config = TranscriptionConfig.from_env()
    server = ThreadingHTTPServer(("0.0.0.0", config.worker_health_port), HealthHandler)

    from workers.transcription.runtime import supervise

    loop = asyncio.new_event_loop()
    stop = asyncio.Event()

    def _shutdown(_signum: int, _frame: object) -> None:
        loop.call_soon_threadsafe(stop.set)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    logger.info(
        "DebateSpeak worker health endpoint listening on :%d", config.worker_health_port
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        loop.run_until_complete(supervise(config, stop))
    finally:
        server.shutdown()
        server.server_close()
        loop.run_until_complete(loop.shutdown_asyncgens())
        loop.close()


if __name__ == "__main__":
    main()
