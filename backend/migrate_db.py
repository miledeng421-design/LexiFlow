"""
Idempotent schema migration script for upgrading a LexiFlow v1/v2 database to v3.
Preserves all existing vocabulary records.

Usage (from backend/):
    python migrate_db.py
"""

from sqlalchemy import inspect, text

from app.database import Base, get_engine
from app.models.vocabulary import ReviewLog, Vocabulary  # noqa: F401


def migrate() -> None:
    engine = get_engine()
    dialect = engine.dialect.name
    inspector = inspect(engine)

    if "vocabulary" not in inspector.get_table_names():
        Base.metadata.create_all(bind=engine)
        print("Created fresh vocabulary table for LexiFlow v2.")
        return

    existing_columns = {col["name"] for col in inspector.get_columns("vocabulary")}
    datetime_type = "TIMESTAMP WITH TIME ZONE" if dialect == "postgresql" else "DATETIME"

    migrations: list[tuple[str, str]] = [
        ("phonetic", "ALTER TABLE vocabulary ADD COLUMN phonetic VARCHAR(100)"),
        ("example_translation", "ALTER TABLE vocabulary ADD COLUMN example_translation TEXT"),
        ("audio_url", "ALTER TABLE vocabulary ADD COLUMN audio_url VARCHAR(500)"),
        ("notes", "ALTER TABLE vocabulary ADD COLUMN notes TEXT"),
        ("tags", "ALTER TABLE vocabulary ADD COLUMN tags VARCHAR(500)"),
        (
            "review_count",
            "ALTER TABLE vocabulary ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0",
        ),
        (
            "lapses",
            "ALTER TABLE vocabulary ADD COLUMN lapses INTEGER NOT NULL DEFAULT 0",
        ),
        (
            "review_interval",
            "ALTER TABLE vocabulary ADD COLUMN review_interval INTEGER NOT NULL DEFAULT 0",
        ),
        (
            "ease_factor",
            "ALTER TABLE vocabulary ADD COLUMN ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5"
            if dialect == "postgresql"
            else "ALTER TABLE vocabulary ADD COLUMN ease_factor REAL NOT NULL DEFAULT 2.5",
        ),
        (
            "next_review_at",
            f"ALTER TABLE vocabulary ADD COLUMN next_review_at {datetime_type}",
        ),
        (
            "updated_at",
            (
                f"ALTER TABLE vocabulary ADD COLUMN updated_at {datetime_type} "
                "NOT NULL DEFAULT CURRENT_TIMESTAMP"
                if dialect == "postgresql"
                else f"ALTER TABLE vocabulary ADD COLUMN updated_at {datetime_type}"
            ),
        ),
    ]

    with engine.begin() as conn:
        added = 0
        for col_name, ddl in migrations:
            if col_name not in existing_columns:
                conn.execute(text(ddl))
                print(f"Added column: {col_name}")
                added += 1

        if added == 0:
            print("All columns are already up to date.")

        # Ensure updated_at has values on SQLite rows
        if "updated_at" not in existing_columns and dialect != "postgresql":
            conn.execute(
                text(
                    "UPDATE vocabulary SET updated_at = created_at WHERE updated_at IS NULL"
                )
            )

        # Ensure helpful indexes exist
        existing_indexes = {idx["name"] for idx in inspector.get_indexes("vocabulary")}

        if "ix_vocabulary_status" not in existing_indexes:
            conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_vocabulary_status ON vocabulary (status)")
            )
            print("Created index: ix_vocabulary_status")

        if "ix_vocabulary_next_review_at" not in existing_indexes:
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_vocabulary_next_review_at "
                    "ON vocabulary (next_review_at)"
                )
            )
            print("Created index: ix_vocabulary_next_review_at")

        # Check for case-insensitive duplicates before adding unique index
        dup_rows = conn.execute(
            text(
                "SELECT LOWER(word) AS w, language, COUNT(*) AS cnt "
                "FROM vocabulary GROUP BY LOWER(word), language HAVING COUNT(*) > 1"
            )
        ).fetchall()

        if dup_rows:
            print("WARNING: Duplicate entries detected; unique index was skipped:")
            for row in dup_rows:
                print(f"  - word={row[0]!r}, language={row[1]!r}, count={row[2]}")
            print("Resolve duplicates manually and re-run migrate_db.py.")
        else:
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_vocabulary_lower_word_language "
                    "ON vocabulary (LOWER(word), language)"
                )
            )
            print("Ensured unique index: uq_vocabulary_lower_word_language")

    # Ensure review_logs table exists for v3 learning analytics & streaks
    inspector = inspect(engine)
    if "review_logs" not in inspector.get_table_names():
        ReviewLog.__table__.create(bind=engine)
        print("Created table: review_logs")

    print("Migration finished successfully!")


if __name__ == "__main__":
    migrate()
