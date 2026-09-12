"""Curated upcoming liquefaction project pipeline.

Compiled from IGU's World LNG Report 2026 Edition (Appendix 2: Table of
Liquefaction Plants Sanctioned or Under Construction, end-2025). Aggregated
to project level (summed across trains); expected_start_year is the first
train's start year, capacity_mtpa is the project's full build-out.

This edition of the report doesn't carry a structured table for pre-FID
("proposed") projects, only sanctioned/under-construction ones - so
everything here has already reached FID, which also makes it the most
decision-relevant tranche for a supply-forecast (proposed/pre-FID projects
are far more speculative and change constantly).

Point-in-time snapshot - refresh manually against next year's IGU report.
"""

# (iso2, project_name, capacity_mtpa, expected_start_year, operator)
SEED_PROJECTS: list[tuple[str, str, float, int, str]] = [
    ("US", "Corpus Christi Stage 3 (remaining trains)", 7.45, 2026, "Cheniere Energy"),
    ("US", "Golden Pass LNG", 18.00, 2026, "ExxonMobil / QatarEnergy"),
    ("US", "Port Arthur LNG", 19.50, 2027, "Sempra / ConocoPhillips / KKR"),
    ("US", "CP2 LNG", 19.80, 2027, "Venture Global LNG"),
    ("US", "Rio Grande LNG", 23.61, 2028, "NextDecade / Global Infrastructure Partners / TotalEnergies"),
    ("US", "Woodside Louisiana LNG", 11.00, 2029, "Woodside / Stonepeak"),
    ("QA", "QatarGas LNG North Field East/South expansion (T8-T12)", 39.00, 2027, "QatarEnergy"),
    ("NG", "Nigeria LNG Train 7", 8.00, 2027, "NNPC / Shell / TotalEnergies / Eni"),
    ("AU", "Pluto LNG Train 2", 5.00, 2027, "Woodside / Global Infrastructure Partners"),
    ("MX", "Altamira LNG Train 2", 1.40, 2027, "New Fortress Energy"),
    ("MX", "Energia Costa Azul LNG", 3.25, 2026, "Sempra / TotalEnergies"),
    ("CG", "Congo Marine XII FLNG 2", 2.40, 2026, "Eni"),
    ("CA", "Woodfibre LNG", 2.10, 2027, "Pacific Energy Corporation / Enbridge"),
    ("CA", "Cedar FLNG", 3.30, 2029, "Haisla Nation / Pembina Pipeline Corporation"),
    ("MY", "Petronas FLNG 3 (Tiga)", 2.00, 2027, "Petronas"),
    ("ID", "Genting FLNG", 1.20, 2027, "Genting"),
    ("GA", "Gabon LNG", 0.70, 2027, "Perenco"),
    ("OM", "Marsa LNG", 1.00, 2028, "TotalEnergies / OQ"),
    ("AE", "Ruwais LNG", 9.60, 2028, "ADNOC / BP / Mitsui / Shell / TotalEnergies"),
    ("AR", "Southern Energy FLNG + Mk II", 5.95, 2028, "Pan American Energy / YPF / Pampa Energia / Harbour Energy / Golar LNG"),
    ("MZ", "Coral North FLNG", 3.60, 2029, "Eni / ADNOC / ExxonMobil"),
    ("RU", "Arctic LNG 2 (Train 1)", 6.60, 2025, "Novatek"),
]

_STATUS_OVERRIDES = {"Arctic LNG 2 (Train 1)": "construction-delayed"}


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.countries import country_name
    from app.models import Project

    rows = []
    for iso2, name, capacity_mtpa, expected_start_year, operator in SEED_PROJECTS:
        country = country_name(iso2)
        if not country:
            continue
        rows.append(
            {
                "name": name,
                "country": country,
                "capacity_mtpa": capacity_mtpa,
                "status": _STATUS_OVERRIDES.get(name, "construction"),
                "expected_start_year": expected_start_year,
                "operator": operator,
                "source": "IGU_2026",
            }
        )

    stmt = sqlite_insert(Project).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("name", "country")}
    stmt = stmt.on_conflict_do_update(index_elements=["name", "country"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)
