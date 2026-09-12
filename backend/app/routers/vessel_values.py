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


def _serialize(r: VesselValue) -> dict:
    return {
        "vessel_segment": r.vessel_segment,
        "value_type": r.value_type,
        "age_years": r.age_years,
        "price_usd_million": r.price_usd_million,
        "vessel_name": r.vessel_name,
        "buyer": r.buyer,
        "seller": r.seller,
        "as_of": r.as_of.isoformat(),
        "include_in_average": r.include_in_average,
        "note": r.note,
        "source": r.source,
        "source_url": r.source_url,
    }


@router.get("/list")
def list_values(segment: str | None = None, value_type: str | None = None):
    """All curated newbuild/secondhand vessel value data points, most recent
    first. Optionally filtered to one (segment, value_type) pair - used by
    the panel's drill-down view."""
    session = get_session()
    try:
        stmt = select(VesselValue)
        if segment is not None:
            stmt = stmt.where(VesselValue.vessel_segment == segment)
        if value_type is not None:
            stmt = stmt.where(VesselValue.value_type == value_type)
        rows = session.scalars(stmt.order_by(VesselValue.as_of.desc())).all()
        return {"source": SOURCE_NOTE, "values": [_serialize(r) for r in rows]}
    finally:
        session.close()


@router.get("/by-segment")
def by_segment():
    """Current average price per (vessel segment, newbuild/secondhand) - the
    chart data. Averages exclude rows flagged include_in_average=False
    (deliberately historical comparison points)."""
    session = get_session()
    try:
        rows = session.scalars(
            select(VesselValue).where(VesselValue.include_in_average.is_(True))
        ).all()
        groups: dict[tuple[str, str], list[VesselValue]] = {}
        for r in rows:
            groups.setdefault((r.vessel_segment, r.value_type), []).append(r)

        results = []
        for (segment, value_type), group_rows in groups.items():
            prices = [r.price_usd_million for r in group_rows]
            results.append(
                {
                    "vessel_segment": segment,
                    "value_type": value_type,
                    "avg_price_usd_million": round(sum(prices) / len(prices), 1),
                    "min_price_usd_million": round(min(prices), 1),
                    "max_price_usd_million": round(max(prices), 1),
                    "count": len(prices),
                }
            )
        results.sort(key=lambda r: (r["vessel_segment"], r["value_type"]))
        return {"source": SOURCE_NOTE, "segments": results}
    finally:
        session.close()
