from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import TimeCharterRate

router = APIRouter()

SOURCE_NOTE = (
    "Curated sample from public trade press / company disclosures - NOT a live feed or a "
    "substitute for a licensed Baltic Exchange/Clarksons/Fearnleys assessment"
)


@router.get("/list")
def list_rates():
    """All curated charter-rate data points, most recent first."""
    session = get_session()
    try:
        rows = session.scalars(select(TimeCharterRate).order_by(TimeCharterRate.as_of.desc())).all()
        return {
            "source": SOURCE_NOTE,
            "rates": [
                {
                    "vessel_segment": r.vessel_segment,
                    "term": r.term,
                    "rate_usd_per_day": r.rate_usd_per_day,
                    "as_of": r.as_of.isoformat(),
                    "note": r.note,
                    "source": r.source,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/current")
def current_snapshot():
    """Latest (most recent as_of) data point per (segment, term) pair -
    the closest thing to a single 'current levels' overview this data supports."""
    session = get_session()
    try:
        rows = session.scalars(select(TimeCharterRate)).all()
        latest: dict[tuple[str, str], TimeCharterRate] = {}
        for r in rows:
            key = (r.vessel_segment, r.term)
            if key not in latest or r.as_of > latest[key].as_of:
                latest[key] = r
        ordered = sorted(latest.values(), key=lambda r: (r.vessel_segment, r.term))
        return {
            "source": SOURCE_NOTE,
            "rates": [
                {
                    "vessel_segment": r.vessel_segment,
                    "term": r.term,
                    "rate_usd_per_day": r.rate_usd_per_day,
                    "as_of": r.as_of.isoformat(),
                    "note": r.note,
                    "source": r.source,
                }
                for r in ordered
            ],
        }
    finally:
        session.close()
