from fastapi import APIRouter
from sqlalchemy import func, select

from app.db import get_session
from app.models import FreightIndex, Project, Terminal
from app.routers.trade import _latest_per_country
from app.sources import alsi

router = APIRouter()


@router.get("/summary")
def summary():
    """One-shot rollup for the dashboard's headline view: top exporters/importers,
    EU storage snapshot, capacity under construction, and the latest freight
    tightness reading. Each block carries its own source/cadence."""
    session = get_session()
    try:
        exporters = sorted(_latest_per_country(session, "export"), key=lambda r: r.volume_bcm or 0, reverse=True)[:5]
        importers = sorted(_latest_per_country(session, "import"), key=lambda r: r.volume_bcm or 0, reverse=True)[:5]

        storage_rows = alsi.latest_by_country(session)
        eu_total_inventory = sum(r.inventory_gwh or 0 for r in storage_rows)
        eu_total_capacity = sum(r.technical_capacity_gwh or 0 for r in storage_rows)
        eu_total_send_out = sum(r.send_out_gwh or 0 for r in storage_rows)
        # Capacity-weighted, not a plain average of percentages - otherwise a
        # tiny terminal's reading would carry the same weight as Spain's.
        eu_fullness_pct = (eu_total_inventory / eu_total_capacity * 100) if eu_total_capacity else None
        storage_as_of = max((r.gas_day for r in storage_rows), default=None)

        total_operating_mtpa = session.scalar(
            select(func.sum(Terminal.capacity_mtpa)).where(Terminal.status == "operating")
        )
        total_pipeline_mtpa = session.scalar(select(func.sum(Project.capacity_mtpa)))

        freight_row = session.scalars(select(FreightIndex).order_by(FreightIndex.period.desc())).first()

        return {
            "top_exporters": [
                {"country": r.country, "period": r.period.isoformat(), "volume_bcm": r.volume_bcm} for r in exporters
            ],
            "top_importers": [
                {"country": r.country, "period": r.period.isoformat(), "volume_bcm": r.volume_bcm} for r in importers
            ],
            "eu_lng_storage": {
                "as_of": storage_as_of.isoformat() if storage_as_of else None,
                "total_inventory_gwh": round(eu_total_inventory, 1) if storage_rows else None,
                "fullness_pct": round(eu_fullness_pct, 1) if eu_fullness_pct is not None else None,
                "total_send_out_gwh": round(eu_total_send_out, 1) if storage_rows else None,
                "source": "GIE ALSI",
            },
            "liquefaction_capacity": {
                "operating_mtpa": round(total_operating_mtpa, 1) if total_operating_mtpa else None,
                "under_construction_mtpa": round(total_pipeline_mtpa, 1) if total_pipeline_mtpa else None,
                "source": "IGU World LNG Report 2026",
            },
            "freight_tightness": (
                {
                    "period": freight_row.period.isoformat(),
                    "tightness_index": freight_row.tightness_index,
                }
                if freight_row
                else None
            ),
        }
    finally:
        session.close()
