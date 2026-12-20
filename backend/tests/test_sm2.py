from datetime import datetime, timedelta, timezone

import pytest

from app.services.sm2 import calculate_sm2


FIXED_NOW = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)


def test_sm2_good_progression():
    first = calculate_sm2(quality=4, now=FIXED_NOW)
    assert first.review_count == 1
    assert first.review_interval == 1
    assert first.lapses == 0
    assert first.next_review_at == FIXED_NOW + timedelta(days=1)
    assert first.status == "unfamiliar"

    second = calculate_sm2(
        quality=4,
        review_count=first.review_count,
        review_interval=first.review_interval,
        ease_factor=first.ease_factor,
        lapses=first.lapses,
        now=FIXED_NOW,
    )
    assert second.review_count == 2
    assert second.review_interval == 6
    assert second.status == "mastered"

    third = calculate_sm2(
        quality=4,
        review_count=second.review_count,
        review_interval=second.review_interval,
        ease_factor=second.ease_factor,
        lapses=second.lapses,
        now=FIXED_NOW,
    )
    assert third.review_count == 3
    assert third.review_interval == round(6 * second.ease_factor)


def test_sm2_easy_boosts_interval():
    first = calculate_sm2(quality=5, now=FIXED_NOW)
    assert first.review_interval == 4
    assert first.ease_factor > 2.5

    second = calculate_sm2(
        quality=5,
        review_count=first.review_count,
        review_interval=first.review_interval,
        ease_factor=first.ease_factor,
        now=FIXED_NOW,
    )
    assert second.review_interval == 10
    assert second.status == "mastered"


def test_sm2_again_resets_streak_and_increments_lapses():
    res = calculate_sm2(
        quality=1,
        review_count=4,
        review_interval=30,
        ease_factor=2.5,
        lapses=1,
        current_status="mastered",
        now=FIXED_NOW,
    )
    assert res.review_count == 0
    assert res.review_interval == 1
    assert res.lapses == 2
    assert res.status == "unfamiliar"
    assert res.ease_factor < 2.5


def test_sm2_ease_factor_floor():
    ef = 1.4
    for _ in range(10):
        res = calculate_sm2(quality=0, ease_factor=ef, now=FIXED_NOW)
        ef = res.ease_factor
    assert ef == 1.3


def test_sm2_invalid_quality_raises():
    with pytest.raises(ValueError):
        calculate_sm2(quality=6, now=FIXED_NOW)
