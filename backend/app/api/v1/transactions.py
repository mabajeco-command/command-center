import calendar as _cal
import datetime as _dt
import math
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import extract, func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.transaction import Transaction
from app.schemas.transaction import (
    TransactionOut,
    TransactionPage,
    TransactionSummary,
    TransactionUpdate,
)
from app.services.categorization_service import categorize_transaction
from app.services.recurring_service import detect_recurring, build_recurring_summary

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("", response_model=TransactionPage)
def list_transactions(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    account_id: Optional[int] = None,
    category: Optional[str] = None,
    start_date: Optional[_dt.date] = None,
    end_date: Optional[_dt.date] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Transaction)

    if account_id is not None:
        query = query.filter(Transaction.account_id == account_id)
    if category is not None:
        query = query.filter(Transaction.category == category)
    if start_date is not None:
        query = query.filter(Transaction.date >= start_date)
    if end_date is not None:
        query = query.filter(Transaction.date <= end_date)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Transaction.name.ilike(pattern),
                Transaction.merchant_name.ilike(pattern),
            )
        )

    total = query.count()
    pages = math.ceil(total / limit) if total > 0 else 1
    items = (
        query.order_by(Transaction.date.desc(), Transaction.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return TransactionPage(
        items=items, total=total, page=page, limit=limit, pages=pages
    )


@router.get("/summary", response_model=TransactionSummary)
def transaction_summary(
    start_date: _dt.date = Query(...),
    end_date: _dt.date = Query(...),
    account_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Transaction).filter(
        Transaction.date >= start_date,
        Transaction.date <= end_date,
        Transaction.pending == False,  # noqa: E712
    )
    if account_id is not None:
        query = query.filter(Transaction.account_id == account_id)

    # Plaid convention: positive = money out, negative = money in
    total_spending = (
        query.filter(Transaction.amount > 0)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )
    total_income = (
        query.filter(Transaction.amount < 0)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )
    count = query.count()

    income_abs = abs(float(total_income))
    spending = float(total_spending)

    return TransactionSummary(
        start_date=start_date,
        end_date=end_date,
        total_income=income_abs,
        total_spending=spending,
        net=income_abs - spending,
        transaction_count=count,
    )


@router.get("/recurring")
def get_recurring(db: Session = Depends(get_db)):
    """Detect and return recurring transactions with summary."""
    recurring = detect_recurring(db)
    summary = build_recurring_summary(recurring)
    return {"recurring": recurring, "summary": summary}


@router.get("/recurring/summary")
def get_recurring_summary(db: Session = Depends(get_db)):
    """Lightweight recurring summary for dashboard widget."""
    recurring = detect_recurring(db)
    summary = build_recurring_summary(recurring)
    # Include top subscription names for the widget
    expenses = [r for r in recurring if not r["is_income"]]
    top_names = [r["name"] for r in expenses[:5]]
    return {**summary, "top_names": top_names}


@router.get("/calendar")
def get_calendar(db: Session = Depends(get_db)):
    """Monthly P&L for every month that has transactions."""
    rows = (
        db.query(
            extract("year", Transaction.date).label("year"),
            extract("month", Transaction.date).label("month"),
            func.count(Transaction.id).label("tx_count"),
            func.coalesce(
                func.sum(
                    func.case(
                        (Transaction.amount > 0, Transaction.amount),
                        else_=0,
                    )
                ),
                0,
            ).label("spending"),
            func.coalesce(
                func.sum(
                    func.case(
                        (Transaction.amount < 0, Transaction.amount),
                        else_=0,
                    )
                ),
                0,
            ).label("income"),
        )
        .filter(Transaction.pending == False)  # noqa: E712
        .group_by("year", "month")
        .order_by(extract("year", Transaction.date).desc(), extract("month", Transaction.date).desc())
        .all()
    )

    months = []
    for r in rows:
        year, month = int(r.year), int(r.month)
        income_abs = abs(float(r.income))
        spending = float(r.spending)
        months.append({
            "year": year,
            "month": month,
            "label": _dt.date(year, month, 1).strftime("%B %Y"),
            "total_income": round(income_abs, 2),
            "total_spending": round(spending, 2),
            "net": round(income_abs - spending, 2),
            "transaction_count": r.tx_count,
        })

    return {"months": months}


@router.get("/calendar/{year}/{month}")
def get_calendar_month(year: int, month: int, db: Session = Depends(get_db)):
    """Full month detail with category breakdown."""
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Month must be 1-12")

    first_day = _dt.date(year, month, 1)
    last_day = _dt.date(year, month, _cal.monthrange(year, month)[1])

    base = db.query(Transaction).filter(
        Transaction.date >= first_day,
        Transaction.date <= last_day,
        Transaction.pending == False,  # noqa: E712
    )

    # Totals
    spending = float(
        base.filter(Transaction.amount > 0)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )
    income_abs = abs(float(
        base.filter(Transaction.amount < 0)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    ))
    tx_count = base.count()

    # Category breakdown
    cat_rows = (
        base.with_entities(
            func.coalesce(Transaction.category, "OTHER").label("category"),
            func.sum(Transaction.amount).label("total"),
            func.count(Transaction.id).label("count"),
        )
        .group_by("category")
        .order_by(func.sum(Transaction.amount).desc())
        .all()
    )

    categories = []
    for cr in cat_rows:
        amt = float(cr.total)
        categories.append({
            "category": cr.category,
            "amount": round(abs(amt), 2),
            "is_income": amt < 0,
            "transaction_count": cr.count,
        })

    # Top transactions
    top_expenses = (
        base.filter(Transaction.amount > 0)
        .order_by(Transaction.amount.desc())
        .limit(10)
        .all()
    )
    top_income = (
        base.filter(Transaction.amount < 0)
        .order_by(Transaction.amount.asc())
        .limit(10)
        .all()
    )

    def tx_to_dict(t: Transaction) -> dict:
        return {
            "id": t.id,
            "name": t.merchant_name or t.name,
            "amount": abs(float(t.amount)),
            "date": t.date.isoformat(),
            "category": t.category or "OTHER",
        }

    return {
        "year": year,
        "month": month,
        "label": first_day.strftime("%B %Y"),
        "total_income": round(income_abs, 2),
        "total_spending": round(spending, 2),
        "net": round(income_abs - spending, 2),
        "transaction_count": tx_count,
        "categories": categories,
        "top_expenses": [tx_to_dict(t) for t in top_expenses],
        "top_income": [tx_to_dict(t) for t in top_income],
    }


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction(transaction_id: int, db: Session = Depends(get_db)):
    txn = db.get(Transaction, transaction_id)
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return txn


@router.patch("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: int,
    body: TransactionUpdate,
    db: Session = Depends(get_db),
):
    txn = db.get(Transaction, transaction_id)
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")

    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(txn, field, value)

    db.commit()
    db.refresh(txn)
    return txn


@router.post("/recategorize")
def recategorize_all(db: Session = Depends(get_db)):
    """Re-run auto-categorization on all existing transactions."""
    transactions = db.query(Transaction).all()
    updated = 0
    for tx in transactions:
        new_cat = categorize_transaction(tx.name, tx.plaid_category)
        if new_cat != tx.category:
            tx.category = new_cat
            updated += 1
    db.commit()
    return {"updated": updated, "total": len(transactions)}
