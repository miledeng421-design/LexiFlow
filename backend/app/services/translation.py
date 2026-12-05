
import json
import re
from html import unescape
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


MYMEMORY_URL = "https://api.mymemory.translated.net/get"
DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/"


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
    Check whether the text is one English word.
    Supports words containing apostrophes or hyphens.
    """
    return bool(
        re.fullmatch(r"[A-Za-z]+(?:['-][A-Za-z]+)*", text.strip())
    )


def request_json(url: str) -> dict | list:
    """
    Send an HTTP GET request and return JSON data.
    """
    request = Request(
        url,
        headers={"User-Agent": "LexiFlow/1.0"}
    )

    with urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


def translate_text(text: str, source: str, target: str) -> str:
    """
    Translate text using MyMemory.
    """
    language_pairs = {
        ("English", "Chinese"): "en|zh-CN",
        ("Chinese", "English"): "zh-CN|en",
    }

    lang_pair = language_pairs[(source, target)]

    params = urlencode({
        "q": text,
        "langpair": lang_pair,
        "mt": "1",
    })

    data = request_json(f"{MYMEMORY_URL}?{params}")

    if data.get("responseStatus") != 200:
        raise ValueError(
            data.get("responseDetails") or "Translation service failed."
        )

    translated = (
        data.get("responseData", {}).get("translatedText", "")
    )

    translated = unescape(translated).strip()

    if not translated:
        raise ValueError("No translation was returned.")

    if "MYMEMORY WARNING" in translated.upper():
        raise ValueError(translated)

    return translated


def lookup_english_word(word: str) -> dict:
    """
    Look up an English word using Free Dictionary API.
    """
    url = DICTIONARY_URL + word

    try:
        data = request_json(url)

        if not isinstance(data, list) or not data:
            return {}

        entry = data[0]

        phonetic = entry.get("phonetic")

        audio_url = None
        for phonetic_item in entry.get("phonetics", []):
            if not phonetic:
                phonetic = phonetic_item.get("text")

            if phonetic_item.get("audio"):
                audio_url = phonetic_item["audio"]
                break

        part_of_speech = None
        example = None

        for meaning in entry.get("meanings", []):
            if not part_of_speech:
                part_of_speech = meaning.get("partOfSpeech")

            for definition in meaning.get("definitions", []):
                if definition.get("example"):
                    example = definition["example"]
                    break

            if example:
                break

        return {
            "phonetic": phonetic,
            "part_of_speech": part_of_speech,
            "example": example,
            "audio_url": audio_url,
        }

    except (HTTPError, URLError, TimeoutError, ValueError, KeyError):
        # Dictionary information is optional.
        # A missing dictionary entry should not stop translation.
        return {}


def get_translation_result(text: str) -> dict:
    """
    Main translation process for LexiFlow.
    """
    text = text.strip()

    if not text:
        raise ValueError("Please enter some text.")

    if len(text.encode("utf-8")) > 450:
        raise ValueError("Please enter a shorter text.")

    source_language = detect_language(text)

    target_language = (
        "Chinese" if source_language == "English" else "English"
    )

    translated_text = translate_text(
        text,
        source_language,
        target_language
    )

    if source_language == "English":
        english_word = text if is_single_english_word(text) else None
        chinese_translation = translated_text
    else:
        english_word = (
            translated_text
            if is_single_english_word(translated_text)
            else None
        )
        chinese_translation = text

    dictionary_data = {}

    if english_word:
        dictionary_data = lookup_english_word(english_word)

    example = dictionary_data.get("example")
    example_translation = None

    if example:
        try:
            example_translation = translate_text(
                example,
                "English",
                "Chinese"
            )
        except (HTTPError, URLError, TimeoutError, ValueError, KeyError):
            example_translation = None

    return {
        "source_language": source_language,
        "original_text": text,
        "english_word": english_word,
        "translation": translated_text,
        "chinese_translation": chinese_translation,
        "part_of_speech": dictionary_data.get("part_of_speech"),
        "phonetic": dictionary_data.get("phonetic"),
        "example": example,
        "example_translation": example_translation,
        "audio_url": dictionary_data.get("audio_url"),
    }
