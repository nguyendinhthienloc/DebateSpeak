"""Cleaning of untrusted search results before they reach a prompt or the output."""

import html
import re

from .contract import Source

SNIPPET_MAX = 1000
TITLE_MAX = 200

_BLOCKS = re.compile(r"<(script|style)\b[^>]*>.*?</\1\s*>", re.IGNORECASE | re.DOTALL)
_TAGS = re.compile(r"<[^>]*>")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
_DELIMITERS = re.compile(r"<{3,}|>{3,}")
_SPACE = re.compile(r"\s+")
_URL = re.compile(r"https?://\S+", re.IGNORECASE)


def clean_text(text: str | None, limit: int) -> str:
    """Strips script/style blocks, tags, entities, control characters and delimiter text; caps length."""
    if not text:
        return ""
    value = _BLOCKS.sub(" ", text)
    value = _TAGS.sub(" ", value)
    value = html.unescape(value)
    value = _TAGS.sub(" ", value)  # tags that were entity-encoded
    value = _CONTROL.sub(" ", value)
    value = _DELIMITERS.sub(" ", value)
    value = _SPACE.sub(" ", value).strip()
    return value[:limit].rstrip()


def clean_source(
    url: str | None, title: str | None, snippet: str | None
) -> Source | None:
    """A cleaned source, or None when the URL is not a plain http(s) URL."""
    url = (url or "").strip()
    if not _URL.fullmatch(url):
        return None
    return Source(
        url=url,
        title=clean_text(title, TITLE_MAX) or url,
        snippet=clean_text(snippet, SNIPPET_MAX),
    )
