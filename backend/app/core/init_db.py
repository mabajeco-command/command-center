from app.core.database import Base, engine
from app.models import *  # noqa: F401, F403 — ensure all models are registered


def init_db() -> None:
    """Create all tables in the database."""
    Base.metadata.create_all(bind=engine)


if __name__ == "__main__":
    init_db()
    print("Database tables created successfully.")
