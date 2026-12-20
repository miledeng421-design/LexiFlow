import json
import re
import threading
import time
from collections import OrderedDict
from html import unescape
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from app.config import (
    MAX_TRANSLATION_UTF8_BYTES,
    get_http_timeout,
    get_mymemory_email,
)

MYMEMORY_URL = "https://api.mymemory.translated.net/get"
DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/"

CACHE_MAX_SIZE = 200
CACHE_TTL_SECONDS = 600
_cache_lock = threading.Lock()
_translation_cache: OrderedDict[tuple[str, bool], tuple[float, dict]] = OrderedDict()


class TranslationServiceError(Exception):
    """Base exception for translation service failures."""


class TranslationRateLimitError(TranslationServiceError):
    """Raised when the upstream translation API hits a quota or rate limit."""


class TranslationUpstreamError(TranslationServiceError):
    """Raised when the upstream translation API returns an invalid or error response."""


def clear_translation_cache() -> None:
    """Clear in-memory translation cache (used by tests and maintenance)."""
    with _cache_lock:
        _translation_cache.clear()


def detect_language(text: str) -> str:
    """
    Detect whether the input contains Chinese characters.
    If Chinese characters are found, treat it as Chinese.
    Otherwise, treat it as English.
    """
    if re.search(r"[\u4e00-\u9fff]", text):
        return "Chinese"

    return "English"


def is_single_english_word(text: str) -> bool:
    """
    Check whether the text is a single English word.
    Supports words containing apostrophes or hyphens.
    """
    return bool(re.fullmatch(r"[A-Za-z]+(?:['-][A-Za-z]+)*", text.strip()))


def normalize_audio_url(audio_url: str | None) -> str | None:
    """Normalize protocol-relative or blank audio URLs from dictionary APIs."""
    if not audio_url or not isinstance(audio_url, str):
        return None
    cleaned = audio_url.strip()
    if not cleaned:
        return None
    if cleaned.startswith("//"):
        return f"https:{cleaned}"
    if cleaned.startswith("http://") or cleaned.startswith("https://"):
        return cleaned
    return None


def request_json(url: str) -> dict | list:
    """Send an HTTP GET request and return decoded JSON data."""
    request = Request(url, headers={"User-Agent": "LexiFlow/3.0"})

    try:
        with urlopen(request, timeout=get_http_timeout()) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw)
    except HTTPError as error:
        if error.code == 429:
            raise TranslationRateLimitError(
                "Translation quota exceeded. Please try again later."
            ) from error
        raise
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise TranslationUpstreamError(
            "Received an invalid response from the translation service."
        ) from error


def translate_text(text: str, source: str, target: str) -> str:
    """Translate text using MyMemory Translation API."""
    language_pairs = {
        ("English", "Chinese"): "en|zh-CN",
        ("Chinese", "English"): "zh-CN|en",
    }

    lang_pair = language_pairs[(source, target)]
    query_params = {
        "q": text,
        "langpair": lang_pair,
        "mt": "1",
    }
    email = get_mymemory_email()
    if email:
        query_params["de"] = email

    params = urlencode(query_params)
    data = request_json(f"{MYMEMORY_URL}?{params}")

    if not isinstance(data, dict):
        raise TranslationUpstreamError("Invalid response format from translation service.")

    response_status = data.get("responseStatus")
    if response_status == 429:
        raise TranslationRateLimitError(
            data.get("responseDetails") or "Translation quota exceeded."
        )

    if response_status != 200:
        details = str(data.get("responseDetails") or "Translation service failed.")
        if "LIMIT" in details.upper() or "QUOTA" in details.upper():
            raise TranslationRateLimitError(details)
        raise TranslationUpstreamError(details)

    translated = data.get("responseData", {}).get("translatedText", "")
    translated = unescape(str(translated)).strip()

    if not translated:
        raise TranslationUpstreamError("No translation was returned.")

    if "MYMEMORY WARNING" in translated.upper():
        raise TranslationRateLimitError(translated)

    return translated


