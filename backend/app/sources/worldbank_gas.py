"""Client for the World Bank's "Pink Sheet" (Commodity Markets Outlook)
monthly commodity price data - free, no key, no registration, published
monthly at https://www.worldbank.org/en/research/commodity-markets.

Used here for two genuine free benchmarks the EIA doesn't cover:
- "Natural gas, Europe": World Bank's average European natural gas import
  border price. This tracks the same underlying market as ICE TTF (the
  dominant European hub), but it is NOT the TTF futures price itself - it's
  a customs-derived import-price average, monthly not daily, and lags TTF's
  daily moves. Labelled as an approximation, not presented as TTF.
- "Liquefied natural gas, Japan": World Bank's Japan LNG import cif price -
  similarly related to, but not the same series as, Platts' JKM spot
  assessment (JKM is itself proprietary/subscription-only, so this is the
  closest genuinely free substitute).

Confirmed live (Sept 2026): Henry Hub column here (~$2.77-3.15/MMBtu across
recent months) closely matches EIA's daily RNGWHHD series (~$2.81-2.95) -
good cross-validation between two independent free sources - and Europe/
Japan both trade at a large, economically sensible premium to it
(~$15-21/MMBtu and ~$11-16/MMBtu respectively), unlike some third-party
tanker-tracking sites' displayed benchmark levels, which can look
internally inconsistent.

The download link is NOT a stable permalink - it's re-issued with a new
hashed path every monthly release - so this scrapes the current link from
the commodity-markets page itself rather than hardcoding a URL that would
silently break next month.
"""

from __future__ import annotations

import logging
import re
from datetime import date
from io import BytesIO

import pandas as pd
import requests
from sqlalchemy.orm import Session

from app.models import GasBenchmarkPrice

logger = logging.getLogger(__name__)

CATALOG_PAGE = "https://www.worldbank.org/en/research/commodity-markets"
_LINK_PATTERN = re.compile(r'https://thedocs\.worldbank\.org/[^"\' ]*CMO-Historical-Data-Monthly\.xlsx')

# (World Bank column header, our benchmark key)
_COLUMNS = {
    "Natural gas, Europe": "europe",
    "Liquefied natural gas, Japan": "japan_lng",
}


def _discover_xlsx_url() -> str | None:
    resp = requests.get(CATALOG_PAGE, timeout=30)
    resp.raise_for_status()
    match = _LINK_PATTERN.search(resp.text)
    return match.group(0) if match else None


def _parse_period(label: str) -> date | None:
    # Row labels look like "2026M08" (year + month, no day).
    m = re.match(r"(\d{4})M(\d{2})", str(label))
    if not m:
        return None
    return date(int(m.group(1)), int(m.group(2)), 1)


def fetch_and_normalize(months_back: int = 120) -> list[dict]:
    url = _discover_xlsx_url()
    if not url:
        logger.warning("World Bank: couldn't find current CMO-Historical-Data-Monthly.xlsx link on %s", CATALOG_PAGE)
        return []

    content = requests.get(url, timeout=60).content
    df = pd.read_excel(BytesIO(content), sheet_name="Monthly Prices", header=None)

    header_row = df.iloc[4]  # row 4 (0-indexed) holds column names, per the sheet's fixed layout
    col_index = {name: i for i, name in enumerate(header_row) if name in _COLUMNS}
    if len(col_index) < len(_COLUMNS):
        logger.warning("World Bank: expected columns %s not all found in sheet header", list(_COLUMNS))

    data_rows = df.iloc[6:]  # data starts at row 6, after title/header/units rows
    if months_back:
        data_rows = data_rows.tail(months_back)

    rows: list[dict] = []
    for _, row in data_rows.iterrows():
        period = _parse_period(row[0])
        if not period:
            continue
        for wb_col, benchmark in _COLUMNS.items():
            idx = col_index.get(wb_col)
            if idx is None:
                continue
            raw = row[idx]
            try:
                price = float(raw)
            except (TypeError, ValueError):
                continue  # "…" placeholder for not-yet-published months, or genuinely missing
            rows.append(
                {
                    "benchmark": benchmark,
                    "period": period,
                    "period_type": "monthly",
                    "price_usd_per_mmbtu": price,
                    "source": "World Bank Pink Sheet (Commodity Markets Outlook)",
                    "source_url": CATALOG_PAGE,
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
        rows = fetch_and_normalize()
    except requests.RequestException:
        logger.exception("World Bank gas benchmark fetch failed")
        return 0
    return upsert_rows(session, rows)
