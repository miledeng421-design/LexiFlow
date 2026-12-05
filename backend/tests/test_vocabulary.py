
def create_word(client, word="resilient"):
    """Helper function to create a vocabulary word."""
    response = client.post(
        "/vocabulary/",
        json={
            "word": word,
            "translation": "有韧性的",
            "language": "English",
            "part_of_speech": "adjective",
            "example": "She is resilient."
        }
    )
    return response


def test_create_vocabulary(client):
    """Test creating a new vocabulary word."""
    response = create_word(client)

    assert response.status_code == 201
    assert response.json()["word"] == "resilient"
    assert response.json()["translation"] == "有韧性的"
    assert response.json()["status"] == "unfamiliar"


def test_create_duplicate_vocabulary(client):
    """Test preventing duplicate vocabulary."""
    first_response = create_word(client, "apple")
    second_response = create_word(client, "apple")

    assert first_response.status_code == 201
    assert second_response.status_code == 409


def test_get_vocabularies(client):
    """Test retrieving all vocabulary words."""
    create_word(client, "apple")
    create_word(client, "banana")

    response = client.get("/vocabulary/")

    assert response.status_code == 200
    assert len(response.json()) == 2


def test_filter_vocabularies_by_status(client):
    """Test filtering vocabulary by learning status."""
    create_response = create_word(client, "apple")
    word_id = create_response.json()["id"]

    client.patch(
        f"/vocabulary/{word_id}/status",
        json={"status": "mastered"}
    )

    response = client.get("/vocabulary/?status=mastered")

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["word"] == "apple"


def test_update_vocabulary_status(client):
    """Test updating vocabulary learning status."""
    create_response = create_word(client, "banana")
    word_id = create_response.json()["id"]

    response = client.patch(
        f"/vocabulary/{word_id}/status",
        json={"status": "mastered"}
    )

    assert response.status_code == 200
    assert response.json()["status"] == "mastered"


def test_delete_vocabulary(client):
    """Test deleting a vocabulary word."""
    create_response = create_word(client, "apple")
    word_id = create_response.json()["id"]

    response = client.delete(f"/vocabulary/{word_id}")

    assert response.status_code == 200

    get_response = client.get("/vocabulary/")

    assert get_response.status_code == 200
    assert len(get_response.json()) == 0


def test_vocabulary_stats(client):
    """Test vocabulary statistics."""
    create_response = create_word(client, "apple")
    word_id = create_response.json()["id"]

    create_word(client, "banana")

    client.patch(
        f"/vocabulary/{word_id}/status",
        json={"status": "mastered"}
    )

    response = client.get("/vocabulary/stats")

    assert response.status_code == 200
    assert response.json() == {
        "total": 2,
        "unfamiliar": 1,
        "mastered": 1
    }

def test_delete_nonexistent_vocabulary(client):
    """Test deleting a vocabulary word that does not exist."""
    response = client.delete("/vocabulary/9999")

    assert response.status_code == 200
    assert response.json()["message"] == "Vocabulary word not found"


def test_update_nonexistent_vocabulary(client):
    """Test updating a vocabulary word that does not exist."""
    response = client.patch(
        "/vocabulary/9999/status",
        json={"status": "mastered"}
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Vocabulary word not found"


def test_update_with_invalid_status(client):
    """Test rejecting an invalid vocabulary status."""
    create_response = create_word(client, "apple")
    word_id = create_response.json()["id"]

    response = client.patch(
        f"/vocabulary/{word_id}/status",
        json={"status": "learning"}
    )

    assert response.status_code == 422


def test_filter_with_invalid_status(client):
    """Test rejecting an invalid status filter."""
    response = client.get("/vocabulary/?status=learning")

    assert response.status_code == 400
    assert "Invalid status" in response.json()["detail"]


def test_duplicate_vocabulary_case_insensitive(client):
    """Test duplicate detection regardless of letter case."""
    first_response = create_word(client, "Apple")
    second_response = create_word(client, "apple")

    assert first_response.status_code == 201
    assert second_response.status_code == 409


def test_same_word_different_languages(client):
    """Test allowing the same word in different languages."""
    first_response = client.post(
        "/vocabulary/",
        json={
            "word": "Apple",
            "translation": "苹果",
            "language": "English"
        }
    )

    second_response = client.post(
        "/vocabulary/",
        json={
            "word": "Apple",
            "translation": "Apple",
            "language": "Chinese"
        }
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 201
