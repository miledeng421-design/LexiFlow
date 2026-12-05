
from pydantic import BaseModel, ConfigDict
from datetime import datetime
from typing import Literal

# Data received when adding a vocabulary word
class VocabularyCreate(BaseModel):
    word: str
    translation: str
    language: str
    part_of_speech: str | None = None
    example: str | None = None


# Data returned by the API
class VocabularyResponse(BaseModel):
    id: int
    word: str
    translation: str
    language: str
    status: str
    part_of_speech: str | None = None
    example: str | None = None
    created_at: datetime

    # Allow Pydantic to read data from SQLAlchemy models
    model_config = ConfigDict(from_attributes=True)
    # Data received when updating vocabulary status
class VocabularyStatusUpdate(BaseModel):
    status: Literal["unfamiliar", "mastered"]
