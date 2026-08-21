import datetime as _dt
import logging
import os
from datetime import datetime

import anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.price_history import PriceHistory
from app.models.watchlist import WatchlistItem
from app.services.finnhub_service import (
    get_company_news,
    get_company_profile,
    get_market_news,
    get_quote,
    get_quotes_batch,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/markets", tags=["markets"])

# ── Index ETF mapping ─────────────────────────────────────────────
INDEX_MAP = [
    {"symbol": "SPY", "name": "S&P 500"},
    {"symbol": "QQQ", "name": "NASDAQ"},
    {"symbol": "DIA", "name": "DOW"},
    {"symbol": "IWM", "name": "RUSSELL"},
]

DEFAULT_WATCHLIST = ["SPY", "AAPL", "NVDA", "MSFT", "GOOGL"]


# ── Schemas ────────────────────────────────────────────────────────
class WatchlistAdd(BaseModel):
    symbol: str


class AIAnalysisRequest(BaseModel):
    symbol: str


# ── Helpers ────────────────────────────────────────────────────────
def _seed_watchlist(db: Session) -> None:
    """Seed default watchlist if table is empty."""
    if db.query(WatchlistItem).count() == 0:
        for sym in DEFAULT_WATCHLIST:
            db.add(WatchlistItem(symbol=sym))
        db.commit()


def _check_finnhub():
    if not os.getenv("FINNHUB_API_KEY"):
        raise HTTPException(status_code=503, detail="FINNHUB_API_KEY not configured")


def _record_price(db: Session, symbol: str, quote: dict) -> None:
    """Persist today's observed price (plus the prior session's close the
    first time a symbol is seen) so sparklines can accumulate — Finnhub's
    free tier has no historical candles. Caller commits."""
    if quote.get("error") or not quote.get("price"):
        return
    today = _dt.date.today()

    def upsert(day: _dt.date, price) -> None:
        if not price:
            return
        exists = (
            db.query(PriceHistory)
            .filter(PriceHistory.symbol == symbol, PriceHistory.date == day)
            .first()
        )
        if not exists:
            db.add(PriceHistory(symbol=symbol, date=day, price=float(price)))

    upsert(today, quote["price"])
    # Previous session's close, dated to the prior weekday — approximate
    # around holidays, invisible at sparkline resolution
    prev_day = today - _dt.timedelta(days=1)
    while prev_day.weekday() >= 5:
        prev_day -= _dt.timedelta(days=1)
    upsert(prev_day, quote.get("prev_close"))


def _price_series(db: Session, symbol: str, days: int = 30) -> dict:
    """Accumulated daily price series for a symbol (oldest first)."""
    cutoff = _dt.date.today() - _dt.timedelta(days=days)
    rows = (
        db.query(PriceHistory)
        .filter(PriceHistory.symbol == symbol, PriceHistory.date >= cutoff)
        .order_by(PriceHistory.date)
        .all()
    )
    return {
        "closes": [r.price for r in rows],
        "dates": [r.date.isoformat() for r in rows],
        "supported": len(rows) >= 2,
        "source": "quote-history",
    }


# ── Endpoints ──────────────────────────────────────────────────────

@router.get("/indices")
def market_indices(db: Session = Depends(get_db)):
    """Live quotes for major index-tracking ETFs. Prices are the ETF's,
    not the index level — the frontend labels them as proxies."""
    _check_finnhub()
    indices = []
    for idx in INDEX_MAP:
        q = get_quote(idx["symbol"])
        _record_price(db, idx["symbol"], q)
        indices.append({
            "symbol": idx["symbol"],
            "name": idx["name"],
            "proxy": True,
            "price": q["price"],
            "change": q["change"],
            "change_pct": q["change_pct"],
            "error": q.get("error", False),
        })
    db.commit()
    return {"indices": indices}


@router.get("/news")
def market_news():
    """General market news headlines for the ticker."""
    _check_finnhub()
    headlines = get_market_news("general")
    return {"headlines": headlines}


@router.get("/watchlist")
def get_watchlist(db: Session = Depends(get_db)):
    """Returns all watchlist items with live quotes and sparkline data."""
    _check_finnhub()
    _seed_watchlist(db)

    items = db.query(WatchlistItem).order_by(WatchlistItem.added_at).all()

    # Record prices first and commit so the sparkline queries below see
    # today's points (session does not autoflush pending adds)
    quotes = {}
    for item in items:
        quotes[item.symbol] = get_quote(item.symbol)
        _record_price(db, item.symbol, quotes[item.symbol])
    db.commit()

    watchlist = []
    for item in items:
        q = quotes[item.symbol]
        profile = get_company_profile(item.symbol)
        spark = _price_series(db, item.symbol)
        watchlist.append({
            "symbol": item.symbol,
            "name": profile.get("name") or item.symbol,
            "price": q["price"],
            "change": q["change"],
            "change_pct": q["change_pct"],
            "high": q["high"],
            "low": q["low"],
            "error": q.get("error", False),
            # Built from accumulated daily quotes (free tier has no candles)
            "sparkline": spark["closes"],
            "sparkline_supported": spark["supported"],
        })
    return {"watchlist": watchlist}


@router.post("/watchlist")
def add_to_watchlist(body: WatchlistAdd, db: Session = Depends(get_db)):
    """Add a symbol to the watchlist."""
    symbol = body.symbol.upper().strip()
    existing = db.query(WatchlistItem).filter(WatchlistItem.symbol == symbol).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"{symbol} already in watchlist")
    item = WatchlistItem(symbol=symbol)
    db.add(item)
    db.commit()
    return {"status": "added", "symbol": symbol}


