from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models.account import Account
from app.models.transaction import Transaction
from app.schemas.account import AccountOut, AccountSummary

ASSET_TYPES = {"checking", "savings", "investment"}
LIABILITY_TYPES = {"credit", "loan"}

router = APIRouter(prefix="/accounts", tags=["accounts"])


@router.get("", response_model=list[AccountOut])
def list_accounts(db: Session = Depends(get_db)):
    """List all accounts with current balances and institution name."""
    accounts = (
        db.query(Account)
        .options(joinedload(Account.institution))
        .order_by(Account.created_at.desc())
        .all()
    )
    results = []
    for acct in accounts:
        data = AccountOut.model_validate(acct).model_dump()
        data["institution_name"] = acct.institution.name if acct.institution else None
        results.append(AccountOut(**data))
    return results


@router.get("/summary", response_model=AccountSummary)
def account_summary(db: Session = Depends(get_db)):
    """Return totals: assets, liabilities, net worth."""
    accounts = db.query(Account).all()

    total_assets = 0.0
    total_liabilities = 0.0

    for acct in accounts:
        balance = float(acct.current_balance or 0)
        if acct.type in ASSET_TYPES:
            total_assets += balance
        elif acct.type in LIABILITY_TYPES:
            total_liabilities += abs(balance)

    return AccountSummary(
        total_assets=round(total_assets, 2),
        total_liabilities=round(total_liabilities, 2),
        net_worth=round(total_assets - total_liabilities, 2),
        account_count=len(accounts),
    )


@router.get("/{account_id}", response_model=AccountOut)
def get_account(account_id: int, db: Session = Depends(get_db)):
    """Return a single account with full detail."""
    account = (
        db.query(Account)
        .options(joinedload(Account.institution))
        .filter_by(id=account_id)
        .first()
    )
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    data = AccountOut.model_validate(account).model_dump()
    data["institution_name"] = account.institution.name if account.institution else None
    return AccountOut(**data)


@router.delete("/{account_id}", status_code=204)
def delete_account(account_id: int, db: Session = Depends(get_db)):
    """Remove an account and all its transactions."""
    account = db.query(Account).filter_by(id=account_id).first()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    # Delete associated transactions first
    db.query(Transaction).filter_by(account_id=account_id).delete()
    db.delete(account)
    db.commit()
