from datetime import date, timedelta, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.account import Account
from app.models.institution import Institution
from app.models.transaction import Transaction
from app.services import plaid_service
from app.services.categorization_service import categorize_transaction
from app.services.investment_service import sync_investments
from app.services.networth_service import take_snapshot

router = APIRouter(prefix="/plaid", tags=["plaid"])


# ── Request / Response schemas ────────────────────────────────────────


class LinkTokenResponse(BaseModel):
    link_token: str


class ExchangeTokenRequest(BaseModel):
    public_token: str
    institution_id: str  # Plaid institution ID from Link onSuccess metadata


class ExchangeTokenResponse(BaseModel):
    institution: str
    accounts_linked: int


class SyncResponse(BaseModel):
    accounts_updated: int
    transactions_added: int


# ── Routes ────────────────────────────────────────────────────────────


@router.post("/link-token", response_model=LinkTokenResponse)
def create_link_token(request: Request):
    """Generate a Plaid Link token for the frontend to open the Link UI."""
    try:
        origin = request.headers.get("origin") or request.headers.get("referer", "")
        redirect_uri = origin.rstrip("/") if "ngrok" in origin else None
        link_token = plaid_service.create_link_token(
            user_id="mabaje-family", redirect_uri=redirect_uri
        )
        return LinkTokenResponse(link_token=link_token)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Plaid error: {e}")


@router.post("/exchange-token", response_model=ExchangeTokenResponse)
def exchange_token(body: ExchangeTokenRequest, db: Session = Depends(get_db)):
    """Exchange a public token for an access token and persist institution + accounts."""
    try:
        token_data = plaid_service.exchange_public_token(body.public_token)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Token exchange failed: {e}")

    access_token = token_data["access_token"]

    # ── Upsert institution ────────────────────────────────────────
    institution = (
        db.query(Institution)
        .filter_by(plaid_institution_id=body.institution_id)
        .first()
    )
    if not institution:
        try:
            inst_data = plaid_service.fetch_institution(body.institution_id)
        except Exception:
            inst_data = {"name": "Unknown Institution", "logo": None}

        institution = Institution(
            plaid_institution_id=body.institution_id,
            name=inst_data["name"],
            logo_url=inst_data.get("logo"),
        )
        db.add(institution)
        db.flush()  # get institution.id

    # ── Fetch and persist accounts ────────────────────────────────
    try:
        plaid_accounts = plaid_service.fetch_accounts(access_token)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch accounts: {e}")

    linked = 0

    for acct in plaid_accounts:
        existing = (
            db.query(Account)
            .filter_by(plaid_account_id=acct["account_id"])
            .first()
        )
        if existing:
            # Update balances on re-link
            existing.current_balance = acct["current_balance"]
            existing.available_balance = acct["available_balance"]
            existing.plaid_access_token = access_token
            existing.last_synced = datetime.utcnow()
        else:
            db.add(
                Account(
                    institution_id=institution.id,
                    plaid_account_id=acct["account_id"],
                    plaid_access_token=access_token,
                    name=acct["name"],
                    official_name=acct["official_name"],
                    type=acct["type"],
                    subtype=acct["subtype"],
                    current_balance=acct["current_balance"],
                    available_balance=acct["available_balance"],
                    currency=acct["currency"],
                    last_synced=datetime.utcnow(),
                )
            )
            linked += 1

    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    # ── Fetch initial transactions (90 days) ────────────────────────
    try:
        end_dt = date.today()
        start_dt = end_dt - timedelta(days=90)
        txns = plaid_service.fetch_transactions(access_token, start_dt, end_dt)

        acct_id_map = {
            a.plaid_account_id: a.id
            for a in db.query(Account)
            .filter(Account.plaid_access_token == access_token)
            .all()
        }

        for t in txns:
            db_account_id = acct_id_map.get(t["account_id"])
            if not db_account_id:
                continue
            existing_tx = (
                db.query(Transaction)
                .filter_by(plaid_transaction_id=t["transaction_id"])
                .first()
            )
            if not existing_tx:
                plaid_cat = t.get("personal_finance_category") or t["category"]
                db.add(
                    Transaction(
                        account_id=db_account_id,
                        plaid_transaction_id=t["transaction_id"],
                        amount=t["amount"],
                        date=t["date"],
                        name=t["name"],
                        merchant_name=t["merchant_name"],
                        category=categorize_transaction(
                            t["name"],
                            plaid_category=plaid_cat,
                            merchant_name=t["merchant_name"],
                            db=db,
                        ),
                        plaid_category=plaid_cat,
                        subcategory=t["subcategory"],
                        pending=t["pending"],
                    )
                )
        db.commit()
    except Exception:
        pass  # Transaction fetch is best-effort on initial connect

    # ── Sync investment holdings (best-effort) ─────────────────────────
    try:
        acct_id_map = {
            a.plaid_account_id: a.id
            for a in db.query(Account)
            .filter(Account.plaid_access_token == access_token)
            .all()
        }
        sync_investments(access_token, acct_id_map, db)
    except Exception:
        pass

    # ── Take initial net worth snapshot ──────────────────────────────
    try:
        take_snapshot(db)
    except Exception:
        pass

    return ExchangeTokenResponse(
        institution=institution.name, accounts_linked=linked
    )


