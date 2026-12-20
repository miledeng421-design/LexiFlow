from datetime import datetime, timedelta, timezone

from app.models.vocabulary import ReviewLog


def _create_word(client, word, translation, tags=None):
    payload = {"word": word, "translation": translation}
    if tags is not None:
        payload["tags"] = tags
    res = client.post("/vocabulary/", json=payload)
    assert res.status_code == 201, res.text
    return res.json()


def test_tags_normalization_filtering_and_counts(client):
    w1 = _create_word(client, "resilient", "有韧性的", tags=["IELTS", " work ", "ielts"])
    assert w1["tags"] == ["ielts", "work"]

    w2 = _create_word(client, "pragmatic", "务实的", tags=["work", "daily"])
    assert w2["tags"] == ["work", "daily"]

    _create_word(client, "apple", "苹果", tags=["food"])

    # List tags with counts
    tags_res = client.get("/vocabulary/tags")
    assert tags_res.status_code == 200
    assert tags_res.json() == [
        {"tag": "work", "count": 2},
        {"tag": "daily", "count": 1},
        {"tag": "food", "count": 1},
        {"tag": "ielts", "count": 1},
    ]

    # Exact tag filtering (must not match substrings like 'wor')
    filtered = client.get("/vocabulary/paginated", params={"tag": "work"})
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 2
    assert {item["word"] for item in filtered.json()["items"]} == {"resilient", "pragmatic"}

    partial = client.get("/vocabulary/paginated", params={"tag": "wor"})
    assert partial.status_code == 200
    assert partial.json()["total"] == 0

    # Update tags via PATCH
    patch_res = client.patch(f"/vocabulary/{w1['id']}", json={"tags": ["Academic", "IELTS"]})
    assert patch_res.status_code == 200
    assert patch_res.json()["tags"] == ["academic", "ielts"]


def test_batch_operations(client):
    w1 = _create_word(client, "alpha", "阿尔法")
    w2 = _create_word(client, "beta", "贝塔")
    w3 = _create_word(client, "gamma", "伽马")

    # Batch mark_mastered
    res = client.post(
        "/vocabulary/batch",
        json={"ids": [w1["id"], w2["id"]], "action": "mark_mastered"},
    )
    assert res.status_code == 200
    assert res.json() == {"affected": 2, "action": "mark_mastered"}
    assert client.get(f"/vocabulary/{w1['id']}").json()["status"] == "mastered"
    assert client.get(f"/vocabulary/{w3['id']}").json()["status"] == "unfamiliar"

    # Batch add_tag
    res = client.post(
        "/vocabulary/batch",
        json={"ids": [w1["id"], w2["id"]], "action": "add_tag", "tag": "TOEFL"},
    )
    assert res.status_code == 200
    assert client.get(f"/vocabulary/{w1['id']}").json()["tags"] == ["toefl"]

    # Batch remove_tag
    res = client.post(
        "/vocabulary/batch",
        json={"ids": [w1["id"]], "action": "remove_tag", "tag": "toefl"},
    )
    assert res.status_code == 200
    assert client.get(f"/vocabulary/{w1['id']}").json()["tags"] == []
    assert client.get(f"/vocabulary/{w2['id']}").json()["tags"] == ["toefl"]

    # Batch delete
    res = client.post(
        "/vocabulary/batch",
        json={"ids": [w1["id"], w2["id"]], "action": "delete"},
    )
    assert res.status_code == 200
    assert res.json()["affected"] == 2
    assert client.get("/vocabulary/stats").json()["total"] == 1


def test_batch_add_tag_requires_tag(client):
    w1 = _create_word(client, "delta", "德尔塔")
    res = client.post(
        "/vocabulary/batch",
        json={"ids": [w1["id"]], "action": "add_tag"},
    )
    assert res.status_code == 422


def test_review_modes_schedule_toggle_and_analytics_streaks(client, test_db):
    w1 = _create_word(client, "serendipity", "机缘巧合", tags=["reading"])
    w2 = _create_word(client, "ubiquitous", "无处不在的", tags=["reading"])

    # Practice-only quiz review (update_schedule=False) should log without changing SM-2
    r1 = client.post(
        f"/vocabulary/{w1['id']}/review",
        json={"quality": 4, "mode": "quiz", "update_schedule": False},
    )
    assert r1.status_code == 200
    assert r1.json()["review_count"] == 0
    assert r1.json()["next_review_at"] is None

    # Dictation review with update_schedule=True updates SM-2
    r2 = client.post(
        f"/vocabulary/{w2['id']}/review",
        json={"quality": 1, "mode": "dictation", "update_schedule": True},
    )
    assert r2.status_code == 200
    assert r2.json()["lapses"] == 1

    # Seed historical review logs for yesterday & 2 days ago to verify 3-day streak
    now = datetime.now(timezone.utc)
    db = test_db()
    try:
        db.add(
            ReviewLog(
                vocabulary_id=w1["id"],
                mode="flashcard",
                quality=4,
                is_correct=True,
                reviewed_at=now - timedelta(days=1),
            )
        )
        db.add(
            ReviewLog(
                vocabulary_id=w2["id"],
                mode="flashcard",
                quality=5,
                is_correct=True,
                reviewed_at=now - timedelta(days=2),
            )
        )
        db.commit()
    finally:
        db.close()

    analytics_res = client.get("/vocabulary/analytics", params={"days": 7})
    assert analytics_res.status_code == 200
    data = analytics_res.json()
    assert data["current_streak"] == 3
    assert data["longest_streak"] == 3
    assert data["total_reviews"] == 4
    assert data["today_reviews"] == 2
    assert data["accuracy_rate"] == 75.0
    assert len(data["daily_activity"]) == 7
    assert data["total_words"] == 2
    assert data["top_tags"] == [{"tag": "reading", "count": 2}]


def test_export_and_import_preserves_tags(client):
    _create_word(client, "eloquent", "雄辩的", tags=["ielts", "speaking"])

    csv_res = client.get("/vocabulary/export", params={"format": "csv"})
    assert csv_res.status_code == 200
    assert "ielts,speaking" in csv_res.text

    json_res = client.get("/vocabulary/export", params={"format": "json"})
    assert json_res.status_code == 200
    exported_items = json_res.json()
    assert exported_items[0]["tags"] == ["ielts", "speaking"]

    # Import a new word with CSV tags
    csv_payload = "word,translation,tags\ncandid,坦率的,\"daily,work\"\n"
    imp = client.post(
        "/vocabulary/import",
        json={"format": "csv", "csv_content": csv_payload},
    )
    assert imp.status_code == 200
    assert imp.json()["imported"] == 1

    words = client.get("/vocabulary/", params={"q": "candid"}).json()
    assert len(words) == 1
    assert words[0]["tags"] == ["daily", "work"]
