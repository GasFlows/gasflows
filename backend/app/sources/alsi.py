"""Client + normalizer for GIE's ALSI (Aggregated LNG Storage Inventory) API.

Covers ~30 large-scale EU LNG import terminals, updated daily. Free API key
from https://alsi.gie.eu/account (same key also works for AGSI gas storage).

NOTE: field names below follow GIE's published AGSI/ALSI schema (gasDayStart,
lngInventory, sendOut, dtmi, full, name, code, children). Verify against a
live response once GIE_API_KEY is set (see README) — GIE has tweaked field
names across API versions before, and this parses defensively (.get with
fallbacks) so a small drift won't crash the ETL job, just skip that field.
"""

from __future__ import annotations

import logging
from datetime import date, datetime

import requests
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.config import GIE_API_KEY
from app.models import StorageReading

logger = logging.getLogger(__name__)

BASE_URL = "https://alsi.gie.eu/api"

# EU countries with large-scale LNG import terminals tracked by ALSI.
ALSI_COUNTRIES = [
    "BE", "FR", "IT", "ES", "PT", "NL", "PL", "LT", "GR", "MT", "FI", "DE", "CY", "CR",
]


def _to_float(value) -> float | None:
    if value in (None, "", "-"):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def fetch_country(country_code: str, from_date: date, to_date: date) -> list[dict]:
    """Fetch raw ALSI entries for one country between from_date and to_date (inclusive)."""
    if not GIE_API_KEY:
        raise RuntimeError("GIE_API_KEY is not set — register a free key at https://alsi.gie.eu/account")

    resp = requests.get(
        BASE_URL,
        headers={"x-key": GIE_API_KEY},
        params={
            "country": country_code,
            "from": from_date.isoformat(),
            "to": to_date.isoformat(),
            "size": 300,
        },
        timeout=30,
    )
    resp.raise_for_status()
    payload = resp.json()
    return payload.get("data", [])


def normalize_entries(entries: list[dict]) -> list[dict]:
    """Turn raw ALSI JSON entries into rows matching the StorageReading model.

    Emits one country-aggregate row per gas day, plus one row per individual
    facility when the response nests them under "children".
    """
    rows: list[dict] = []

    for entry in entries:
        gas_day_raw = entry.get("gasDayStart") or entry.get("gasDayStartedOn")
        if not gas_day_raw:
            continue
        gas_day = datetime.strptime(gas_day_raw[:10], "%Y-%m-%d").date()

        country_code = entry.get("code") or entry.get("countryCode") or ""
        country_name = entry.get("name") or country_code

        rows.append(
            {
                "terminal_code": f"{country_code}_AGG",
                "terminal_name": f"{country_name} (all terminals)",
                "country": country_name,
                "gas_day": gas_day,
                "inventory_gwh": _to_float(entry.get("lngInventory")),
                "fullness_pct": _to_float(entry.get("full")),
                "send_out_gwh": _to_float(entry.get("sendOut")),
                "dtmi_days": _to_float(entry.get("dtmi")),
            }
        )

        for child in entry.get("children", []) or []:
            rows.append(
                {
                    "terminal_code": child.get("code") or child.get("eic") or child.get("name", "UNKNOWN"),
                    "terminal_name": child.get("name", "Unknown terminal"),
                    "country": country_name,
                    "gas_day": gas_day,
                    "inventory_gwh": _to_float(child.get("lngInventory")),
                    "fullness_pct": _to_float(child.get("full")),
                    "send_out_gwh": _to_float(child.get("sendOut")),
                    "dtmi_days": _to_float(child.get("dtmi")),
                }
            )

    return rows


def fetch_and_normalize(from_date: date, to_date: date, countries: list[str] | None = None) -> list[dict]:
    rows: list[dict] = []
    for code in countries or ALSI_COUNTRIES:
        try:
            entries = fetch_country(code, from_date, to_date)
        except requests.HTTPError as exc:
            logger.warning("ALSI fetch failed for %s: %s", code, exc)
            continue
        rows.extend(normalize_entries(entries))
    return rows


_UPSERT_BATCH_SIZE = 200  # keeps bound-parameter count well under SQLite's limit


def upsert_rows(session: Session, rows: list[dict]) -> int:
    """Insert rows, updating in place on (terminal_code, gas_day) conflicts."""
    if not rows:
        return 0
    for i in range(0, len(rows), _UPSERT_BATCH_SIZE):
        batch = rows[i : i + _UPSERT_BATCH_SIZE]
        stmt = sqlite_insert(StorageReading).values(batch)
        update_cols = {c: stmt.excluded[c] for c in batch[0] if c not in ("terminal_code", "gas_day")}
        stmt = stmt.on_conflict_do_update(index_elements=["terminal_code", "gas_day"], set_=update_cols)
        session.execute(stmt)
    session.commit()
    return len(rows)


def run_daily_ingest(session: Session, days_back: int = 10) -> int:
    """Pull the last `days_back` gas days for all tracked countries and upsert them.

    A small lookback window (not just "today") absorbs GIE's occasional
    late/revised submissions from terminal operators.
    """
    to_date = date.today()
    from_date = date.fromordinal(to_date.toordinal() - days_back)
    rows = fetch_and_normalize(from_date, to_date)
    return upsert_rows(session, rows)


def latest_by_country(session: Session) -> list[StorageReading]:
    """Latest country-aggregate reading per country (terminal_code ending in _AGG)."""
    all_rows = session.scalars(
        select(StorageReading).where(StorageReading.terminal_code.like("%_AGG"))
    ).all()
    latest: dict[str, StorageReading] = {}
    for row in all_rows:
        current = latest.get(row.country)
        if current is None or row.gas_day > current.gas_day:
            latest[row.country] = row
    return list(latest.values())
