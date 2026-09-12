from fastapi import APIRouter
from sqlalchemy import func, select

from app.db import get_session
from app.models import Terminal

router = APIRouter()

SOURCE_NOTE = "IGU World LNG Report 2026 (Appendix 1, end-2025) - curated annual snapshot, not live"


@router.get("/list")
def list_terminals():
    session = get_session()
    try:
        rows = session.scalars(select(Terminal).order_by(Terminal.capacity_mtpa.desc())).all()
        return {
            "source": SOURCE_NOTE,
            "terminals": [
                {
                    "name": r.name,
                    "country": r.country,
                    "capacity_mtpa": r.capacity_mtpa,
                    "status": r.status,
                    "start_year": r.start_year,
                    "operator": r.operator,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/by-country")
def capacity_by_country():
    """Total operating liquefaction capacity per country, ranked - the dominant exporters by installed capacity."""
    session = get_session()
    try:
        rows = session.execute(
            select(Terminal.country, func.sum(Terminal.capacity_mtpa))
            .where(Terminal.status == "operating")
            .group_by(Terminal.country)
            .order_by(func.sum(Terminal.capacity_mtpa).desc())
        ).all()
        return {
            "source": SOURCE_NOTE,
            "countries": [{"country": c, "capacity_mtpa": round(cap, 2)} for c, cap in rows],
        }
    finally:
        session.close()
