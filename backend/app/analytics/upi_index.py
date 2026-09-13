"""GasFlows' own tracker of UP Indices' "UP World LNG Shipping Index"
(ticker UPI) - NOT the licensed index feed itself.

UP Indices publishes UPI's real-time value and full price history only to
Professional/Corporate subscribers (up-indices.com/pricing); the free tier
gives a current level, a weekly chart image, and commentary, with no
downloadable series. So there is no free way to reproduce the real
historical UPI series here.

What this module does instead: seed one genuine data point - 239.62 on
2026-09-11, the last value up-indices.com published for free - as an
anchor, then:

1. Backfill backward (backfill_history, run once at startup): fetch each
   constituent's real historical daily closing prices (free Yahoo Finance
   chart endpoint, ~1 year back), compute each day's weighted return using
   the current published UPI weights (we have no record of past weights,
   so this applies today's weights retroactively - a real but imperfect
   proxy), compound those returns into a level series, then rescale the
   whole series by a single constant so the 2026-09-11 point lands exactly
   on the real anchor value. The shape is built from real prices; only the
   scale is tied to the one real published number we have.
2. Evolve forward (compute_and_store_snapshot, run once per stocks-ingest
   cycle) using our constituents' real Yahoo Finance daily % price changes,
   weighted the same way.

This will diverge from the true UPI value over time: UP Indices reweights
quarterly on data we don't have (before or after today), uses its own
(likely real-time, exchange-native) prices vs Yahoo's ~15-20min-delayed
quotes, and our constituent coverage may drift from theirs as companies
list/delist. Treat this as a directional tracker built from the same public
weights, not a substitute for the real index - the UI surfaces this caveat
directly.
"""

from __future__ import annotations

import logging
import time
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import Company, StockQuote, UpiIndexSnapshot
from app.sources import stocks

logger = logging.getLogger(__name__)

ANCHOR_DATE = date(2026, 9, 11)
ANCHOR_LEVEL = 239.62
ANCHOR_SOURCE = "UP Indices (up-indices.com) - last freely published index value"
BACKFILL_SOURCE = (
    "GasFlows tracker - backfilled from real historical constituent prices (today's UPI weights applied "
    "retroactively), rescaled so 2026-09-11 matches the published anchor - see methodology"
)
FORWARD_SOURCE = "GasFlows tracker (see methodology)"
BACKFILL_RANGE = "1y"

METHODOLOGY = (
    "Not the licensed UP World LNG Shipping Index (UPI) feed - UP Indices only publishes that in real time to "
    "paying subscribers, with no free historical download. This is GasFlows' own tracker: history before "
    f"{ANCHOR_DATE.isoformat()} is reconstructed from constituents' real historical Yahoo Finance closing "
    "prices weighted by today's published UPI weights (we have no record of past weights, so this applies "
    "them retroactively) and rescaled so that one date lines up with the last freely published UPI level "
    f"({ANCHOR_LEVEL}); history from that date forward uses live daily price changes with the same "
    "weights. Diverges from the true UPI value over time - different weighting cadence and quote timing - so "
    "treat this as directional, not a substitute for the licensed index."
)


def _ensure_anchor(session: Session) -> None:
    stmt = sqlite_insert(UpiIndexSnapshot).values(
        snapshot_date=ANCHOR_DATE,
        index_level=ANCHOR_LEVEL,
        daily_return_pct=None,
        constituents_with_data=0,
        source=ANCHOR_SOURCE,
        computed_at=datetime.utcnow(),
    )
    stmt = stmt.on_conflict_do_nothing(index_elements=["snapshot_date"])
    session.execute(stmt)
    session.commit()


def backfill_history(session: Session) -> int:
    """Reconstruct daily levels before ANCHOR_DATE from real historical
    constituent prices - see module docstring for the method and its
    caveats. A no-op if this has already run (earliest stored snapshot is
    already before ANCHOR_DATE), since it costs one Yahoo Finance chart
    request per constituent."""
    _ensure_anchor(session)

    earliest = session.scalars(
        select(UpiIndexSnapshot).order_by(UpiIndexSnapshot.snapshot_date)
    ).first()
    if earliest and earliest.snapshot_date < ANCHOR_DATE:
        return 0

    companies = session.scalars(select(Company).where(Company.upi_weight_pct.is_not(None))).all()
    closes_by_ticker: dict[str, dict[date, float]] = {}
    for c in companies:
        rows = stocks.fetch_daily_closes(c.ticker, BACKFILL_RANGE)
        if rows:
            closes_by_ticker[c.ticker] = dict(rows)
        time.sleep(0.3)  # be polite to Yahoo, same courtesy as stocks.run_ingest

    if not closes_by_ticker:
        logger.warning("UPI backfill: no historical prices fetched for any constituent")
        return 0

    weight_by_ticker = {c.ticker: c.upi_weight_pct for c in companies}
    all_dates = sorted({d for closes in closes_by_ticker.values() for d in closes if d <= ANCHOR_DATE})
    if ANCHOR_DATE not in all_dates:
        all_dates.append(ANCHOR_DATE)
        all_dates.sort()
    if len(all_dates) < 2:
        logger.warning("UPI backfill: fewer than 2 usable historical dates, skipping")
        return 0

    # Walk forward from the earliest available date, compounding an
    # unrescaled ("raw") index from real day-over-day returns.
    raw_level = 100.0
    raw_series: dict[date, float] = {all_dates[0]: raw_level}
    daily_returns: dict[date, float | None] = {all_dates[0]: None}
    counts: dict[date, int] = {all_dates[0]: 0}
    for prev_d, cur_d in zip(all_dates, all_dates[1:]):
        weighted_sum = 0.0
        weight_total = 0.0
        n = 0
        for ticker, closes in closes_by_ticker.items():
            prev_close = closes.get(prev_d)
            cur_close = closes.get(cur_d)
            if prev_close and cur_close:
                day_return = (cur_close / prev_close - 1) * 100
                weighted_sum += weight_by_ticker[ticker] * day_return
                weight_total += weight_by_ticker[ticker]
                n += 1
        day_return_pct = (weighted_sum / weight_total) if weight_total > 0 else 0.0
        raw_level = raw_level * (1 + day_return_pct / 100)
        raw_series[cur_d] = raw_level
        daily_returns[cur_d] = day_return_pct if weight_total > 0 else None
        counts[cur_d] = n

    anchor_raw = raw_series.get(ANCHOR_DATE)
    if not anchor_raw:
        logger.warning("UPI backfill: no data reached the anchor date, skipping")
        return 0
    scale = ANCHOR_LEVEL / anchor_raw

    rows = [
        {
            "snapshot_date": d,
            "index_level": raw_series[d] * scale,
            "daily_return_pct": daily_returns[d],
            "constituents_with_data": counts[d],
            "source": BACKFILL_SOURCE if d != ANCHOR_DATE else ANCHOR_SOURCE,
            "computed_at": datetime.utcnow(),
        }
        for d in all_dates
    ]
    stmt = sqlite_insert(UpiIndexSnapshot).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=["snapshot_date"],
        set_={
            "index_level": stmt.excluded.index_level,
            "daily_return_pct": stmt.excluded.daily_return_pct,
            "constituents_with_data": stmt.excluded.constituents_with_data,
            "source": stmt.excluded.source,
            "computed_at": stmt.excluded.computed_at,
        },
    )
    session.execute(stmt)
    session.commit()
    return len(rows)


