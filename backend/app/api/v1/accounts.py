from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.account import Account
from app.models.transaction import Transaction

router = APIRouter(prefix="/accounts", tags=["accounts"])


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
