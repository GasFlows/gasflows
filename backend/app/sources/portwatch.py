"""IMF PortWatch "Daily Port Activity Data" - free, no key, no registration
(https://portwatch.imf.org), served as an ArcGIS FeatureServer table. Daily
per-port vessel-call counts and AIS-draught-derived cargo throughput
estimates by vessel-type category, back to 2019, updated daily.

This is a general commercial-shipping dataset, not an LNG-specific one -
there is no "LNG carrier" category (PortWatch's ship-type breakdown is
container / dry_bulk / general_cargo / roro / tanker; LNG carriers fall
under "tanker" alongside oil, product and chemical tankers, the same
AIS-ship-type limitation app/sources/ais.py already documents). Treat
portcalls_tanker/import_tanker/export_tanker as a real but imperfect proxy
for LNG activity at a port, not an LNG-only figure.

PortWatch also has no LNG-terminal-to-port mapping of its own - it tracks
generic named commercial ports (e.g. "Gladstone", "Rotterdam"), while our
own Terminal table is keyed by specific plant/project name (e.g. "Queensland
Curtis LNG"). TERMINAL_TO_PORTWATCH below is a hand-researched, empirically
verified mapping (every portid was confirmed to actually exist in the feed
by direct query before being added here - see the project's chat history
for the verification queries) from each Terminal.name to the PortWatch
portid of its nearest tracked commercial port. Three things follow from
that:

1. Several Terminal rows intentionally share one portid where they're
   genuinely co-located at the same physical port (e.g. GLNG, Queensland
   Curtis LNG and Australia Pacific LNG all ship from Gladstone) - their
   PortWatch-derived stats will be identical, because they're the same
   port.
2. Some mappings are an approximation to the nearest port PortWatch
   actually tracks, not the LNG terminal's own dedicated jetty (e.g.
   Yemen LNG -> Aden, ~100km away; Peru LNG -> Callao, Lima's main port,
   ~170km away) - marked "(approx.)" in the mapping below.
3. Roughly a third of our terminals have no confident match at all
   (mostly small/offshore FLNG facilities, or ports PortWatch simply
   doesn't track - e.g. Bontang, one of the world's larger LNG export
   terminals, has no PortWatch entry under that name, confirmed by direct
   query) - left out of the dict entirely rather than guessed at, so
   those terminals just show no PortWatch data instead of a wrong number.
"""

from __future__ import annotations

import logging
import time
from datetime import date, datetime, timedelta

import requests
from sqlalchemy import func, select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import PortActivityDaily

logger = logging.getLogger(__name__)

BASE_URL = "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Ports_Data/FeatureServer/0/query"
SOURCE_URL = "https://portwatch.imf.org"
PAGE_SIZE = 1000
_BACKFILL_START = date(2023, 1, 1)  # ~2.5 years - plenty for a time graph, far less than the feed's full 2019+ history
_RECENT_WINDOW_DAYS = 21  # daily re-ingest just re-checks a trailing window, not the full history each time