def compute_and_store_snapshot(session: Session) -> dict | None:
    _ensure_anchor(session)

    today = date.today()
    prev_row = session.scalars(
        select(UpiIndexSnapshot)
        .where(UpiIndexSnapshot.snapshot_date < today)
        .order_by(UpiIndexSnapshot.snapshot_date.desc())
    ).first()
    if prev_row is None:
        # today == ANCHOR_DATE on a first-ever run; nothing to compound yet.
        prev_row = session.get(UpiIndexSnapshot, ANCHOR_DATE)
        if prev_row is None or prev_row.snapshot_date == today:
            return None

    weighted_companies = session.scalars(
        select(Company).where(Company.upi_weight_pct.is_not(None))
    ).all()
    quotes = {
        q.ticker: q
        for q in session.scalars(
            select(StockQuote).where(StockQuote.ticker.in_([c.ticker for c in weighted_companies]))
        ).all()
    }

    weighted_sum = 0.0
    weight_total = 0.0
    n_with_data = 0
    for c in weighted_companies:
        q = quotes.get(c.ticker)
        if q is None or q.day_change_pct is None:
            continue
        weighted_sum += c.upi_weight_pct * (q.day_change_pct * 100)
        weight_total += c.upi_weight_pct
        n_with_data += 1

    if weight_total == 0:
        return None

    weighted_return_pct = weighted_sum / weight_total
    new_level = prev_row.index_level * (1 + weighted_return_pct / 100)

    stmt = sqlite_insert(UpiIndexSnapshot).values(
        snapshot_date=today,
        index_level=new_level,
        daily_return_pct=weighted_return_pct,
        constituents_with_data=n_with_data,
        source=FORWARD_SOURCE,
        computed_at=datetime.utcnow(),
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["snapshot_date"],
        set_={
            "index_level": stmt.excluded.index_level,
            "daily_return_pct": stmt.excluded.daily_return_pct,
            "constituents_with_data": stmt.excluded.constituents_with_data,
            "computed_at": stmt.excluded.computed_at,
        },
    )
    session.execute(stmt)
    session.commit()

    return {
        "snapshot_date": today.isoformat(),
        "index_level": new_level,
        "daily_return_pct": weighted_return_pct,
        "constituents_with_data": n_with_data,
    }


def get_history(session: Session) -> list[dict]:
    rows = session.scalars(select(UpiIndexSnapshot).order_by(UpiIndexSnapshot.snapshot_date)).all()
    return [
        {
            "date": r.snapshot_date.isoformat(),
            "index_level": round(r.index_level, 2),
            "daily_return_pct": round(r.daily_return_pct, 3) if r.daily_return_pct is not None else None,
            "constituents_with_data": r.constituents_with_data,
        }
        for r in rows
    ]


def get_top_movers(session: Session, limit: int = 5) -> list[dict]:
    """Which constituents moved today's tracker level the most, i.e. each
    company's weight x its own day_change_pct - not a ranking of the
    biggest individual stock movers."""
    companies = session.scalars(select(Company).where(Company.upi_weight_pct.is_not(None))).all()
    quotes = {
        q.ticker: q
        for q in session.scalars(
            select(StockQuote).where(StockQuote.ticker.in_([c.ticker for c in companies]))
        ).all()
    }
    rows = []
    for c in companies:
        q = quotes.get(c.ticker)
        if q is None or q.day_change_pct is None:
            continue
        contribution_pct = c.upi_weight_pct * (q.day_change_pct * 100) / 100
        rows.append(
            {
                "ticker": c.ticker,
                "name": c.name,
                "upi_weight_pct": c.upi_weight_pct,
                "day_change_pct": q.day_change_pct * 100,
                "contribution_pct": round(contribution_pct, 4),
            }
        )
    rows.sort(key=lambda r: abs(r["contribution_pct"]), reverse=True)
    return rows[:limit]
