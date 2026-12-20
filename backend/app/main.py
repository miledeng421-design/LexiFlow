from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.translation import router as translation_router
from app.api.vocabulary import router as vocabulary_router
from app.config import get_cors_origins
from app.database import get_engine

app = FastAPI(
    title="LexiFlow API",
    description="Smart Bilingual Vocabulary Learning Platform",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(vocabulary_router)
app.include_router(translation_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to LexiFlow API v3!",
        "status": "Running",
        "version": "3.0.0",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "version": "3.0.0",
    }


@app.get("/health/db")
def database_health_check():
    try:
        engine = get_engine()
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail=f"Database unavailable: {error.__class__.__name__}",
        )
