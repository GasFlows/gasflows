from fastapi import APIRouter
from sqlalchemy import select

from app.analytics.supply_demand_model import forward_outlook, price_correlation
from app.db import get_session
from app.models import GasSupplyDemandBalance

router = APIRouter()

METHODOLOGY = (
    "A separate supply/demand equilibrium model from the LNGC freight tightness index - this one "
    "balances LNG MOLECULE supply (liquefaction capacity) against import demand, i.e. the "
    "fundamentals behind the gas price itself, inspired by the equilibrium framing in FTI "
    "Consulting's ACCC-commissioned 'LNG Freight Rate Estimates' report (June 2024). Supply is "
    "cumulative operating liquefaction capacity reconstructed from each tracked terminal's "
    "start year (LNG terminals essentially never decommission). Demand is global JODI import "
    "volumes, annualised. utilization_pct = demand run-rate / supply capacity; reserve_margin_pct "
    "= 100 - utilization_pct, with tight/loose split at this series' own median. JODI's import-side "
    "country coverage is incomplete, so the absolute utilization level is likely biased low versus "
    "true global utilization - treat the trend/regime, not the exact percentage, as the signal. "
    "'projected' points extend supply using the known committed (FID'd) project pipeline and demand "
    "using a simple trailing-growth-rate extrapolation - a directional reading only, NOT a price "
    "forecast: no specific future price is estimated anywhere in this panel."
)


@router.get("/lng-balance")
def lng_balance():
    session = get_session()
    try:
        rows = session.scalars(
            select(GasSupplyDemandBalance).order_by(GasSupplyDemandBalance.period_type, GasSupplyDemandBalance.period)
        ).all()
        historical = [r for r in rows if r.period_type == "monthly"]
        projected = [r for r in rows if r.period_type == "projected"]

        latest = historical[-1] if historical else None
        outlook = forward_outlook(session)

        return {
            "methodology": METHODOLOGY,
            "historical": [
                {
                    "period": r.period.isoformat(),
                    "supply_capacity_mtpa": r.supply_capacity_mtpa,
                    "demand_annualized_mtpa": r.demand_annualized_mtpa,
                    "utilization_pct": r.utilization_pct,
                    "reserve_margin_pct": r.reserve_margin_pct,
                    "regime": r.regime,
                }
                for r in historical
            ],
            "projected": [
                {
                    "period": r.period.isoformat(),
                    "supply_capacity_mtpa": r.supply_capacity_mtpa,
                    "demand_annualized_mtpa": r.demand_annualized_mtpa,
                    "utilization_pct": r.utilization_pct,
                    "reserve_margin_pct": r.reserve_margin_pct,
                    "regime": r.regime,
                }
                for r in projected
            ],
            "latest": (
                {
                    "period": latest.period.isoformat(),
                    "utilization_pct": latest.utilization_pct,
                    "reserve_margin_pct": latest.reserve_margin_pct,
                    "regime": latest.regime,
                }
                if latest
                else None
            ),
            "forward_signal": outlook["signal"] if outlook else None,
            "price_correlation": {
                "japan_lng": price_correlation(session, "japan_lng"),
                "europe": price_correlation(session, "europe"),
                "henry_hub": price_correlation(session, "henry_hub"),
            },
        }
    finally:
        session.close()
