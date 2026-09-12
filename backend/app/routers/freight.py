from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import FreightIndex

router = APIRouter()

METHODOLOGY = (
    "Fundamentals index, not a market price forecast: tracks ton-mile LNG export demand "
    "(JODI export volumes x representative haul distance per exporter) against the active "
    "LNGC fleet (IGU World LNG Report 2026 fleet count + published orderbook delivery "
    "schedule). Rebased to 100 at the start of a rolling 24-month window (an all-time "
    "baseline would be distorted by JODI's thinner country coverage in its earliest years). "
    "Above 100 = demand has grown faster than the fleet since the window start (tightening); "
    "below 100 = the fleet has outgrown demand (oversupply)."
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
                "trend_vs_prior_period": trend,
            },
        }
    finally:
        session.close()
