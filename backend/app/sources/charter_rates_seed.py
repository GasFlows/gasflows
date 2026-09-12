"""Curated, indicative LNG carrier time charter rate levels.

Baltic Exchange, Clarksons SIN and Fearnleys assess actual time charter
rates, but all three are subscription-only. This is a hand-compiled,
explicitly-sourced sample built from what's surfaced in free trade press and
company earnings disclosures - NOT a live feed and NOT a substitute for a
licensed rate assessment. Treat every figure as illustrative of where the
market has recently been, not a tradeable quote.

2026 has been an unusually volatile year for LNG shipping: a deep spot-rate
collapse (oversupply from record newbuild deliveries outpacing trade growth)
punctuated by a brief, extreme spike in March 2026 when Strait of Hormuz
war-risk fears hit Atlantic routes. Both the collapse and the spike are
represented below, each dated and captioned, rather than smoothed into one
"current" number - the volatility itself is the story.
"""

from datetime import date

# (vessel_segment, term, rate_usd_per_day, as_of, note, source)
SEED_CHARTER_RATES: list[tuple[str, str, float, date, str, str]] = [
    # 2025 reference peak (IGU World LNG Report 2026, East-of-Suez basis)
    ("Steam turbine (oldest tonnage)", "spot", 20000, date(2025, 12, 1),
     "2025 East-of-Suez peak for steam turbine vessels", "IGU World LNG Report 2026"),
    ("TFDE/DFDE (~2005-2015 built)", "spot", 56500, date(2025, 12, 1),
     "2025 East-of-Suez peak for DFDE vessels", "IGU World LNG Report 2026"),
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "spot", 90400, date(2025, 12, 1),
     "2025 East-of-Suez peak for X-DF/ME-GI vessels", "IGU World LNG Report 2026"),
    # 2026 collapse
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "spot", 32000, date(2026, 2, 1),
     "Early-2026 spot assessment, before the H1 collapse", "Splash247"),
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "spot", 9250, date(2026, 7, 1),
     "2026 average spot rate, down ~83% vs 2024; many vessels earning below "
     "the ~$15,000/day operating breakeven", "Drewry, via Splash247"),
    ("TFDE/DFDE (~2005-2015 built)", "1-year", 9000, date(2026, 4, 1),
     "1-year time charter low for DFDE tonnage amid oversupply; some older "
     "vessels fell into negative netback territory", "TradeWinds"),
    # March 2026 war-risk spike (Atlantic basin) - explicitly flagged as transient
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "spot", 300000, date(2026, 3, 15),
     "Brief Strait of Hormuz war-risk spike on US Gulf-Europe (Atlantic) "
     "routes; reverted within weeks - NOT a sustained market level",
     "TradeWinds / OilPrice.com"),
    # Term structure (most recent found; note the reference dates differ)
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "3-year", 140000, date(2023, 12, 1),
     "3-year term assessment, for comparison a year earlier", "TradeWinds"),
    ("Modern 2-stroke (X-DF/ME-GI, 174k+ cbm)", "3-year", 70000, date(2024, 12, 1),
     "Most recent 3-year term assessment found in free sources; illustrates "
     "the term-rate decline (no 2026 3-year assessment was publicly available)",
     "TradeWinds"),
    # Company-disclosed fleet economics - NOT a spot/term market quote
    ("Flex LNG contracted fleet (modern 2-stroke)", "fleet-average (contracted)", 86119, date(2026, 6, 30),
     "Flex LNG's own Q2 2026 fleet-wide time charter equivalent (TCE), "
     "reflecting its multi-year fixed-rate charter backlog - NOT a spot "
     "market indicator, shown for contrast with prevailing spot weakness",
     "Flex LNG Q2 2026 earnings release"),
]


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import TimeCharterRate

    rows = [
        {
            "vessel_segment": seg,
            "term": term,
            "rate_usd_per_day": rate,
            "as_of": as_of,
            "note": note,
            "source": source,
        }
        for seg, term, rate, as_of, note, source in SEED_CHARTER_RATES
    ]
    stmt = sqlite_insert(TimeCharterRate).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("vessel_segment", "term", "as_of")}
    stmt = stmt.on_conflict_do_update(
        index_elements=["vessel_segment", "term", "as_of"], set_=update_cols
    )
    session.execute(stmt)
    session.commit()
    return len(rows)
