from sqlalchemy import inspect, text

from app.core.database import Base, engine
from app.models import *  # noqa: F401, F403 — ensure all models are registered


def _migrate_plaid_category() -> None:
    """Add plaid_category column to transactions table if missing."""
    inspector = inspect(engine)
    if "transactions" in inspector.get_table_names():
        columns = [c["name"] for c in inspector.get_columns("transactions")]
        if "plaid_category" not in columns:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE transactions ADD COLUMN plaid_category VARCHAR(255)"))


def init_db() -> None:
    """Create all tables in the database."""
    Base.metadata.create_all(bind=engine)
    _migrate_plaid_category()


if __name__ == "__main__":
    init_db()
    print("Database tables created successfully.")
