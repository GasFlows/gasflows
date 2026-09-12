from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import StorageReading
from app.sources import alsi

router = APIRouter()


@router.get("/latest")
def latest():
    """Latest EU LNG terminal inventory/send-out, one row per country."""
    session = get_session()
    try:
        rows = alsi.latest_by_country(session)
        return {
            "source": "GIE ALSI",
            "cadence": "daily",
            "countries": [
                {
                    "country": r.country,
                    "gas_day": r.gas_day.isoformat(),
                    "inventory_gwh": r.inventory_gwh,
                    "technical_capacity_gwh": r.technical_capacity_gwh,
                    "fullness_pct": r.fullness_pct,
                    "send_out_gwh": r.send_out_gwh,
                }
                for r in sorted(rows, key=lambda r: r.country)
            ],
        }
    finally:
        session.close()


@router.get("/trend")
def trend(country: str, days: int = 365):
    """Daily inventory/fullness/send-out trend for one country's aggregate terminals."""
    session = get_session()
    try:
        since = date.today() - timedelta(days=days)
        rows = session.scalars(
            select(StorageReading)
            .where(
                StorageReading.country == country,
                StorageReading.terminal_code.like("%_AGG"),
                StorageReading.gas_day >= since,
            )
            .order_by(StorageReading.gas_day)
        ).all()
        return {
            "country": country,
            "source": "GIE ALSI",
            "points": [
                {
                    "gas_day": r.gas_day.isoformat(),
                    "inventory_gwh": r.inventory_gwh,
                    "technical_capacity_gwh": r.technical_capacity_gwh,
                    "fullness_pct": r.fullness_pct,
                    "send_out_gwh": r.send_out_gwh,
                }
                for r in rows
            ],
        }
    finally:
        session.close()
