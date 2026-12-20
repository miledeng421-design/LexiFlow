import os
from pathlib import Path

from dotenv import load_dotenv

# Load environment variables from backend/.env if present
ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

MAX_TRANSLATION_UTF8_BYTES = 450


def get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "")
    if not raw.strip():
        return list(DEFAULT_CORS_ORIGINS)
    origins = [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]
    return origins or list(DEFAULT_CORS_ORIGINS)


def get_http_timeout() -> int:
    raw = os.getenv("HTTP_TIMEOUT_SECONDS", "15").strip()
    try:
        value = int(raw)
        return max(3, min(value, 60))
    except ValueError:
        return 15


def get_mymemory_email() -> str | None:
    email = os.getenv("MYMEMORY_EMAIL", "").strip()
    return email or None
