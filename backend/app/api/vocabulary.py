import math
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import ValidationError
from sqlalchemy import case, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.vocabulary import Vocabulary
from app.schemas.vocabulary import (
    LanguageType,
    SortOption,
    StatusType,
    VocabularyCreate,
    VocabularyExistsResponse,
    VocabularyImportRequest,
    VocabularyImportResponse,
    VocabularyPageResponse,
    VocabularyResponse,
    VocabularyReviewRequest,
    VocabularyStatsResponse,
    VocabularyStatusUpdate,
    VocabularyUpdate,
)
from app.services.export_import import (
    parse_csv_rows,
    serialize_vocab_to_csv,
    serialize_vocab_to_json,
)
from app.services.sm2 import calculate_sm2

router = APIRouter(
    prefix="/vocabulary",
    tags=["Vocabulary"],
)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _build_filtered_query(
    db: Session,
    status: str | None = None,
    language: str | None = None,
    q: str | None = None,
    due_only: bool = False,
    sort: SortOption = "newest",
):
    query = db.query(Vocabulary)

    if status is not None:
        if status not in ("unfamiliar", "mastered"):
            raise HTTPException(
                status_code=400,
                detail="Invalid status. Use 'unfamiliar' or 'mastered'.",
            )
        query = query.filter(Vocabulary.status == status)

    if language is not None:
        if language not in ("English", "Chinese"):
            raise HTTPException(
                status_code=400,
                detail="Invalid language. Use 'English' or 'Chinese'.",
            )
        query = query.filter(Vocabulary.language == language)

    if q and q.strip():
        pattern = f"%{_escape_like(q.strip())}%"
        query = query.filter(
            or_(
                Vocabulary.word.ilike(pattern, escape="\\"),
                Vocabulary.translation.ilike(pattern, escape="\\"),
                Vocabulary.example.ilike(pattern, escape="\\"),
                Vocabulary.notes.ilike(pattern, escape="\\"),
            )
        )

    if due_only:
        now = datetime.now(timezone.utc)
        query = query.filter(
            or_(
                Vocabulary.next_review_at.is_(None),
                Vocabulary.next_review_at <= now,
            )
        )

    if sort == "oldest":
        query = query.order_by(Vocabulary.created_at.asc(), Vocabulary.id.asc())
    elif sort == "word_asc":
        query = query.order_by(func.lower(Vocabulary.word).asc(), Vocabulary.id.asc())
    elif sort == "word_desc":
        query = query.order_by(func.lower(Vocabulary.word).desc(), Vocabulary.id.desc())
    elif sort == "due":
        null_first = case((Vocabulary.next_review_at.is_(None), 0), else_=1)
        query = query.order_by(
            null_first.asc(),
            Vocabulary.next_review_at.asc(),
            Vocabulary.created_at.asc(),
        )
    else:
        query = query.order_by(Vocabulary.created_at.desc(), Vocabulary.id.desc())

    return query


# ---------- Static routes MUST come before /{word_id} ----------


