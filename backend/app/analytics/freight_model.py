"""Fundamentals-based LNGC freight tightness index.

This is NOT a forecast of actual freight rates (e.g. Baltic Exchange BLNG
routes) - those are subscription-only and out of scope for a free-data
build. Instead it tracks the balance of two fundamentals we can actually
measure from free sources:

  ton-mile demand  = seaborne LNG export volumes (JODI) x representative
                      haul distance per exporter
  fleet supply     = the active LNGC fleet size

tightness_index = (demand / demand at baseline) / (fleet / fleet at baseline),
rebased to 100 at the earliest period with data. Above 100 = demand has
grown faster than the fleet since the baseline (tightening, rates should
be under upward pressure); below 100 = the fleet has outgrown demand
(oversupply, downward pressure).

Methodology note (updated after reviewing FTI Consulting's ACCC-commissioned
"LNG Freight Rate Estimates" report, June 2024 - a real supply/demand
equilibrium model built for the Australian regulator, see
https://www.accc.gov.au/system/files/fti-consulting-lng-report-june-2024.pdf):

FTI's model is far more granular than this one - it runs a per-vessel merit
order (each ship's fuel/boil-off/port/carbon costs), a route-dispatch
optimisation, and explicit modelled fleet investment/exit mechanics. That's
out of scope here (no free per-vessel cost or route-distance database), but
two of their concepts were directly adoptable with data we already have:

1. **Age-based fleet exits.** FTI models vessel retirements at an assumed
   35-year average lifespan (per interviews with shipbrokers/shipbuilders,
   revised from 37 years in their prior report). We now have real per-vessel
   delivery years for our ~800-vessel fleet reference (LngVessel) - so
   instead of a single hardcoded fleet-size-by-year figure, the fleet supply
   side for any year within our fleet snapshot's coverage is computed
   directly as the count of vessels delivered by that year and not yet past
   RETIREMENT_AGE_YEARS. This is a real, if simple, per-vessel reconstruction
   rather than a single reported aggregate.
2. **Reserve margin / tight-loose regime.** FTI explicitly frames the model
   output as alternating "tight" (reserve margin below a historical
   threshold, scarcity pricing) and "loose" (reserve margin above it, price
   set by marginal cost) periods, and found shipping prices correlate with
   both the supply/demand balance AND prevailing LNG prices. We don't have
   the paired data to fit a real regression (that needs years of matched
   freight-rate and LNG-price history we don't have access to), so instead
   we (a) compute an equivalent reserve-margin/regime split from our own two
   indices, and (b) report the ACTUAL computed correlation between our
   tightness index and real LNG price benchmarks (see price_correlation) -
   a real statistic from real data, not a fabricated regression weight.
"""

from __future__ import annotations

from datetime import date
from dateutil.relativedelta import relativedelta

import pandas as pd
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import FreightIndex, GasBenchmarkPrice, LngVessel, TradeFlow

# FTI Consulting, "LNG Freight Rate Estimates - Results" (ACCC, June 2024),
# paragraph 31 / footnote 8: average LNGC lifespan assumption used to model
# age-based fleet exits, revised from 37 to 35 years "upon discussions with
# market players and shipbrokers".
RETIREMENT_AGE_YEARS = 35

# LngVessel is IGU World LNG Report 2026's "Global Active LNG Fleet, end-2025"
# snapshot - real per-vessel delivery years exist only up to this year. Later
# years fall back to FLEET_SIZE_BY_YEAR's aggregate orderbook-based additions,
# since undelivered future newbuilds obviously aren't in our per-vessel table.
_LNGVESSEL_SNAPSHOT_YEAR = 2025

# Fleet size (vessel count) for years beyond our per-vessel snapshot, from
# IGU's published orderbook delivery schedule (107/96/61/25/6/6 vessels for
# 2026-2031 respectively), added on top of the end-2025 snapshot - no
# per-vessel detail exists for these yet, so this stays a single aggregate
# figure. Source: IGU World LNG Report 2026, section 6 (LNG Shipping).
FLEET_SIZE_BY_YEAR = {
    2026: 911,
    2027: 1007,
    2028: 1068,
    2029: 1093,
    2030: 1099,
    2031: 1105,
}

# Representative one-way haul distance (nautical miles) from each exporter
# to its typical buyer mix - a deliberate simplification (no full
# origin-destination matrix), grounded in IGU's reference distances
# (e.g. US Gulf-Japan via Panama = 9,400nm; Australia-Japan is the single
# most common global voyage, short-haul). Unlisted exporters fall back to
# a rough global-average haul.
AVG_EXPORT_DISTANCE_NM: dict[str, float] = {
    "Qatar": 7500,
    "Australia": 3900,
    "United States": 7000,
    "Malaysia": 3200,
    "Nigeria": 4500,
    "Algeria": 1500,
    "Trinidad and Tobago": 2200,
    "Russia": 3800,
    "Oman": 5000,
    "Egypt": 1800,
    "Norway": 1200,
    "Brunei Darussalam": 3000,
    "Indonesia": 3200,
    "Canada": 5500,
    "Papua New Guinea": 3500,
    "Angola": 6000,
    "Peru": 4800,
    "Equatorial Guinea": 6200,
    "Mozambique": 6800,
    "United Arab Emirates": 5200,
}
_DEFAULT_DISTANCE_NM = 5000


def effective_fleet_size(session: Session, year: int) -> float:
    """Real per-vessel count: vessels delivered by `year` and not yet past
    RETIREMENT_AGE_YEARS old, from our own ~800-vessel fleet reference."""
    delivery_years = session.scalars(select(LngVessel.delivery_year)).all()
    return float(sum(1 for dy in delivery_years if dy <= year and (year - dy) < RETIREMENT_AGE_YEARS))


