"""Curated LNGC newbuild and secondhand asset values.

Clarksons SIN, VesselsValue, and Fearnleys assess these values, but all are
subscription-only. This is a hand-compiled, explicitly-sourced list of
whatever benchmark assessments or specific sale/order transactions have
surfaced in free trade press or company disclosures (annual reports and
earnings calls often carry independent broker fair-value assessments) -
NOT a live feed and NOT comprehensive. Treat every figure as indicative.

A few rows cite a secondary aggregator (a blog referencing VesselsValue
data) rather than the trade press/company disclosure primary sources used
elsewhere in this file - those are flagged in their note field. One lead
(a CoolCo-to-Hoegh LNG sale) was found only via unverified secondary
aggregation and was deliberately excluded rather than included on weak
sourcing.

Where an exact order/announcement date wasn't available, the closest
concrete date mentioned in the source (e.g. a delivery date) is used as
as_of, with the note field clarifying what that date represents.

`include_in_average=False` marks rows kept for context in the per-segment
drill-down list but excluded from the "current average" chart - currently
just the cited 2023 secondhand peak, which would otherwise skew the average
toward a price level the market has since moved well away from.

Market context (2024-2026): newbuild prices for standard 174,000 cbm LNGCs
hit record highs around $260-270M in 2024 on yard-slot scarcity, then
started softening in 2025 (Clarksons: newbuild prices down ~4% YoY, settling
near $200-220M) - a partial correction, not a collapse: Flex LNG's CEO still
cited ~$250M as the going rate on its August 2026 earnings call. Secondhand
modern-tonnage values have cooled more visibly, from near-parity with
newbuild in 2023 (a 5-year-old unit at 96% of newbuild price) to a
noticeably wider discount by 2025. The steam-turbine segment has largely
decoupled from "asset value" pricing altogether: 2025-2026 saw a wave of
demolitions, with sale prices for still-trading steam units ($15-35M) now
close to scrap value. Q-Flex/Q-Max/QC-Max tonnage is almost entirely
Qatari/Nakilat-affiliated and essentially never trades on the open
secondhand market - newbuild pricing is the only data available for those
classes.
"""

from datetime import date

