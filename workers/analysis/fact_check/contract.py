"""Input and output shapes of the fact-check stage. See README.md in this package."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Verdict = Literal[
    "Supported",
    "Partially Supported",
    "Contradicted",
    "Insufficient Evidence",
    "Not Verifiable",
]
ClaimType = Literal["factual", "opinion", "prediction"]


class ClaimInput(BaseModel):
    """One claim from the Claim Detector. `quote` is verbatim transcript text."""

    model_config = ConfigDict(extra="forbid")

    claim_id: str = Field(min_length=1)
    speaker_id: str = Field(min_length=1)
    quote: str = Field(min_length=1)
    normalized_text: str = Field(min_length=1)
    claim_type: ClaimType = "factual"


class Source(BaseModel):
    """A search result after cleaning. The URL always comes from the search provider."""

    model_config = ConfigDict(extra="forbid")

    url: str
    title: str
    snippet: str


class ClaimResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    claim_id: str
    speaker_id: str
    quote: str
    status: Literal["checked", "not_selected"]
    verdict: Verdict
    contested: bool = False
    evaluator_verdict: Verdict | None = None
    skeptic_verdict: Verdict | None = None
    evaluator_rationale: str | None = None
    skeptic_rationale: str | None = None
    rationale: str
    reason: str | None = None
    sources: list[Source] = Field(default_factory=list)


class FactCheckReport(BaseModel):
    """`demo` is true when a fake provider ran: the results are not a real check."""

    model_config = ConfigDict(extra="forbid")

    demo: bool
    results: list[ClaimResult]


class Assessment(BaseModel):
    """What the Evidence Evaluator and the Skeptic each return (LLM JSON schema)."""

    model_config = ConfigDict(extra="ignore")

    verdict: Verdict
    rationale: str = Field(min_length=1)
    cited_urls: list[str] = Field(default_factory=list)
