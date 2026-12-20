from app.database import Base, get_engine
from app.models.vocabulary import ReviewLog, Vocabulary  # noqa: F401

engine = get_engine()
Base.metadata.create_all(bind=engine)

print("Database tables created successfully!")
