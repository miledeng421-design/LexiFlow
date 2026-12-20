from urllib.error import URLError

import pytest

from app.services import translation


# 1. Language detection
def test_detect_chinese_language():
    assert translation.detect_language("你好世界") == "Chinese"


def test_detect_english_language():
    assert translation.detect_language("Hello world") == "English"


def test_detect_mixed_language_as_chinese():
    assert translation.detect_language("Hello 你好") == "Chinese"


# 2. Single English word validation
def test_single_english_word():
    assert translation.is_single_english_word("resilient") is True


def test_english_word_with_apostrophe():
    assert translation.is_single_english_word("don't") is True


def test_english_word_with_hyphen():
    assert translation.is_single_english_word("mother-in-law") is True


def test_phrase_is_not_single_word():
    assert translation.is_single_english_word("good morning") is False


def test_word_with_numbers_is_invalid():
    assert translation.is_single_english_word("word123") is False


# 3. Audio URL normalization
def test_normalize_protocol_relative_audio_url():
    assert (
        translation.normalize_audio_url("//example.com/sound.mp3")
        == "https://example.com/sound.mp3"
    )
    assert translation.normalize_audio_url("") is None
    assert translation.normalize_audio_url("javascript:alert(1)") is None


# 4. Translation function tests
def test_translate_text_success(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 200,
            "responseData": {"translatedText": "Bonjour &amp; Hello"},
        }

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    assert translation.translate_text("Hello", "English", "Chinese") == "Bonjour & Hello"


def test_translate_text_service_error(monkeypatch):
    def fake_request_json(url):
        return {"responseStatus": 500, "responseDetails": "Upstream failure"}

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    with pytest.raises(translation.TranslationUpstreamError, match="Upstream failure"):
        translation.translate_text("Hello", "English", "Chinese")


def test_translate_text_empty_result(monkeypatch):
    def fake_request_json(url):
        return {"responseStatus": 200, "responseData": {"translatedText": "   "}}

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    with pytest.raises(translation.TranslationUpstreamError, match="No translation"):
        translation.translate_text("Hello", "English", "Chinese")


def test_translate_text_warning_raises_rate_limit(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 200,
            "responseData": {"translatedText": "MYMEMORY WARNING: API limit reached"},
        }

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    with pytest.raises(translation.TranslationRateLimitError, match="MYMEMORY WARNING"):
        translation.translate_text("Hello", "English", "Chinese")


# 5. Dictionary lookup tests
def test_lookup_english_word_pairs_pos_with_example(monkeypatch):
    captured_urls = []

    def fake_request_json(url):
        captured_urls.append(url)
        return [
            {
                "phonetic": "/rʌn/",
                "phonetics": [{"text": "/rʌn/", "audio": "//example.com/run.mp3"}],
                "meanings": [
                    {
                        "partOfSpeech": "noun",
                        "definitions": [{"definition": "An act of running."}],
                        "synonyms": ["sprint", "jog"],
                    },
                    {
                        "partOfSpeech": "verb",
                        "definitions": [
                            {
                                "definition": "Move at a speed faster than a walk.",
                                "example": "She runs every morning.",
                            }
                        ],
                        "synonyms": ["dash"],
                    },
                ],
            }
        ]

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    result = translation.lookup_english_word("Don't")

    assert "don%27t" in captured_urls[0]
    assert result["part_of_speech"] == "verb"
    assert result["example"] == "She runs every morning."
    assert result["audio_url"] == "https://example.com/run.mp3"
    assert len(result["definitions"]) == 2
    assert "sprint" in result["synonyms"]


def test_lookup_english_word_unavailable(monkeypatch):
    def fake_request_json(url):
        raise URLError("Dictionary service unavailable")

    monkeypatch.setattr(translation, "request_json", fake_request_json)
    assert translation.lookup_english_word("unknownword") == {}


# 6. Full pipeline tests
def test_get_translation_result_english(monkeypatch):
    def fake_translate_text(text, source, target):
        return "有韧性的" if text == "resilient" else "她很坚韧。"

    def fake_lookup(word):
        return {
            "phonetic": "/rɪˈzɪliənt/",
            "part_of_speech": "adjective",
            "example": "She is resilient.",
            "audio_url": "https://example.com/audio.mp3",
            "definitions": ["Able to recover quickly."],
            "synonyms": ["tough"],
        }

    monkeypatch.setattr(translation, "translate_text", fake_translate_text)
    monkeypatch.setattr(translation, "lookup_english_word", fake_lookup)

    result = translation.get_translation_result("resilient")

    assert result["source_language"] == "English"
    assert result["english_word"] == "resilient"
    assert result["suggested_word"] == "resilient"
    assert result["suggested_translation"] == "有韧性的"
    assert result["can_save"] is True
    assert result["is_single_word"] is True
    assert result["example_translation"] == "她很坚韧。"


def test_get_translation_result_chinese_maps_suggested_fields(monkeypatch):
    monkeypatch.setattr(translation, "translate_text", lambda text, s, t: "apple")
    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        lambda word: {
            "phonetic": "/ˈæp.əl/",
            "part_of_speech": "noun",
            "example": None,
            "audio_url": None,
            "definitions": ["A round fruit."],
            "synonyms": [],
        },
    )

    result = translation.get_translation_result("苹果")

    assert result["source_language"] == "Chinese"
    assert result["english_word"] == "apple"
    assert result["suggested_word"] == "apple"
    assert result["suggested_translation"] == "苹果"
    assert result["chinese_translation"] == "苹果"


def test_get_translation_result_phrase_can_save(monkeypatch):
    monkeypatch.setattr(translation, "translate_text", lambda text, s, t: "早上好")
    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        lambda word: (_ for _ in ()).throw(AssertionError("Should skip dictionary")),
    )

    result = translation.get_translation_result("good morning")

    assert result["english_word"] is None
    assert result["is_single_word"] is False
    assert result["can_save"] is True
    assert result["suggested_word"] == "good morning"
    assert result["suggested_translation"] == "早上好"


def test_get_translation_result_uses_cache(monkeypatch):
    calls = 0

    def fake_translate(text, source, target):
        nonlocal calls
        calls += 1
        return "你好"

    monkeypatch.setattr(translation, "translate_text", fake_translate)
    monkeypatch.setattr(translation, "lookup_english_word", lambda word: {})

    first = translation.get_translation_result("hello")
    second = translation.get_translation_result("Hello")

    assert calls == 1
    assert first["original_text"] == "hello"
    assert second["original_text"] == "Hello"


def test_get_translation_result_utf8_byte_limit():
    # 151 Chinese chars = 453 UTF-8 bytes > 450 bytes
    with pytest.raises(ValueError, match="450 UTF-8 bytes"):
        translation.get_translation_result("你" * 151)


def test_get_translation_result_whitespace():
    with pytest.raises(ValueError, match="Please enter some text."):
        translation.get_translation_result("   ")
