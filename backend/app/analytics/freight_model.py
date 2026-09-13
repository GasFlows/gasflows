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
   delivery years for our ~800-vessel fleet reference (LngVessel), so fleet
   supply is a real per-vessel reconstruction rather than a single reported
   aggregate: for ANY year (including 2026+), it's the count of today's
   fleet vessels not yet past RETIREMENT_AGE_YEARS old BY that year, plus
   cumulative newbuild orderbook deliveries since our fleet snapshot (see
   app/sources/orderbook_seed.py). Retirements are netted against additions
   for every year this way - an earlier version of this model added the
   orderbook's gross deliveries on top of a static end-2025 count with NO
   retirements modeled during 2026-2031, which overstated future supply
   (IGU's own report notes vessels already being scrapped after as little
   as 25 years, and our fleet reference's oldest vessel, delivered 1977,
   is already 49 years old by 2026).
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
from app.sources import orderbook_seed

# FTI Consulting, "LNG Freight Rate Estimates - Results" (ACCC, June 2024),
# paragraph 31 / footnote 8: average LNGC lifespan assumption used to model
# age-based fleet exits, revised from 37 to 35 years "upon discussions with
# market players and shipbrokers".
RETIREMENT_AGE_YEARS = 35

# LngVessel is IGU World LNG Report 2026's "Global Active LNG Fleet, end-2025"
# snapshot - real per-vessel delivery years exist only up to this year.
# Undelivered future newbuilds obviously aren't in it (no IMO yet), so years
# beyond this fall back to orderbook_seed's per-year delivery counts, added
# on top of however many of TODAY's vessels are still under
# RETIREMENT_AGE_YEARS old by that future year (see fleet_size_for_year).
_LNGVESSEL_SNAPSHOT_YEAR = 2025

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
    """Real per-vessel count: of TODAY's ~800-vessel fleet reference, how
    many are delivered by `year` and not yet past RETIREMENT_AGE_YEARS old.
    For year <= 2025 this is the whole answer (every vessel in the fleet
    reference is already delivered). For a future year, it's the surviving
    portion of today's fleet - i.e. it ages the current fleet forward and
    retires the vessels that cross RETIREMENT_AGE_YEARS along the way -
    which fleet_size_for_year then adds orderbook deliveries on top of."""
    delivery_years = session.scalars(select(LngVessel.delivery_year)).all()
    return float(sum(1 for dy in delivery_years if dy <= year and (year - dy) < RETIREMENT_AGE_YEARS))


def fleet_size_for_year(session: Session, year: int) -> float:
    if year <= _LNGVESSEL_SNAPSHOT_YEAR:
        return effective_fleet_size(session, year)
    surviving_existing_fleet = effective_fleet_size(session, year)
    orderbook_additions = sum(
        count for delivery_year, count in orderbook_seed.delivery_schedule().items()
        if _LNGVESSEL_SNAPSHOT_YEAR < delivery_year <= year
    )
    return surviving_existing_fleet + orderbook_additions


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


def _median(values: list[float]) -> float:
    v = sorted(values)
    mid = len(v) // 2
    return v[mid] if len(v) % 2 else (v[mid - 1] + v[mid]) / 2


def _index_row(period: date, demand: float, fleet: float, base_demand: float, base_fleet: float, median_margin: float | None) -> dict:
    demand_idx = 100 * demand / base_demand
    fleet_idx = 100 * fleet / base_fleet
    tightness = demand_idx / fleet_idx * 100
    # Reserve margin: how much the fleet index currently exceeds the demand
    # index, as a % of the fleet index - our equivalent of FTI's "reserve
    # margin between total supply capacity and total demand" concept,
    # expressed with our own (coarser) indices rather than a tonne-mile
    # capacity model we don't have the per-vessel data for.
    reserve_margin = (fleet_idx - demand_idx) / fleet_idx * 100
    return {
        "period": period,
        "ton_mile_demand_index": round(demand_idx, 2),
        "fleet_supply_index": round(fleet_idx, 2),
        "tightness_index": round(tightness, 2),
        "reserve_margin_pct": round(reserve_margin, 2),
        # Classified against the HISTORICAL window's own median even for
        # projected points, so "tight"/"loose" always means "tighter/looser
        # than what this dashboard has actually observed recently" rather
        # than being redefined by the speculative future points themselves.
        "regime": ("tight" if reserve_margin < median_margin else "loose") if median_margin is not None else None,
    }