@router.post("/sync", response_model=SyncResponse)
def sync_accounts(db: Session = Depends(get_db)):
    """Sync latest balances and transactions for all linked accounts."""
    accounts = db.query(Account).all()
    if not accounts:
        raise HTTPException(status_code=404, detail="No linked accounts found")

    # Group accounts by access token to avoid redundant API calls
    token_accounts: dict[str, list[Account]] = {}
    for acct in accounts:
        token_accounts.setdefault(acct.plaid_access_token, []).append(acct)

    total_updated = 0
    total_txns = 0
    end = date.today()
    start = end - timedelta(days=30)

    for access_token, accts in token_accounts.items():
        # ── Update balances ───────────────────────────────────────
        try:
            fresh = plaid_service.fetch_accounts(access_token)
        except Exception:
            continue

        fresh_map = {a["account_id"]: a for a in fresh}
        for acct in accts:
            data = fresh_map.get(acct.plaid_account_id)
            if data:
                acct.current_balance = data["current_balance"]
                acct.available_balance = data["available_balance"]
                acct.last_synced = datetime.utcnow()
                total_updated += 1

        # ── Fetch transactions ────────────────────────────────────
        try:
            txns = plaid_service.fetch_transactions(access_token, start, end)
        except Exception:
            continue

        acct_id_map = {a.plaid_account_id: a.id for a in accts}
        for t in txns:
            db_account_id = acct_id_map.get(t["account_id"])
            if not db_account_id:
                continue

            existing = (
                db.query(Transaction)
                .filter_by(plaid_transaction_id=t["transaction_id"])
                .first()
            )
            if existing:
                existing.amount = t["amount"]
                existing.pending = t["pending"]
            else:
                plaid_cat = t.get("personal_finance_category") or t["category"]
                db.add(
                    Transaction(
                        account_id=db_account_id,
                        plaid_transaction_id=t["transaction_id"],
                        amount=t["amount"],
                        date=t["date"],
                        name=t["name"],
                        merchant_name=t["merchant_name"],
                        category=categorize_transaction(
                            t["name"],
                            plaid_category=plaid_cat,
                            merchant_name=t["merchant_name"],
                            db=db,
                        ),
                        plaid_category=plaid_cat,
                        subcategory=t["subcategory"],
                        pending=t["pending"],
                    )
                )
                total_txns += 1

    db.commit()

    # ── Sync investment holdings ──────────────────────────────────
    for access_token, accts in token_accounts.items():
        try:
            acct_id_map = {a.plaid_account_id: a.id for a in accts}
            sync_investments(access_token, acct_id_map, db)
        except Exception:
            pass

    return SyncResponse(accounts_updated=total_updated, transactions_added=total_txns)
