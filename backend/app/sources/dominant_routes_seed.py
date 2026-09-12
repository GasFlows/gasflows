"""Curated major LNG trade lanes for the map's flow-arrow overlay.

Two routes carry a real, cited figure (IGU World LNG Report 2026's most-
frequent-voyage counts for 2025). Real-time bilateral vessel-flow volume
isn't available for free (UN Comtrade has bilateral trade *value/weight*
data but isn't yet integrated here - see the README), so the rest of this
list is a curated estimate: each exporter's known IGU-reported export
capacity combined with its publicly-known typical buyer mix, NOT a measured
flow. Every estimated row says so explicitly in its note - don't treat
these as equivalent in precision to the two IGU-cited rows.

Coordinates point at a representative liquefaction/regasification terminal
for each country (see terminals_seed.py), not a country centroid, so
arrows look right on a map.
"""

from datetime import date

# (origin_country_iso2, origin_lat, origin_lon, dest_country_iso2, dest_lat, dest_lon,
#  annual_voyages, volume_bcm_per_year, note, source)
SEED_ROUTES: list[tuple] = [
    (
        "AU", -20.71, 116.75, "JP", 35.44, 139.97,
        390, None,
        "Most common LNG voyage globally in 2025 (Australia's North West Shelf region to Japan)",
        "IGU World LNG Report 2026",
    ),
    (
        "US", 29.73, -93.87, "NL", 51.96, 4.03,
        188, None,
        "Most common LNG voyage to Europe in 2025 (US Gulf Coast to the Netherlands)",
        "IGU World LNG Report 2026",
    ),
    (
        "QA", 25.91, 51.55, "JP", 35.44, 139.97,
        None, 14.0,
        "Estimated from Qatar's ~77 Mtpa export capacity and its long-standing Japanese buyer base - not a "
        "measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "QA", 25.91, 51.55, "KR", 37.45, 126.60,
        None, 12.0,
        "Estimated from Qatar's export capacity and its long-term contracts with Korean buyers (KOGAS) - not a "
        "measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "QA", 25.91, 51.55, "IN", 21.70, 72.62,
        None, 11.0,
        "Estimated from Qatar's export capacity and its long-term contracts with Indian buyers (Petronet) - not a "
        "measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "QA", 25.91, 51.55, "CN", 22.57, 114.50,
        None, 9.0,
        "Estimated - China has become a growing destination for Qatari LNG under newer long-term contracts - not a "
        "measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "US", 29.73, -93.87, "FR", 47.31, -2.15,
        None, 10.0,
        "Estimated from US Gulf Coast export capacity and known offtake deals with European buyers (incl. "
        "TotalEnergies) - not a measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "US", 29.73, -93.87, "JP", 35.44, 139.97,
        None, 7.0,
        "Estimated - Japanese utilities/trading houses hold long-term US offtake contracts - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "US", 29.73, -93.87, "CN", 22.57, 114.50,
        None, 5.0,
        "Estimated - volatile in recent years amid US-China trade tensions - not a measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "AU", -23.85, 151.28, "CN", 22.57, 114.50,
        None, 16.0,
        "Estimated - China is Australia's largest single LNG buyer - not a measured bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "AU", -20.86, 115.40, "KR", 37.45, 126.60,
        None, 11.0,
        "Estimated from Australia's export capacity and its long-standing Korean buyer base - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "NG", 4.43, 7.17, "ES", 41.35, 2.17,
        None, 6.0,
        "Estimated - Nigeria LNG has long-standing term contracts into Spain/Southern Europe - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "DZ", 35.85, -0.32, "ES", 37.15, -6.93,
        None, 5.0,
        "Estimated - Algeria is a traditional, geographically short-haul supplier to Spain - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "TT", 10.17, -61.68, "ES", 41.35, 2.17,
        None, 3.0,
        "Estimated - Atlantic LNG (Trinidad) has traditionally supplied Spanish/European buyers - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
    (
        "RU", 71.27, 72.05, "NL", 51.96, 4.03,
        None, 4.0,
        "Estimated - Yamal LNG cargoes reaching Europe (incl. via ship-to-ship transshipment) - not a measured "
        "bilateral flow figure",
        "Estimated (GasFlows analysis)",
    ),
]


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.countries import country_name
    from app.models import DominantRoute

    rows = []
    for (
        origin_iso2, origin_lat, origin_lon, dest_iso2, dest_lat, dest_lon,
        annual_voyages, volume_bcm_per_year, note, source,
    ) in SEED_ROUTES:
        origin_country = country_name(origin_iso2)
        dest_country = country_name(dest_iso2)
        if not origin_country or not dest_country:
            continue
        rows.append(
            {
                "origin_country": origin_country,
                "origin_lat": origin_lat,
                "origin_lon": origin_lon,
                "destination_country": dest_country,
                "destination_lat": dest_lat,
                "destination_lon": dest_lon,
                "annual_voyages": annual_voyages,
                "volume_bcm_per_year": volume_bcm_per_year,
                "as_of": date(2026, 1, 1),
                "note": note,
                "source": source,
            }
        )

    stmt = sqlite_insert(DominantRoute).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("origin_country", "destination_country")}
    stmt = stmt.on_conflict_do_update(
        index_elements=["origin_country", "destination_country"], set_=update_cols
    )
    session.execute(stmt)
    session.commit()
    return len(rows)
