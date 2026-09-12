"""Curated list of individually-reported LNGC time charter fixtures.

Baltic Exchange, Clarksons SIN, Fearnleys, and Poten track actual fixtures,
but all are subscription-only. Free trade press occasionally reports
individual fixtures (charterer, vessel, duration, route) - this is a
hand-compiled, explicitly-sourced list of those, NOT a comprehensive
fixture list and NOT a live feed.

Notably, almost none of these disclose a daily rate - that's not a gap in
this research, it's the actual state of free public information: individual
fixture economics are commercially sensitive and paywalled even when the
deal itself (charterer, vessel, duration) is announced in a press release.
Where a rate or rate range did surface, it's in rate_note (often qualified
as "analyst-derived" or a fleet-average figure, not the specific fixture's
number). This is also why the panel is a fixture list rather than an
average-by-vessel-class: there are too few publicly-reported fixtures, with
or without rates, to support a meaningful average.

2025-2026 market context (from the same research pass): the market swung
from historic oversupply/negative spot rates in early-to-mid 2025, to a
partial winter recovery (Atlantic spot >$100,000/day, Nov 2025), to a
violent spike above $300,000/day in March 2026 when a Qatar force-majeure
production halt (~20% of global LNG supply) triggered a scramble for prompt
tonnage. Long-term fixture activity has concentrated around a small number
of anchor charterers tied to specific projects (QatarEnergy's 100+-vessel
newbuild program, Cheniere, ExxonMobil/SeaRiver, Orlen, GAIL, Chevron)
rather than broad open-market term demand; independent owners with
uncommitted tonnage (Awilco, CCEC) describe "bridging" short-term/floating-
rate fixtures while they wait for long-term charters to start.
"""

from datetime import date

