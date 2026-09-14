import logging

from apscheduler.executors.pool import ThreadPoolExecutor
from apscheduler.schedulers.background import BackgroundScheduler

from app.analytics import freight_model, supply_demand_model, upi_index
from app.analytics.port_activity import detect_port_visits
from app.config import GIE_API_KEY
from app.db import get_session
from app.sources import (
    alsi,
    charter_fixtures_seed,
    companies_seed,
    dominant_routes_seed,
    eia,
    jodi,
    lng_fleet_seed,
    news,
    orderbook_seed,
    portwatch,
    projects_seed,
    stocks,
    terminals_seed,
    vessel_values_seed,
    worldbank_gas,
)

logger = logging.getLogger(__name__)

# A single worker serializes every job onto one thread. APScheduler's
# default pool (10 workers) let all of a fresh boot's one-shot "_startup"
# jobs (curated seed, JODI, ALSI, gas benchmarks, stocks, news, UPI backfill
# - seven of them) fire concurrently, each writing to the same SQLite file
# at once - confirmed in production as "database is locked" errors on
# ALSI/news specifically (WAL mode + a busy_timeout, added separately in
# db.py, make a stray collision retry instead of failing outright, but with
# seven simultaneous bulk-writers on every single redeploy it was still
# happening). None of these jobs are latency-sensitive, so there's no real
# cost to running them one at a time instead.
#
# misfire_grace_time=None is required alongside this: with a single worker,
# a slow job (GIE's API occasionally takes 30+ seconds) pushes every other
# startup job's "run at" time past APScheduler's default 1-second misfire
# grace period while they wait their turn - confirmed locally, this made
# APScheduler silently skip every other startup job entirely ("was missed
# by 0:00:30") rather than just running them late. None means a job is
# always still worth running no matter how long it waited for the worker.
_scheduler = BackgroundScheduler(
    executors={"default": ThreadPoolExecutor(max_workers=1)},
    job_defaults={"misfire_grace_time": None},
)


def _run_alsi_job() -> None:
    session = get_session()
    try:
        count = alsi.run_daily_ingest(session)
        logger.info("ALSI ingest: upserted %d rows", count)
    except Exception:
        logger.exception("ALSI ingest job failed")
    finally:
        session.close()


def _run_portwatch_job() -> None:
    session = get_session()
    try:
        terminals_seed.run_seed(session)  # ensure Terminal rows exist regardless of job ordering
        count = portwatch.run_ingest(session)
        logger.info("PortWatch ingest: upserted %d daily rows", count)
    except Exception:
        logger.exception("PortWatch ingest job failed")
    finally:
        session.close()


def _run_jodi_job() -> None:
    session = get_session()
    try:
        # freight_model and supply_demand_model both read curated reference
        # data (Terminal, Project, LngVessel, the orderbook) seeded by
        # _run_curated_seed_job - a separate job. That used to not matter
        # (APScheduler ran every startup job concurrently, and this one is
        # slower than the seed job, so the seed data was coincidentally
        # always there in time), but now that jobs are serialized onto one
        # worker (see scheduler init comment above), execution order isn't
        # guaranteed, and running before the seed job leaves both models
        # computing over empty tables - confirmed in production as an empty
        # equilibrium model right after this fix went in. Same defensive
        # pattern _run_stocks_job already uses for companies_seed.
        terminals_seed.run_seed(session)
        projects_seed.run_seed(session)
        lng_fleet_seed.run_seed(session)
        orderbook_seed.run_seed(session)

        count = jodi.run_ingest(session)
        logger.info("JODI ingest: upserted %d rows", count)
        freight_count = freight_model.run_compute(session)
        logger.info("Freight index: computed %d periods", freight_count)
        balance_count = supply_demand_model.run_compute(session)
        logger.info("LNG supply/demand balance: computed %d periods", balance_count)
    except Exception:
        logger.exception("JODI ingest / freight index job failed")
    finally:
        session.close()


def _run_gas_benchmarks_job() -> None:
    session = get_session()
    try:
        hh = eia.run_ingest(session)
        wb = worldbank_gas.run_ingest(session)
        logger.info("Gas benchmarks: upserted %d Henry Hub days, %d World Bank monthly points", hh, wb)
    except Exception:
        logger.exception("Gas benchmarks job failed")
    finally:
        session.close()


def _run_news_job() -> None:
    session = get_session()
    try:
        count = news.run_ingest(session)
        logger.info("News ingest: fetched %d LNG-relevant articles across %d feeds", count, len(news.FEEDS))
    except Exception:
        logger.exception("News ingest job failed")
    finally:
        session.close()


