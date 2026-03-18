import datetime as _dt
import json
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.database import SessionLocal
from app.services.networth_service import take_snapshot

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()
last_run: _dt.datetime | None = None


async def daily_plaid_sync_job():
    """Sync balances + transactions for all linked accounts (runs daily at 9am CT)."""
    from app.models.account import Account
    from app.models.transaction import Transaction
    from app.services import plaid_service
    from app.services.categorization_service import categorize_transaction
    from app.services.investment_service import sync_investments

    logger.info("Running daily Plaid sync (balances + transactions)...")
    db = SessionLocal()
    try:
        accounts = db.query(Account).all()
        if not accounts:
            logger.info("No linked accounts — skipping Plaid sync")
            return

        token_accounts: dict[str, list] = {}
        for acct in accounts:
            token_accounts.setdefault(acct.plaid_access_token, []).append(acct)

        total_updated = 0
        total_txns = 0
        end = _dt.date.today()
        start = end - _dt.timedelta(days=30)

        for access_token, accts in token_accounts.items():
            # Update balances
            try:
                fresh = plaid_service.fetch_accounts(access_token)
            except Exception as e:
                logger.warning(f"Balance fetch failed for token: {e}")
                continue

            fresh_map = {a["account_id"]: a for a in fresh}
            for acct in accts:
                data = fresh_map.get(acct.plaid_account_id)
                if data:
                    acct.current_balance = data["current_balance"]
                    acct.available_balance = data["available_balance"]
                    acct.last_synced = _dt.datetime.utcnow()
                    total_updated += 1

            # Fetch transactions
            try:
                txns = plaid_service.fetch_transactions(access_token, start, end)
            except Exception as e:
                logger.warning(f"Transaction fetch failed for token: {e}")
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

            # Sync investment holdings
            try:
                acct_id_map = {a.plaid_account_id: a.id for a in accts}
                sync_investments(access_token, acct_id_map, db)
            except Exception:
                pass

        db.commit()
        logger.info(f"Plaid sync complete: {total_updated} accounts updated, {total_txns} new transactions")

        # Take a net worth snapshot after sync so numbers are fresh
        try:
            take_snapshot(db)
            logger.info("Post-sync net worth snapshot taken")
        except Exception as e:
            logger.warning(f"Post-sync snapshot failed: {e}")

    except Exception as e:
        logger.error(f"Daily Plaid sync failed: {e}")
    finally:
        db.close()


async def daily_snapshot_job():
    global last_run
    logger.info("Running daily net worth snapshot...")
    db = SessionLocal()
    try:
        result = take_snapshot(db)
        last_run = _dt.datetime.now()
        logger.info(f"Snapshot taken: net_worth=${result.net_worth}")
    except Exception as e:
        logger.error(f"Daily snapshot failed: {e}")
    finally:
        db.close()


async def generate_weekly_digest_job():
    """Generate and cache the weekly digest every Monday at 8am."""
    from app.core.config import settings
    if not settings.ANTHROPIC_API_KEY:
        logger.warning("Skipping weekly digest — ANTHROPIC_API_KEY not configured")
        return

    logger.info("Generating weekly digest...")
    db = SessionLocal()
    try:
        from app.services.ai_service import generate_weekly_digest
        from app.models.digest import Digest

        today = _dt.date.today()
        monday = today - _dt.timedelta(days=today.weekday())
        sunday = monday + _dt.timedelta(days=6)
        week_label = f"Week of {monday.strftime('%b %d')} - {sunday.strftime('%b %d, %Y')}"

        existing = db.query(Digest).filter(Digest.week_label == week_label).first()
        if existing:
            logger.info(f"Digest already exists for {week_label}, skipping")
            return

        sections = generate_weekly_digest(db)
        now = _dt.datetime.now(_dt.timezone.utc)

        digest = Digest(
            week_label=week_label,
            content_json=json.dumps(sections),
            generated_at=now,
        )
        db.add(digest)
        db.commit()
        logger.info(f"Weekly digest generated: {week_label}")

        # Prune old digests — keep last 12 weeks
        all_digests = db.query(Digest).order_by(Digest.generated_at.desc()).all()
        if len(all_digests) > 12:
            for old in all_digests[12:]:
                db.delete(old)
            db.commit()
            logger.info(f"Pruned {len(all_digests) - 12} old digests")

    except Exception as e:
        logger.error(f"Weekly digest generation failed: {e}")
    finally:
        db.close()


def start_scheduler():
    # Daily Plaid sync — 9am Central (14:00 UTC)
    scheduler.add_job(
        daily_plaid_sync_job,
        CronTrigger(hour=14, minute=0),
        id="daily_plaid_sync",
        replace_existing=True,
    )
    # Daily net worth snapshot — midnight UTC
    scheduler.add_job(
        daily_snapshot_job,
        CronTrigger(hour=0, minute=0),
        id="daily_snapshot",
        replace_existing=True,
    )
    # Weekly digest — Monday 8am UTC
    scheduler.add_job(
        generate_weekly_digest_job,
        CronTrigger(day_of_week="mon", hour=8, minute=0),
        id="weekly_digest",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(
        "Scheduler started — Plaid sync daily 9am CT, "
        "net worth snapshot midnight, weekly digest Monday 8am"
    )


def stop_scheduler():
    scheduler.shutdown()
