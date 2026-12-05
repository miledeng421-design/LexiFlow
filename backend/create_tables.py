
from app.database import engine, Base
from app.models.vocabulary import Vocabulary

# Create all database tables
Base.metadata.create_all(bind=engine)

print("Database tables created successfully!")
