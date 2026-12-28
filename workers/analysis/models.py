"""SCRUM-75/76: bounded, attributable analysis input and serializable output."""

import json
import math
from typing import Literal

from app.domain.grounding import FeedbackItem, TranscriptSegment
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    ValidationError,
    field_validator,
    model_validator,
)

CEFR = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
CoachKind = Literal["language", "argument"]
LanguageNoteKind = Literal["GRAMMAR", "VOCABULARY", "CLARITY", "SENTENCE_STRUCTURE"]
ArgumentNoteKind = Literal["STRUCTURE", "REBUTTAL", "EVIDENCE", "RELEVANCE", "FALLACY"]
NoteKind = LanguageNoteKind | ArgumentNoteKind
DimensionName = Literal[
    "GRAMMAR",
    "VOCABULARY",
    "FLUENCY",
    "CLARITY",
    "ARGUMENT_QUALITY",
    "RELEVANCE",
    "EVIDENCE",
    "REASONING",
    "REBUTTAL",
    "COUNTERARGUMENTS",
]


class AnalysisModel(BaseModel):
    model_config = ConfigDict(
        extra="forbid", allow_inf_nan=False, validate_assignment=True
    )


class ProviderModel(AnalysisModel):
    """What the AI returns. An extra field is no reason to refuse the answer."""

    model_config = ConfigDict(extra="ignore")


class AnalysisRequest(AnalysisModel):
    debate_id: str = Field(min_length=1, max_length=200)
    motion: str = Field(default="", max_length=4000)
    participants: tuple[str, str]
    consent: dict[str, bool]
    cefr_levels: dict[str, CEFR]
    sides: dict[str, Literal["FOR", "AGAINST"]] = Field(default_factory=dict)
    segments: tuple[TranscriptSegment, ...] = Field(min_length=2, max_length=2000)
    top_n: int = Field(default=8, ge=1, le=8, strict=True)
    flagged_segment_ids: tuple[str, ...] = ()
    unclear_spans: dict[str, list[tuple[StrictInt, StrictInt]]] = Field(
        default_factory=dict
    )

    @model_validator(mode="before")
    @classmethod
    def exclude_flagged_sources(cls, value):
        if isinstance(value, dict) and value.get("flagged_segment_ids"):
            value = dict(value)
            flagged = set(value["flagged_segment_ids"])
            value["segments"] = [
                segment
                for segment in value.get("segments", [])
                if (
                    segment.get("segment_id")
                    if isinstance(segment, dict)
                    else segment.segment_id
                )
                not in flagged
            ]
        return value

    @field_validator("consent", mode="before")
    @classmethod
    def exact_booleans(cls, value):
        if not isinstance(value, dict) or any(
            type(item) is not bool for item in value.values()
        ):
            raise ValueError("consent must contain explicit booleans")
        return value

    @model_validator(mode="after")
    def authorized_snapshot(self):
        identities = set(self.participants)
        if (
            not self.debate_id.strip()
            or len(identities) != 2
            or any(not speaker.strip() for speaker in identities)
        ):
            raise ValueError("two distinct nonblank participants are required")
        if set(self.consent) != identities or not all(self.consent.values()):
            raise ValueError("explicit consent from both participants is required")
        if set(self.cefr_levels) != identities:
            raise ValueError("one CEFR level per participant is required")
        if not set(self.sides) <= identities:
            raise ValueError("only participants have a side")
        if len({s.segment_id for s in self.segments}) != len(self.segments):
            raise ValueError("segment IDs must be unique")
        if any(
            s.debate_id != self.debate_id
            or s.speaker_id not in identities
            or not s.is_final
            or not s.text.strip()
            or len(s.text) > 20000
            for s in self.segments
        ):
            raise ValueError(
                "only nonempty finalized segments from this debate's participants are allowed"
            )
        if {s.speaker_id for s in self.segments} != identities:
            raise ValueError("both participants need finalized transcript evidence")
        if sum(len(s.text) for s in self.segments) > 200000:
            raise ValueError("transcript exceeds the bounded analysis budget")
        index = {s.segment_id: s for s in self.segments}
        for segment_id, spans in self.unclear_spans.items():
            if segment_id in self.flagged_segment_ids:
                continue
            if segment_id not in index:
                raise ValueError("unclear spans must refer to snapshot segments")
            if any(
                type(start) is not int
                or type(end) is not int
                or not 0 <= start < end <= len(index[segment_id].text)
                for start, end in spans
            ):
                raise ValueError("unclear spans must be bounded character ranges")
        return self


