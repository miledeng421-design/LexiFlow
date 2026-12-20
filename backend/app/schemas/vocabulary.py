from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LanguageType = Literal["English", "Chinese"]
StatusType = Literal["unfamiliar", "mastered"]
SortOption = Literal["newest", "oldest", "word_asc", "word_desc", "due"]


def _normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def _validate_audio_url(value: str | None) -> str | None:
    cleaned = _normalize_optional_text(value)
    if cleaned is None:
        return None
    if cleaned.startswith("//"):
        cleaned = f"https:{cleaned}"
    if not (cleaned.startswith("http://") or cleaned.startswith("https://")):
        raise ValueError("audio_url must start with http:// or https://")
    return cleaned


class VocabularyCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    word: str = Field(min_length=1, max_length=100)
    translation: str = Field(min_length=1, max_length=255)
    language: LanguageType = "English"
    part_of_speech: str | None = Field(default=None, max_length=50)
    phonetic: str | None = Field(default=None, max_length=100)
    example: str | None = Field(default=None, max_length=2000)
    example_translation: str | None = Field(default=None, max_length=2000)
    audio_url: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator(
        "part_of_speech",
        "phonetic",
        "example",
        "example_translation",
        "notes",
        mode="before",
    )
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return _normalize_optional_text(value)
        return value

    @field_validator("audio_url", mode="before")
    @classmethod
    def check_audio_url(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return _validate_audio_url(value)
        return value


class VocabularyUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    word: str | None = Field(default=None, min_length=1, max_length=100)
    translation: str | None = Field(default=None, min_length=1, max_length=255)
    language: LanguageType | None = None
    part_of_speech: str | None = Field(default=None, max_length=50)
    phonetic: str | None = Field(default=None, max_length=100)
    example: str | None = Field(default=None, max_length=2000)
    example_translation: str | None = Field(default=None, max_length=2000)
    audio_url: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)
    status: StatusType | None = None

    @field_validator(
        "part_of_speech",
        "phonetic",
        "example",
        "example_translation",
        "notes",
        mode="before",
    )
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return _normalize_optional_text(value)
        return value

    @field_validator("audio_url", mode="before")
    @classmethod
    def check_audio_url(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return _validate_audio_url(value)
        return value


class VocabularyStatusUpdate(BaseModel):
    status: StatusType


class VocabularyReviewRequest(BaseModel):
    # Standard SM-2 quality rating:
    # 0-2 = failed recall (Again), 3 = Hard, 4 = Good, 5 = Easy
    quality: Literal[0, 1, 2, 3, 4, 5]


class VocabularyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    word: str
    translation: str
    language: str
    status: str
    part_of_speech: str | None = None
    phonetic: str | None = None
    example: str | None = None
    example_translation: str | None = None
    audio_url: str | None = None
    notes: str | None = None
    review_count: int = 0
    lapses: int = 0
    review_interval: int = 0
    ease_factor: float = 2.5
    next_review_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None


class VocabularyPageResponse(BaseModel):
    items: list[VocabularyResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class VocabularyStatsResponse(BaseModel):
    total: int
    unfamiliar: int
    mastered: int
    due_for_review: int
    reviewed_count: int


class VocabularyExistsResponse(BaseModel):
    exists: bool
    id: int | None = None
    status: str | None = None


class VocabularyImportRequest(BaseModel):
    format: Literal["json", "csv"]
    items: list[dict] | None = None
    csv_content: str | None = None

    @model_validator(mode="after")
    def validate_payload(self) -> "VocabularyImportRequest":
        if self.format == "json" and self.items is None:
            raise ValueError("Provide 'items' list when format is 'json'.")
        if self.format == "csv" and self.csv_content is None:
            raise ValueError("Provide 'csv_content' string when format is 'csv'.")
        return self


class VocabularyImportResponse(BaseModel):
    imported: int
    skipped: int
    errors: list[str]
