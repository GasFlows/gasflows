"""Curated LNGC newbuild and secondhand asset values.

Clarksons SIN, VesselsValue, and Fearnleys assess these values, but all are
subscription-only. This is a hand-compiled, explicitly-sourced list of
whatever benchmark assessments or specific sale/order transactions have
surfaced in free trade press or company disclosures (annual reports often
carry independent broker fair-value assessments of a fleet) - NOT a live
feed and NOT comprehensive. Treat every figure as indicative.
"""

from datetime import date

# (vessel_segment, value_type, age_years, price_usd_million, vessel_name,
#  buyer, seller, as_of, note, source, source_url)
SEED_VESSEL_VALUES: list[tuple] = []


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import VesselValue

    if not SEED_VESSEL_VALUES:
        return 0

    rows = [
        {
            "vessel_segment": seg,
            "value_type": vtype,
            "age_years": age,
            "price_usd_million": price,
            "vessel_name": vessel_name,
            "buyer": buyer,
            "seller": seller,
            "as_of": as_of,
            "note": note,
            "source": source,
            "source_url": source_url,
        }
        for seg, vtype, age, price, vessel_name, buyer, seller, as_of, note, source, source_url in SEED_VESSEL_VALUES
    ]
    # No natural unique key (a segment/type/age combo can have multiple
    # dated assessments) - clear and re-insert on every seed run, same as
    # charter_fixtures_seed.py, since this table only ever holds the curated list.
    session.query(VesselValue).delete()
    session.execute(sqlite_insert(VesselValue).values(rows))
    session.commit()
    return len(rows)
