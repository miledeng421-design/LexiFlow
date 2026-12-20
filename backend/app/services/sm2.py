from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


@dataclass(frozen=True)
class SM2Result:
    review_count: int
    review_interval: int
    ease_factor: float
    lapses: int
    next_review_at: datetime
    status: str


def calculate_sm2(
    quality: int,
    review_count: int = 0,
    review_interval: int = 0,
    ease_factor: float = 2.5,
    lapses: int = 0,
    current_status: str = "unfamiliar",
    now: datetime | None = None,
) -> SM2Result:
    """
    Compute the next spaced repetition schedule using the SM-2 algorithm.

    Ratings:
        0-2: Again / lapse (reset repetition streak, review in 1 day)
        3:   Hard  (gradual interval progression)
        4:   Good  (standard SM-2 progression: 1 -> 6 -> interval * EF)
        5:   Easy  (boosted progression)
    """
    if not isinstance(quality, int) or quality < 0 or quality > 5:
        raise ValueError("Quality rating must be an integer between 0 and 5.")

    timestamp = now or datetime.now(timezone.utc)
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)

    base_ef = max(1.3, float(ease_factor or 2.5))
    reps = max(0, int(review_count or 0))
    interval = max(0, int(review_interval or 0))
    total_lapses = max(0, int(lapses or 0))

    # Update ease factor per SM-2 formula with lower bound 1.3
    new_ef = base_ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    new_ef = max(1.3, round(new_ef, 2))

    if quality < 3:
        new_reps = 0
        new_interval = 1
        new_lapses = total_lapses + 1
        new_status = "unfamiliar"
    else:
        new_lapses = total_lapses
        new_reps = reps + 1

        if new_reps == 1:
            if quality == 5:
                new_interval = 4
            else:
                new_interval = 1
        elif new_reps == 2:
            if quality == 3:
                new_interval = 3
            elif quality == 5:
                new_interval = 10
            else:
                new_interval = 6
        else:
            multiplier = 1.0
            if quality == 3:
                multiplier = 0.8
            elif quality == 5:
                multiplier = 1.3
            new_interval = max(1, round(max(1, interval) * new_ef * multiplier))

        if quality >= 4 and new_reps >= 2 and new_interval >= 6:
            new_status = "mastered"
        else:
            new_status = current_status if current_status in ("unfamiliar", "mastered") else "unfamiliar"

    next_review = timestamp + timedelta(days=new_interval)

    return SM2Result(
        review_count=new_reps,
        review_interval=new_interval,
        ease_factor=new_ef,
        lapses=new_lapses,
        next_review_at=next_review,
        status=new_status,
    )