def lookup_english_word(word: str) -> dict:
    """
    Look up an English word using Free Dictionary API.
    Keeps part_of_speech paired with its matching example sentence when possible.
    """
    encoded_word = quote(word.strip().lower(), safe="")
    url = DICTIONARY_URL + encoded_word

    try:
        data = request_json(url)

        if not isinstance(data, list) or not data:
            return {}

        entry = data[0]
        phonetic = entry.get("phonetic")
        audio_url = None

        for phonetic_item in entry.get("phonetics", []):
            if not phonetic and phonetic_item.get("text"):
                phonetic = phonetic_item["text"]

            normalized = normalize_audio_url(phonetic_item.get("audio"))
            if normalized and not audio_url:
                audio_url = normalized

        part_of_speech = None
        example = None
        fallback_pos = None
        definitions: list[str] = []
        synonyms: list[str] = []

        for meaning in entry.get("meanings", []):
            meaning_pos = meaning.get("partOfSpeech")
            if not fallback_pos and meaning_pos:
                fallback_pos = meaning_pos

            for syn in meaning.get("synonyms", []):
                if isinstance(syn, str) and syn.strip() and syn not in synonyms:
                    synonyms.append(syn.strip())
                    if len(synonyms) >= 5:
                        break

            for definition in meaning.get("definitions", []):
                def_text = definition.get("definition")
                if isinstance(def_text, str) and def_text.strip() and len(definitions) < 2:
                    definitions.append(def_text.strip())

                def_example = definition.get("example")
                if not example and isinstance(def_example, str) and def_example.strip():
                    example = def_example.strip()
                    part_of_speech = meaning_pos or fallback_pos

        if not part_of_speech:
            part_of_speech = fallback_pos

        return {
            "phonetic": phonetic.strip() if isinstance(phonetic, str) and phonetic.strip() else None,
            "part_of_speech": part_of_speech,
            "example": example,
            "audio_url": audio_url,
            "definitions": definitions,
            "synonyms": synonyms[:5],
        }

    except (
        HTTPError,
        URLError,
        TimeoutError,
        TranslationServiceError,
        ValueError,
        KeyError,
    ):
        # Dictionary enrichment is optional and should never break translation.
        return {}


def get_translation_result(
    text: str,
    include_example_translation: bool = True,
) -> dict:
    """Main translation pipeline for LexiFlow v2."""
    text = text.strip()

    if not text:
        raise ValueError("Please enter some text.")

    if len(text.encode("utf-8")) > MAX_TRANSLATION_UTF8_BYTES:
        raise ValueError(
            f"Text exceeds {MAX_TRANSLATION_UTF8_BYTES} UTF-8 bytes "
            "(roughly 150 Chinese characters or 450 English characters)."
        )

    cache_key = (text.lower(), bool(include_example_translation))
    now = time.monotonic()
    with _cache_lock:
        cached = _translation_cache.get(cache_key)
        if cached and (now - cached[0]) < CACHE_TTL_SECONDS:
            _translation_cache.move_to_end(cache_key)
            # Preserve original casing in original_text
            result = dict(cached[1])
            result["original_text"] = text
            return result

    source_language = detect_language(text)
    target_language = "Chinese" if source_language == "English" else "English"

    translated_text = translate_text(text, source_language, target_language)

    if source_language == "English":
        single_word = is_single_english_word(text)
        english_word = text if single_word else None
        suggested_word = text
        suggested_translation = translated_text
        chinese_translation = translated_text
    else:
        single_word = is_single_english_word(translated_text)
        english_word = translated_text if single_word else None
        suggested_word = translated_text
        suggested_translation = text
        chinese_translation = text

    dictionary_data = lookup_english_word(english_word) if english_word else {}

    example = dictionary_data.get("example")
    example_translation = None

    if example and include_example_translation:
        try:
            example_translation = translate_text(example, "English", "Chinese")
        except (
            HTTPError,
            URLError,
            TimeoutError,
            TranslationServiceError,
            ValueError,
            KeyError,
        ):
            example_translation = None

    can_save = (
        1 <= len(suggested_word.strip()) <= 100
        and 1 <= len(suggested_translation.strip()) <= 255
    )

    result = {
        "source_language": source_language,
        "target_language": target_language,
        "original_text": text,
        "english_word": english_word,
        "is_single_word": single_word,
        "can_save": can_save,
        "suggested_word": suggested_word,
        "suggested_translation": suggested_translation,
        "suggested_language": "English",
        "translation": translated_text,
        "chinese_translation": chinese_translation,
        "part_of_speech": dictionary_data.get("part_of_speech"),
        "phonetic": dictionary_data.get("phonetic"),
        "example": example,
        "example_translation": example_translation,
        "audio_url": dictionary_data.get("audio_url"),
        "definitions": dictionary_data.get("definitions", []),
        "synonyms": dictionary_data.get("synonyms", []),
    }

    with _cache_lock:
        _translation_cache[cache_key] = (now, dict(result))
        if len(_translation_cache) > CACHE_MAX_SIZE:
            _translation_cache.popitem(last=False)

    return result
