from fastapi import APIRouter, Query
from sqlalchemy import select

from app.db import get_session
from app.models import Terminal
from app.sources import portwatch

router = APIRouter()


def _facility_row(t: Terminal) -> dict:
    return {
        "name": t.name,
        "country": t.country,
        "capacity_mtpa": t.capacity_mtpa,
        "operator": t.operator,
        "start_year": t.start_year,
        "has_portwatch_data": t.name in portwatch.TERMINAL_TO_PORTWATCH,
    }


@router.get("/top-facilities")
def top_facilities(limit: int = Query(10, ge=1, le=50)):
    """Top LNG import/export facilities by nameplate capacity (Mtpa) - a
    real design-capacity figure (IGU World LNG Report), not a traffic
    estimate. Powers the Ports page's top-10 diagram."""
    session = get_session()
    try:
        terminals = session.scalars(select(Terminal).where(Terminal.status == "operating")).all()
        exporters = sorted(
            (t for t in terminals if t.facility_type == "liquefaction"), key=lambda t: t.capacity_mtpa, reverse=True
        )[:limit]
        importers = sorted(
            (t for t in terminals if t.facility_type == "regasification"), key=lambda t: t.capacity_mtpa, reverse=True
        )[:limit]
        return {
            "source": "IGU World LNG Report 2026 (Appendix 1, end-2025) - operating capacity only",
            "top_exporters": [_facility_row(t) for t in exporters],
            "top_importers": [_facility_row(t) for t in importers],
        }
    finally:
        session.close()


@router.get("/history")
def facility_history(terminal_name: str):
    """Daily historical import/export tonnage (tanker-category proxy) and
    tanker port-call counts (a congestion proxy) for one terminal, from IMF
    PortWatch - see app/sources/portwatch.py for the full methodology and
    its real limits (not LNG-specific, matched to the nearest tracked port
    rather than the terminal's own jetty, and not every terminal has a
    confident match at all)."""
    session = get_session()
    try:
        result = portwatch.history_for_terminal(session, terminal_name)
        return {"methodology": portwatch.METHODOLOGY, **result}
    finally:
        session.close()
