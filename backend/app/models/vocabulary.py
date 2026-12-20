from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)

from app.database import Base


class Vocabulary(Base):
    __tablename__ = "vocabulary"

    # Unique ID for each vocabulary record
    id = Column(Integer, primary_key=True, index=True)

    # Original word or short phrase (English side by default)
    word = Column(String(100), nullable=False, index=True)

    # Translated meaning (Chinese side by default)
    translation = Column(String(255), nullable=False)

    # Language of `word`: English or Chinese
    language = Column(String(20), nullable=False, default="English")

    # Part of speech: noun, verb, adjective, etc.
    part_of_speech = Column(String(50), nullable=True)

    # Phonetic transcription (e.g., /rɪˈzɪliənt/)
    phonetic = Column(String(100), nullable=True)

    # Example sentence
    example = Column(Text, nullable=True)

    # Translation of example sentence
    example_translation = Column(Text, nullable=True)

    # Optional dictionary audio URL
    audio_url = Column(String(500), nullable=True)

    # Optional personal study notes
    notes = Column(Text, nullable=True)

    # Comma-separated normalized tags (e.g., "ielts,work")
    tags = Column(String(500), nullable=True)

    # Vocabulary learning status: unfamiliar or mastered
    status = Column(
        String(20),
        nullable=False,
        default="unfamiliar",
        server_default="unfamiliar",
        index=True,
    )

    # Spaced repetition (SM-2) fields
    review_count = Column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    lapses = Column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    review_interval = Column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    ease_factor = Column(
        Float,
        nullable=False,
        default=2.5,
        server_default="2.5",
    )
    next_review_at = Column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )

    # Timestamps
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class ReviewLog(Base):
    __tablename__ = "review_logs"

    id = Column(Integer, primary_key=True, index=True)
    vocabulary_id = Column(
        Integer,
        ForeignKey("vocabulary.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    mode = Column(
        String(20),
        nullable=False,
        default="flashcard",
        server_default="flashcard",
    )
    quality = Column(Integer, nullable=False)
    is_correct = Column(
        Boolean,
        nullable=False,
        default=True,
        server_default="true",
    )
    reviewed_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )


# Enforce case-insensitive uniqueness per language at the DB level
Index(
    "uq_vocabulary_lower_word_language",
    func.lower(Vocabulary.word),
    Vocabulary.language,
    unique=True,
)
