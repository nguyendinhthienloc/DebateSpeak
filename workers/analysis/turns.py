"""Whole turns and short ids for the AI prompts. Stored lines keep their own ids."""

from itertools import groupby

from pydantic import BaseModel

from .models import AnalysisRequest

TURNS = (
    "The transcript is a list of turns. A turn has its speaker, the side they argue for when "
    "it is known, and its lines. Read a turn as one text. To cite, give the id of one line as "
    "segment_id and a quote from that line only. Use speaker letters and line ids only in the "
    "id fields; in other text say 'the speaker' and 'the other speaker'."
)


def prompt_turns(request: AnalysisRequest) -> tuple[list[dict], dict[str, str]]:
    """The turns to send, and a map from the short ids in them to the real ones."""
    ids = dict(zip("AB", request.participants, strict=True))
    ids.update({f"s{n}": s.segment_id for n, s in enumerate(request.segments, 1)})
    turns = []
    numbered = enumerate(request.segments, 1)
    for speaker, group in groupby(numbered, key=lambda pair: pair[1].speaker_id):
        turn = {"speaker": "AB"[request.participants.index(speaker)]}
        if speaker in request.sides:
            turn["side"] = request.sides[speaker]
        turn["lines"] = [{"id": f"s{n}", "text": s.text} for n, s in group]
        turns.append(turn)
    return turns, ids


def shorten_ids(value, ids: dict[str, str]):
    """The same data with the short ids in place of the real ones."""
    short = {real: key for key, real in ids.items()}

    def visit(node):
        if isinstance(node, dict):
            return {visit(key): visit(item) for key, item in node.items()}
        if isinstance(node, list | tuple):
            return [visit(item) for item in node]
        return short.get(node, node) if isinstance(node, str) else node

    return visit(value)


def restore_ids(
    draft: BaseModel, ids: dict[str, str], request: AnalysisRequest
) -> BaseModel:
    """Put the real ids back. A quote with a wrong line id moves to the only line of
    that speaker that has it; without exactly one, the quote check rejects it later."""

    def line_of(speaker, segment_id, quote):
        matches = [
            s.segment_id
            for s in request.segments
            if s.speaker_id == speaker and quote in s.text
        ]
        return matches[0] if len(matches) == 1 else segment_id

    def visit(node, speaker=None):
        if isinstance(node, list):
            for item in node:
                visit(item, speaker)
        if not isinstance(node, BaseModel):
            return
        fields = type(node).model_fields
        if "speaker_id" in fields:
            letter = node.speaker_id.removeprefix("Speaker ")
            speaker = node.speaker_id = ids.get(letter, node.speaker_id)
        if "segment_id" in fields:
            real = ids.get(node.segment_id, node.segment_id)
            node.segment_id = line_of(speaker, real, node.quote)
        for name in fields:
            visit(getattr(node, name), speaker)

    visit(draft)
    return draft
