from sqlalchemy import text

from app.database import get_engine

try:
    engine = get_engine()
    with engine.connect() as connection:
        result = connection.execute(text("SELECT 1"))
        print("Database connection successful!")
        print("Test result:", result.scalar())
except Exception as e:
    print("Database connection failed!")
    print("Error:", e)
