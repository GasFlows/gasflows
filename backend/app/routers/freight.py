from fastapi import APIRouter
from sqlalchemy import select

from app.analytics.freight_model import RETIREMENT_AGE_YEARS, price_correlation
from app.db import get_session
from app.models import FreightIndex

router = APIRouter()

METHODOLOGY = (
    "Fundamentals index, not a market price forecast: tracks ton-mile LNG export demand "
    "(JODI export volumes x representative haul distance per exporter) against the active "
    "LNGC fleet. Fleet size is a real per-vessel count from IGU's ~800-vessel fleet list, aging "
    f"vessels out after {RETIREMENT_AGE_YEARS} years (per FTI Consulting's ACCC-commissioned LNG "
    "freight rate report, June 2024); for years beyond our fleet reference's own end-2025 "
    "snapshot, today's fleet is aged forward the same way (retiring vessels that cross "
    f"{RETIREMENT_AGE_YEARS} years old) and IGU's published newbuild orderbook deliveries (see "
    "the Fleet page's orderbook panel) are added on top, so retirements are netted against new "
    "deliveries for every projected year rather than just accumulating gross additions. Rebased "
    "to 100 at the start of a rolling 24-month window (an all-time baseline would be distorted "
    "by JODI's thinner country coverage in its earliest years). Above 100 = demand has grown "
    "faster than the fleet since the window start (tightening); below 100 = the fleet has "
    "outgrown demand (oversupply). reserve_margin_pct and regime (tight/loose, split at this "
    "window's own median) mirror FTI's reserve-margin framing, applied to our simpler indices."
)


@router.get("/index")
def freight_index():
    session = get_session()
    try:
        rows = session.scalars(select(FreightIndex).order_by(FreightIndex.period)).all()
        return {
            "methodology": METHODOLOGY,
            "points": [
                {
                    "period": r.period.isoformat(),
                    "ton_mile_demand_index": r.ton_mile_demand_index,
                    "fleet_supply_index": r.fleet_supply_index,
                    "tightness_index": r.tightness_index,
                    "reserve_margin_pct": r.reserve_margin_pct,
                    "regime": r.regime,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/latest")
def freight_latest():
    session = get_session()
    try:
        rows = session.scalars(select(FreightIndex).order_by(FreightIndex.period.desc()).limit(2)).all()
        if not rows:
            return {"methodology": METHODOLOGY, "latest": None}
        latest = rows[0]
        prior = rows[1] if len(rows) > 1 else None
        trend = None
        if prior:
            trend = "tightening" if latest.tightness_index > prior.tightness_index else "loosening"
        return {
            "methodology": METHODOLOGY,
            "latest": {
                "period": latest.period.isoformat(),
                "tightness_index": latest.tightness_index,
                "ton_mile_demand_index": latest.ton_mile_demand_index,
                "fleet_supply_index": latest.fleet_supply_index,
                "reserve_margin_pct": latest.reserve_margin_pct,
                "regime": latest.regime,
                "trend_vs_prior_period": trend,
            },
            "price_correlation": {
                "japan_lng": price_correlation(session, "japan_lng"),
                "europe": price_correlation(session, "europe"),
            },
        }
    finally:
        session.close()
