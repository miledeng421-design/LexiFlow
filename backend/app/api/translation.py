from urllib.error import HTTPError, URLError

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, field_validator

from app.config import MAX_TRANSLATION_UTF8_BYTES
from app.services.translation import (
    TranslationRateLimitError,
    TranslationUpstreamError,
    get_translation_result,
)

router = APIRouter(
    prefix="/translate",
    tags=["Translation"],
)


class TranslationRequest(BaseModel):
    text: str
    include_example_translation: bool = True

    @field_validator("text")
    @classmethod
    def validate_text_utf8(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Please enter some text.")
        if len(stripped.encode("utf-8")) > MAX_TRANSLATION_UTF8_BYTES:
            raise ValueError(
                f"Text exceeds {MAX_TRANSLATION_UTF8_BYTES} UTF-8 bytes "
                "(approx. 150 Chinese characters or 450 English characters)."
            )
        return stripped


@router.post("/")
def translate(request: TranslationRequest):
    try:
        return get_translation_result(
            request.text,
            include_example_translation=request.include_example_translation,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except TranslationRateLimitError as error:
        raise HTTPException(
            status_code=429,
            detail=str(error),
        )

    except (TranslationUpstreamError, HTTPError, URLError, TimeoutError):
        raise HTTPException(
            status_code=502,
            detail="Translation service is temporarily unavailable.",
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An unexpected translation error occurred.",
        )
