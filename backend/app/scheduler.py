import logging

from apscheduler.schedulers.background import BackgroundScheduler

from app.config import GIE_API_KEY
from app.db import get_session
from app.sources import alsi, jodi

logger = logging.getLogger(__name__)

_scheduler = BackgroundScheduler()


def _run_alsi_job() -> None:
    session = get_session()
    try:
        count = alsi.run_daily_ingest(session)
        logger.info("ALSI ingest: upserted %d rows", count)
    except Exception:
        logger.exception("ALSI ingest job failed")
    finally:
        session.close()


def _run_jodi_job() -> None:
    session = get_session()
    try:
        count = jodi.run_ingest(session)
        logger.info("JODI ingest: upserted %d rows", count)
    except Exception:
        logger.exception("JODI ingest job failed")
    finally:
        session.close()


def start_scheduler() -> None:
    if not GIE_API_KEY:
        logger.warning("GIE_API_KEY not set — skipping ALSI storage job (set it in backend/.env)")
    else:
        _scheduler.add_job(_run_alsi_job, "cron", hour=20, minute=0, id="alsi_daily")
        # Also run once at startup so the DB isn't empty on first launch.
        _scheduler.add_job(_run_alsi_job, id="alsi_startup")

    # JODI needs no API key. Data only refreshes ~monthly, but we check daily
    # in case that month's release landed; the ingest is idempotent (upsert).
    _scheduler.add_job(_run_jodi_job, "cron", hour=21, minute=0, id="jodi_daily")
    _scheduler.add_job(_run_jodi_job, id="jodi_startup")

    if not _scheduler.running:
        _scheduler.start()


def stop_scheduler() -> None:
    if _scheduler.running:
        _scheduler.shutdown(wait=False)
