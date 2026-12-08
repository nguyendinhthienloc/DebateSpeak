"""Manual run on one claim (TC-08-01-11): python -m workers.analysis.fact_check "claim text"."""

import asyncio
import sys

from .config import adapters_from_env
from .contract import ClaimInput
from .stage import check_claims


def main(argv: list[str]) -> int:
    if len(argv) != 1 or not argv[0].strip():
        print(
            'usage: python -m workers.analysis.fact_check "claim text"', file=sys.stderr
        )
        return 2
    text = argv[0].strip()
    search, llm, demo = adapters_from_env()
    claim = ClaimInput(
        claim_id="cli-1", speaker_id="cli", quote=text, normalized_text=text
    )
    report = asyncio.run(check_claims([claim], search=search, llm=llm, demo=demo))
    print(report.model_dump_json(indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