# (Terminal.name -> (portid, PortWatch portname, PortWatch country)) - see
# module docstring for how/why this was built and its limits.
TERMINAL_TO_PORTWATCH: dict[str, tuple[str, str, str]] = {
    # --- Liquefaction (export) ---
    "Brunei LNG": ("port671", "Lumut", "Brunei Darussalam"),
    "Adgas LNG (Das Island)": ("port2237", "Das Island", "United Arab Emirates"),
    "Arzew GL1Z": ("port70", "Arzew", "Algeria"),
    "Arzew GL2Z": ("port70", "Arzew", "Algeria"),
    "Arzew GL3Z (Gassi Touil)": ("port70", "Arzew", "Algeria"),
    "MLNG (Satu / Dua / Tiga / T9)": ("port149", "Bintulu", "Malaysia"),
    "Donggi-Senoro LNG": ("port2163", "Luwuk", "Indonesia"),
    "North West Shelf LNG": ("port276", "Dampier", "Australia"),
    "Darwin LNG": ("port280", "Darwin", "Australia"),
    "Pluto LNG": ("port276", "Dampier", "Australia"),
    "GLNG": ("port398", "Gladstone", "Australia"),
    "Queensland Curtis LNG": ("port398", "Gladstone", "Australia"),
    "Australia Pacific LNG": ("port398", "Gladstone", "Australia"),
    "Wheatstone LNG": ("port854", "Onslow", "Australia"),
    "Ichthys LNG": ("port280", "Darwin", "Australia"),
    "Ras Laffan (QatarGas / RasGas complex)": ("port1090", "Ras Laffan", "Qatar"),
    "Atlantic LNG": ("port916", "Point Fortin", "Trinidad and Tobago"),
    "Nigeria LNG (Bonny Island)": ("port155", "Bonny", "Nigeria"),
    "Damietta LNG": ("port274", "Damietta", "Egypt"),
    "Egyptian LNG (Idku)": ("port23", "Alexandria", "Egypt"),  # approx. - nearest tracked port
    "EG LNG": ("port685", "Malabo", "Equatorial Guinea"),
    "Snohvit + Nordic LNG": ("port449", "Hammerfest", "Norway"),
    "Yemen LNG": ("port9", "Aden", "Yemen"),  # approx.
    "Sakhalin 2 LNG": ("port594", "Korsakov", "Russian Federation"),  # approx.
    "Yamal LNG": ("port2215", "Sabetta", "Russian Federation"),
    "Vysotsk LNG": ("port378", "Vysotsk", "Russian Federation"),
    "Portovaya LNG": ("port1376", "Vyborg", "Russian Federation"),  # approx.
    "Peru LNG": ("port1045", "Callao", "Peru"),  # approx. - Lima's main port, ~170km away
    "PNG LNG": ("port970", "Port Moresby", "Papua New Guinea"),
    "Sabine Pass LNG": ("port2388", "Sabine Pass", "United States"),
    "Cove Point LNG": ("port103", "Baltimore", "United States"),  # approx.
    "Cameron LNG": ("port629", "Lake Charles", "United States"),  # approx. - same regional port complex
    "Elba Island LNG": ("port1170", "Savannah", "United States"),
    "Corpus Christi LNG": ("port264", "Corpus Christi", "United States"),
    "Calcasieu Pass LNG": ("port629", "Lake Charles", "United States"),  # approx.
    "Altamira LNG (Train 1)": ("port38", "Altamira", "Mexico"),
    "Plaquemines LNG": ("port2329", "Plaquemines", "United States"),
    "LNG Canada": ("port2445", "Kitimat", "Canada"),
    # --- Regasification (import) ---
    "Sodegaura LNG Terminal": ("port239", "Chiba", "Japan"),
    "Negishi LNG Terminal": ("port1417", "Yokohama", "Japan"),
    "Incheon LNG Terminal": ("port494", "Incheon", "Korea"),
    "Pyeongtaek LNG Terminal": ("port1067", "Pyeongtaek", "Korea"),
    "Yangshan LNG Terminal": ("port1188", "Shanghai", "China"),
    "Dahej LNG Terminal": ("port271", "Dahej", "India"),
    "Hazira LNG Terminal": ("port2039", "Hazira", "India"),
    "Isle of Grain LNG Terminal": ("port658", "London", "United Kingdom"),  # approx.
    "Montoir-de-Bretagne LNG Terminal": ("port791", "Nantes", "France"),
    "Dunkerque LNG Terminal": ("port310", "Dunkirk", "France"),
    "Gate Terminal (Rotterdam)": ("port1114", "Rotterdam", "The Netherlands"),
    "Barcelona LNG Terminal": ("port118", "Barcelona", "Spain"),
    "Huelva LNG Terminal": ("port483", "Huelva", "Spain"),
    "Panigaglia LNG Terminal": ("port622", "La Spezia", "Italy"),  # approx.
    "Marmara Ereglisi LNG Terminal": ("port1280", "Tekirdag", "Türkiye"),  # approx.
    "Zeebrugge LNG Terminal": ("port1424", "Zeebrugge", "Belgium"),
    "Swinoujscie LNG Terminal": ("port1242", "Swinoujscie", "Poland"),
    "Everett LNG Terminal": ("port159", "Boston", "United States"),
    "EemsEnergyTerminal (Eemshaven FSRU)": ("port316", "Eemshaven", "The Netherlands"),
    "Wilhelmshaven FSRU": ("port1396", "Wilhelmshaven", "Germany"),
    "Klaipeda FSRU (Independence)": ("port579", "Klaipeda", "Lithuania"),
    "Krk Island LNG Terminal": ("port1101", "Rijeka", "Croatia"),  # approx.
    "Inkoo FSRU": ("port497", "Inkoo", "Finland"),
    "Revithoussa LNG Terminal": ("port908", "Piraeus", "Greece"),  # approx.
    "Baia de Guanabara LNG Terminal": ("port1103", "Rio De Janeiro", "Brazil"),
    "Pecem LNG Terminal": ("port1010", "Pecem", "Brazil"),
    "Escobar GasPort": ("port184", "Buenos Aires", "Argentina"),  # approx.
    "Mina Al-Ahmadi LNG Terminal": ("port2067", "Shuaiba", "Kuwait"),  # approx.
    "Fujairah LNG Terminal": ("port362", "Fujairah", "United Arab Emirates"),
    "Port Qasim LNG Terminal": ("port543", "Karachi", "Pakistan"),  # approx.
    "Moheshkhali FSRU Terminal": ("port241", "Chittagong", "Bangladesh"),  # approx.
    "Map Ta Phut LNG Terminal": ("port701", "Map Ta Phut", "Thailand"),
    "Jurong Island LNG Terminal": ("port1201", "Singapore", "Singapore"),
    "Thi Vai LNG Terminal": ("port1375", "Vung Tau", "Vietnam"),  # approx.
    "San Juan LNG Terminal": ("port1143", "San Juan", "Puerto Rico"),
    "Old Harbour Bay LNG Terminal": ("port572", "Kingston", "Jamaica"),  # approx.
    "AES Andres LNG Terminal": ("port1158", "Santo Domingo", "Dominican Republic"),  # approx.
    "Cartagena SPEC LNG Terminal": ("port218", "Cartagena", "Colombia"),
    "Costa Norte LNG Terminal": ("port1035", "Colon", "Panama"),  # approx.
    "Canaport LNG Terminal (Saint John)": ("port1219", "Saint John", "Canada"),
}


