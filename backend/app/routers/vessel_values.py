from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import VesselValue

router = APIRouter()

SOURCE_NOTE = (
    "Curated benchmark assessments and individual sale/order transactions reported in public "
    "trade press or company disclosures - NOT a live feed or a substitute for a licensed "
    "Clarksons SIN/VesselsValue/Fearnleys assessment"
)


@router.get("/list")
def list_values():
    """All curated newbuild/secondhand vessel value data points, most recent first."""
    session = get_session()
    try:
        rows = session.scalars(select(VesselValue).order_by(VesselValue.as_of.desc())).all()
        return {
            "source": SOURCE_NOTE,
            "values": [
                {
                    "vessel_segment": r.vessel_segment,
                    "value_type": r.value_type,
                    "age_years": r.age_years,
                    "price_usd_million": r.price_usd_million,
                    "vessel_name": r.vessel_name,
                    "buyer": r.buyer,
                    "seller": r.seller,
                    "as_of": r.as_of.isoformat(),
                    "note": r.note,
                    "source": r.source,
                    "source_url": r.source_url,
                }
                for r in rows
            ],
        }
    finally:
        session.close()
