"""Client for EIA's (US Energy Information Administration) open data API v2 -
free, registration-only key at https://www.eia.gov/opendata/register.php.

Used here for the Henry Hub Natural Gas Spot Price (series RNGWHHD, daily,
$/MMBtu) - the standard US gas benchmark and, via the price spread against
worldbank_gas.py's Europe/Japan series, a genuine (if approximate) signal
for the regional arbitrage that drives LNGC ballast/laden routing decisions.
Not itself an LNG price - LNG cargoes are priced off destination-market
benchmarks (TTF in Europe, JKM in Asia), not Henry Hub, but Henry Hub is
what US liquefaction feedgas actually costs, so it anchors the supply side.

Confirmed against a live response (Sept 2026): the v2 endpoint accepts even
an unregistered "DEMO_KEY" for this series, though a real free key (already
provisioned as EIA_API_KEY, previously unused) avoids DEMO_KEY's tighter
rate limit.
"""

from __future__ import annotations

import logging
from datetime import datetime

import requests
from sqlalchemy.orm import Session

from app.config import EIA_API_KEY
from app.models import GasBenchmarkPrice

logger = logging.getLogger(__name__)

BASE_URL = "https://api.eia.gov/v2/natural-gas/pri/fut/data/"
SOURCE_URL = "https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm"


def fetch_henry_hub(days_back: int = 730) -> list[dict]:
    key = EIA_API_KEY or "DEMO_KEY"
    resp = requests.get(
        BASE_URL,
        params={
            "api_key": key,
            "frequency": "daily",
            "data[0]": "value",
            "facets[series][]": "RNGWHHD",
            "sort[0][column]": "period",
            "sort[0][direction]": "desc",
            "length": days_back,
        },
        timeout=30,
    )
    resp.raise_for_status()
    return resp.json().get("response", {}).get("data", [])


def normalize(entries: list[dict]) -> list[dict]:
    rows = []
    for entry in entries:
        try:
            period = datetime.strptime(entry["period"], "%Y-%m-%d").date()
            price = float(entry["value"])
        except (KeyError, TypeError, ValueError):
            continue
        rows.append(
            {
                "benchmark": "henry_hub",
                "period": period,
                "period_type": "daily",
                "price_usd_per_mmbtu": price,
                "source": "EIA (RNGWHHD)",
                "source_url": SOURCE_URL,
            }
        )
    return rows


def upsert_rows(session: Session, rows: list[dict]) -> int:
    if not rows:
        return 0
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    stmt = sqlite_insert(GasBenchmarkPrice).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("benchmark", "period")}
    stmt = stmt.on_conflict_do_update(index_elements=["benchmark", "period"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)


def run_ingest(session: Session) -> int:
    try:
        entries = fetch_henry_hub()
    except requests.RequestException:
        logger.exception("EIA Henry Hub fetch failed")
        return 0
    return upsert_rows(session, normalize(entries))
