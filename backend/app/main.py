
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.vocabulary import router as vocabulary_router
from app.api.translation import router as translation_router


app = FastAPI(
    title="LexiFlow API",
    description="Smart Vocabulary Learning Platform",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register API routers
app.include_router(vocabulary_router)
app.include_router(translation_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to LexiFlow API!",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
