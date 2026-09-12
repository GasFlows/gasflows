"""Curated liquefaction and (a smaller set of major) regasification terminal
reference data.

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

Coordinates are approximate (plant/complex-level, not berth-precise) -
good enough for a world-map marker or route-arrow endpoint, not for
navigation. The regasification list below is NOT comprehensive (there are
~170 import terminals globally) - it's just enough major importing markets
to give the trade-flow map a destination endpoint for the biggest routes.
"""

# (iso2, plant_name, capacity_mtpa, start_year, operator, lat, lon)
SEED_TERMINALS: list[tuple[str, str, float, int, str, float, float]] = [
    ("BN", "Brunei LNG", 7.20, 1972, "Brunei LNG (Shell / Brunei Government / Mitsubishi Corp)", 4.85, 114.95),
    ("AE", "Adgas LNG (Das Island)", 5.30, 1977, "ADNOC LNG", 25.15, 52.87),
    ("DZ", "Arzew GL1Z", 7.90, 1978, "Sonatrach", 35.85, -0.32),
    ("DZ", "Arzew GL2Z", 8.40, 1981, "Sonatrach", 35.85, -0.32),
    ("DZ", "Skikda GL1K", 4.50, 2013, "Sonatrach", 36.88, 6.90),
    ("DZ", "Arzew GL3Z (Gassi Touil)", 4.70, 2014, "Sonatrach", 35.85, -0.32),
    ("MY", "MLNG (Satu / Dua / Tiga / T9)", 29.30, 1982, "Petronas", 3.17, 113.04),
    ("MY", "Petronas FLNG 1 (Satu)", 1.20, 2017, "Petronas", 4.50, 113.50),
    ("MY", "Petronas FLNG 2 (Rotan)", 1.50, 2021, "Petronas", 5.90, 115.30),
    ("ID", "Bontang LNG", 16.95, 1983, "Pertamina", 0.13, 117.48),
    ("ID", "Tangguh LNG", 11.40, 2009, "BP", -2.32, 133.20),
    ("ID", "Donggi-Senoro LNG", 2.00, 2015, "Mitsubishi Corp / Pertamina", -1.28, 122.19),
    ("AU", "North West Shelf LNG", 14.20, 1989, "Woodside", -20.71, 116.75),
    ("AU", "Darwin LNG", 3.70, 2006, "Santos", -12.42, 130.83),
    ("AU", "Pluto LNG", 4.90, 2012, "Woodside", -20.66, 116.79),
    ("AU", "GLNG", 7.80, 2015, "Santos", -23.85, 151.28),
    ("AU", "Queensland Curtis LNG", 8.50, 2015, "Shell", -23.85, 151.28),
    ("AU", "Gorgon LNG", 15.60, 2016, "Chevron", -20.86, 115.40),
    ("AU", "Australia Pacific LNG", 9.00, 2016, "ConocoPhillips / Origin Energy", -23.85, 151.28),
    ("AU", "Wheatstone LNG", 8.90, 2017, "Chevron", -21.65, 115.13),
    ("AU", "Ichthys LNG", 8.90, 2018, "Inpex", -12.42, 130.85),
    ("AU", "Prelude FLNG", 3.60, 2019, "Shell", -13.80, 123.50),
    ("QA", "Ras Laffan (QatarGas / RasGas complex)", 77.10, 1996, "QatarEnergy LNG", 25.91, 51.55),
    ("TT", "Atlantic LNG", 11.80, 2002, "Atlantic LNG (Shell / BP / NGC)", 10.17, -61.68),
    ("NG", "Nigeria LNG (Bonny Island)", 22.20, 1999, "Nigeria LNG Ltd", 4.43, 7.17),
    ("OM", "Oman LNG", 10.40, 2000, "Oman LNG", 22.60, 59.53),
    ("EG", "Damietta LNG", 5.00, 2005, "SEGAS (Eni)", 31.52, 31.82),
    ("EG", "Egyptian LNG (Idku)", 7.20, 2005, "Shell / Petronas", 31.32, 30.30),
    ("GQ", "EG LNG", 3.70, 2007, "ConocoPhillips", 3.75, 8.78),
    ("NO", "Snohvit + Nordic LNG", 4.60, 2007, "Equinor", 70.68, 23.60),
    ("YE", "Yemen LNG", 6.70, 2009, "TotalEnergies", 13.97, 48.18),
    ("RU", "Sakhalin 2 LNG", 9.60, 2009, "Sakhalin Energy (Gazprom)", 46.60, 142.75),
    ("RU", "Yamal LNG", 17.40, 2017, "Novatek", 71.27, 72.05),
    ("RU", "Vysotsk LNG", 0.66, 2019, "Novatek", 60.62, 28.62),
    ("RU", "Portovaya LNG", 1.50, 2022, "Gazprom", 60.36, 28.68),
    ("PE", "Peru LNG", 4.45, 2010, "Hunt Oil / Shell", -13.75, -76.30),
    ("AO", "Angola LNG", 5.20, 2013, "Chevron", -6.14, 12.37),
    ("PG", "PNG LNG", 6.90, 2014, "ExxonMobil", -9.32, 146.96),
    ("US", "Sabine Pass LNG", 30.00, 2016, "Cheniere Energy", 29.73, -93.87),
    ("US", "Cove Point LNG", 5.25, 2018, "Berkshire Hathaway Energy", 38.39, -76.38),
    ("CM", "Cameroon FLNG", 2.40, 2018, "Perenco", 3.75, 9.70),
    ("US", "Cameron LNG", 13.50, 2019, "Sempra / Mitsui / TotalEnergies", 29.79, -93.33),
    ("US", "Elba Island LNG", 2.50, 2019, "Kinder Morgan", 32.02, -81.00),
    ("US", "Corpus Christi LNG", 20.96, 2019, "Cheniere Energy", 27.87, -97.30),
    ("US", "Freeport LNG", 15.30, 2019, "Freeport LNG", 28.94, -95.31),
    ("US", "Calcasieu Pass LNG", 9.97, 2022, "Venture Global LNG", 29.77, -93.34),
    ("MX", "Altamira LNG (Train 1)", 1.40, 2024, "New Fortress Energy", 22.40, -97.87),
    ("CG", "Congo Marine XII FLNG", 0.60, 2024, "Eni", -4.80, 11.20),
    ("MR", "Tortue/Ahmeyim FLNG", 2.50, 2025, "BP / Kosmos Energy", 16.55, -16.60),
    ("MZ", "Coral South FLNG", 3.40, 2022, "Eni", -11.00, 40.70),
    ("US", "Plaquemines LNG", 19.44, 2024, "Venture Global LNG", 29.35, -89.60),
    ("CA", "LNG Canada", 14.00, 2025, "Shell / Petronas / PetroChina / Mitsubishi Corp / Korea Gas", 54.02, -128.68),
]