def _historical_raw(session: Session) -> tuple[list[tuple[date, float, float]], list[date]]:
    """(period, demand, fleet) triples for the trailing window, plus the
    full list of periods with any export data (used to find the latest
    period with usable - i.e. non-zero, not yet fully reported - demand)."""
    all_periods = session.scalars(
        select(TradeFlow.period)
        .where(TradeFlow.direction == "export", TradeFlow.partner_country == "WORLD")
        .distinct()
        .order_by(TradeFlow.period)
    ).all()
    if not all_periods:
        return [], []

    cutoff = all_periods[-1] - relativedelta(months=_WINDOW_MONTHS)
    periods = [p for p in all_periods if p >= cutoff]

    raw = []
    for period in periods:
        demand = _ton_mile_demand_for_period(session, period)
        if demand <= 0:
            continue
        fleet = fleet_size_for_year(session, period.year)
        raw.append((period, demand, fleet))
    return raw, all_periods


def compute_series(session: Session) -> list[dict]:
    raw, _ = _historical_raw(session)
    if not raw:
        return []

    base_demand, base_fleet = raw[0][1], raw[0][2]
    rows = [_index_row(period, demand, fleet, base_demand, base_fleet, None) for period, demand, fleet in raw]

    # "Tight" = reserve margin below this window's own median - reproducible
    # from the data itself rather than an externally-fabricated threshold.
    median_margin = _median([r["reserve_margin_pct"] for r in rows])
    for r in rows:
        r["regime"] = "tight" if r["reserve_margin_pct"] < median_margin else "loose"
    return rows


# How many exporting countries' distances a project's new capacity should
# use - matches AVG_EXPORT_DISTANCE_NM's per-exporter simplification above.
_PROJECTION_YEARS = 6


def project_forward_series(session: Session) -> list[dict]:
    """Forward-looking continuation of the tightness index, built from the
    known, committed liquefaction project pipeline (Project - see
    projects_seed.py; every row has already reached FID) rather than a
    generic trend extrapolation, since here we actually know which new
    capacity is coming online, where, and when. Pairs that with
    fleet_size_for_year's already-correct forward fleet supply (orderbook
    net of age-based retirements) to test directly whether upcoming
    liquefaction supply implies more shipping demand than the orderbook
    delivers.

    This is NOT a forecast of actual freight rates or a precise vessel
    count - it inherits every simplification of the historical index (one
    representative distance per exporter, no utilization/idle-time
    modelling, no route-specific vessel productivity) and applies them to
    speculative future volumes on top, so it's for reading the DIRECTION
    and rough SCALE of the effect, not for citing a specific number of
    "vessels short"."""
    from app.models import Project

    raw, all_periods = _historical_raw(session)
    if not raw or not all_periods:
        return []

    base_demand, base_fleet = raw[0][1], raw[0][2]
    median_margin = _median([_index_row(p, d, f, base_demand, base_fleet, None)["reserve_margin_pct"] for p, d, f in raw])

    # A single latest month is noisy (JODI's most recent month(s) are often
    # incompletely reported - see the demand<=0 filter above, which already
    # drops the worst cases but doesn't fix an under-reported-not-quite-zero
    # month); average the trailing few months instead for a steadier
    # "current run rate" to project forward from. Kept as a MONTHLY figure
    # (not annualized) since base_demand above is also monthly (raw values
    # are per-period/monthly) - projected_demand must stay in the same
    # units to index correctly against it.
    latest_period = raw[-1][0]
    trailing = raw[-min(6, len(raw)):]
    latest_monthly_demand = sum(d for _, d, _ in trailing) / len(trailing)

    projects = session.scalars(select(Project)).all()
    current_year = latest_period.year

    rows = []
    cumulative_added_monthly_demand = 0.0
    for year in range(current_year + 1, current_year + 1 + _PROJECTION_YEARS):
        # capacity_mtpa is annual - divide by 12 for a monthly-equivalent
        # addition, matching latest_monthly_demand's units.
        cumulative_added_monthly_demand += sum(
            p.capacity_mtpa / 12 * jodi_bcm_per_mt() * AVG_EXPORT_DISTANCE_NM.get(p.country, _DEFAULT_DISTANCE_NM)
            for p in projects
            if p.expected_start_year == year
        )
        projected_demand = latest_monthly_demand + cumulative_added_monthly_demand
        projected_fleet = fleet_size_for_year(session, year)
        rows.append(_index_row(date(year, 1, 1), projected_demand, projected_fleet, base_demand, base_fleet, median_margin))
    return rows


def jodi_bcm_per_mt() -> float:
    """Same Mt<->bcm conversion used throughout (see app/sources/jodi.py) -
    imported as a function rather than a constant here to avoid a circular
    import (jodi.py doesn't import freight_model, but keeping the single
    source of truth in the ingest module rather than duplicating the
    literal 1.36 figure)."""
    from app.sources.jodi import BCM_PER_MT

    return BCM_PER_MT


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