# (charterer, owner, vessel_name, capacity_cbm, propulsion, rate_usd_per_day,
#  rate_note, duration, route, fixture_date, source, source_url)
SEED_FIXTURES: list[tuple] = [
    (
        "PETRONAS LNG", "MISC Berhad", None, 174000, "2-stroke", None,
        "~$110,000-120,000/day (analyst-derived estimate, not a disclosed rate)",
        "15 years from 2027", None, date(2024, 10, 2),
        "The Star",
        "https://www.thestar.com.my/business/business-news/2024/10/04/misc-to-ride-on-vast-experience-in-new-lng-deals",
    ),
    (
        "ExxonMobil (SeaRiver Maritime)", "MISC Berhad", "Seri Dian / Seri Dayang", 174000, None, None,
        "Not disclosed",
        "Long-term", None, date(2026, 5, 7),
        "MarineLink",
        "https://www.marinelink.com/news/misc-names-lng-carrier-vessel-pair-538968",
    ),
    (
        "Orlen", "Maran Gas Maritime (Angelicoussis Group)", "Danuta Siedzikowna-Inka / Rotmistrz Witold Pilecki",
        174000, "ME-GI", None, "Not disclosed",
        "Long-term", None, date(2026, 4, 1),
        "Hellenic Shipping News",
        "https://shippingtelegraph.com/hellenic-shipping-news/angelicoussis-mgm-lng-carrier-newbuild-pair-under-long-term-charter-to-orlen/",
    ),
    (
        "Cheniere Marketing International", "Flex LNG", "Flex Endeavour", 173400, "ME-GI", None,
        "Not disclosed",
        "Extended to 1Q2032 (+1yr option to 2033)", None, date(2024, 4, 15),
        "Offshore Energy",
        "https://www.offshore-energy.biz/flex-lng-vessel-staying-with-cheniere-until-2032/",
    ),
    (
        "Undisclosed Asian utility/trader", "Flex LNG", "Flex Constellation", 173400, "ME-GI + PRS", None,
        "~$80,000/day cited as in line with fleet-average (not the specific fixture rate)",
        "15 years firm, 2026-2041 (+2yr option to 2043)", None, date(2024, 11, 29),
        "Flex LNG press release",
        "https://www.flexlng.com/flex-lng-announces-15-year-time-charter-for-flex-constellation/",
    ),
    (
        "Major energy company (unnamed)", "Capital Clean Energy Carriers Corp", "Agamemnon", 174000, None, None,
        "Not disclosed",
        "Bridging to Mar 2027, then 5-7yr firm + 5yr option", None, date(2026, 6, 17),
        "GlobeNewswire (CCEC)",
        "https://www.globenewswire.com/news-release/2026/06/18/3314515/0/en/capital-clean-energy-carriers-corp-announces-the-delivery-of-the-lng-carrier-agamemnon.html",
    ),
    (
        "GAIL (India)", "Cool Company", "Kool Tiger / Kool Panther", 174000, None, None,
        "Not disclosed",
        "14 years + 2yr option", "Delivery US Gulf of Mexico to India", date(2024, 5, 20),
        "Riviera Maritime Media",
        "https://www.rivieramm.com/news-content-hub/news-content-hub/coolco-inks-long-term-charter-on-newbuild-lng-carrier-with-gail-80835",
    ),
    (
        "Undisclosed", "Cool Company", "Kool Husky", None, None, None,
        "Floating-rate, not disclosed",
        "3 years from Q3 2025", None, date(2025, 8, 28),
        "LNG Prime",
        "https://lngprime.com/europe/coolco-expects-lng-carrier-charter-rates-to-strenghten/161587/",
    ),
    (
        "Chevron", "Mitsui O.S.K. Lines", "Fujin Sailor", 174000, None, None,
        "Not disclosed",
        "Long-term", None, date(2026, 9, 10),
        "MOL press release",
        "https://www.mol.co.jp/en/pr/2026/26044.html",
    ),
    (
        "Cheniere", "NYK Line / Ocean Yield", None, 200000, "X-DF2.1 iCER", None,
        "Not disclosed",
        "Long-term (delivery from 2028)", None, date(2026, 2, 5),
        "MarineLink",
        "https://www.marinelink.com/news/nyk-signs-longterm-charter-agreement-new-535340",
    ),
    (
        "Oil major (unnamed)", "Awilco LNG (ALNG)", "WilPride", None, "TFDE", None,
        "Fixed-rate, not disclosed",
        "~6 months from Mar 2026", None, date(2026, 3, 1),
        "LNG Prime (Q1 2026 results coverage)",
        "https://lngprime.com/corporate/awilco-lng-logs-6-4-million-net-loss-in-q1/186412/",
    ),
    (
        "QatarEnergy", "NYK Line / K Line / MISC / China LNG Shipping (JV)", "Sharq / Shra'ouh", 174000, None, None,
        "Not disclosed",
        "15 years", None, date(2025, 12, 4),
        "NYK Line",
        "https://www.nyk.com/english/news/2025/20251204_01.html",
    ),
]


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import CharterFixture

    if not SEED_FIXTURES:
        return 0

    rows = [
        {
            "charterer": charterer,
            "owner": owner,
            "vessel_name": vessel_name,
            "vessel_capacity_cbm": capacity_cbm,
            "propulsion": propulsion,
            "rate_usd_per_day": rate,
            "rate_note": rate_note,
            "duration": duration,
            "route": route,
            "fixture_date": fixture_date,
            "source": source,
            "source_url": source_url,
        }
        for charterer, owner, vessel_name, capacity_cbm, propulsion, rate, rate_note, duration, route, fixture_date, source, source_url in SEED_FIXTURES
    ]
    # No natural unique key across fixtures (a charterer can fix multiple
    # vessels on the same day) - clear and re-insert on every seed run instead
    # of upserting, since this table only ever holds the curated list.
    session.query(CharterFixture).delete()
    session.execute(sqlite_insert(CharterFixture).values(rows))
    session.commit()
    return len(rows)