def _run_curated_seed_job() -> None:
    """Curated (IGU / trade-press) reference data - static, so this just
    needs to run once, but upserts are idempotent so a startup re-run is
    harmless and picks up code changes to the seed lists immediately."""
    session = get_session()
    try:
        t = terminals_seed.run_seed(session)
        p = projects_seed.run_seed(session)
        c = companies_seed.run_seed(session)
        r = charter_fixtures_seed.run_seed(session)
        v = vessel_values_seed.run_seed(session)
        f = lng_fleet_seed.run_seed(session)
        d = dominant_routes_seed.run_seed(session)
        o = orderbook_seed.run_seed(session)
        logger.info(
            "Curated seed: upserted %d terminals, %d projects, %d companies, %d charter fixtures, "
            "%d vessel values, %d LNG fleet vessels, %d dominant routes, %d orderbook entries",
            t, p, c, r, v, f, d, o,
        )
    except Exception:
        logger.exception("Curated seed job failed")
    finally:
        session.close()


def _run_port_visits_job() -> None:
    session = get_session()
    try:
        count = detect_port_visits(session)
        logger.info("Port visit detection: recorded %d new events", count)
    except Exception:
        logger.exception("Port visit detection job failed")
    finally:
        session.close()


def _run_stocks_job() -> None:
    session = get_session()
    try:
        companies_seed.run_seed(session)  # ensure the ticker list exists regardless of job ordering
        quotes, financials = stocks.run_ingest(session)
        logger.info("Stock ingest: upserted %d quotes, %d financials", quotes, financials)
        snapshot = upi_index.compute_and_store_snapshot(session)
        if snapshot:
            logger.info("UPI tracker: level %.2f (%+.2f%%, %d constituents)", snapshot["index_level"], snapshot["daily_return_pct"], snapshot["constituents_with_data"])
    except Exception:
        logger.exception("Stock ingest job failed")
    finally:
        session.close()


def _run_upi_backfill_job() -> None:
    """One-off (idempotent) reconstruction of UPI tracker history before its
    live anchor date - see upi_index.backfill_history for why this needs a
    real skip-guard rather than just being cheap to always rerun (unlike the
    other startup-only jobs, this one costs a Yahoo Finance request per
    constituent)."""
    session = get_session()
    try:
        companies_seed.run_seed(session)
        n = upi_index.backfill_history(session)
        if n:
            logger.info("UPI tracker backfill: reconstructed %d historical days", n)
    except Exception:
        logger.exception("UPI index backfill job failed")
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

    # IMF PortWatch needs no key either. Free tier updates daily; the first
    # run per port backfills ~2.5 years, later runs just re-check a trailing
    # window (see portwatch.py), so this stays cheap after the initial boot.
    _scheduler.add_job(_run_portwatch_job, "cron", hour=23, minute=0, id="portwatch_daily")
    _scheduler.add_job(_run_portwatch_job, id="portwatch_startup")

    _scheduler.add_job(_run_curated_seed_job, id="curated_seed_startup")

    # Henry Hub is daily; World Bank is monthly but cheap to re-check daily
    # (idempotent upsert) rather than tracking its release schedule exactly.
    _scheduler.add_job(_run_gas_benchmarks_job, "cron", hour=22, minute=0, id="gas_benchmarks_daily")
    _scheduler.add_job(_run_gas_benchmarks_job, id="gas_benchmarks_startup")

    # Port-visit (arrival/departure) detection from AIS positions - runs
    # regardless of AIS_API_KEY being set (it's a no-op with 0 vessels if
    # AIS isn't configured yet, cheap to just let it run).
    _scheduler.add_job(_run_port_visits_job, "interval", minutes=10, id="port_visits_interval")

    # Live-ish stock quotes: refresh every 30 minutes (Yahoo's free data is
    # itself ~15-20min delayed, so more-frequent polling wouldn't add value
    # and risks tripping Yahoo's rate limiting).
    _scheduler.add_job(_run_stocks_job, "interval", minutes=30, id="stocks_interval")
    _scheduler.add_job(_run_stocks_job, id="stocks_startup")
    _scheduler.add_job(_run_upi_backfill_job, id="upi_backfill_startup")

    # News feeds update continuously through the day; poll every 20 minutes
    # rather than more often out of courtesy to the free RSS feeds we don't
    # control the infrastructure for.
    _scheduler.add_job(_run_news_job, "interval", minutes=20, id="news_interval")
    _scheduler.add_job(_run_news_job, id="news_startup")

    if not _scheduler.running:
        _scheduler.start()


def stop_scheduler() -> None:
    if _scheduler.running:
        _scheduler.shutdown(wait=False)


def get_job_statuses() -> list[dict]:
    """Diagnostic snapshot of what APScheduler actually has registered -
    exposed at /api/debug/scheduler. A one-shot "_startup" job still present
    here means it hasn't fired yet (APScheduler removes it after it runs
    once); an "_interval" job's next_run_time in the past would mean it's
    overdue, which normally only happens if the executor thread pool is
    starved or a prior run of the same job is still stuck running."""
    return [
        {
            "id": job.id,
            "next_run_time": job.next_run_time.isoformat() if job.next_run_time else None,
        }
        for job in sorted(_scheduler.get_jobs(), key=lambda j: j.id)
    ]
