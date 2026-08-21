from sqlalchemy import Column, Date, Float, Integer, String, UniqueConstraint

from app.core.database import Base


class PriceHistory(Base):
    """One observed closing/latest price per symbol per day.

    Accumulated from the quotes the app already fetches (Finnhub free
    tier has no historical candles) — feeds watchlist sparklines and
    the stock detail trend.
    """

    __tablename__ = "price_history"
    __table_args__ = (UniqueConstraint("symbol", "date", name="uq_price_history_symbol_date"),)

    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String, nullable=False, index=True)
    date = Column(Date, nullable=False)
    price = Column(Float, nullable=False)
