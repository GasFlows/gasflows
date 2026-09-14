from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

from app.analytics import route_calculator as calc
from app.db import get_session
from app.models import Terminal

router = APIRouter()


@router.get("/options")
def options():
    """Vessel size classes, propulsion types and sane defaults for the
    route calculator's form - see app/analytics/route_calculator.py for
    the assumptions behind each figure."""
    return {
        "vessel_sizes": [
            {"key": key, "label": v["label"], "capacity_cbm": v["capacity_cbm"]}
            for key, v in calc.VESSEL_SIZE_CLASSES.items()
        ],
        "propulsion_types": [{"key": key, "label": v["label"]} for key, v in calc.PROPULSION_TYPES.items()],
        "defaults": calc.DEFAULT_INPUTS,
    }


@router.get("/compute")
def compute(
    origin_terminal: str = Query(..., description="Terminal.name of the exporting (liquefaction) port"),
    destination_terminal: str = Query(..., description="Terminal.name of the importing (regasification) port"),
    vessel_size: str = Query(...),
    propulsion: str = Query(...),
    vessel_age_years: float = Query(..., ge=0, le=60),
    charter_rate_usd_per_day: float = Query(..., ge=0),
    fuel_cost_usd_per_tonne: float = Query(..., ge=0),
    port_fees_usd: float = Query(..., ge=0),
    speed_knots: float = Query(..., gt=0, le=30),
    weather_derate_pct: float | None = Query(None, ge=0, le=30),
):
    session = get_session()
    try:
        origin = session.scalar(select(Terminal).where(Terminal.name == origin_terminal))
        if origin is None:
            raise HTTPException(404, f"Origin terminal '{origin_terminal}' not found")
        destination = session.scalar(select(Terminal).where(Terminal.name == destination_terminal))
        if destination is None:
            raise HTTPException(404, f"Destination terminal '{destination_terminal}' not found")
        if origin.latitude is None or origin.longitude is None or destination.latitude is None or destination.longitude is None:
            raise HTTPException(422, "Selected terminal is missing coordinates")
        if vessel_size not in calc.VESSEL_SIZE_CLASSES:
            raise HTTPException(422, f"Unknown vessel_size '{vessel_size}'")
        if propulsion not in calc.PROPULSION_TYPES:
            raise HTTPException(422, f"Unknown propulsion '{propulsion}'")

        return calc.compute_custom_route(
            session,
            origin_name=origin.name,
            origin_country=origin.country,
            origin_lat=origin.latitude,
            origin_lon=origin.longitude,
            destination_name=destination.name,
            destination_country=destination.country,
            destination_lat=destination.latitude,
            destination_lon=destination.longitude,
            vessel_size=vessel_size,
            propulsion=propulsion,
            vessel_age_years=vessel_age_years,
            charter_rate_usd_per_day=charter_rate_usd_per_day,
            fuel_cost_usd_per_tonne=fuel_cost_usd_per_tonne,
            port_fees_usd=port_fees_usd,
            speed_knots=speed_knots,
            weather_derate_pct=weather_derate_pct,
        )
    finally:
        session.close()