@router.get("/stats", response_model=VocabularyStatsResponse)
def get_vocabulary_stats(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    total = db.query(func.count(Vocabulary.id)).scalar() or 0
    unfamiliar = (
        db.query(func.count(Vocabulary.id))
        .filter(Vocabulary.status == "unfamiliar")
        .scalar()
        or 0
    )
    mastered = (
        db.query(func.count(Vocabulary.id))
        .filter(Vocabulary.status == "mastered")
        .scalar()
        or 0
    )
    due_for_review = (
        db.query(func.count(Vocabulary.id))
        .filter(
            or_(
                Vocabulary.next_review_at.is_(None),
                Vocabulary.next_review_at <= now,
            )
        )
        .scalar()
        or 0
    )
    reviewed_count = (
        db.query(func.count(Vocabulary.id))
        .filter(Vocabulary.review_count > 0)
        .scalar()
        or 0
    )

    return VocabularyStatsResponse(
        total=total,
        unfamiliar=unfamiliar,
        mastered=mastered,
        due_for_review=due_for_review,
        reviewed_count=reviewed_count,
    )


@router.get("/exists", response_model=VocabularyExistsResponse)
def check_vocabulary_exists(
    word: str = Query(min_length=1, max_length=100),
    language: LanguageType = Query(default="English"),
    db: Session = Depends(get_db),
):
    normalized = word.strip()
    existing = (
        db.query(Vocabulary)
        .filter(
            func.lower(Vocabulary.word) == normalized.lower(),
            Vocabulary.language == language,
        )
        .first()
    )

    if existing is None:
        return VocabularyExistsResponse(exists=False)

    return VocabularyExistsResponse(
        exists=True,
        id=existing.id,
        status=existing.status,
    )


@router.get("/paginated", response_model=VocabularyPageResponse)
def get_vocabularies_paginated(
    status: str | None = None,
    language: str | None = None,
    q: str | None = None,
    due_only: bool = False,
    sort: SortOption = "newest",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = _build_filtered_query(
        db=db,
        status=status,
        language=language,
        q=q,
        due_only=due_only,
        sort=sort,
    )
    total = query.count()
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size
    items = query.offset(offset).limit(page_size).all()

    return VocabularyPageResponse(
        items=items,
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/review/due", response_model=list[VocabularyResponse])
def get_due_vocabularies(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = _build_filtered_query(db=db, due_only=True, sort="due")
    return query.limit(limit).all()


@router.get("/export")
def export_vocabularies(
    format: str = Query(default="csv", pattern="^(csv|json)$"),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Vocabulary)
        .order_by(Vocabulary.created_at.desc(), Vocabulary.id.desc())
        .all()
    )

    if format == "json":
        content = serialize_vocab_to_json(items)
        return Response(
            content=content,
            media_type="application/json; charset=utf-8",
            headers={
                "Content-Disposition": 'attachment; filename="lexiflow_vocabulary.json"'
            },
        )

    content = serialize_vocab_to_csv(items)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="lexiflow_vocabulary.csv"'
        },
    )


@router.post("/import", response_model=VocabularyImportResponse)
def import_vocabularies(
    payload: VocabularyImportRequest,
    db: Session = Depends(get_db),
):
    if payload.format == "csv":
        try:
            raw_rows = parse_csv_rows(payload.csv_content or "")
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))
    else:
        raw_rows = payload.items or []

    existing_keys = {
        (word.lower(), language)
        for word, language in db.query(Vocabulary.word, Vocabulary.language).all()
    }

    imported = 0
    skipped = 0
    errors: list[str] = []

    for index, raw_row in enumerate(raw_rows, start=1):
        if not isinstance(raw_row, dict):
            errors.append(f"Row {index}: invalid object format.")
            continue

        candidate = {
            "word": raw_row.get("word"),
            "translation": raw_row.get("translation"),
            "language": raw_row.get("language") or "English",
            "part_of_speech": raw_row.get("part_of_speech"),
            "phonetic": raw_row.get("phonetic"),
            "example": raw_row.get("example"),
            "example_translation": raw_row.get("example_translation"),
            "audio_url": raw_row.get("audio_url"),
            "notes": raw_row.get("notes"),
        }

        try:
            validated = VocabularyCreate(**candidate)
        except ValidationError as error:
            first_msg = error.errors()[0].get("msg", "Invalid data")
            errors.append(f"Row {index}: {first_msg}")
            continue

        key = (validated.word.lower(), validated.language)
        if key in existing_keys:
            skipped += 1
            continue

        status_val: StatusType = (
            "mastered" if raw_row.get("status") == "mastered" else "unfamiliar"
        )

        record = Vocabulary(**validated.model_dump(), status=status_val)
        db.add(record)
        existing_keys.add(key)
        imported += 1

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Import conflicted with existing vocabulary entries.",
        )

    return VocabularyImportResponse(
        imported=imported,
        skipped=skipped,
        errors=errors[:20],
    )


# ---------- Collection routes ----------


@router.post("/", response_model=VocabularyResponse, status_code=201)
def create_vocabulary(
    vocabulary: VocabularyCreate,
    db: Session = Depends(get_db),
):
    existing_word = (
        db.query(Vocabulary)
        .filter(
            func.lower(Vocabulary.word) == vocabulary.word.lower(),
            Vocabulary.language == vocabulary.language,
        )
        .first()
    )

    if existing_word is not None:
        raise HTTPException(
            status_code=409,
            detail="This vocabulary word already exists.",
        )

    new_word = Vocabulary(**vocabulary.model_dump())

    try:
        db.add(new_word)
        db.commit()
        db.refresh(new_word)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This vocabulary word already exists.",
        )

    return new_word


