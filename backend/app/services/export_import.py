import csv
import io
import json
from typing import Iterable

from app.schemas.vocabulary import storage_to_tags

EXPORT_COLUMNS = [
    "word",
    "translation",
    "language",
    "status",
    "part_of_speech",
    "phonetic",
    "example",
    "example_translation",
    "audio_url",
    "notes",
    "tags",
    "review_count",
    "lapses",
    "review_interval",
    "ease_factor",
    "next_review_at",
    "created_at",
]


def sanitize_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection prefixes in exported CSV cells."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def restore_csv_cell(value: str | None) -> str | None:
    """Strip neutralizing leading apostrophe added by sanitize_csv_cell on re-import."""
    if value is None:
        return None
    if len(value) >= 2 and value[0] == "'" and value[1] in ("=", "+", "-", "@", "\t", "\r"):
        return value[1:]
    return value


def serialize_vocab_to_csv(items: Iterable) -> str:
    """Serialize Vocabulary ORM objects to UTF-8 BOM CSV for Excel compatibility."""
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(EXPORT_COLUMNS)

    for item in items:
        row = []
        for col in EXPORT_COLUMNS:
            val = getattr(item, col, None)
            if hasattr(val, "isoformat"):
                val = val.isoformat()
            row.append(sanitize_csv_cell(val))
        writer.writerow(row)

    return "\ufeff" + buffer.getvalue()


def serialize_vocab_to_json(items: Iterable) -> str:
    """Serialize Vocabulary ORM objects to pretty-printed JSON."""
    records = []
    for item in items:
        record = {}
        for col in EXPORT_COLUMNS:
            val = getattr(item, col, None)
            if col == "tags":
                val = storage_to_tags(val) if isinstance(val, str) or val is None else val
            elif hasattr(val, "isoformat"):
                val = val.isoformat()
            record[col] = val
        records.append(record)
    return json.dumps(records, ensure_ascii=False, indent=2)


def parse_csv_rows(csv_content: str) -> list[dict]:
    """Parse CSV text (with or without UTF-8 BOM) into normalized row dictionaries."""
    cleaned = csv_content.lstrip("\ufeff")
    if not cleaned.strip():
        return []
    reader = csv.DictReader(io.StringIO(cleaned))
    if not reader.fieldnames:
        raise ValueError("CSV file is missing a header row.")

    rows: list[dict] = []
    for raw_row in reader:
        normalized: dict[str, object] = {}
        for key, value in raw_row.items():
            if key is None:
                continue
            clean_key = key.strip().lower()
            restored = restore_csv_cell(value) if isinstance(value, str) else value
            normalized[clean_key] = restored
        rows.append(normalized)
    return rows
