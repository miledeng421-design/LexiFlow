import os
from functools import lru_cache
from typing import Generator

from sqlalchemy import URL, create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

# Ensure backend/.env is loaded before reading env vars
import app.config  # noqa: F401

# Base class for database models (safe to import without .env configured)
Base = declarative_base()


def build_database_url() -> str | URL:
    """
    Build the SQLAlchemy database URL lazily from environment variables.
    Supports DATABASE_URL directly (useful for testing or cloud hosting)
    or discrete PostgreSQL DB_* variables.
    """
    direct_url = os.getenv("DATABASE_URL", "").strip()
    if direct_url:
        return direct_url

    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_host = os.getenv("DB_HOST", "localhost")
    db_port = os.getenv("DB_PORT", "5432")
    db_name = os.getenv("DB_NAME")

    if not all([db_user, db_password, db_name]):
        raise ValueError(
            "Database configuration is incomplete. "
            "Check your backend/.env file or set DATABASE_URL."
        )

    return URL.create(
        drivername="postgresql+psycopg",
        username=db_user,
        password=db_password,
        host=db_host,
        port=int(db_port),
        database=db_name,
    )


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    """Lazily create and cache the SQLAlchemy engine."""
    return create_engine(build_database_url(), pool_pre_ping=True)


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker[Session]:
    """Lazily create and cache the SQLAlchemy session factory."""
    return sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=get_engine(),
    )


def get_db() -> Generator[Session, None, None]:
    """FastAPI database session dependency."""
    session_local = get_session_factory()
    db = session_local()
    try:
        yield db
    finally:
        db.close()