@router.get("/", response_model=list[VocabularyResponse])
def get_vocabularies(
    status: str | None = None,
    language: str | None = None,
    q: str | None = None,
    due_only: bool = False,
    sort: SortOption = "newest",
    limit: int | None = Query(default=None, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = _build_filtered_query(
        db=db,
        status=status,
        language=language,
        q=q,
        due_only=due_only,
        sort=sort,
    )
    if offset:
        query = query.offset(offset)
    if limit is not None:
        query = query.limit(limit)
    return query.all()


# ---------- Item routes ----------


@router.get("/{word_id}", response_model=VocabularyResponse)
def get_vocabulary_by_id(
    word_id: int,
    db: Session = Depends(get_db),
):
    vocabulary = db.query(Vocabulary).filter(Vocabulary.id == word_id).first()
    if vocabulary is None:
        raise HTTPException(status_code=404, detail="Vocabulary word not found")
    return vocabulary


@router.patch("/{word_id}", response_model=VocabularyResponse)
def update_vocabulary(
    word_id: int,
    updates: VocabularyUpdate,
    db: Session = Depends(get_db),
):
    vocabulary = db.query(Vocabulary).filter(Vocabulary.id == word_id).first()
    if vocabulary is None:
        raise HTTPException(status_code=404, detail="Vocabulary word not found")

    update_data = updates.model_dump(exclude_unset=True)
    if not update_data:
        return vocabulary

    target_word = update_data.get("word", vocabulary.word)
    target_language = update_data.get("language", vocabulary.language)

    conflict = (
        db.query(Vocabulary)
        .filter(
            Vocabulary.id != word_id,
            func.lower(Vocabulary.word) == target_word.lower(),
            Vocabulary.language == target_language,
        )
        .first()
    )
    if conflict is not None:
        raise HTTPException(
            status_code=409,
            detail="Another vocabulary entry with this word and language already exists.",
        )

    for field, value in update_data.items():
        setattr(vocabulary, field, value)

    try:
        db.commit()
        db.refresh(vocabulary)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Another vocabulary entry with this word and language already exists.",
        )

    return vocabulary


@router.patch("/{word_id}/status", response_model=VocabularyResponse)
def update_vocabulary_status(
    word_id: int,
    status_data: VocabularyStatusUpdate,
    db: Session = Depends(get_db),
):
    vocabulary = db.query(Vocabulary).filter(Vocabulary.id == word_id).first()

    if vocabulary is None:
        raise HTTPException(
            status_code=404,
            detail="Vocabulary word not found",
        )

    vocabulary.status = status_data.status
    db.commit()
    db.refresh(vocabulary)

    return vocabulary


@router.post("/{word_id}/review", response_model=VocabularyResponse)
def review_vocabulary(
    word_id: int,
    review_data: VocabularyReviewRequest,
    db: Session = Depends(get_db),
):
    vocabulary = db.query(Vocabulary).filter(Vocabulary.id == word_id).first()

    if vocabulary is None:
        raise HTTPException(
            status_code=404,
            detail="Vocabulary word not found",
        )

    sm2 = calculate_sm2(
        quality=review_data.quality,
        review_count=vocabulary.review_count or 0,
        review_interval=vocabulary.review_interval or 0,
        ease_factor=vocabulary.ease_factor or 2.5,
        lapses=vocabulary.lapses or 0,
        current_status=vocabulary.status,
    )

    vocabulary.review_count = sm2.review_count
    vocabulary.review_interval = sm2.review_interval
    vocabulary.ease_factor = sm2.ease_factor
    vocabulary.lapses = sm2.lapses
    vocabulary.next_review_at = sm2.next_review_at
    vocabulary.status = sm2.status

    db.commit()
    db.refresh(vocabulary)

    return vocabulary


@router.delete("/{word_id}")
def delete_vocabulary(
    word_id: int,
    db: Session = Depends(get_db),
):
    vocabulary = db.query(Vocabulary).filter(Vocabulary.id == word_id).first()

    if vocabulary is None:
        raise HTTPException(
            status_code=404,
            detail="Vocabulary word not found",
        )

    db.delete(vocabulary)
    db.commit()

    return {"message": "Vocabulary word deleted successfully", "id": word_id}