def _fetch_port_page(portid: str, start: date, offset: int) -> list[dict]:
    resp = requests.get(
        BASE_URL,
        params={
            "where": f"portid='{portid}' AND date >= DATE '{start.isoformat()}'",
            "outFields": "date,portcalls_tanker,portcalls,import_tanker,export_tanker,import,export",
            "orderByFields": "date",
            "returnGeometry": "false",
            "f": "json",
            "resultOffset": offset,
            "resultRecordCount": PAGE_SIZE,
        },
        timeout=30,
    )
    resp.raise_for_status()
    payload = resp.json()
    if "error" in payload:
        raise requests.HTTPError(payload["error"])
    return [f["attributes"] for f in payload.get("features", [])]


def fetch_port_history(portid: str, start: date) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    while True:
        page = _fetch_port_page(portid, start, offset)
        if not page:
            break
        rows.extend(page)
        if len(page) < PAGE_SIZE:
            break
        offset += PAGE_SIZE
    return rows


def _normalize(portid: str, portname: str, country: str, attrs: dict) -> dict | None:
    raw_date = attrs.get("date")
    if not raw_date:
        return None
    try:
        activity_date = datetime.fromtimestamp(raw_date / 1000).date() if isinstance(raw_date, (int, float)) else date.fromisoformat(str(raw_date)[:10])
    except (ValueError, OSError, OverflowError):
        return None
    return {
        "portid": portid,
        "portname": portname,
        "port_country": country,
        "activity_date": activity_date,
        "portcalls_tanker": attrs.get("portcalls_tanker"),
        "portcalls_total": attrs.get("portcalls"),
        "import_tanker_tons": attrs.get("import_tanker"),
        "export_tanker_tons": attrs.get("export_tanker"),
        "import_total_tons": attrs.get("import"),
        "export_total_tons": attrs.get("export"),
        "fetched_at": datetime.utcnow(),
    }


