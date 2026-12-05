
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from urllib.error import HTTPError, URLError

from app.services.translation import get_translation_result


router = APIRouter(
    prefix="/translate",
    tags=["Translation"]
)


class TranslationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=450)


@router.post("/")
def translate(request: TranslationRequest):
    try:
        result = get_translation_result(request.text)
        return result

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except (HTTPError, URLError, TimeoutError):
        raise HTTPException(
            status_code=502,
            detail="Translation service is temporarily unavailable."
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An unexpected translation error occurred."
        )