# A non-comprehensive set of major regasification (import) terminals, for
# the destination end of trade-flow map arrows. (iso2, plant_name,
# capacity_mtpa, start_year, operator, lat, lon) - capacity/start_year are
# approximate/representative where the terminal is a multi-berth complex.
SEED_REGAS_TERMINALS: list[tuple[str, str, float, int, str, float, float]] = [
    ("JP", "Sodegaura LNG Terminal", 24.0, 1973, "Tokyo Gas", 35.44, 139.97),
    ("JP", "Negishi LNG Terminal", 12.0, 1969, "Tokyo Gas / JERA", 35.42, 139.65),
    ("KR", "Incheon LNG Terminal", 25.0, 1996, "KOGAS", 37.45, 126.60),
    ("KR", "Pyeongtaek LNG Terminal", 34.0, 1986, "KOGAS", 36.97, 126.82),
    ("CN", "Yangshan LNG Terminal", 6.0, 2009, "CNOOC / Shenergy", 30.62, 122.07),
    ("CN", "Dapeng LNG Terminal", 6.8, 2006, "CNOOC / BP", 22.57, 114.50),
    ("IN", "Dahej LNG Terminal", 17.5, 2004, "Petronet LNG", 21.70, 72.62),
    ("IN", "Hazira LNG Terminal", 5.0, 2005, "Shell", 21.12, 72.62),
    ("GB", "Isle of Grain LNG Terminal", 19.2, 2005, "National Grid", 51.45, 0.72),
    ("FR", "Montoir-de-Bretagne LNG Terminal", 10.0, 1980, "Elengy", 47.31, -2.15),
    ("FR", "Dunkerque LNG Terminal", 13.0, 2016, "Fluxys", 51.03, 2.20),
    ("NL", "Gate Terminal (Rotterdam)", 12.0, 2011, "Gasunie / Vopak", 51.96, 4.03),
    ("ES", "Barcelona LNG Terminal", 17.1, 1969, "Enagas", 41.35, 2.17),
    ("ES", "Huelva LNG Terminal", 11.9, 1988, "Enagas", 37.15, -6.93),
    ("IT", "Panigaglia LNG Terminal", 3.5, 1971, "Snam", 44.08, 9.85),
    ("TR", "Marmara Ereglisi LNG Terminal", 8.4, 1994, "BOTAS", 40.97, 27.95),
    ("BE", "Zeebrugge LNG Terminal", 9.0, 1987, "Fluxys", 51.35, 3.20),
    ("PL", "Swinoujscie LNG Terminal", 8.3, 2016, "Polskie LNG", 53.95, 14.27),
    ("US", "Everett LNG Terminal", 4.0, 1971, "Excelerate Energy", 42.40, -71.05),
    # Added after observing several real AIS-tracked vessels sitting near
    # LNG infrastructure this list didn't yet cover (e.g. a vessel ~70km
    # from the nearest tracked terminal, almost certainly near a real
    # facility such as the Netherlands' Eemshaven FSRU below).
    ("NL", "EemsEnergyTerminal (Eemshaven FSRU)", 8.0, 2022, "Gasunie", 53.45, 6.83),
    ("DE", "Wilhelmshaven FSRU", 7.5, 2022, "Uniper / Tree Energy Solutions", 53.53, 8.13),
    ("DE", "Brunsbuttel FSRU", 5.3, 2023, "Gasunie / RWE", 53.90, 9.13),
    ("LT", "Klaipeda FSRU (Independence)", 4.0, 2014, "Klaipedos Nafta", 55.71, 21.10),
    ("HR", "Krk Island LNG Terminal", 2.9, 2021, "LNG Hrvatska", 45.08, 14.58),
    ("FI", "Inkoo FSRU", 4.5, 2023, "Gasgrid Finland", 60.04, 24.02),
    ("GR", "Revithoussa LNG Terminal", 6.4, 2000, "DESFA", 38.03, 23.56),
    ("BR", "Baia de Guanabara LNG Terminal", 4.5, 2009, "Golar / Petrobras", -22.80, -43.08),
    ("BR", "Pecem LNG Terminal", 5.5, 2008, "Golar / Petrobras", -3.54, -38.82),
    ("CL", "Quintero LNG Terminal", 4.5, 2009, "GNL Quintero", -32.77, -71.53),
    ("AR", "Escobar GasPort", 4.9, 2011, "Excelerate Energy", -34.35, -58.80),
    ("KW", "Mina Al-Ahmadi LNG Terminal", 5.8, 2009, "KNPC", 29.07, 48.14),
    ("AE", "Fujairah LNG Terminal", 3.0, 2023, "ADNOC / Excelerate", 25.11, 56.34),
    ("PK", "Port Qasim LNG Terminal", 6.0, 2015, "Engro Elengy", 24.75, 67.35),
    ("BD", "Moheshkhali FSRU Terminal", 5.0, 2018, "Petrobangla / Excelerate / Summit", 21.65, 91.90),
    ("TH", "Map Ta Phut LNG Terminal", 11.5, 2011, "PTT LNG", 12.68, 101.15),
    ("SG", "Jurong Island LNG Terminal", 11.0, 2013, "Singapore LNG Corp", 1.29, 103.69),
    ("VN", "Thi Vai LNG Terminal", 3.6, 2023, "PV GAS", 10.57, 107.03),
    ("PH", "Batangas Bay LNG Terminal", 3.0, 2023, "Excelerate / San Miguel / AG&P", 13.75, 121.05),
    ("PR", "San Juan LNG Terminal", 0.8, 2020, "New Fortress Energy", 18.43, -66.08),
    ("JM", "Old Harbour Bay LNG Terminal", 0.7, 2019, "New Fortress Energy", 17.94, -77.10),
    ("DO", "AES Andres LNG Terminal", 1.4, 2003, "AES", 18.42, -69.62),
    ("CO", "Cartagena SPEC LNG Terminal", 1.5, 2016, "SPEC / Promigas", 10.40, -75.55),
    ("PA", "Costa Norte LNG Terminal", 1.5, 2019, "AES Panama", 9.36, -79.85),
    ("CA", "Canaport LNG Terminal (Saint John)", 7.8, 2009, "Repsol / Irving Oil", 45.24, -66.02),
    ("EG", "Ain Sokhna FSRU Terminal", 3.5, 2015, "EGAS", 29.60, 32.31),
]

_STATUS_OVERRIDES = {"Yemen LNG": "idled"}


def run_seed(session) -> int:
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    from app.countries import country_name
    from app.models import Terminal

    rows = []
    for iso2, name, capacity_mtpa, start_year, operator, lat, lon in SEED_TERMINALS:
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
                "latitude": lat,
                "longitude": lon,
                "source": "IGU_2026",
            }
        )
    for iso2, name, capacity_mtpa, start_year, operator, lat, lon in SEED_REGAS_TERMINALS:
        country = country_name(iso2)
        if not country:
            continue
        rows.append(
            {
                "name": name,
                "country": country,
                "facility_type": "regasification",
                "capacity_mtpa": capacity_mtpa,
                "status": "operating",
                "start_year": start_year,
                "operator": operator,
                "latitude": lat,
                "longitude": lon,
                "source": "IGU_2026 (curated subset)",
            }
        )

    stmt = sqlite_insert(Terminal).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in ("name", "country")}
    stmt = stmt.on_conflict_do_update(index_elements=["name", "country"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)