class Evidence(ProviderModel):
    segment_id: str = Field(min_length=1, max_length=200)
    quote: str = Field(min_length=1, max_length=20000)


class CoachItem(ProviderModel):
    speaker_id: str = Field(min_length=1)
    explanation: str = Field(min_length=1, max_length=4000)
    remediation: str = Field(min_length=1, max_length=4000)
    citations: list[Evidence] = Field(min_length=1, max_length=20)
    note_kind: NoteKind | None = None
    frequency: int = Field(default=1, ge=1, le=100, strict=True)
    intelligibility_impact: int = Field(default=1, ge=1, le=5, strict=True)


class ArgumentPoint(ProviderModel):
    point_id: str = Field(default="", max_length=200)
    speaker_id: str = Field(min_length=1)
    quote: Evidence
    outcome: Literal["ANSWERED", "CONCEDED", "NO_ANSWER"]
    answer: Evidence | None = None
    comment: str = Field(default="", max_length=4000)


class CoachDraft(ProviderModel):
    items: list[CoachItem] = Field(max_length=100)
    points: list[ArgumentPoint] = Field(default_factory=list, max_length=100)
    points_assessed: bool = Field(default=False, strict=True)


class LanguageCoachItem(CoachItem):
    note_kind: LanguageNoteKind | None = None


class ArgumentCoachItem(CoachItem):
    note_kind: ArgumentNoteKind | None = None


class LanguageCoachDraft(CoachDraft):
    items: list[LanguageCoachItem] = Field(max_length=100)
    points: list[None] = Field(default_factory=list, max_length=0)
    points_assessed: Literal[False] = False

    @field_validator("points_assessed", mode="before")
    @classmethod
    def language_never_assesses_argument_points(cls, value):
        if type(value) is not bool or value:
            raise ValueError("language coach must set points_assessed to false")
        return value


class ArgumentCoachDraft(CoachDraft):
    items: list[ArgumentCoachItem] = Field(max_length=100)


CoachRejectionReason = Literal[
    "WRONG_TARGET_SPEAKER",
    "EMPTY_EXPLANATION",
    "EMPTY_REMEDIATION",
    "FLAGGED_SEGMENT",
    "NO_CITATIONS",
    "EMPTY_QUOTE",
    "MISSING_SEGMENT",
    "AMBIGUOUS_SEGMENT",
    "WRONG_DEBATE",
    "WRONG_SPEAKER",
    "PARTIAL_SEGMENT",
    "QUOTE_NOT_FOUND",
    "INVALID_CITATION",
    "UNCLEAR_SPAN",
    "NOTE_KIND_MISMATCH",
    "LANGUAGE_POINTS_FORBIDDEN",
    "UNEXPECTED_ANSWER",
    "MISSING_ANSWER",
]


class CoachRejection(AnalysisModel):
    component: Literal["feedback", "point"]
    expected_speaker_id: str
    candidate_index: int = Field(ge=0)
    reason_codes: list[CoachRejectionReason] = Field(min_length=1, max_length=20)


class CoachReport(AnalysisModel):
    feedback: list[FeedbackItem]
    rejected_count: int = Field(ge=0)
    # None marks historical records that only stored the combined total.
    rejected_feedback_count: int | None = Field(default=None, ge=0)
    rejected_point_count: int | None = Field(default=None, ge=0)
    rejections: list[CoachRejection] = Field(default_factory=list, max_length=200)
    rejection_details_truncated: int = Field(default=0, ge=0)
    truncated_count: int = Field(default=0, ge=0)
    note_kinds: dict[str, NoteKind] = Field(default_factory=dict)
    points: list[ArgumentPoint] = Field(default_factory=list)
    points_assessed: bool = False

    @field_validator("feedback", mode="before")
    @classmethod
    def restore_feedback(cls, value):
        if not isinstance(value, list):
            return value
        return [
            FeedbackItem.model_validate_json(json.dumps(item))
            if isinstance(item, dict)
            else item
            for item in value
        ]


