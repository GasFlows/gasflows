"""Client + normalizer for the JODI-Gas World Database (free, no API key).

JODI (Joint Organisations Data Initiative) publishes monthly LNG import/export
volumes for ~90 participating countries, released around the 20th of each
month with a one-month lag. This is our broadest-coverage trade-flow source
(the US/EU-specific sources fill in more timely/granular detail elsewhere).

The bulk download link on the data-downloads page includes a version number
in its path (e.g. .../jodi-publisher/gas/26/GAS_world_NewFormat.zip). That
page is client-side rendered (the link isn't in the server HTML, only added
by JS), so we can't cheaply scrape it with `requests` — it's hardcoded below
instead. If JODI bumps the version number and downloads start 404ing, get
the new link from https://www.jodidata.org/gas/database/data-downloads.aspx
("CSV format") and update CSV_ZIP_URL.
"""

from __future__ import annotations

import io
import logging
import zipfile
from datetime import date

import pandas as pd
import pycountry
import requests
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import TradeFlow

logger = logging.getLogger(__name__)

DOWNLOADS_PAGE = "https://www.jodidata.org/gas/database/data-downloads.aspx"
CSV_ZIP_URL = "https://www.jodidata.org/jodi-publisher/gas/26/GAS_world_NewFormat.zip"

# JODI reports natural gas in million m3 (Mm3) at standard conditions.
# 1 bcm = 1000 Mm3. LNG-specific Mt conversion uses the industry rule of
# thumb ~1 Mt LNG =~ 1.36 bcm of regasified natural gas (used throughout,
# see also analytics/freight_model.py) - approximate, fine for dashboard use.
MM3_PER_BCM = 1000.0
BCM_PER_MT = 1.36


def download_dataframe() -> pd.DataFrame:
    try:
        resp = requests.get(CSV_ZIP_URL, timeout=120, headers={"User-Agent": "Mozilla/5.0"})
        resp.raise_for_status()
    except requests.HTTPError as exc:
        raise RuntimeError(
            f"JODI-Gas download failed ({exc}). The bulk-download link may have moved — "
            f"check {DOWNLOADS_PAGE} for the current 'CSV format' link and update CSV_ZIP_URL."
        ) from exc
    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        csv_name = next(n for n in zf.namelist() if n.lower().endswith(".csv"))
        with zf.open(csv_name) as f:
            return pd.read_csv(f)


def _country_name(iso2: str) -> str | None:
    try:
        c = pycountry.countries.get(alpha_2=iso2)
        return c.name if c else None
    except LookupError:
        return None


def normalize(df: pd.DataFrame) -> list[dict]:
    lng = df[df["FLOW_BREAKDOWN"].isin(["EXPLNG", "IMPLNG"]) & (df["UNIT_MEASURE"] == "M3")].copy()

    rows: list[dict] = []
    for record in lng.itertuples(index=False):
        country = _country_name(record.REF_AREA)
        if not country:
            continue
        period = date.fromisoformat(f"{record.TIME_PERIOD}-01")
        volume_bcm = float(record.OBS_VALUE) / MM3_PER_BCM
        rows.append(
            {
                "country": country,
                "partner_country": "WORLD",
                "direction": "export" if record.FLOW_BREAKDOWN == "EXPLNG" else "import",
                "period": period,
                "period_type": "monthly",
                "volume_bcm": volume_bcm,
                "volume_mt": volume_bcm / BCM_PER_MT,
                "source": "JODI",
            }
        )
    return rows


_UPSERT_BATCH_SIZE = 200  # keeps bound-parameter count well under SQLite's limit


def upsert_rows(session: Session, rows: list[dict]) -> int:
    if not rows:
        return 0
    for i in range(0, len(rows), _UPSERT_BATCH_SIZE):
        batch = rows[i : i + _UPSERT_BATCH_SIZE]
        stmt = sqlite_insert(TradeFlow).values(batch)
        update_cols = {c: stmt.excluded[c] for c in batch[0] if c not in ("country", "partner_country", "direction", "period", "source")}
        stmt = stmt.on_conflict_do_update(
            index_elements=["country", "partner_country", "direction", "period", "source"], set_=update_cols
        )
        session.execute(stmt)
    session.commit()
    return len(rows)


def run_ingest(session: Session) -> int:
    df = download_dataframe()
    rows = normalize(df)
    return upsert_rows(session, rows)
