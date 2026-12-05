
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.vocabulary import Vocabulary
from app.schemas.vocabulary import (
    VocabularyCreate,
    VocabularyResponse,
    VocabularyStatusUpdate
)

# Create API router
router = APIRouter(
    prefix="/vocabulary",
    tags=["Vocabulary"]
)


# Database session dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()



# Add a new vocabulary word
@router.post("/", response_model=VocabularyResponse, status_code=201)
def create_vocabulary(
    vocabulary: VocabularyCreate,
    db: Session = Depends(get_db)
):
    # Check whether the word already exists
    existing_word = (
        db.query(Vocabulary)
        .filter(
            Vocabulary.word.ilike(vocabulary.word.strip()),
            Vocabulary.language == vocabulary.language
        )
        .first()
    )

    if existing_word is not None:
        raise HTTPException(
            status_code=409,
            detail="This vocabulary word already exists."
        )

    new_word = Vocabulary(**vocabulary.model_dump())

    db.add(new_word)
    db.commit()
    db.refresh(new_word)

    return new_word



# Get all vocabulary words

# Get vocabulary words with optional status filter
@router.get("/", response_model=list[VocabularyResponse])
def get_vocabularies(
    status: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Vocabulary)

    # Filter by vocabulary status
    if status is not None:
        if status not in ["unfamiliar", "mastered"]:
            raise HTTPException(
                status_code=400,
                detail="Invalid status. Use 'unfamiliar' or 'mastered'."
            )

        query = query.filter(Vocabulary.status == status)

    return (
        query
        .order_by(Vocabulary.created_at.desc())
        .all()
    )

# Get vocabulary statistics
@router.get("/stats")
def get_vocabulary_stats(db: Session = Depends(get_db)):
    total = db.query(Vocabulary).count()

    unfamiliar = (
        db.query(Vocabulary)
        .filter(Vocabulary.status == "unfamiliar")
        .count()
    )

    mastered = (
        db.query(Vocabulary)
        .filter(Vocabulary.status == "mastered")
        .count()
    )

    return {
        "total": total,
        "unfamiliar": unfamiliar,
        "mastered": mastered
    }

# Delete a vocabulary word
@router.delete("/{word_id}")
def delete_vocabulary(
    word_id: int,
    db: Session = Depends(get_db)
):
    vocabulary = (
        db.query(Vocabulary)
        .filter(Vocabulary.id == word_id)
        .first()
    )

    if vocabulary is None:
        return {"message": "Vocabulary word not found"}

    db.delete(vocabulary)
    db.commit()

    return {"message": "Vocabulary word deleted successfully"}

# Update vocabulary learning status
@router.patch("/{word_id}/status", response_model=VocabularyResponse)
def update_vocabulary_status(
    word_id: int,
    status_data: VocabularyStatusUpdate,
    db: Session = Depends(get_db)
):
    vocabulary = (
        db.query(Vocabulary)
        .filter(Vocabulary.id == word_id)
        .first()
    )

    if vocabulary is None:
        raise HTTPException(
            status_code=404,
            detail="Vocabulary word not found"
        )

    vocabulary.status = status_data.status

    db.commit()
    db.refresh(vocabulary)

    return vocabulary
