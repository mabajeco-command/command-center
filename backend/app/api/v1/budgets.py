import calendar
import datetime as _dt

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.budget import Budget
from app.models.transaction import Transaction
from app.schemas.budget import BudgetCreate, BudgetOut, BudgetSummaryOut, BudgetUpdate

router = APIRouter(prefix="/budgets", tags=["budgets"])


def _month_range() -> tuple[_dt.date, _dt.date]:
    """Return (first_day, last_day) of the current month."""
    today = _dt.date.today()
    last_day = calendar.monthrange(today.year, today.month)[1]
    return _dt.date(today.year, today.month, 1), _dt.date(today.year, today.month, last_day)


def _spending_by_category(db: Session) -> dict[str, dict]:
    """Get current month spending and transaction count grouped by category."""
    start, end = _month_range()
    rows = (
        db.query(
            Transaction.category,
            func.coalesce(func.sum(Transaction.amount), 0),
            func.count(Transaction.id),
        )
        .filter(
            Transaction.date >= start,
            Transaction.date <= end,
            Transaction.amount > 0,
            Transaction.pending == False,  # noqa: E712
        )
        .group_by(Transaction.category)
        .all()
    )
    return {
        cat: {"spent": round(float(amt), 2), "count": int(cnt)}
        for cat, amt, cnt in rows
    }


def _compute_status(spent: float, limit: float, days_elapsed: int, days_in_month: int) -> tuple[str, float]:
    """Return (status, projected_spending)."""
    if days_elapsed == 0:
        days_elapsed = 1
    daily_rate = spent / days_elapsed
    projected = round(daily_rate * days_in_month, 2)

    if spent > limit:
        return "EXCEEDED", projected
    if spent / limit > 0.75 or projected > limit:
        return "WARNING", projected
    return "ON_TRACK", projected


def _enrich_budget(budget: Budget, spending: dict[str, dict]) -> BudgetOut:
    """Build a BudgetOut with computed fields."""
    today = _dt.date.today()
    _, last_day = _month_range()
    days_in_month = last_day.day
    days_elapsed = today.day
    days_remaining = days_in_month - days_elapsed

    cat_data = spending.get(budget.category, {"spent": 0.0, "count": 0})
    spent = cat_data["spent"]
    limit = float(budget.monthly_limit)
    remaining = round(limit - spent, 2)
    percent_used = round((spent / limit) * 100, 1) if limit > 0 else 0.0
    status, projected = _compute_status(spent, limit, days_elapsed, days_in_month)

    data = BudgetOut.model_validate(budget).model_dump()
    data.update(
        spent_this_month=spent,
        remaining=remaining,
        percent_used=percent_used,
        status=status,
        transaction_count=cat_data["count"],
        days_remaining_in_month=days_remaining,
        projected_spending=projected,
    )
    return BudgetOut(**data)


# ── Endpoints ──────────────────────────────────────────────────────


@router.get("", response_model=list[BudgetOut])
def list_budgets(db: Session = Depends(get_db)):
    budgets = db.query(Budget).order_by(Budget.category).all()
    spending = _spending_by_category(db)
    return [_enrich_budget(b, spending) for b in budgets]


@router.post("", response_model=BudgetOut, status_code=201)
def create_budget(body: BudgetCreate, db: Session = Depends(get_db)):
    existing = db.query(Budget).filter(Budget.category == body.category).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Budget for {body.category} already exists")

    budget = Budget(**body.model_dump())
    db.add(budget)
    db.commit()
    db.refresh(budget)
    spending = _spending_by_category(db)
    return _enrich_budget(budget, spending)


@router.patch("/{budget_id}", response_model=BudgetOut)
def update_budget(budget_id: int, body: BudgetUpdate, db: Session = Depends(get_db)):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(budget, field, value)

    db.commit()
    db.refresh(budget)
    spending = _spending_by_category(db)
    return _enrich_budget(budget, spending)


@router.delete("/{budget_id}", status_code=204)
def delete_budget(budget_id: int, db: Session = Depends(get_db)):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    db.delete(budget)
    db.commit()


@router.get("/summary", response_model=BudgetSummaryOut)
def budget_summary(db: Session = Depends(get_db)):
    budgets = db.query(Budget).filter(Budget.is_active == True).order_by(Budget.category).all()  # noqa: E712
    spending = _spending_by_category(db)

    enriched = [_enrich_budget(b, spending) for b in budgets]

    budgeted_categories = {b.category for b in budgets}
    total_budgeted = sum(float(b.monthly_limit) for b in budgets)
    total_spent = sum(e.spent_this_month for e in enriched)
    total_remaining = round(total_budgeted - total_spent, 2)

    on_track = sum(1 for e in enriched if e.status == "ON_TRACK")
    warning = sum(1 for e in enriched if e.status == "WARNING")
    exceeded = sum(1 for e in enriched if e.status == "EXCEEDED")

    # Unbudgeted spending
    unbudgeted_cats = []
    unbudgeted_total = 0.0
    for cat, data in spending.items():
        if cat and cat not in budgeted_categories:
            unbudgeted_cats.append({"category": cat, "spent": data["spent"]})
            unbudgeted_total += data["spent"]

    today = _dt.date.today()
    month_label = today.strftime("%B %Y")

    return BudgetSummaryOut(
        month=month_label,
        total_budgeted=total_budgeted,
        total_spent=round(total_spent, 2),
        total_remaining=total_remaining,
        categories_on_track=on_track,
        categories_warning=warning,
        categories_exceeded=exceeded,
        unbudgeted_spending=round(unbudgeted_total, 2),
        unbudgeted_categories=sorted(unbudgeted_cats, key=lambda x: x["spent"], reverse=True),
        budgets=enriched,
    )
