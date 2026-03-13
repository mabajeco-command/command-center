import datetime as _dt

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.account import Account
from app.models.net_worth_snapshot import NetWorthSnapshot

ASSET_TYPES = {"checking", "savings", "investment", "depository", "other"}
LIABILITY_TYPES = {"credit", "loan"}


def calculate_current_networth(db: Session) -> dict:
    accounts = db.query(Account).all()

    total_assets = 0.0
    total_liabilities = 0.0
    breakdown = {"assets": [], "liabilities": []}

    for acct in accounts:
        balance = float(acct.current_balance or 0)
        entry = {
            "account_id": acct.id,
            "name": acct.name,
            "type": acct.type,
            "balance": balance,
            "source": getattr(acct, "source", "plaid") or "plaid",
            "last_updated": str(acct.last_updated) if getattr(acct, "last_updated", None) else None,
        }
        if acct.type in ASSET_TYPES:
            total_assets += balance
            breakdown["assets"].append(entry)
        elif acct.type in LIABILITY_TYPES:
            total_liabilities += abs(balance)
            breakdown["liabilities"].append(entry)

    net_worth = total_assets - total_liabilities

    return {
        "total_assets": round(total_assets, 2),
        "total_liabilities": round(total_liabilities, 2),
        "net_worth": round(net_worth, 2),
        "breakdown": breakdown,
    }


def take_snapshot(db: Session) -> NetWorthSnapshot:
    today = _dt.date.today()
    data = calculate_current_networth(db)

    existing = db.query(NetWorthSnapshot).filter(NetWorthSnapshot.date == today).first()
    if existing:
        existing.total_assets = data["total_assets"]
        existing.total_liabilities = data["total_liabilities"]
        existing.net_worth = data["net_worth"]
        existing.snapshot_data = data["breakdown"]
        db.commit()
        db.refresh(existing)
        return existing

    snapshot = NetWorthSnapshot(
        date=today,
        total_assets=data["total_assets"],
        total_liabilities=data["total_liabilities"],
        net_worth=data["net_worth"],
        snapshot_data=data["breakdown"],
    )
    db.add(snapshot)
    db.commit()
    db.refresh(snapshot)
    return snapshot


def get_history(db: Session, period: str) -> list[NetWorthSnapshot]:
    cutoff_map = {
        "7d": _dt.timedelta(days=7),
        "30d": _dt.timedelta(days=30),
        "90d": _dt.timedelta(days=90),
        "1y": _dt.timedelta(days=365),
    }

    query = db.query(NetWorthSnapshot).order_by(NetWorthSnapshot.date.asc())

    if period != "all" and period in cutoff_map:
        cutoff = _dt.date.today() - cutoff_map[period]
        query = query.filter(NetWorthSnapshot.date >= cutoff)

    return query.all()
