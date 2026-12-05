
from urllib.error import URLError

from app.services import translation


# ==========================================
# 1. Language detection tests
# ==========================================

def test_detect_chinese_language():
    assert translation.detect_language("你好世界") == "Chinese"


def test_detect_english_language():
    assert translation.detect_language("Hello world") == "English"


def test_detect_mixed_language_as_chinese():
    assert translation.detect_language("Hello 你好") == "Chinese"


# ==========================================
# 2. English word validation tests
# ==========================================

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


# ==========================================
# 3. Translation function tests
# ==========================================

def test_translate_text_success(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 200,
            "responseData": {
                "translatedText": "Bonjour &amp; Hello"
            }
        }

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    result = translation.translate_text(
        "Hello",
        "English",
        "Chinese"
    )

    assert result == "Bonjour & Hello"


def test_translate_text_service_error(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 403,
            "responseDetails": "Service unavailable"
        }

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    try:
        translation.translate_text(
            "Hello",
            "English",
            "Chinese"
        )
        assert False, "Expected ValueError was not raised"
    except ValueError as error:
        assert str(error) == "Service unavailable"


def test_translate_text_empty_result(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 200,
            "responseData": {
                "translatedText": "   "
            }
        }

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    try:
        translation.translate_text(
            "Hello",
            "English",
            "Chinese"
        )
        assert False, "Expected ValueError was not raised"
    except ValueError as error:
        assert str(error) == "No translation was returned."


def test_translate_text_warning(monkeypatch):
    def fake_request_json(url):
        return {
            "responseStatus": 200,
            "responseData": {
                "translatedText": "MYMEMORY WARNING: API limit reached"
            }
        }

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    try:
        translation.translate_text(
            "Hello",
            "English",
            "Chinese"
        )
        assert False, "Expected ValueError was not raised"
    except ValueError as error:
        assert "MYMEMORY WARNING" in str(error)


# ==========================================
# 4. Dictionary lookup tests
# ==========================================

def test_lookup_english_word_success(monkeypatch):
    def fake_request_json(url):
        return [
            {
                "phonetic": "/rɪˈzɪliənt/",
                "phonetics": [
                    {
                        "text": "/rɪˈzɪliənt/",
                        "audio": "https://example.com/audio.mp3"
                    }
                ],
                "meanings": [
                    {
                        "partOfSpeech": "adjective",
                        "definitions": [
                            {
                                "definition": "Able to recover quickly.",
                                "example": "She is resilient."
                            }
                        ]
                    }
                ]
            }
        ]

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    result = translation.lookup_english_word("resilient")

    assert result["phonetic"] == "/rɪˈzɪliənt/"
    assert result["part_of_speech"] == "adjective"
    assert result["example"] == "She is resilient."
    assert result["audio_url"] == "https://example.com/audio.mp3"


def test_lookup_english_word_unavailable(monkeypatch):
    def fake_request_json(url):
        raise URLError("Dictionary service unavailable")

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    result = translation.lookup_english_word("unknownword")

    assert result == {}


def test_lookup_english_word_invalid_response(monkeypatch):
    def fake_request_json(url):
        return []

    monkeypatch.setattr(
        translation,
        "request_json",
        fake_request_json
    )

    result = translation.lookup_english_word("unknownword")

    assert result == {}


# ==========================================
# 5. Main translation process tests
# ==========================================

def test_get_translation_result_english(monkeypatch):
    def fake_translate_text(text, source, target):
        if text == "resilient":
            return "有韧性的"

        if text == "She is resilient.":
            return "她很坚韧。"

        return ""

    def fake_lookup_english_word(word):
        return {
            "phonetic": "/rɪˈzɪliənt/",
            "part_of_speech": "adjective",
            "example": "She is resilient.",
            "audio_url": "https://example.com/audio.mp3"
        }

    monkeypatch.setattr(
        translation,
        "translate_text",
        fake_translate_text
    )

    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        fake_lookup_english_word
    )

    result = translation.get_translation_result("resilient")

    assert result["source_language"] == "English"
    assert result["original_text"] == "resilient"
    assert result["english_word"] == "resilient"
    assert result["translation"] == "有韧性的"
    assert result["chinese_translation"] == "有韧性的"
    assert result["part_of_speech"] == "adjective"
    assert result["example_translation"] == "她很坚韧。"


def test_get_translation_result_chinese(monkeypatch):
    lookup_called = False

    def fake_translate_text(text, source, target):
        return "apple"

    def fake_lookup_english_word(word):
        nonlocal lookup_called
        lookup_called = True

        return {
            "phonetic": "/ˈæp.əl/",
            "part_of_speech": "noun",
            "example": None,
            "audio_url": None
        }

    monkeypatch.setattr(
        translation,
        "translate_text",
        fake_translate_text
    )

    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        fake_lookup_english_word
    )

    result = translation.get_translation_result("苹果")

    assert result["source_language"] == "Chinese"
    assert result["original_text"] == "苹果"
    assert result["english_word"] == "apple"
    assert result["translation"] == "apple"
    assert result["chinese_translation"] == "苹果"
    assert lookup_called is True


def test_get_translation_result_phrase_skips_dictionary(monkeypatch):
    def fake_translate_text(text, source, target):
        return "早上好"

    def fake_lookup_english_word(word):
        raise AssertionError("Dictionary lookup should not happen")

    monkeypatch.setattr(
        translation,
        "translate_text",
        fake_translate_text
    )

    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        fake_lookup_english_word
    )

    result = translation.get_translation_result("good morning")

    assert result["english_word"] is None
    assert result["translation"] == "早上好"
    assert result["phonetic"] is None


def test_get_translation_result_example_translation_failure(monkeypatch):
    def fake_translate_text(text, source, target):
        if text == "resilient":
            return "有韧性的"

        raise ValueError("Example translation failed")

    def fake_lookup_english_word(word):
        return {
            "phonetic": "/rɪˈzɪliənt/",
            "part_of_speech": "adjective",
            "example": "She is resilient.",
            "audio_url": None
        }

    monkeypatch.setattr(
        translation,
        "translate_text",
        fake_translate_text
    )

    monkeypatch.setattr(
        translation,
        "lookup_english_word",
        fake_lookup_english_word
    )

    result = translation.get_translation_result("resilient")

    assert result["translation"] == "有韧性的"
    assert result["example"] == "She is resilient."
    assert result["example_translation"] is None


def test_get_translation_result_whitespace():
    try:
        translation.get_translation_result("   ")
        assert False, "Expected ValueError was not raised"
    except ValueError as error:
        assert str(error) == "Please enter some text."
