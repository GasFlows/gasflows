"""Curated reference list of publicly listed LNG shipping companies.

Compiled September 2026, cross-checked against UP Indices' "UP World LNG
Shipping Index" (ticker UPI) constituent list at up-indices.com/weight-of-
constituents/ (last rebalance July 31, 2026) - see app/analytics/upi_index.py
for how upi_weight_pct is used to track that index. Companies not in the UPI
basket (none currently) would carry upi_weight_pct=None.

This space consolidates often - several well-known names (GasLog, Hoegh LNG,
Teekay LNG) were taken private between 2021-2022, and Cool Company was taken
private by Eastern Pacific Shipping as recently as January 2026 - so this
list needs periodic manual review, not just a refresh of live data against a
fixed ticker set. Korea Line Corporation (SM Korea Line) was a UPI
constituent as of its previous rebalance but carried no published weight at
the July 2026 rebalance (i.e. dropped from the index) and isn't seeded here.

Tickers are in Yahoo Finance format (used by app/sources/stocks.py).
"""

# (ticker, name, exchange, currency, segment, notes, upi_weight_pct)
SEED_COMPANIES: list[tuple[str, str, str, str, str, str | None, float | None]] = [
    ("GLNG", "Golar LNG Limited", "NASDAQ", "USD", "pure-play LNG (FLNG-focused)", None, 20.00),
    ("FLNG", "Flex LNG Ltd", "NYSE", "USD", "pure-play LNG carrier", "Delisted from Oslo Bors Sept 2025; NYSE is now the sole listing", 6.48),
    ("DLNG", "Dynagas LNG Partners LP", "NYSE", "USD", "pure-play LNG carrier", "Older, mostly steam-turbine fleet", 0.42),
    ("ALNG.OL", "ALNG ASA (formerly Awilco LNG)", "Euronext Oslo", "NOK", "pure-play LNG carrier", "Renamed from Awilco LNG in June 2026", 0.44),
    ("EE", "Excelerate Energy, Inc.", "NYSE", "USD", "LNG infrastructure / FSRU", "FSRU and regasification focused, not a traditional carrier owner", 3.02),
    ("CCEC", "Capital Clean Energy Carriers Corp", "NASDAQ", "USD", "diversified shipping", "LNG carriers (Capital Gas) plus containerships and tankers", 1.13),
    ("QGTS.QA", "Qatar Gas Transport Company (Nakilat)", "Qatar Exchange", "QAR", "pure-play LNG carrier", "Operates/part-owns much of Qatar's Q-Flex/Q-Max fleet", 20.00),
    ("3816.KL", "MISC Berhad", "Bursa Malaysia", "MYR", "diversified shipping (large LNG fleet)", "Majority-owned by Petronas; one of the world's largest LNG fleets", 1.25),
    ("9104.T", "Mitsui O.S.K. Lines", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among bulk, container, tanker, car carrier", 10.10),
    ("9101.T", "Nippon Yusen Kabushiki Kaisha (NYK Line)", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among many", 8.56),
    ("9107.T", "Kawasaki Kisen Kaisha (K Line)", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among many", 9.85),
    ("1138.HK", "China COSCO Shipping Energy Transportation", "Hong Kong Exchange", "HKD", "diversified shipping", "Mostly oil tankers; LNG carriers held via joint ventures", 9.16),
    ("028670.KS", "Pan Ocean Co., Ltd.", "Korea Exchange", "KRW", "diversified shipping", "LNG is a minor segment alongside dry bulk and tankers", 0.34),
    ("ADNOCLS.AB", "ADNOC Logistics & Services plc", "Abu Dhabi Securities Exchange", "AED", "diversified shipping", "LNG/gas carriers are one fleet among ADNOC's broader integrated logistics business. Yahoo Finance doesn't carry ADX-listed quotes, so price/financials are unavailable via our free data source - kept in the list for its real published UPI weight", 1.26),
    ("EXM.BR", "Exmar NV", "Euronext Brussels", "EUR", "LNG/LPG carrier & FSRU owner", "Belgian owner of LNG/LPG carriers plus FSRU/FSU infrastructure", 0.37),
    ("NFE", "New Fortress Energy Inc.", "NASDAQ", "USD", "LNG infrastructure (integrated gas-to-power)", "Owns liquefaction, shipping and regas assets as part of an integrated LNG-to-power business, not a pure carrier owner", 0.04),
    ("SHEL", "Shell plc", "NYSE", "USD", "diversified energy major", "Oil & gas major with one of the world's largest LNG shipping/trading fleets", 2.85),
    ("BP", "BP p.l.c.", "NYSE", "USD", "diversified energy major", "Oil & gas major with LNG shipping/trading operations", 1.35),
    ("CVX", "Chevron Corporation", "NYSE", "USD", "diversified energy major", "Oil & gas major with LNG shipping/trading operations", 2.24),
    ("TEN", "Tsakos Energy Navigation Limited", "NYSE", "USD", "diversified shipping", "Primarily crude/product tankers; growing LNG newbuild orderbook. Ticker changed from TNP to TEN in July 2024", 0.38),
]

# Confirmed no longer independently listed as of 2026 - kept here as a note,
# not seeded: GasLog Ltd / GasLog Partners LP (private, BlackRock, 2021/2023),
# Hoegh LNG Holdings / Hoegh LNG Partners (private, now "Hoegh Evi", 2021-22),
# Teekay LNG Partners (private, renamed Seapeak, 2022),
# Cool Company Ltd (taken private by Eastern Pacific Shipping, Jan 2026),
# Korea Line Corporation / SM Korea Line (dropped from the UPI index basket
# at its July 2026 rebalance, per up-indices.com/weight-of-constituents/).


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import Company

    rows = [
        {
            "ticker": t,
            "name": n,
            "exchange": ex,
            "currency": cur,
            "segment": seg,
            "notes": notes,
            "upi_weight_pct": w,
        }
        for t, n, ex, cur, seg, notes, w in SEED_COMPANIES
    ]
    stmt = sqlite_insert(Company).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c != "ticker"}
    stmt = stmt.on_conflict_do_update(index_elements=["ticker"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)
