"""Curated reference list of publicly listed LNG shipping companies.

Compiled September 2026. This space consolidates often - several well-known
names (GasLog, Hoegh LNG, Teekay LNG) were taken private between 2021-2022,
and Cool Company was taken private by Eastern Pacific Shipping as recently
as January 2026 - so this list needs periodic manual review, not just a
refresh of live data against a fixed ticker set.

Tickers are in Yahoo Finance format (used by app/sources/stocks.py).
"""

# (ticker, name, exchange, currency, segment, notes)
SEED_COMPANIES: list[tuple[str, str, str, str, str, str | None]] = [
    ("GLNG", "Golar LNG Limited", "NASDAQ", "USD", "pure-play LNG (FLNG-focused)", None),
    ("FLNG", "Flex LNG Ltd", "NYSE", "USD", "pure-play LNG carrier", "Delisted from Oslo Bors Sept 2025; NYSE is now the sole listing"),
    ("DLNG", "Dynagas LNG Partners LP", "NYSE", "USD", "pure-play LNG carrier", "Older, mostly steam-turbine fleet"),
    ("ALNG.OL", "ALNG ASA (formerly Awilco LNG)", "Euronext Oslo", "NOK", "pure-play LNG carrier", "Renamed from Awilco LNG in June 2026"),
    ("EE", "Excelerate Energy, Inc.", "NYSE", "USD", "LNG infrastructure / FSRU", "FSRU and regasification focused, not a traditional carrier owner"),
    ("CCEC", "Capital Clean Energy Carriers Corp", "NASDAQ", "USD", "diversified shipping", "LNG carriers (Capital Gas) plus containerships and tankers"),
    ("QGTS.QA", "Qatar Gas Transport Company (Nakilat)", "Qatar Exchange", "QAR", "pure-play LNG carrier", "Operates/part-owns much of Qatar's Q-Flex/Q-Max fleet"),
    ("3816.KL", "MISC Berhad", "Bursa Malaysia", "MYR", "diversified shipping (large LNG fleet)", "Majority-owned by Petronas; one of the world's largest LNG fleets"),
    ("9104.T", "Mitsui O.S.K. Lines", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among bulk, container, tanker, car carrier"),
    ("9101.T", "Nippon Yusen Kabushiki Kaisha (NYK Line)", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among many"),
    ("9107.T", "Kawasaki Kisen Kaisha (K Line)", "Tokyo Stock Exchange", "JPY", "diversified shipping", "LNG is one segment among many"),
    ("1138.HK", "China COSCO Shipping Energy Transportation", "Hong Kong Exchange", "HKD", "diversified shipping", "Mostly oil tankers; LNG carriers held via joint ventures"),
    ("028670.KS", "Pan Ocean Co., Ltd.", "Korea Exchange", "KRW", "diversified shipping", "LNG is a minor segment alongside dry bulk and tankers"),
]

# Confirmed no longer independently listed as of 2026 - kept here as a note,
# not seeded: GasLog Ltd / GasLog Partners LP (private, BlackRock, 2021/2023),
# Hoegh LNG Holdings / Hoegh LNG Partners (private, now "Hoegh Evi", 2021-22),
# Teekay LNG Partners (private, renamed Seapeak, 2022),
# Cool Company Ltd (taken private by Eastern Pacific Shipping, Jan 2026).


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.models import Company

    rows = [
        {"ticker": t, "name": n, "exchange": ex, "currency": cur, "segment": seg, "notes": notes}
        for t, n, ex, cur, seg, notes in SEED_COMPANIES
    ]
    stmt = sqlite_insert(Company).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c != "ticker"}
    stmt = stmt.on_conflict_do_update(index_elements=["ticker"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)
