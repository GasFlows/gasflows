"""Curated LNG carrier newbuild orderbook, compiled from IGU World LNG
Report 2026 Edition, Section 6.4 (LNG Orderbook) and 6.1 (Overview),
end-2025: https://www.igu.org - free annual report, no API.

301 vessels were under construction at end-2025 (37.4% of the then-804-
vessel active fleet). The report breaks this same total down along three
overlapping dimensions - delivery year, propulsion system, and shipbuilder
- each reconciling to (or very close to) 301 on its own:

- By delivery year: 107 (2026) + 96 (2027) + 61 (2028) + 25 (2029) +
  6 (2030) + 6 (2031) = 301 exactly.
- By shipbuilder: HD Hyundai Heavy Industries (84) + Samsung Heavy
  Industries (62) + Hanwha Ocean (60) + Hudong-Zhonghua (52) + other
  Chinese yards - Jiangnan/Dalian/Yangzijiang/China Merchants Heavy
  Industry combined (28) + Zvezda, Russia (15, the Arctic LNG 2 Arc7
  icebreakers not ordered at Hanwha Ocean) = 301 exactly.
- By propulsion: X-DF (185) + ME-GA (47) + ME-GI (23) + DFDE (23) = 278 -
  the report doesn't give a number for the remaining ~23 (icebreakers and
  other vessels with propulsion "to be decided" per the report's own
  chart legend), so this one is left short of 301 rather than padded out
  to match.

This is also the source freight_model.py uses for the freight tightness
index's forward fleet-supply figures (the by_delivery_year category) - see
that module for how per-year deliveries are combined with the existing
fleet's own age-based retirements. Point-in-time snapshot, not live data -
refresh manually against next year's IGU report, same as terminals_seed.py
and projects_seed.py.
"""

from datetime import date

_AS_OF = date(2025, 12, 31)

# (category, label, vessel_count, note)
SEED_ORDERBOOK: list[tuple[str, str, int, str | None]] = [
    # By delivery year - sums to exactly 301, and is the series
    # freight_model.py uses to model forward fleet supply.
    ("by_delivery_year", "2026", 107, None),
    ("by_delivery_year", "2027", 96, None),
    ("by_delivery_year", "2028", 61, None),
    ("by_delivery_year", "2029", 25, None),
    ("by_delivery_year", "2030", 6, None),
    ("by_delivery_year", "2031", 6, None),
    # By propulsion - sums to 278 of 301; the report gives no figure for
    # the remainder (icebreakers / propulsion "to be decided").
    ("by_propulsion", "X-DF", 185, "The dominant choice for newbuilds since Everllence B&W discontinued the competing ME-GA engine in late 2024"),
    ("by_propulsion", "ME-GA", 47, None),
    ("by_propulsion", "ME-GI", 23, None),
    ("by_propulsion", "DFDE", 23, "Mainly FSRUs and icebreakers"),
    # By shipbuilder - sums to exactly 301.
    ("by_shipbuilder", "HD Hyundai Heavy Industries Shipbuilding Group", 84, None),
    ("by_shipbuilder", "Samsung Heavy Industries", 62, None),
    ("by_shipbuilder", "Hanwha Ocean", 60, "Includes 6 of the Arctic LNG 2 Arc7 icebreakers"),
    ("by_shipbuilder", "Hudong-Zhonghua (China)", 52, "Orderbook stretches to 2031, all X-DF propulsion"),
    ("by_shipbuilder", "Other Chinese yards", 28, "Jiangnan, Dalian Shipbuilding, Yangzijiang, China Merchants Heavy Industry combined, delivering before end-2028"),
    ("by_shipbuilder", "Zvezda (Russia)", 15, "Arctic LNG 2 Arc7 icebreakers - programme severely disrupted by Western sanctions on shipyard cooperation, equipment supply and containment technology"),
    # Notable individual orders/programmes.
    (
        "notable_order",
        "24 QC-Max (271,000 cbm)",
        24,
        "For QatarEnergy LNG at Hudong-Zhonghua, delivery 2028-2031 - will be the largest LNG carriers ever built",
    ),
    (
        "notable_order",
        "13 vessels at 200,000 cbm",
        13,
        "6 for Dynagas, 3 for Venture Global, 4 for Ocean Yield/NYK Line - sized for the post-2016 Panama Canal locks",
    ),
    (
        "notable_order",
        "~20-21 Arc7 icebreakers (Arctic LNG 2)",
        20,
        "15 ordered at Zvezda, 6 at Hanwha Ocean - the fleet programme has been severely undermined by sanctions since the Russia-Ukraine conflict; only one vessel (Aleksey Kosygin) had been delivered as of early 2026",
    ),
]


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import OrderbookEntry

    rows = [
        {
            "category": category,
            "label": label,
            "vessel_count": vessel_count,
            "note": note,
            "as_of": _AS_OF,
            "source": "IGU_2026",
        }
        for category, label, vessel_count, note in SEED_ORDERBOOK
    ]
    if not rows:
        return 0

    stmt = sqlite_insert(OrderbookEntry).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("category", "label")}
    stmt = stmt.on_conflict_do_update(index_elements=["category", "label"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)


def delivery_schedule() -> dict[int, int]:
    """Vessel count by delivery year, for freight_model.py to combine with
    the existing fleet's own age-based retirements - the single source of
    truth also shown on the Fleet page's orderbook panel."""
    return {int(label): count for category, label, count, _ in SEED_ORDERBOOK if category == "by_delivery_year"}
