"""Reads the lines of a prompt in the same way for every AI role."""


def prompt_lines(payload):
    """Coaches get `segments` with stored ids. The others get `turns` with short ids."""
    if "segments" in payload:
        return payload["segments"]
    return [
        {"segment_id": line["id"], "speaker_id": turn["speaker"], "text": line["text"]}
        for turn in payload["turns"]
        for line in turn["lines"]
    ]
