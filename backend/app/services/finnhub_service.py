import finnhub
import os
import time
import logging
from datetime import datetime, timedelta
from functools import lru_cache
from threading import Lock

logger = logging.getLogger(__name__)

_client = None
_cache: dict = {}
_cache_lock = Lock()
CACHE_TTL = 30  # seconds


def _get_client():
    global _client
    if _client is None:
        api_key = os.getenv("FINNHUB_API_KEY", "")
        if not api_key:
            raise RuntimeError("FINNHUB_API_KEY not set in environment")
        _client = finnhub.Client(api_key=api_key)
    return _client


def _cached(key: str, ttl: int = CACHE_TTL):
    """Simple time-based cache to respect free-tier rate limits (60 calls/min)."""
    with _cache_lock:
        if key in _cache:
            val, ts = _cache[key]
            if time.time() - ts < ttl:
                return val
    return None


def _set_cache(key: str, val):
    with _cache_lock:
        _cache[key] = (val, time.time())


def get_quote(symbol: str) -> dict:
    """Real-time quote for a single ticker."""
    cache_key = f"quote:{symbol}"
    cached = _cached(cache_key)
    if cached:
        return cached

    try:
        q = _get_client().quote(symbol)
        result = {
            "symbol": symbol,
            "price": q.get("c", 0),
            "change": q.get("d", 0),
            "change_pct": q.get("dp", 0),
            "high": q.get("h", 0),
            "low": q.get("l", 0),
            "open": q.get("o", 0),
            "prev_close": q.get("pc", 0),
            "timestamp": q.get("t", 0),
        }
        _set_cache(cache_key, result)
        return result
    except Exception as e:
        logger.error(f"Error fetching quote for {symbol}: {e}")
        return {
            "symbol": symbol,
            "price": 0, "change": 0, "change_pct": 0,
            "high": 0, "low": 0, "open": 0, "prev_close": 0, "timestamp": 0,
            "error": str(e),
        }


def get_quotes_batch(symbols: list) -> list:
    """Quote for multiple tickers."""
    return [get_quote(s) for s in symbols]


def get_candles(symbol: str, days: int = 30) -> dict:
    """OHLCV candles for sparkline chart — daily resolution."""
    cache_key = f"candles:{symbol}:{days}"
    cached = _cached(cache_key, ttl=300)  # cache candles 5 min
    if cached:
        return cached

    try:
        end = int(time.time())
        start = int((datetime.now() - timedelta(days=days)).timestamp())
        candles = _get_client().stock_candles(symbol, "D", start, end)
        if candles.get("s") != "ok":
            return {"closes": [], "timestamps": []}
        result = {
            "closes": candles.get("c", []),
            "timestamps": candles.get("t", []),
            "opens": candles.get("o", []),
            "highs": candles.get("h", []),
            "lows": candles.get("l", []),
            "volumes": candles.get("v", []),
        }
        _set_cache(cache_key, result)
        return result
    except Exception as e:
        logger.error(f"Error fetching candles for {symbol}: {e}")
        return {"closes": [], "timestamps": []}


def get_company_news(symbol: str, days: int = 7) -> list:
    """Recent news for a specific stock."""
    cache_key = f"news:{symbol}"
    cached = _cached(cache_key, ttl=300)
    if cached:
        return cached

    try:
        end = datetime.now().strftime("%Y-%m-%d")
        start = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
        news = _get_client().company_news(symbol, _from=start, to=end)
        result = [
            {
                "headline": n.get("headline", ""),
                "summary": n.get("summary", ""),
                "source": n.get("source", ""),
                "url": n.get("url", ""),
                "datetime": n.get("datetime", 0),
                "image": n.get("image", ""),
            }
            for n in (news or [])[:10]
        ]
        _set_cache(cache_key, result)
        return result
    except Exception as e:
        logger.error(f"Error fetching news for {symbol}: {e}")
        return []


def get_market_news(category: str = "general") -> list:
    """General market news — category: general | forex | crypto | merger."""
    cache_key = f"market_news:{category}"
    cached = _cached(cache_key, ttl=300)
    if cached:
        return cached

    try:
        news = _get_client().general_news(category, min_id=0)
        result = [
            {
                "headline": n.get("headline", ""),
                "summary": n.get("summary", ""),
                "source": n.get("source", ""),
                "url": n.get("url", ""),
                "datetime": n.get("datetime", 0),
            }
            for n in (news or [])[:30]
        ]
        _set_cache(cache_key, result)
        return result
    except Exception as e:
        logger.error(f"Error fetching market news: {e}")
        return []


def get_company_profile(symbol: str) -> dict:
    """Company name, logo, market cap, industry."""
    cache_key = f"profile:{symbol}"
    cached = _cached(cache_key, ttl=3600)  # cache profiles 1 hour
    if cached:
        return cached

    try:
        profile = _get_client().company_profile2(symbol=symbol)
        result = {
            "name": profile.get("name"),
            "ticker": profile.get("ticker"),
            "logo": profile.get("logo"),
            "industry": profile.get("finnhubIndustry"),
            "market_cap": profile.get("marketCapitalization"),
            "exchange": profile.get("exchange"),
            "currency": profile.get("currency"),
            "ipo": profile.get("ipo"),
            "weburl": profile.get("weburl"),
        }
        _set_cache(cache_key, result)
        return result
    except Exception as e:
        logger.error(f"Error fetching profile for {symbol}: {e}")
        return {"name": symbol, "ticker": symbol}


def search_symbol(query: str) -> list:
    """Symbol search for adding to watchlist."""
    try:
        results = _get_client().symbol_search(query)
        return [
            {
                "symbol": r["symbol"],
                "description": r["description"],
                "type": r["type"],
            }
            for r in results.get("result", [])[:8]
            if r.get("type") in ("Common Stock", "ETP")
        ]
    except Exception as e:
        logger.error(f"Error searching for {query}: {e}")
        return []