@router.delete("/watchlist/{symbol}")
def remove_from_watchlist(symbol: str, db: Session = Depends(get_db)):
    """Remove a symbol from the watchlist."""
    item = db.query(WatchlistItem).filter(WatchlistItem.symbol == symbol.upper()).first()
    if not item:
        raise HTTPException(status_code=404, detail=f"{symbol} not in watchlist")
    db.delete(item)
    db.commit()
    return {"status": "removed", "symbol": symbol.upper()}


@router.get("/quote/{symbol}")
def stock_detail(symbol: str, db: Session = Depends(get_db)):
    """Full quote + price history + news + profile for a specific symbol."""
    _check_finnhub()
    symbol = symbol.upper()
    q = get_quote(symbol)
    _record_price(db, symbol, q)
    db.commit()
    candles = _price_series(db, symbol)
    news = get_company_news(symbol)
    profile = get_company_profile(symbol)

    return {
        "symbol": symbol,
        "quote": q,
        "candles": candles,
        "news": news,
        "profile": profile,
    }


@router.get("/lookup/{symbol}")
def symbol_lookup(symbol: str):
    """Direct quote + profile lookup for a ticker (free-tier friendly)."""
    _check_finnhub()
    symbol = symbol.upper().strip()
    q = get_quote(symbol)
    if q.get("error") or (q["price"] == 0 and q["change"] == 0):
        raise HTTPException(status_code=404, detail=f"No data found for {symbol}")
    profile = get_company_profile(symbol)
    return {
        "symbol": symbol,
        "name": profile.get("name") or symbol,
        "price": q["price"],
        "change": q["change"],
        "change_pct": q["change_pct"],
        "high": q["high"],
        "low": q["low"],
        "industry": profile.get("industry"),
        "exchange": profile.get("exchange"),
    }


@router.post("/ai-analysis")
def ai_analysis(body: AIAnalysisRequest, db: Session = Depends(get_db)):
    """Claude analyzes a stock using latest news + price data."""
    _check_finnhub()

    symbol = body.symbol.upper()

    # Gather data for Claude
    quote = get_quote(symbol)
    _record_price(db, symbol, quote)
    db.commit()
    news = get_company_news(symbol, days=7)
    profile = get_company_profile(symbol)
    candles = _price_series(db, symbol)

    # Build context for Claude
    news_text = "\n".join(
        f"- [{n['source']}] {n['headline']}" for n in news[:8]
    )

    closes = candles.get("closes", [])
    price_trend = ""
    if len(closes) >= 2:
        pct_30d = ((closes[-1] - closes[0]) / closes[0]) * 100 if closes[0] else 0
        price_trend = f"Observed price change over last {len(closes)} sessions: {pct_30d:+.1f}%"

    prompt = f"""Analyze {symbol} ({profile.get('name', symbol)}) for a retail investor.

Current Data:
- Price: ${quote['price']:.2f}
- Day Change: {quote['change_pct']:+.2f}%
- Day Range: ${quote['low']:.2f} - ${quote['high']:.2f}
- Previous Close: ${quote['prev_close']:.2f}
- Industry: {profile.get('industry', 'N/A')}
- Market Cap: {profile.get('market_cap', 'N/A')}B
- {price_trend}

Recent News:
{news_text or 'No recent news available.'}

Provide:
1. A 2-3 sentence analysis of current price action and sentiment
2. Overall sentiment: BULLISH, BEARISH, or NEUTRAL
3. 3 key bullet points (risks and catalysts)

Respond in this exact JSON format:
{{"analysis": "...", "sentiment": "BULLISH|BEARISH|NEUTRAL", "key_points": ["point1", "point2", "point3"]}}"""

    try:
        ai_client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
        response = ai_client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1024,
            messages=[{"role": "user", "content": prompt}],
            system="You are a concise Wall Street market analyst. Respond ONLY with the requested JSON. No markdown fences.",
        )

        import json
        text = response.content[0].text.strip()
        # Try to parse JSON from response
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            # Try extracting JSON from markdown fences
            if "```" in text:
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
                data = json.loads(text.strip())
            else:
                data = {
                    "analysis": text,
                    "sentiment": "NEUTRAL",
                    "key_points": [],
                }

        return {
            "symbol": symbol,
            "analysis": data.get("analysis", ""),
            "sentiment": data.get("sentiment", "NEUTRAL"),
            "key_points": data.get("key_points", []),
            "disclaimer": "Not financial advice. For informational purposes only.",
        }

    except Exception as e:
        logger.error(f"AI analysis error for {symbol}: {e}")
        return {
            "symbol": symbol,
            "analysis": f"Unable to generate analysis: {str(e)}",
            "sentiment": "NEUTRAL",
            "key_points": [],
            "disclaimer": "Not financial advice. For informational purposes only.",
        }
