from urllib.error import URLError

from app.services.translation import TranslationRateLimitError


def test_translate_english(client, monkeypatch):
    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        lambda text, include_example_translation=True: {
            "source_language": "English",
            "target_language": "Chinese",
            "original_text": "hello",
            "english_word": "hello",
            "is_single_word": True,
            "can_save": True,
            "suggested_word": "hello",
            "suggested_translation": "你好",
            "suggested_language": "English",
            "translation": "你好",
            "chinese_translation": "你好",
            "part_of_speech": "interjection",
            "phonetic": "/həˈloʊ/",
            "example": "Hello, how are you?",
            "example_translation": "你好，你好吗？",
            "audio_url": None,
            "definitions": [],
            "synonyms": [],
        },
    )

    response = client.post("/translate/", json={"text": "hello"})
    assert response.status_code == 200
    assert response.json()["suggested_translation"] == "你好"


def test_translate_chinese(client, monkeypatch):
    monkeypatch.setattr(
        "app.api.translation.get_translation_result",
        lambda text, include_example_translation=True: {
            "source_language": "Chinese",
            "target_language": "English",
            "original_text": "苹果",
            "english_word": "apple",
            "is_single_word": True,
            "can_save": True,
            "suggested_word": "apple",
            "suggested_translation": "苹果",
            "suggested_language": "English",
            "translation": "apple",
            "chinese_translation": "苹果",
            "part_of_speech": "noun",
            "phonetic": None,
            "example": None,
            "example_translation": None,
            "audio_url": None,
            "definitions": [],
            "synonyms": [],
        },
    )

    response = client.post("/translate/", json={"text": "苹果"})
    assert response.status_code == 200
    assert response.json()["suggested_word"] == "apple"
    assert response.json()["suggested_translation"] == "苹果"


def test_translate_empty_text(client):
    assert client.post("/translate/", json={"text": ""}).status_code == 422


def test_translate_whitespace_only(client):
    response = client.post("/translate/", json={"text": "   "})
    assert response.status_code == 422


def test_translate_text_too_long_english(client):
    assert client.post("/translate/", json={"text": "a" * 451}).status_code == 422


def test_translate_text_too_long_chinese_utf8(client):
    # 151 Chinese characters = 453 UTF-8 bytes
    assert client.post("/translate/", json={"text": "你" * 151}).status_code == 422


def test_translation_rate_limited(client, monkeypatch):
    def mock_translation(text, include_example_translation=True):
        raise TranslationRateLimitError("MYMEMORY WARNING: quota exceeded")

    monkeypatch.setattr("app.api.translation.get_translation_result", mock_translation)
    response = client.post("/translate/", json={"text": "hello"})
    assert response.status_code == 429


def test_translation_service_unavailable(client, monkeypatch):
    def mock_translation(text, include_example_translation=True):
        raise URLError("Connection failed")

    monkeypatch.setattr("app.api.translation.get_translation_result", mock_translation)
    response = client.post("/translate/", json={"text": "hello"})
    assert response.status_code == 502


def test_unexpected_translation_error(client, monkeypatch):
    def mock_translation(text, include_example_translation=True):
        raise RuntimeError("Boom")

    monkeypatch.setattr("app.api.translation.get_translation_result", mock_translation)
    response = client.post("/translate/", json={"text": "hello"})
    assert response.status_code == 500
