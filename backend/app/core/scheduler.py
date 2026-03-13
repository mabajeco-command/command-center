import datetime as _dt
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.database import SessionLocal
from app.services.networth_service import take_snapshot

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()
last_run: _dt.datetime | None = None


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


def start_scheduler():
    scheduler.add_job(
        daily_snapshot_job,
        CronTrigger(hour=0, minute=0),
        id="daily_snapshot",
        replace_existing=True,
    )
    scheduler.start()
    logger.info("Scheduler started — daily snapshot at midnight")


def stop_scheduler():
    scheduler.shutdown()
