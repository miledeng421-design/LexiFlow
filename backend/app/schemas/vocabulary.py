from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LanguageType = Literal["English", "Chinese"]
StatusType = Literal["unfamiliar", "mastered"]
SortOption = Literal["newest", "oldest", "word_asc", "word_desc", "due"]
ReviewModeType = Literal["flashcard", "quiz", "dictation"]
BatchActionType = Literal[
    "delete",
    "mark_mastered",
    "mark_unfamiliar",
    "add_tag",
    "remove_tag",
]

MAX_TAGS_PER_WORD = 10
MAX_TAG_LENGTH = 30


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


def normalize_tag_name(raw: str) -> str:
    cleaned = raw.strip().lower().replace(",", "").replace("，", "")
    if len(cleaned) > MAX_TAG_LENGTH:
        raise ValueError(f"Each tag must be at most {MAX_TAG_LENGTH} characters.")
    return cleaned


def normalize_tags_list(value: list[str] | str | None) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        raw_items = value.replace("，", ",").split(",")
    elif isinstance(value, list):
        raw_items = []
        for item in value:
            if not isinstance(item, str):
                raise ValueError("Tags must be strings.")
            raw_items.extend(item.replace("，", ",").split(","))
    else:
        raise ValueError("Tags must be a list of strings or a comma-separated string.")

    result: list[str] = []
    seen: set[str] = set()
    for raw in raw_items:
        tag = normalize_tag_name(raw)
        if not tag or tag in seen:
            continue
        seen.add(tag)
        result.append(tag)
        if len(result) > MAX_TAGS_PER_WORD:
            raise ValueError(f"A vocabulary entry can have at most {MAX_TAGS_PER_WORD} tags.")
    return result


def tags_to_storage(tags: list[str] | None) -> str | None:
    if not tags:
        return None
    normalized = normalize_tags_list(tags)
    return ",".join(normalized) if normalized else None


def storage_to_tags(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [t for t in (part.strip().lower() for part in raw.split(",")) if t]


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
    tags: list[str] = Field(default_factory=list)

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

    @field_validator("tags", mode="before")
    @classmethod
    def check_tags(cls, value: list[str] | str | None) -> list[str]:
        return normalize_tags_list(value)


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
    tags: list[str] | None = None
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

    @field_validator("tags", mode="before")
    @classmethod
    def check_tags(cls, value: list[str] | str | None) -> list[str] | None:
        if value is None:
            return None
        return normalize_tags_list(value)


class VocabularyStatusUpdate(BaseModel):
    status: StatusType


class VocabularyReviewRequest(BaseModel):
    # Standard SM-2 quality rating:
    # 0-2 = failed recall (Again), 3 = Hard, 4 = Good, 5 = Easy
    quality: Literal[0, 1, 2, 3, 4, 5]
    mode: ReviewModeType = "flashcard"
    update_schedule: bool = True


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
    tags: list[str] = Field(default_factory=list)
    review_count: int = 0
    lapses: int = 0
    review_interval: int = 0
    ease_factor: float = 2.5
    next_review_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("tags", mode="before")
    @classmethod
    def parse_tags(cls, value: list[str] | str | None) -> list[str]:
        if isinstance(value, list):
            return value
        return storage_to_tags(value)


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


class TagCountItem(BaseModel):
    tag: str
    count: int


class BatchVocabularyRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)
    action: BatchActionType
    tag: str | None = None

    @model_validator(mode="after")
    def validate_action_fields(self) -> "BatchVocabularyRequest":
        if self.action in ("add_tag", "remove_tag"):
            if not self.tag or not normalize_tag_name(self.tag):
                raise ValueError(f"A non-empty 'tag' is required for action '{self.action}'.")
            self.tag = normalize_tag_name(self.tag)
        return self


class BatchVocabularyResponse(BaseModel):
    affected: int
    action: BatchActionType


class DailyActivityItem(BaseModel):
    date: str
    reviews: int
    correct: int


class VocabularyAnalyticsResponse(BaseModel):
    current_streak: int
    longest_streak: int
    total_reviews: int
    today_reviews: int
    accuracy_rate: float
    daily_activity: list[DailyActivityItem]
    total_words: int
    mastered_words: int
    unfamiliar_words: int
    due_words: int
    top_tags: list[TagCountItem]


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
