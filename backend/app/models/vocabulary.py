
from sqlalchemy import Column, Integer, String, DateTime, Text
from sqlalchemy.sql import func

from app.database import Base


class Vocabulary(Base):
    __tablename__ = "vocabulary"

    # Unique ID for each vocabulary record
    id = Column(Integer, primary_key=True, index=True)

    # Original word
    word = Column(String(100), nullable=False, index=True)

    # Translated meaning
    translation = Column(String(255), nullable=False)

    # Original language: English or Chinese
    language = Column(String(20), nullable=False)

    # Part of speech: noun, verb, adjective, etc.
    part_of_speech = Column(String(50), nullable=True)

    # Example sentence
    example = Column(Text, nullable=True)
        # Vocabulary learning status
    # Default status: unfamiliar
    status = Column(
        String(20),
        nullable=False,
        default="unfamiliar",
        server_default="unfamiliar"
    )

    # Record creation time
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
