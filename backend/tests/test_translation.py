
from urllib.error import URLError


def test_translate_english(client, monkeypatch):
    """Test translating English into Chinese."""

    def mock_translation(text):
        return {
            "source_language": "English",
            "original_text": "hello",
            "english_word": "hello",
            "translation": "你好",
            "chinese_translation": "你好",
            "part_of_speech": "interjection",
            "phonetic": "/həˈloʊ/",
            "example": "Hello, how are you?",
            "example_translation": "你好，你好吗？",
            "audio_url": None
        }

    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        mock_translation
    )

    response = client.post(
        "/translate/",
        json={"text": "hello"}
    )

    assert response.status_code == 200
    assert response.json()["translation"] == "你好"
    assert response.json()["source_language"] == "English"


def test_translate_chinese(client, monkeypatch):
    """Test translating Chinese into English."""

    def mock_translation(text):
        return {
            "source_language": "Chinese",
            "original_text": "苹果",
            "english_word": "apple",
            "translation": "apple",
            "chinese_translation": "苹果",
            "part_of_speech": None,
            "phonetic": None,
            "example": None,
            "example_translation": None,
            "audio_url": None
        }

    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        mock_translation
    )

    response = client.post(
        "/translate/",
        json={"text": "苹果"}
    )

    assert response.status_code == 200
    assert response.json()["translation"] == "apple"
    assert response.json()["english_word"] == "apple"


def test_translate_empty_text(client):
    """Test rejecting empty input."""

    response = client.post(
        "/translate/",
        json={"text": ""}
    )

    assert response.status_code == 422


def test_translate_text_too_long(client):
    """Test rejecting input exceeding 450 characters."""

    response = client.post(
        "/translate/",
        json={"text": "a" * 451}
    )

    assert response.status_code == 422


def test_translate_whitespace_only(client):
    """Test rejecting whitespace-only input."""

    response = client.post(
        "/translate/",
        json={"text": "   "}
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Please enter some text."


def test_translation_service_unavailable(client, monkeypatch):
    """Test handling an unavailable translation service."""

    def mock_translation(text):
        raise URLError("Connection failed")

    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        mock_translation
    )

    response = client.post(
        "/translate/",
        json={"text": "hello"}
    )

    assert response.status_code == 502
    assert response.json()["detail"] == (
        "Translation service is temporarily unavailable."
    )


def test_unexpected_translation_error(client, monkeypatch):
    """Test handling an unexpected translation error."""

    def mock_translation(text):
        raise RuntimeError("Unexpected error")

    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        mock_translation
    )

    response = client.post(
        "/translate/",
        json={"text": "hello"}
    )

    assert response.status_code == 500
    assert response.json()["detail"] == (
        "An unexpected translation error occurred."
    )