def _upsert(session: Session, rows: list[dict]) -> int:
    if not rows:
        return 0
    stmt = sqlite_insert(PortActivityDaily).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("portid", "activity_date")}
    stmt = stmt.on_conflict_do_update(index_elements=["portid", "activity_date"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)


def run_ingest(session: Session) -> int:
    total = 0
    # Distinct portids only - several terminals intentionally share one
    # (see module docstring), no need to fetch the same port's history twice.
    seen_portids: set[str] = set()
    for portid, portname, country in TERMINAL_TO_PORTWATCH.values():
        if portid in seen_portids:
            continue
        seen_portids.add(portid)

        existing = session.execute(
            select(PortActivityDaily.activity_date)
            .where(PortActivityDaily.portid == portid)
            .order_by(PortActivityDaily.activity_date.desc())
            .limit(1)
        ).first()
        # First time seeing this port: backfill a real multi-year window.
        # Already have data: just re-check a trailing window (catches the
        # feed's own late corrections without re-fetching years of history
        # on every run).
        start = _BACKFILL_START if existing is None else min(existing[0], date.today() - timedelta(days=_RECENT_WINDOW_DAYS))

        try:
            attrs_list = fetch_port_history(portid, start)
        except requests.RequestException:
            logger.warning("PortWatch fetch failed for %s (%s)", portname, portid, exc_info=True)
            continue

        rows = [r for a in attrs_list if (r := _normalize(portid, portname, country, a)) is not None]
        total += _upsert(session, rows)
        time.sleep(0.3)  # be polite - this is a shared free public service

    return total


METHODOLOGY = (
    "IMF PortWatch's free Daily Port Activity Data (portwatch.imf.org) - a general commercial-shipping feed, "
    "not LNG-specific. 'Tanker' is the closest tracked category (oil, product, chemical and LNG carriers all "
    "fall under it - AIS ship-type codes don't distinguish LNG alone, the same limitation this app's own AIS "
    "source has). Each terminal is matched to its nearest PortWatch-tracked commercial port by a hand-verified "
    "mapping, not always the terminal's own dedicated jetty - about a third of our terminals have no confident "
    "match at all and simply show no data, rather than a guessed one. Treat these figures as a real but "
    "imperfect proxy for LNG activity at that port, not an LNG-only measurement."
)


def congestion_by_portid(session: Session, days: int = 7) -> dict[str, dict]:
    """A short trailing window's daily tanker port calls per portid - the
    map's congestion signal. PortWatch has no literal "vessels currently in
    port" field (a portcall is logged on the day a vessel arrives, not for
    every day it then sits there), so a single day is noisy - most ports
    show 0 on any given day even when busy (see module docstring). A short
    rolling average reads as "how much tanker traffic is passing through
    right now" - a real, current activity level, not a live occupancy
    count - which is the closest honest proxy this feed can give for
    "vessels currently using or waiting".

    The window is anchored to each port's own most recent available date,
    not the wall-clock "today" - PortWatch has a real reporting lag
    (observed ~10 days in production), so a window counted back from today
    routinely captured zero rows even at a genuinely busy port. A generous
    outer date filter (days*4) just keeps the query small; the actual
    7-day window is computed per port in Python from whichever dates that
    port actually has."""
    outer_cutoff = date.today() - timedelta(days=days * 4)
    rows = session.execute(
        select(PortActivityDaily.portid, PortActivityDaily.activity_date, PortActivityDaily.portcalls_tanker)
        .where(PortActivityDaily.activity_date >= outer_cutoff)
        .order_by(PortActivityDaily.activity_date)
    ).all()

    by_port: dict[str, list[tuple]] = {}
    for portid, activity_date, calls in rows:
        by_port.setdefault(portid, []).append((activity_date, calls))

    result = {}
    for portid, entries in by_port.items():
        window = entries[-days:]
        calls_values = [c for _, c in window if c is not None]
        result[portid] = {
            "avg_daily_tanker_calls": round(sum(calls_values) / len(calls_values), 1) if calls_values else None,
            "as_of": entries[-1][0].isoformat(),
        }
    return result


def recent_stats_by_portid(session: Session, days: int = 30) -> dict[str, dict]:
    """Latest-window aggregate per portid - avg daily tanker port calls
    (a traffic/congestion proxy) and summed tanker import/export tonnage
    over the trailing window, for the ports-overview table."""
    cutoff = date.today() - timedelta(days=days)
    rows = session.execute(
        select(
            PortActivityDaily.portid,
            func.avg(PortActivityDaily.portcalls_tanker),
            func.sum(PortActivityDaily.import_tanker_tons),
            func.sum(PortActivityDaily.export_tanker_tons),
            func.max(PortActivityDaily.activity_date),
        )
        .where(PortActivityDaily.activity_date >= cutoff)
        .group_by(PortActivityDaily.portid)
    ).all()
    return {
        portid: {
            "avg_daily_tanker_calls": round(avg_calls, 1) if avg_calls is not None else None,
            "import_tanker_tons": round(import_tons, 0) if import_tons is not None else None,
            "export_tanker_tons": round(export_tons, 0) if export_tons is not None else None,
            "as_of": as_of.isoformat() if as_of else None,
        }
        for portid, avg_calls, import_tons, export_tons, as_of in rows
    }


def history_for_terminal(session: Session, terminal_name: str) -> dict:
    mapping = TERMINAL_TO_PORTWATCH.get(terminal_name)
    if not mapping:
        return {"terminal_name": terminal_name, "matched_port": None, "points": []}

    portid, portname, country = mapping
    rows = session.scalars(
        select(PortActivityDaily).where(PortActivityDaily.portid == portid).order_by(PortActivityDaily.activity_date)
    ).all()
    return {
        "terminal_name": terminal_name,
        "matched_port": f"{portname}, {country}",
        "points": [
            {
                "date": r.activity_date.isoformat(),
                "import_tons": r.import_tanker_tons,
                "export_tons": r.export_tanker_tons,
                "portcalls_tanker": r.portcalls_tanker,
            }
            for r in rows
        ],
    }
