"""Environment configuration and hidden-participant LiveKit JWT minting."""

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


@dataclass(frozen=True)
class TranscriptionConfig:
    """Runtime settings read exclusively from environment variables."""

    livekit_url: str
    livekit_api_key: str
    livekit_api_secret: str
    stt_provider: str
    stt_api_key: str
    stt_model: str
    stt_fallback_provider: str
    api_base_url: str
    internal_worker_secret: str
    redis_url: str
    low_confidence_threshold: float = 0.65
    worker_health_port: int = 8001

    @classmethod
    def from_env(cls) -> "TranscriptionConfig":
        raw_threshold = os.environ.get("STT_LOW_CONFIDENCE_THRESHOLD", "0.65")
        raw_port = os.environ.get("WORKER_HEALTH_PORT", "8001")
        return cls(
            livekit_url=os.environ.get("LIVEKIT_URL", "").strip(),
            livekit_api_key=os.environ.get("LIVEKIT_API_KEY", "").strip(),
            livekit_api_secret=os.environ.get("LIVEKIT_API_SECRET", "").strip(),
            stt_provider=os.environ.get("STT_PROVIDER", "").strip().lower(),
            stt_api_key=os.environ.get("STT_API_KEY", "").strip(),
            stt_model=os.environ.get("STT_MODEL", "").strip(),
            stt_fallback_provider=os.environ.get("STT_FALLBACK_PROVIDER", "")
            .strip()
            .lower(),
            api_base_url=os.environ.get(
                "API_BASE_URL", "http://localhost:8000/api/v1"
            ).rstrip("/"),
            internal_worker_secret=os.environ.get("INTERNAL_WORKER_SECRET", "").strip(),
            redis_url=os.environ.get("REDIS_URL", "redis://localhost:6379/0").strip(),
            low_confidence_threshold=float(raw_threshold),
            worker_health_port=int(raw_port),
        )


def build_livekit_worker_token(
    *,
    room_id: str,
    api_key: str,
    api_secret: str,
    identity: str = "debatespeak-transcriber",
    name: str = "DebateSpeak Transcriber",
    ttl_seconds: int = 1800,
    now_epoch: int | None = None,
) -> str:
    """Mint an HS256 LiveKit JWT for a hidden, subscribe-only transcription worker.

    Matches the HS256 claim structure used by RoomService.liveKitToken() in Spring Boot,
    adding `hidden: true` and `canPublish: false` so debaters never see the worker.
    """
    if not room_id.strip():
        raise ValueError("room_id must not be blank")
    if not api_key or not api_secret:
        raise ValueError("LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required")

    iat = int(time.time()) if now_epoch is None else now_epoch
    exp = iat + ttl_seconds

    header = _b64url(
        json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode(
            "utf-8"
        )
    )
    claims = {
        "iss": api_key,
        "sub": identity,
        "name": name,
        "nbf": iat,
        "exp": exp,
        "video": {
            "roomJoin": True,
            "room": room_id,
            "hidden": True,
            "canSubscribe": True,
            "canPublish": False,
            "canPublishData": True,
        },
    }
    payload = _b64url(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(api_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url(sig)}"
