from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import TradeFlow

router = APIRouter()

# Countries report to JODI on their own schedule (some land weeks after
# others), so "the latest period" isn't a single shared date. Instead, for
# each country we take its own most recent report within this lookback
# window and rank on that - otherwise a single early-reporting minor country
# would dominate a naive "global max period" query.
_LOOKBACK_MONTHS = 6


def _latest_per_country(session, direction: str) -> list[TradeFlow]:
    cutoff = date.today() - timedelta(days=30 * _LOOKBACK_MONTHS)
    rows = session.execute(
        select(TradeFlow).where(
            TradeFlow.direction == direction,
            TradeFlow.partner_country == "WORLD",
            TradeFlow.period >= cutoff,
        )
    ).scalars().all()
    latest: dict[str, TradeFlow] = {}
    for r in rows:
        current = latest.get(r.country)
        if current is None or r.period > current.period:
            latest[r.country] = r
    return list(latest.values())


@router.get("/exporters")
def top_exporters(limit: int = 15):
    """Each country's most recent reported monthly LNG export volume, ranked."""
    session = get_session()
    try:
        rows = sorted(_latest_per_country(session, "export"), key=lambda r: r.volume_bcm or 0, reverse=True)[:limit]
        return {
            "source": "JODI-Gas",
            "cadence": "monthly (~1 month lag); each country shown as of its own latest report",
            "exporters": [
                {
                    "country": r.country,
                    "period": r.period.isoformat(),
                    "volume_bcm": r.volume_bcm,
                    "volume_mt": r.volume_mt,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/importers")
def top_importers(limit: int = 15):
    """Each country's most recent reported monthly LNG import volume, ranked."""
    session = get_session()
    try:
        rows = sorted(_latest_per_country(session, "import"), key=lambda r: r.volume_bcm or 0, reverse=True)[:limit]
        return {
            "source": "JODI-Gas",
            "cadence": "monthly (~1 month lag); each country shown as of its own latest report",
            "importers": [
                {
                    "country": r.country,
                    "period": r.period.isoformat(),
                    "volume_bcm": r.volume_bcm,
                    "volume_mt": r.volume_mt,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/country/{country}")
def country_trend(country: str, direction: str = "export", months: int = 36):
    """Monthly trend for a single country's LNG imports or exports."""
    session = get_session()
    try:
        rows = session.execute(
            select(TradeFlow)
            .where(
                TradeFlow.country == country,
                TradeFlow.direction == direction,
                TradeFlow.partner_country == "WORLD",
            )
            .order_by(TradeFlow.period.desc())
            .limit(months)
        ).scalars().all()
        rows = list(reversed(rows))
        return {
            "country": country,
            "direction": direction,
            "source": "JODI-Gas",
            "points": [
                {"period": r.period.isoformat(), "volume_bcm": r.volume_bcm, "volume_mt": r.volume_mt}
                for r in rows
            ],
        }
    finally:
        session.close()
