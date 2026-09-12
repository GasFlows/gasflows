"""Client + normalizer for GIE's ALSI (Aggregated LNG Storage Inventory) API.

Covers ~30 large-scale EU LNG import terminals, updated daily. Free API key
from https://alsi.gie.eu/account (same key also works for AGSI gas storage) -
note the key needs "Both ALSI and AGSI+" API access selected on the account,
not just AGSI.

Confirmed against a live response (Sept 2026), country-level query, e.g.:
    {"name": "Germany", "code": "DE", "gasDayStart": "2026-09-10",
     "inventory": {"lng": "257.15", "gwh": "1696.9"}, "sendOut": "272.8",
     "dtmi": {"lng": "781.07", "gwh": "5154.18"}, "dtrs": "844",
     "contractedCapacity": "432.3", "availableCapacity": "411.65",
     "coveredCapacity": "100", "status": "E"}

This does NOT match GIE's AGSI (gas storage) field names, which several
earlier community write-ups conflated it with - notably there is no "full"
(cavern-fullness-style) percentage for LNG terminals, and "inventory"/"dtmi"
are nested {lng, gwh} objects, not flat numbers. There's also no "children"
breakdown at country level, so this only ever produces country-aggregate
rows - no per-facility detail.

"dtmi"'s gwh/lng values are volumes, not day-counts, despite the name (LNG
carrier days-till-minimum-inventory would be a small integer; these are in
the thousands) - true semantics unclear from the response alone, so it is
intentionally NOT mapped into the model's dtmi_days column rather than
storing a mislabeled number.

fullness_pct (sendOut / availableCapacity) was tried as a send-out-capacity
utilization proxy but produced obviously-wrong results once real data came
back (e.g. >1900% for France, -297% for Netherlands) - "availableCapacity"
is evidently not on a consistent, comparable basis across countries/days, so
this is intentionally left as None rather than shown as a broken number.
LNG import terminals don't have a storage-fullness concept the way
underground gas caverns do, and this response doesn't give us a reliable
substitute - only inventory_gwh and send_out_gwh are populated.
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
# GIE's own "name" field is missing on zero-data days (e.g. no cargo that
# day), so this is the authoritative code -> name map rather than relying on
# pycountry - notably GIE uses "CR" for Croatia, which is NOT Croatia's ISO
# 3166-1 code (that's "HR"; ISO "CR" is Costa Rica) - a generic ISO lookup
# would silently mislabel it.
ALSI_COUNTRY_NAMES = {
    "BE": "Belgium", "FR": "France", "IT": "Italy", "ES": "Spain", "PT": "Portugal",
    "NL": "Netherlands", "PL": "Poland", "LT": "Lithuania", "GR": "Greece",
    "MT": "Malta", "FI": "Finland", "DE": "Germany", "CY": "Cyprus", "CR": "Croatia",
}
ALSI_COUNTRIES = list(ALSI_COUNTRY_NAMES)


def _to_float(value) -> float | None:
    if value in (None, "", "-"):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _nested_gwh(value) -> float | None:
    """Some ALSI responses use {"lng": ..., "gwh": ...} for a field; others
    (e.g. countries/days with no data) use a bare placeholder string like
    "-" for the same field. Handle both without raising."""
    if isinstance(value, dict):
        return _to_float(value.get("gwh"))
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

    Country-level queries return one aggregate row per gas day - no
    per-facility nesting - so this only ever produces "<COUNTRY>_AGG" rows.
    """
    rows: list[dict] = []

    for entry in entries:
        gas_day_raw = entry.get("gasDayStart")
        if not gas_day_raw:
            continue
        gas_day = datetime.strptime(gas_day_raw[:10], "%Y-%m-%d").date()

        country_code = entry.get("code") or ""
        country_name = ALSI_COUNTRY_NAMES.get(country_code) or entry.get("name") or country_code

        inventory_gwh = _nested_gwh(entry.get("inventory"))
        send_out_gwh = _to_float(entry.get("sendOut"))

        rows.append(
            {
                "terminal_code": f"{country_code}_AGG",
                "terminal_name": f"{country_name} (all terminals)",
                "country": country_name,
                "gas_day": gas_day,
                "inventory_gwh": inventory_gwh,
                "fullness_pct": None,  # not reliably derivable from this response - see module docstring
                "send_out_gwh": send_out_gwh,
                "dtmi_days": None,  # not available from this response - see module docstring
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
