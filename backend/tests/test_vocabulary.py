def create_word(client, word="resilient", translation="有韧性的", **extra):
    payload = {
        "word": word,
        "translation": translation,
        "language": "English",
        "part_of_speech": "adjective",
        "phonetic": "/rɪˈzɪliənt/",
        "example": "She is resilient.",
        "example_translation": "她很坚韧。",
        "audio_url": "https://example.com/resilient.mp3",
    }
    payload.update(extra)
    return client.post("/vocabulary/", json=payload)


def test_create_vocabulary_strips_whitespace_and_persists_rich_fields(client):
    response = create_word(client, word="  resilient  ", notes="IELTS word")
    assert response.status_code == 201
    data = response.json()
    assert data["word"] == "resilient"
    assert data["phonetic"] == "/rɪˈzɪliənt/"
    assert data["example_translation"] == "她很坚韧。"
    assert data["audio_url"] == "https://example.com/resilient.mp3"
    assert data["notes"] == "IELTS word"
    assert data["status"] == "unfamiliar"
    assert data["review_count"] == 0


def test_create_duplicate_case_insensitive_and_trimmed(client):
    assert create_word(client, "Apple").status_code == 201
    assert create_word(client, "  apple  ").status_code == 409


def test_same_word_different_languages(client):
    assert create_word(client, "Apple", "苹果", language="English").status_code == 201
    assert create_word(client, "Apple", "Apple", language="Chinese").status_code == 201


def test_create_invalid_audio_url_rejected(client):
    response = create_word(client, "safe", audio_url="javascript:alert(1)")
    assert response.status_code == 422


def test_create_overlong_word_rejected_with_422(client):
    response = create_word(client, word="a" * 101)
    assert response.status_code == 422


def test_exists_endpoint(client):
    created = create_word(client, "ubiquitous", "无处不在的").json()
    hit = client.get("/vocabulary/exists?word=UBIQUITOUS&language=English")
    assert hit.status_code == 200
    assert hit.json() == {"exists": True, "id": created["id"], "status": "unfamiliar"}

    miss = client.get("/vocabulary/exists?word=missing&language=English")
    assert miss.status_code == 200
    assert miss.json() == {"exists": False, "id": None, "status": None}


def test_search_sort_and_pagination(client):
    create_word(client, "zebra", "斑马")
    create_word(client, "apple", "苹果")
    create_word(client, "banana", "香蕉", notes="yellow fruit")

    search = client.get("/vocabulary/?q=yellow")
    assert search.status_code == 200
    assert [w["word"] for w in search.json()] == ["banana"]

    page1 = client.get("/vocabulary/paginated?sort=word_asc&page=1&page_size=2")
    assert page1.status_code == 200
    body = page1.json()
    assert body["total"] == 3
    assert body["total_pages"] == 2
    assert [w["word"] for w in body["items"]] == ["apple", "banana"]


def test_update_vocabulary_fields_and_conflict(client):
    w1 = create_word(client, "alpha", "阿尔法").json()
    create_word(client, "beta", "贝塔")

    updated = client.patch(
        f"/vocabulary/{w1['id']}",
        json={"translation": "第一", "notes": "updated note"},
    )
    assert updated.status_code == 200
    assert updated.json()["translation"] == "第一"
    assert updated.json()["notes"] == "updated note"

    conflict = client.patch(f"/vocabulary/{w1['id']}", json={"word": "BETA"})
    assert conflict.status_code == 409


def test_review_sm2_endpoint_and_stats(client):
    w = create_word(client, "ephemeral", "短暂的").json()

    due_before = client.get("/vocabulary/review/due")
    assert due_before.status_code == 200
    assert len(due_before.json()) == 1

    r1 = client.post(f"/vocabulary/{w['id']}/review", json={"quality": 4})
    assert r1.status_code == 200
    assert r1.json()["review_count"] == 1
    assert r1.json()["review_interval"] == 1

    stats = client.get("/vocabulary/stats").json()
    assert stats["total"] == 1
    assert stats["reviewed_count"] == 1
    assert stats["due_for_review"] == 0


def test_delete_nonexistent_returns_404(client):
    response = client.delete("/vocabulary/9999")
    assert response.status_code == 404
    assert response.json()["detail"] == "Vocabulary word not found"


def test_delete_vocabulary(client):
    created = create_word(client, "apple", "苹果").json()
    response = client.delete(f"/vocabulary/{created['id']}")
    assert response.status_code == 200
    assert client.get(f"/vocabulary/{created['id']}").status_code == 404


def test_export_and_import_csv_and_json(client):
    create_word(client, "clarity", "清晰")
    create_word(client, "harmony", "和谐")

    csv_resp = client.get("/vocabulary/export?format=csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    csv_text = csv_resp.text

    # Re-importing same CSV should skip both duplicates
    imp_dup = client.post(
        "/vocabulary/import",
        json={"format": "csv", "csv_content": csv_text},
    )
    assert imp_dup.status_code == 200
    assert imp_dup.json()["imported"] == 0
    assert imp_dup.json()["skipped"] == 2

    # Import new JSON items
    imp_json = client.post(
        "/vocabulary/import",
        json={
            "format": "json",
            "items": [
                {"word": "serendipity", "translation": "意外发现", "language": "English"},
                {"word": "", "translation": "invalid", "language": "English"},
            ],
        },
    )
    assert imp_json.status_code == 200
    assert imp_json.json()["imported"] == 1
    assert len(imp_json.json()["errors"]) == 1
