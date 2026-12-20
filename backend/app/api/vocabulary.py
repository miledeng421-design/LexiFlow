import math
from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import ValidationError
from sqlalchemy import case, func, literal, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.vocabulary import ReviewLog, Vocabulary
from app.schemas.vocabulary import (
    BatchVocabularyRequest,
    BatchVocabularyResponse,
    DailyActivityItem,
    LanguageType,
    SortOption,
    StatusType,
    TagCountItem,
    VocabularyAnalyticsResponse,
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
    normalize_tag_name,
    storage_to_tags,
    tags_to_storage,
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
    tag: str | None = None,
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

    if tag and tag.strip():
        clean_tag = normalize_tag_name(tag)
        if clean_tag:
            wrapped_tags = literal(",") + func.coalesce(Vocabulary.tags, "") + literal(",")
            tag_pattern = f"%,{_escape_like(clean_tag)},%"
            query = query.filter(wrapped_tags.like(tag_pattern, escape="\\"))

    if q and q.strip():
        pattern = f"%{_escape_like(q.strip())}%"
        query = query.filter(
            or_(
                Vocabulary.word.ilike(pattern, escape="\\"),
                Vocabulary.translation.ilike(pattern, escape="\\"),
                Vocabulary.example.ilike(pattern, escape="\\"),
                Vocabulary.notes.ilike(pattern, escape="\\"),
                Vocabulary.tags.ilike(pattern, escape="\\"),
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


def _fetch_aggregated_stats(db: Session) -> VocabularyStatsResponse:
    """Compute all vocabulary statistics in a single aggregated SQL query."""
    now = datetime.now(timezone.utc)
    row = (
        db.query(
            func.count(Vocabulary.id).label("total"),
            func.coalesce(
                func.sum(case((Vocabulary.status == "unfamiliar", 1), else_=0)), 0
            ).label("unfamiliar"),
            func.coalesce(
                func.sum(case((Vocabulary.status == "mastered", 1), else_=0)), 0
            ).label("mastered"),
            func.coalesce(
                func.sum(
                    case(
                        (
                            or_(
                                Vocabulary.next_review_at.is_(None),
                                Vocabulary.next_review_at <= now,
                            ),
                            1,
                        ),
                        else_=0,
                    )
                ),
                0,
            ).label("due_for_review"),
            func.coalesce(
                func.sum(case((Vocabulary.review_count > 0, 1), else_=0)), 0
            ).label("reviewed_count"),
        )
        .one()
    )

    return VocabularyStatsResponse(
        total=int(row.total or 0),
        unfamiliar=int(row.unfamiliar or 0),
        mastered=int(row.mastered or 0),
        due_for_review=int(row.due_for_review or 0),
        reviewed_count=int(row.reviewed_count or 0),
    )


def _compute_tag_counts(db: Session) -> list[TagCountItem]:
    counter: Counter[str] = Counter()
    rows = db.query(Vocabulary.tags).filter(Vocabulary.tags.isnot(None)).all()
    for (raw_tags,) in rows:
        for tag in storage_to_tags(raw_tags):
            counter[tag] += 1
    return [
        TagCountItem(tag=tag, count=count)
        for tag, count in sorted(counter.items(), key=lambda pair: (-pair[1], pair[0]))
    ]


def _compute_streaks(active_dates: set[datetime.date], today: datetime.date) -> tuple[int, int]:
    if not active_dates:
        return 0, 0

    sorted_dates = sorted(active_dates)
    longest = 1
    run = 1
    for i in range(1, len(sorted_dates)):
        if (sorted_dates[i] - sorted_dates[i - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    # Current streak counts consecutive days ending today or yesterday
    anchor = today if today in active_dates else (today - timedelta(days=1))
    current = 0
    cursor = anchor
    while cursor in active_dates:
        current += 1
        cursor -= timedelta(days=1)

    return current, longest


# ---------- Static routes MUST come before /{word_id} ----------


@router.get("/stats", response_model=VocabularyStatsResponse)
def get_vocabulary_stats(db: Session = Depends(get_db)):
    return _fetch_aggregated_stats(db)


@router.get("/tags", response_model=list[TagCountItem])
def get_vocabulary_tags(db: Session = Depends(get_db)):
    return _compute_tag_counts(db)


@router.get("/analytics", response_model=VocabularyAnalyticsResponse)
def get_vocabulary_analytics(
    days: int = Query(default=14, ge=7, le=90),
    db: Session = Depends(get_db),
):
    stats = _fetch_aggregated_stats(db)
    top_tags = _compute_tag_counts(db)[:8]

    now = datetime.now(timezone.utc)
    today = now.date()

    logs = db.query(ReviewLog.reviewed_at, ReviewLog.is_correct).all()

    total_reviews = len(logs)
    total_correct = 0
    daily_reviews: Counter[str] = Counter()
    daily_correct: Counter[str] = Counter()
    active_dates = set()

    for reviewed_at, is_correct in logs:
        if reviewed_at is None:
            continue
        if reviewed_at.tzinfo is not None:
            log_date = reviewed_at.astimezone(timezone.utc).date()
        else:
            log_date = reviewed_at.date()
        date_str = log_date.isoformat()
        active_dates.add(log_date)
        daily_reviews[date_str] += 1
        if is_correct:
            total_correct += 1
            daily_correct[date_str] += 1

    current_streak, longest_streak = _compute_streaks(active_dates, today)
    today_str = today.isoformat()
    today_reviews = daily_reviews.get(today_str, 0)
    accuracy_rate = round((total_correct / total_reviews) * 100, 1) if total_reviews > 0 else 0.0

    daily_activity: list[DailyActivityItem] = []
    start_date = today - timedelta(days=days - 1)
    for offset in range(days):
        d = (start_date + timedelta(days=offset)).isoformat()
        daily_activity.append(
            DailyActivityItem(
                date=d,
                reviews=daily_reviews.get(d, 0),
                correct=daily_correct.get(d, 0),
            )
        )

    return VocabularyAnalyticsResponse(
        current_streak=current_streak,
        longest_streak=longest_streak,
        total_reviews=total_reviews,
        today_reviews=today_reviews,
        accuracy_rate=accuracy_rate,
        daily_activity=daily_activity,
        total_words=stats.total,
        mastered_words=stats.mastered,
        unfamiliar_words=stats.unfamiliar,
        due_words=stats.due_for_review,
        top_tags=top_tags,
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
    tag: str | None = None,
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
        tag=tag,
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
    tag: str | None = None,
    db: Session = Depends(get_db),
):
    query = _build_filtered_query(db=db, tag=tag, due_only=True, sort="due")
    return query.limit(limit).all()


@router.post("/batch", response_model=BatchVocabularyResponse)
def batch_update_vocabularies(
    payload: BatchVocabularyRequest,
    db: Session = Depends(get_db),
):
    unique_ids = list(dict.fromkeys(payload.ids))
    records = db.query(Vocabulary).filter(Vocabulary.id.in_(unique_ids)).all()
    if not records:
        return BatchVocabularyResponse(affected=0, action=payload.action)

    affected = len(records)

    if payload.action == "delete":
        record_ids = [r.id for r in records]
        db.query(ReviewLog).filter(ReviewLog.vocabulary_id.in_(record_ids)).delete(
            synchronize_session=False
        )
        db.query(Vocabulary).filter(Vocabulary.id.in_(record_ids)).delete(
            synchronize_session=False
        )
    elif payload.action == "mark_mastered":
        for record in records:
            record.status = "mastered"
    elif payload.action == "mark_unfamiliar":
        for record in records:
            record.status = "unfamiliar"
    elif payload.action == "add_tag" and payload.tag:
        for record in records:
            current = storage_to_tags(record.tags)
            if payload.tag not in current and len(current) < 10:
                current.append(payload.tag)
                record.tags = tags_to_storage(current)
    elif payload.action == "remove_tag" and payload.tag:
        for record in records:
            current = storage_to_tags(record.tags)
            if payload.tag in current:
                current = [t for t in current if t != payload.tag]
                record.tags = tags_to_storage(current)

    db.commit()
    return BatchVocabularyResponse(affected=affected, action=payload.action)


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
            "tags": raw_row.get("tags"),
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

        data_dict = validated.model_dump()
        data_dict["tags"] = tags_to_storage(validated.tags)
        record = Vocabulary(**data_dict, status=status_val)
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

    data_dict = vocabulary.model_dump()
    data_dict["tags"] = tags_to_storage(vocabulary.tags)
    new_word = Vocabulary(**data_dict)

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
    tag: str | None = None,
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
        tag=tag,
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

    if "tags" in update_data:
        update_data["tags"] = tags_to_storage(update_data["tags"])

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

    if review_data.update_schedule:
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

    log_entry = ReviewLog(
        vocabulary_id=vocabulary.id,
        mode=review_data.mode,
        quality=review_data.quality,
        is_correct=review_data.quality >= 3,
    )
    db.add(log_entry)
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

    db.query(ReviewLog).filter(ReviewLog.vocabulary_id == word_id).delete(
        synchronize_session=False
    )
    db.delete(vocabulary)
    db.commit()

    return {"message": "Vocabulary word deleted successfully", "id": word_id}
