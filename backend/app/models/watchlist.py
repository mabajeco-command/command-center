from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String

from app.core.database import Base


class WatchlistItem(Base):
    __tablename__ = "watchlist"

    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String, unique=True, nullable=False)
    added_at = Column(DateTime, default=datetime.utcnow)