# (vessel_segment, value_type, age_years, price_usd_million, vessel_name,
#  buyer, seller, as_of, note, source, source_url, include_in_average)
SEED_VESSEL_VALUES: list[tuple] = [
    # --- Newbuild, modern 2-stroke ~174,000 cbm ---
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 259.5, None,
        "Capital Gas", None, date(2026, 9, 1),
        "2-vessel order, Hyundai Samho HI; date shown is delivery (Sept 2026), not order date",
        "Riviera Maritime Media",
        "https://www.rivieramm.com/news-content-hub/news-content-hub/lng-newbuild-cost-inches-closer-to-us260m-with-capital-gas-order-75609",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 235.0, None,
        "Taiping Finance", None, date(2026, 7, 1),
        "175,000 cbm (vs. the more common 174,000 cbm); 2-vessel order, Jiangnan Shipyard; date shown is first "
        "delivery (Jul 2026), second due Mar 2027",
        "Riviera Maritime Media",
        "https://www.rivieramm.com/news-content-hub/news-content-hub/lng-newbuild-cost-inches-closer-to-us260m-with-capital-gas-order-75609",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 253.0, None,
        "BW LNG", None, date(2026, 5, 15),
        "2-vessel order signed 15 May 2026, HD Hyundai Samho, delivery Q2/Q3 2029",
        "Fairwayeta / CZ app order analysis",
        None,
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 270.0, None,
        "ADNOC", None, date(2024, 6, 1),
        "10-vessel order ($2.7bn total), Samsung/Hanwha Ocean, delivery from 2028; exact announcement date approximate",
        "Offshore Energy",
        "https://www.offshore-energy.biz/twofold-increase-in-lng-vessel-orders-playing-out-against-the-backdrop-of-elevated-newbuilding-prices/",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 269.0, None,
        None, None, date(2024, 5, 1),
        "Cited 'all-time high' benchmark, +6% YoY, based on Jan-May 2024 order data - an aggregate assessment, not one order",
        "Ships Monthly / Veson Nautical",
        "https://shipsmonthly.com/news/lng-newbuilding-values-at-record-high/",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 250.0, None,
        None, None, date(2026, 8, 26),
        "Flex LNG CEO Marius Foss cited ~$250M as the prevailing newbuild price, Q2 2026 earnings call",
        "The Motley Fool (Flex LNG earnings call transcript)",
        "https://www.fool.com/earnings/call-transcripts/2026/08/26/flex-lng-flng-q2-2026-earnings-call-transcript/",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 217.5, None,
        None, None, date(2025, 2, 1),
        "Korean-built. Range $215-220M reported; secondary blog aggregator citing VesselsValue data - treat as indicative, not primary",
        "shipfinex.com (citing VesselsValue)",
        "https://www.shipfinex.com/blog/lng-carrier-construction-activity-orderbook",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 205.0, None,
        None, None, date(2025, 2, 1),
        "Chinese-built. Range $200-210M reported; secondary blog aggregator citing VesselsValue data - treat as indicative, not primary",
        "shipfinex.com (citing VesselsValue)",
        "https://www.shipfinex.com/blog/lng-carrier-construction-activity-orderbook",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "newbuild", None, 229.0, None,
        "QatarEnergy", None, date(2024, 1, 1),
        "QatarEnergy program pricing vs. ~$260-265M avg Korean price at the time (earlier program phase ~$215M); "
        "program spans 2020-2024, exact pricing date unclear in source",
        "LNG Prime / Maritime Executive",
        None,
        True,
    ),
    # --- Secondhand, modern 2-stroke ~174,000 cbm ---
    (
        "Modern 2-stroke, 174,000 cbm", "secondhand", 5, 172.5, None,
        None, None, date(2025, 2, 1),
        "Range $165-180M reported; secondary blog aggregator citing VesselsValue data - treat as indicative, not primary",
        "shipfinex.com (citing VesselsValue)",
        "https://www.shipfinex.com/blog/lng-carrier-construction-activity-orderbook",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "secondhand", 10, 147.5, None,
        None, None, date(2025, 2, 1),
        "Range $140-155M reported; secondary blog aggregator citing VesselsValue data - treat as indicative, not primary",
        "shipfinex.com (citing VesselsValue)",
        "https://www.shipfinex.com/blog/lng-carrier-construction-activity-orderbook",
        True,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "secondhand", 5, 250.0, None,
        None, None, date(2023, 7, 12),
        "2023 peak - 96% parity with the ~$260M newbuild price at the time (Clarksons Research); shown for historical "
        "contrast with the softer 2025 range above - excluded from the current-average chart as a historical outlier",
        "KED Global (Clarksons Research)",
        "https://www.kedglobal.com/shipping-shipbuilding/newsView/ked202307120021",
        False,
    ),
    (
        "Modern 2-stroke, 174,000 cbm", "secondhand", 3, 230.0, "Amore Mio I",
        "BGN Group JV", "Capital Clean Energy Carriers", date(2026, 4, 15),
        "Sale-and-leaseback: paired with a 10-year charter back to CCEC - not a clean arm's-length market transaction; "
        "closing expected Q1 2027",
        "Investing.com",
        "https://www.investing.com/news/company-news/capital-clean-energy-carriers-sells-lng-carrier-to-joint-venture-93CH-4615264",
        True,
    ),
    # --- Secondhand, TFDE/DFDE ~155,000-174,000 cbm (2005-2015 built) ---
    (
        "TFDE/DFDE, ~174,000 cbm (2005-2015 built)", "secondhand", 13, 140.0,
        "BW ENN Crystal Sky / BW Clear Sky", "BW LNG", "Stena Bulk", date(2024, 3, 26),
        "Sale price undisclosed by parties; figure is a VesselsValue estimate for the pair (each)",
        "LNG Prime",
        "https://lngprime.com/vessels/bw-buys-two-tfde-lng-carriers-from-stena-bulk/108332/",
        True,
    ),
    (
        "TFDE/DFDE, ~174,000 cbm (2005-2015 built)", "secondhand", 17, 65.0,
        "Seri Balqis (renamed Golden Queena)", "Sillo Maritime Perdana", "MISC Berhad", date(2026, 6, 1),
        "Exact transaction date approximate (reported 2026)",
        "LNG Prime",
        "https://lngprime.com/asia/indonesias-sillo-maritime-buys-lng-carrier-for-65-million/189099/",
        True,
    ),
    (
        "TFDE/DFDE, ~174,000 cbm (2005-2015 built)", "secondhand", 17, 65.0,
        "Seri Balhaf (renamed SC Prestige)", "Soechi Lines", "MISC Berhad", date(2026, 6, 1),
        "Sister-vessel sale to the Seri Balqis transaction above; exact date approximate",
        "LNG Prime",
        "https://lngprime.com/asia/indonesias-sillo-maritime-buys-lng-carrier-for-65-million/189099/",
        True,
    ),
    # --- Secondhand, steam turbine (oldest tonnage, pre-2005 built) - mostly scrap/demolition-bound ---
    (
        "Steam turbine (oldest, pre-2005 built)", "secondhand", 22, 24.0,
        "Golar Arctic", None, "Golar LNG", date(2025, 2, 14),
        "Golar LNG's exit from conventional LNG shipping (pivot to FLNG)",
        "Splash247",
        "https://splash247.com/golar-sells-last-remaining-lng-carrier/",
        True,
    ),
    (
        "Steam turbine (oldest, pre-2005 built)", "secondhand", 20, 34.1,
        "Methane Rita Andrea", None, "GasLog Partners", date(2026, 5, 8),
        "GasLog Partners' last steam carrier; an $8.2M impairment was booked on the sale",
        "LNG Prime",
        "https://lngprime.com/europe/gaslog-partners-wraps-up-34-1-million-steam-lng-carrier-sale/193545/",
        True,
    ),
    (
        "Steam turbine (oldest, pre-2005 built)", "secondhand", 24, 14.9,
        "Seapeak Jupiter (renamed Gas Polaris)", "Buana Lautan", "Seapeak", date(2026, 4, 13),
        "A rare 'second life' sale (continued trading) rather than demolition",
        "Splash247",
        "https://splash247.com/indonesias-buana-lautan-saves-ageing-steam-lng-carrier-from-scrap/",
        True,
    ),
    (
        "Steam turbine (oldest, pre-2005 built)", "secondhand", 25, 19.2,
        "Hyundai Aquapia & Hyundai Technopia", None, None, date(2025, 5, 15),
        "Demolition sale at $565/ldt; a sister deal (HL Ras Laffan & HL Sur) concluded on the same terms - "
        "illustrative of the steam segment's shift to scrap-value pricing",
        "Splash247 (citing Clarksons)",
        None,
        True,
    ),
    # --- Newbuild, QC-Max ~271,000 cbm ---
    (
        "QC-Max, 271,000 cbm", "newbuild", None, 333.0, None,
        "QatarEnergy", None, date(2024, 4, 25),
        "QatarEnergy-CSSC newbuild program: 18 vessels, $6bn total; deliveries 2028-2031",
        "Gulf News",
        "https://gulfnews.com/business/energy/qatar-places-6-billion-order-for-lng-carriers-from-china-1.1714473467207",
        True,
    ),
]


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
            "include_in_average": include_in_average,
        }
        for seg, vtype, age, price, vessel_name, buyer, seller, as_of, note, source, source_url, include_in_average in SEED_VESSEL_VALUES
    ]
    # No natural unique key (a segment/type/age combo can have multiple
    # dated assessments) - clear and re-insert on every seed run, same as
    # charter_fixtures_seed.py, since this table only ever holds the curated list.
    session.query(VesselValue).delete()
    session.execute(sqlite_insert(VesselValue).values(rows))
    session.commit()
    return len(rows)
