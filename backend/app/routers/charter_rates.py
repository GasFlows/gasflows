from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import CharterFixture

router = APIRouter()

SOURCE_NOTE = (
    "Individual fixtures reported in public trade press / company disclosures - NOT a "
    "comprehensive fixture list or a substitute for a licensed Baltic Exchange/Clarksons/"
    "Fearnleys/Poten fixture report. Too few fixtures are ever publicly reported to support "
    "a meaningful average rate by vessel class - these are shown individually instead."
)


@router.get("/fixtures")
def list_fixtures():
    """Recently reported LNGC time charter fixtures, most recent first."""
    session = get_session()
    try:
        rows = session.scalars(select(CharterFixture).order_by(CharterFixture.fixture_date.desc())).all()
        return {
            "source": SOURCE_NOTE,
            "fixtures": [
                {
                    "charterer": r.charterer,
                    "owner": r.owner,
                    "vessel_name": r.vessel_name,
                    "vessel_capacity_cbm": r.vessel_capacity_cbm,
                    "propulsion": r.propulsion,
                    "rate_usd_per_day": r.rate_usd_per_day,
                    "rate_note": r.rate_note,
                    "duration": r.duration,
                    "route": r.route,
                    "fixture_date": r.fixture_date.isoformat(),
                    "source": r.source,
                    "source_url": r.source_url,
                }
                for r in rows
            ],
        }
    finally:
        session.close()
