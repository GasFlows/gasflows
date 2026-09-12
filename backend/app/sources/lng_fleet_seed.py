"""Reference list of known LNG carriers, parsed from IGU's World LNG Report
2026 Edition (Appendix 3: Table of Global Active LNG Fleet, end-2025).

This is what makes AIS-based LNG carrier identification possible at all:
AIS ship-type codes don't distinguish LNG carriers from other tankers (see
app/sources/ais.py), so incoming AIS contacts are matched against this list
by vessel name.

`app/data/lng_fleet.json` was generated once by parsing the IGU PDF's
Appendix 3 with a regex anchored on each row's IMO number and its trailing
capacity/cargo-type/propulsion/year columns - see the extraction notes in
that regex for the shipowner-name stoplist used to separate a vessel's name
from the shipowner text that follows it in the source table. ~800 vessels,
not the complete global fleet (small-scale/regional carriers below the
report's inclusion threshold aren't listed), but comprehensive for the
large oceangoing LNGC fleet that IGU tracks.
"""

import json
from pathlib import Path

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "lng_fleet.json"


def load_fleet() -> list[dict]:
    with open(_DATA_PATH, encoding="utf-8") as f:
        return json.load(f)


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import LngVessel

    fleet = load_fleet()
    if not fleet:
        return 0

    rows = [
        {
            "imo": v["imo"],
            "name": v["name"],
            "capacity_cbm": v["capacity_cbm"],
            "vessel_type": v["vessel_type"],
            "propulsion": v["propulsion"],
            "delivery_year": v["delivery_year"],
            "source": "IGU_2026",
        }
        for v in fleet
    ]

    _BATCH = 200
    for i in range(0, len(rows), _BATCH):
        batch = rows[i : i + _BATCH]
        stmt = sqlite_insert(LngVessel).values(batch)
        update_cols = {c: stmt.excluded[c] for c in batch[0] if c != "imo"}
        stmt = stmt.on_conflict_do_update(index_elements=["imo"], set_=update_cols)
        session.execute(stmt)
    session.commit()
    return len(rows)
