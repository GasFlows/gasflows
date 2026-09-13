from fastapi import APIRouter
from sqlalchemy import select

from app.analytics.freight_model import RETIREMENT_AGE_YEARS, price_correlation, project_forward_series
from app.db import get_session
from app.models import FreightIndex

router = APIRouter()

PROJECTION_METHODOLOGY = (
    "The 'projected' points extend the index using the known, committed liquefaction project "
    "pipeline (every project has already reached FID - see the Dashboard's Upcoming Liquefaction "
    "Supply panel) rather than a generic trend extrapolation, since we actually know which new "
    "capacity is coming online, where, and when - each project's added demand uses the same "
    "per-exporter distance assumption as the historical index. Paired with the fleet supply side's "
    "own forward projection (today's fleet aged forward past its 35-year retirement assumption, "
    "plus the newbuild orderbook - see the Fleet page). This tests directly whether upcoming "
    "liquefaction supply implies more shipping demand than the orderbook delivers - but it is NOT "
    "a forecast of actual freight rates or a precise vessel count: it inherits every simplification "
    "of the historical index (one representative distance per exporter, no utilization/idle-time "
    "modelling, no route-specific vessel productivity) and applies them to speculative future "
    "volumes on top, so read the DIRECTION and rough SCALE, not a specific number."
)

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
        projected = project_forward_series(session)
        return {
            "methodology": METHODOLOGY,
            "projection_methodology": PROJECTION_METHODOLOGY,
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
            "projected": [
                {
                    "period": p["period"].isoformat(),
                    "ton_mile_demand_index": p["ton_mile_demand_index"],
                    "fleet_supply_index": p["fleet_supply_index"],
                    "tightness_index": p["tightness_index"],
                    "reserve_margin_pct": p["reserve_margin_pct"],
                    "regime": p["regime"],
                }
                for p in projected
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

        projected = project_forward_series(session)
        forward_signal = None
        if projected:
            first_margin, last_margin = projected[0]["reserve_margin_pct"], projected[-1]["reserve_margin_pct"]
            if last_margin < first_margin - 3:
                forward_signal = "tightening"
            elif last_margin > first_margin + 3:
                forward_signal = "loosening"
            else:
                forward_signal = "broadly balanced"

        return {
            "methodology": METHODOLOGY,
            "projection_methodology": PROJECTION_METHODOLOGY,
            "latest": {
                "period": latest.period.isoformat(),
                "tightness_index": latest.tightness_index,
                "ton_mile_demand_index": latest.ton_mile_demand_index,
                "fleet_supply_index": latest.fleet_supply_index,
                "reserve_margin_pct": latest.reserve_margin_pct,
                "regime": latest.regime,
                "trend_vs_prior_period": trend,
            },
            "forward_signal": forward_signal,
            "projected_latest": projected[-1] if projected else None,
            "price_correlation": {
                "japan_lng": price_correlation(session, "japan_lng"),
                "europe": price_correlation(session, "europe"),
            },
        }
    finally:
        session.close()