def fleet_size_for_year(session: Session, year: int) -> float:
    if year <= _LNGVESSEL_SNAPSHOT_YEAR:
        return effective_fleet_size(session, year)
    years = sorted(FLEET_SIZE_BY_YEAR)
    if year >= years[-1]:
        return float(FLEET_SIZE_BY_YEAR[years[-1]])
    return float(FLEET_SIZE_BY_YEAR.get(year, FLEET_SIZE_BY_YEAR[years[0]]))


def _ton_mile_demand_for_period(session: Session, period: date) -> float:
    rows = session.execute(
        select(TradeFlow.country, TradeFlow.volume_bcm).where(
            TradeFlow.direction == "export",
            TradeFlow.partner_country == "WORLD",
            TradeFlow.period == period,
        )
    ).all()
    return sum((volume_bcm or 0) * AVG_EXPORT_DISTANCE_NM.get(country, _DEFAULT_DISTANCE_NM) for country, volume_bcm in rows)


# How far back to compute the index. JODI's earliest years have thin country
# coverage (few reporters), which would make an all-time baseline wildly
# distort the ratio for a country-set that later grows to include the major
# exporters - restricting to a recent, more consistently-reported window
# keeps the index meaningful for "where do fundamentals stand now".
_WINDOW_MONTHS = 24


def compute_series(session: Session) -> list[dict]:
    all_periods = session.scalars(
        select(TradeFlow.period)
        .where(TradeFlow.direction == "export", TradeFlow.partner_country == "WORLD")
        .distinct()
        .order_by(TradeFlow.period)
    ).all()
    if not all_periods:
        return []

    cutoff = all_periods[-1] - relativedelta(months=_WINDOW_MONTHS)
    periods = [p for p in all_periods if p >= cutoff]

    raw = []
    for period in periods:
        demand = _ton_mile_demand_for_period(session, period)
        if demand <= 0:
            continue
        fleet = fleet_size_for_year(session, period.year)
        raw.append((period, demand, fleet))

    if not raw:
        return []

    base_demand = raw[0][1]
    base_fleet = raw[0][2]

    prelim = []
    for period, demand, fleet in raw:
        demand_idx = 100 * demand / base_demand
        fleet_idx = 100 * fleet / base_fleet
        tightness = demand_idx / fleet_idx * 100
        # Reserve margin: how much the fleet index currently exceeds the
        # demand index, as a % of the fleet index - our equivalent of FTI's
        # "reserve margin between total supply capacity and total demand"
        # concept, expressed with our own (coarser) indices rather than a
        # tonne-mile capacity model we don't have the per-vessel data for.
        reserve_margin = (fleet_idx - demand_idx) / fleet_idx * 100
        prelim.append((period, demand_idx, fleet_idx, tightness, reserve_margin))

    # "Tight" = reserve margin below this window's own median - reproducible
    # from the data itself rather than an externally-fabricated threshold.
    margins = sorted(p[4] for p in prelim)
    median_margin = margins[len(margins) // 2] if len(margins) % 2 else (margins[len(margins) // 2 - 1] + margins[len(margins) // 2]) / 2

    series = []
    for period, demand_idx, fleet_idx, tightness, reserve_margin in prelim:
        series.append(
            {
                "period": period,
                "ton_mile_demand_index": round(demand_idx, 2),
                "fleet_supply_index": round(fleet_idx, 2),
                "tightness_index": round(tightness, 2),
                "reserve_margin_pct": round(reserve_margin, 2),
                "regime": "tight" if reserve_margin < median_margin else "loose",
            }
        )
    return series


def price_correlation(session: Session, benchmark: str = "japan_lng") -> dict | None:
    """Real computed Pearson correlation between our tightness index and an
    actual LNG price benchmark, over whatever months both series cover -
    directly inspired by FTI's finding that shipping prices track prevailing
    LNG prices during tight periods, but reported here as an honest computed
    statistic (with its sample size) rather than a fitted regression weight,
    since we don't have enough paired history to fit one responsibly."""
    freight_rows = session.execute(select(FreightIndex.period, FreightIndex.tightness_index)).all()
    price_rows = session.execute(
        select(GasBenchmarkPrice.period, GasBenchmarkPrice.price_usd_per_mmbtu).where(
            GasBenchmarkPrice.benchmark == benchmark
        )
    ).all()
    if len(freight_rows) < 3 or len(price_rows) < 3:
        return None

    freight_df = pd.DataFrame(freight_rows, columns=["period", "tightness"]).assign(
        month=lambda d: pd.to_datetime(d["period"]).dt.to_period("M")
    )
    price_df = pd.DataFrame(price_rows, columns=["period", "price"]).assign(
        month=lambda d: pd.to_datetime(d["period"]).dt.to_period("M")
    )
    # Multiple daily/monthly rows can share a month (e.g. Henry Hub is daily) - average within month first.
    merged = freight_df.groupby("month")["tightness"].mean().to_frame().join(
        price_df.groupby("month")["price"].mean(), how="inner"
    )
    if len(merged) < 3:
        return None
    r = merged["tightness"].corr(merged["price"])
    if pd.isna(r):
        return None
    return {"benchmark": benchmark, "r": round(float(r), 2), "n_months": len(merged)}


def upsert_series(session: Session, series: list[dict]) -> int:
    if not series:
        return 0
    stmt = sqlite_insert(FreightIndex).values(series)
    update_cols = {c: stmt.excluded[c] for c in series[0] if c != "period"}
    stmt = stmt.on_conflict_do_update(index_elements=["period"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(series)


def run_compute(session: Session) -> int:
    series = compute_series(session)
    return upsert_series(session, series)