class ClaimCandidate(ProviderModel):
    speaker_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)
    quote: str = Field(min_length=1, max_length=20000)
    normalized_text: str = Field(min_length=1, max_length=4000)
    claim_type: Literal["factual", "opinion", "prediction"]
    checkworthiness: float = Field(ge=0, le=1)

    @field_validator("checkworthiness", mode="before")
    @classmethod
    def numeric_rank(cls, value):
        if type(value) not in (int, float) or not math.isfinite(value):
            raise ValueError("checkworthiness must be a finite number")
        return value


class ClaimDraft(ProviderModel):
    claims: list[ClaimCandidate] = Field(max_length=100)

    @field_validator("claims", mode="before")
    @classmethod
    def readable_claims(cls, value):
        """One malformed claim must not lose the others."""
        if not isinstance(value, list):
            return value

        def readable(item):
            try:
                ClaimCandidate.model_validate(item)
            except ValidationError:
                return False
            return True

        return [item for item in value if readable(item)] or value


class DetectedClaim(ClaimCandidate):
    claim_id: str


class ClaimReport(AnalysisModel):
    claims: list[DetectedClaim]
    rejected_count: int = Field(ge=0)


class JudgeScore(ProviderModel):
    speaker_id: str = Field(min_length=1)
    language: float
    argument: float
    evidence: float
    rationale: str = Field(min_length=1, max_length=4000)
    remediation: str = Field(min_length=1, max_length=4000)
    citations: list[Evidence] = Field(min_length=1, max_length=20)
    dimensions: list["DimensionAssessment"] = Field(default_factory=list, max_length=10)

    @field_validator("language", "argument", "evidence", mode="before")
    @classmethod
    def bounded_score(cls, value):
        if type(value) not in (int, float) or not math.isfinite(value):
            raise ValueError("scores must be finite numbers, not strings or booleans")
        return float(max(0, min(100, value)))


class DimensionAssessment(ProviderModel):
    name: DimensionName
    score: float | None
    reason: str = Field(min_length=1, max_length=4000)
    citations: list[Evidence] = Field(default_factory=list, max_length=20)

    @field_validator("score", mode="before")
    @classmethod
    def finite_or_missing(cls, value):
        if value is None:
            return None
        if type(value) not in (int, float) or not math.isfinite(value):
            raise ValueError("dimension scores must be finite numbers or null")
        return float(max(0, min(100, value)))


class DimensionConsensus(AnalysisModel):
    name: DimensionName
    score: float | None
    reason: str
    spread: float | None = None
    contested: bool = False
    # Judges who gave a score. 0 in reports saved before this field.
    assessed_by: int = 0


class JudgeDraft(ProviderModel):
    scores: list[JudgeScore] = Field(min_length=2, max_length=2)


class JudgeAssessment(JudgeDraft):
    judge_id: str


class SpeakerConsensus(AnalysisModel):
    speaker_id: str
    language: float
    argument: float
    evidence: float
    median: float
    spread: float
    contested: bool
    dimensions: list[DimensionConsensus] = Field(default_factory=list)


class ConsensusReport(AnalysisModel):
    assessments: list[JudgeAssessment]
    speakers: list[SpeakerConsensus]


class GroundedText(ProviderModel):
    # May be empty: one bad item is dropped later instead of failing the report.
    text: str = Field(max_length=4000)
    citations: list[Evidence] = Field(default_factory=list, max_length=20)
    note_id: str | None = None


class SpeakerLearningReport(ProviderModel):
    speaker_id: str = Field(min_length=1)
    summary: str = Field(min_length=1, max_length=4000)
    citations: list[Evidence] = Field(min_length=1, max_length=20)
    key_issues: list[GroundedText] = Field(max_length=20)
    recommendations: list[GroundedText] = Field(max_length=10)


class LearningReport(ProviderModel):
    speakers: list[SpeakerLearningReport] = Field(min_length=2, max_length=2)


class GroundingError(ValueError):
    """A provider's assessment cannot be attributed to its claimed source."""
