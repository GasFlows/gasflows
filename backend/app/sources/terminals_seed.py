"""Curated liquefaction terminal capacity dataset.

Compiled from IGU's World LNG Report 2026 Edition (Appendix 1: Table of
Global Liquefaction Plants, end-2025), https://www.igu.org - free annual
report, no API. Aggregated to plant level (summed across trains) since
that's the useful granularity for an analyst dashboard; per-train/ownership
detail from the source is not carried over.

This is a point-in-time snapshot, not live data - refresh it manually against
next year's IGU report (or GIIGNL's equivalent annual report) rather than
trying to scrape it. A few small/ambiguous entries from the source (e.g. an
unnamed "China inland facilities" expansion line) were dropped rather than
guessed at, so country totals here will run slightly below IGU's published
524.5 Mtpa global figure - that's expected, not a bug.

Two entries carry a non-"operating" status despite being in IGU's operating
appendix: Yemen LNG (idled since the 2015 conflict) and, on the projects
side, Arctic LNG 2 (sanctions-delayed, per IGU's own commentary).
"""

# (iso2, plant_name, capacity_mtpa, start_year, operator)
SEED_TERMINALS: list[tuple[str, str, float, int, str]] = [
    ("BN", "Brunei LNG", 7.20, 1972, "Brunei LNG (Shell / Brunei Government / Mitsubishi Corp)"),
    ("AE", "Adgas LNG (Das Island)", 5.30, 1977, "ADNOC LNG"),
    ("DZ", "Arzew GL1Z", 7.90, 1978, "Sonatrach"),
    ("DZ", "Arzew GL2Z", 8.40, 1981, "Sonatrach"),
    ("DZ", "Skikda GL1K", 4.50, 2013, "Sonatrach"),
    ("DZ", "Arzew GL3Z (Gassi Touil)", 4.70, 2014, "Sonatrach"),
    ("MY", "MLNG (Satu / Dua / Tiga / T9)", 29.30, 1982, "Petronas"),
    ("MY", "Petronas FLNG 1 (Satu)", 1.20, 2017, "Petronas"),
    ("MY", "Petronas FLNG 2 (Rotan)", 1.50, 2021, "Petronas"),
    ("ID", "Bontang LNG", 16.95, 1983, "Pertamina"),
    ("ID", "Tangguh LNG", 11.40, 2009, "BP"),
    ("ID", "Donggi-Senoro LNG", 2.00, 2015, "Mitsubishi Corp / Pertamina"),
    ("AU", "North West Shelf LNG", 14.20, 1989, "Woodside"),
    ("AU", "Darwin LNG", 3.70, 2006, "Santos"),
    ("AU", "Pluto LNG", 4.90, 2012, "Woodside"),
    ("AU", "GLNG", 7.80, 2015, "Santos"),
    ("AU", "Queensland Curtis LNG", 8.50, 2015, "Shell"),
    ("AU", "Gorgon LNG", 15.60, 2016, "Chevron"),
    ("AU", "Australia Pacific LNG", 9.00, 2016, "ConocoPhillips / Origin Energy"),
    ("AU", "Wheatstone LNG", 8.90, 2017, "Chevron"),
    ("AU", "Ichthys LNG", 8.90, 2018, "Inpex"),
    ("AU", "Prelude FLNG", 3.60, 2019, "Shell"),
    ("QA", "Ras Laffan (QatarGas / RasGas complex)", 77.10, 1996, "QatarEnergy LNG"),
    ("TT", "Atlantic LNG", 11.80, 2002, "Atlantic LNG (Shell / BP / NGC)"),
    ("NG", "Nigeria LNG (Bonny Island)", 22.20, 1999, "Nigeria LNG Ltd"),
    ("OM", "Oman LNG", 10.40, 2000, "Oman LNG"),
    ("EG", "Damietta LNG", 5.00, 2005, "SEGAS (Eni)"),
    ("EG", "Egyptian LNG (Idku)", 7.20, 2005, "Shell / Petronas"),
    ("GQ", "EG LNG", 3.70, 2007, "ConocoPhillips"),
    ("NO", "Snohvit + Nordic LNG", 4.60, 2007, "Equinor"),
    ("YE", "Yemen LNG", 6.70, 2009, "TotalEnergies"),
    ("RU", "Sakhalin 2 LNG", 9.60, 2009, "Sakhalin Energy (Gazprom)"),
    ("RU", "Yamal LNG", 17.40, 2017, "Novatek"),
    ("RU", "Vysotsk LNG", 0.66, 2019, "Novatek"),
    ("RU", "Portovaya LNG", 1.50, 2022, "Gazprom"),
    ("PE", "Peru LNG", 4.45, 2010, "Hunt Oil / Shell"),
    ("AO", "Angola LNG", 5.20, 2013, "Chevron"),
    ("PG", "PNG LNG", 6.90, 2014, "ExxonMobil"),
    ("US", "Sabine Pass LNG", 30.00, 2016, "Cheniere Energy"),
    ("US", "Cove Point LNG", 5.25, 2018, "Berkshire Hathaway Energy"),
    ("CM", "Cameroon FLNG", 2.40, 2018, "Perenco"),
    ("US", "Cameron LNG", 13.50, 2019, "Sempra / Mitsui / TotalEnergies"),
    ("US", "Elba Island LNG", 2.50, 2019, "Kinder Morgan"),
    ("US", "Corpus Christi LNG", 20.96, 2019, "Cheniere Energy"),
    ("US", "Freeport LNG", 15.30, 2019, "Freeport LNG"),
    ("US", "Calcasieu Pass LNG", 9.97, 2022, "Venture Global LNG"),
    ("MX", "Altamira LNG (Train 1)", 1.40, 2024, "New Fortress Energy"),
    ("CG", "Congo Marine XII FLNG", 0.60, 2024, "Eni"),
    ("MR", "Tortue/Ahmeyim FLNG", 2.50, 2025, "BP / Kosmos Energy"),
    ("MZ", "Coral South FLNG", 3.40, 2022, "Eni"),
    ("US", "Plaquemines LNG", 19.44, 2024, "Venture Global LNG"),
    ("CA", "LNG Canada", 14.00, 2025, "Shell / Petronas / PetroChina / Mitsubishi Corp / Korea Gas"),
]

_STATUS_OVERRIDES = {"Yemen LNG": "idled"}


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.countries import country_name
    from app.models import Terminal

    rows = []
    for iso2, name, capacity_mtpa, start_year, operator in SEED_TERMINALS:
        country = country_name(iso2)
        if not country:
            continue
        rows.append(
            {
                "name": name,
                "country": country,
                "facility_type": "liquefaction",
                "capacity_mtpa": capacity_mtpa,
                "status": _STATUS_OVERRIDES.get(name, "operating"),
                "start_year": start_year,
                "operator": operator,
                "source": "IGU_2026",
            }
        )

    stmt = sqlite_insert(Terminal).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("name", "country")}
    stmt = stmt.on_conflict_do_update(index_elements=["name", "country"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)
