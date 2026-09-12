"""Fundamentals-based LNGC freight tightness index.

This is NOT a forecast of actual freight rates (e.g. Baltic Exchange BLNG
routes) - those are subscription-only and out of scope for a free-data
build. Instead it tracks the balance of two fundamentals we can actually
measure from free sources:

  ton-mile demand  = seaborne LNG export volumes (JODI) x representative
                      haul distance per exporter
  fleet supply     = the active LNGC fleet size, using IGU's reported
                      end-2025 fleet count plus its published orderbook
                      delivery schedule (curated, like terminals/projects -
                      see IGU World LNG Report 2026, section 6.1/6.3)

tightness_index = (demand / demand at baseline) / (fleet / fleet at baseline),
rebased to 100 at the earliest period with data. Above 100 = demand has
grown faster than the fleet since the baseline (tightening, rates should
be under upward pressure); below 100 = the fleet has outgrown demand
(oversupply, downward pressure) - which is exactly the situation IGU
describes for 2025 (fleet +8.4% YoY against a 2.8% drop in voyages).
"""

from __future__ import annotations

from datetime import date
from dateutil.relativedelta import relativedelta

from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import FreightIndex, TradeFlow

# Active LNGC fleet size (vessel count) by end of year. 2025 is IGU's
# reported figure (804 vessels, +8.4% YoY); 2026-2031 add IGU's published
# orderbook delivery schedule (107/96/61/25/6/6 vessels respectively) with
# no attempt to model retirements beyond what's already netted into the
# 2025 figure. Source: IGU World LNG Report 2026, section 6 (LNG Shipping).
FLEET_SIZE_BY_YEAR = {
    2024: 742,  # 804 / 1.084, back-solved from the reported 8.4% YoY growth
    2025: 804,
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


def fleet_size_for_year(year: int) -> float:
    years = sorted(FLEET_SIZE_BY_YEAR)
    if year <= years[0]:
        return FLEET_SIZE_BY_YEAR[years[0]]
    if year >= years[-1]:
        return FLEET_SIZE_BY_YEAR[years[-1]]
    return float(FLEET_SIZE_BY_YEAR[year])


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
        fleet = fleet_size_for_year(period.year)
        raw.append((period, demand, fleet))

    if not raw:
        return []

    base_demand = raw[0][1]
    base_fleet = raw[0][2]

    series = []
    for period, demand, fleet in raw:
        demand_idx = 100 * demand / base_demand
        fleet_idx = 100 * fleet / base_fleet
        tightness = demand_idx / fleet_idx * 100
        series.append(
            {
                "period": period,
                "ton_mile_demand_index": round(demand_idx, 2),
                "fleet_supply_index": round(fleet_idx, 2),
                "tightness_index": round(tightness, 2),
            }
        )
    return series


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
