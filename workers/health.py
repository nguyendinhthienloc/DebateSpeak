"""Process liveness and transcription control-plane state."""

_transcription = "disabled"


def set_transcription_status(value: str) -> None:
    global _transcription
    _transcription = value


def get_worker_status() -> dict[str, str]:
    return {
        "status": "ready",
        "service": "debatespeak-worker",
        "transcription": _transcription,
    }
