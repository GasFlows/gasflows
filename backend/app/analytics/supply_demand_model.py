"""LNG commodity supply/demand equilibrium model - separate from the freight
tightness index in freight_model.py: that one balances LNG SHIPPING supply
(fleet) against shipping demand (ton-miles); this one balances LNG MOLECULE
supply (liquefaction capacity) against import demand, i.e. the fundamentals
behind the gas price itself rather than the freight rate.

Inspired by the supply/demand equilibrium framing in FTI Consulting's
ACCC-commissioned "LNG Freight Rate Estimates" report (June 2024,
https://www.accc.gov.au/system/files/fti-consulting-lng-report-june-2024.pdf),
Section 4 ("Determination of the price equilibrium"), applied here to the
gas market rather than the shipping market, and necessarily much simpler:
FTI runs a full regional dispatch-optimisation and per-vessel merit order
with licensed ICIS/HRP data; this uses only what's free.

  supply  = cumulative operating liquefaction capacity (Mtpa), reconstructed
            from each tracked terminal's start_year - LNG terminals
            essentially never decommission, so "capacity with start_year <=
            year" is a reasonable historical reconstruction from data we
            already have (Terminal.start_year).
  demand  = global LNG imports (JODI, Mt), annualised (x12) to compare
            against Mtpa capacity.

utilization_pct = demand run-rate / supply capacity. reserve_margin_pct =
100 - utilization_pct - our equivalent of FTI's reserve-margin concept,
applied to the molecule market. "tight" / "loose" regime is relative to
this window's own median reserve margin, same convention as freight_model.

This produces a reading of CURRENT tightness, not a price forecast. For a
forward view we extend supply using the known committed project pipeline
(Project - all of which have already reached FID, see projects_seed.py) and
extend demand using a simple trailing-growth-rate extrapolation - a
directional signal only (e.g. "loosening" if the pipeline outpaces trend
demand growth), explicitly not a specific future price estimate, consistent
with how the freight tightness index is presented.
"""

from __future__ import annotations

from datetime import date
from dateutil.relativedelta import relativedelta

import pandas as pd
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import GasBenchmarkPrice, GasSupplyDemandBalance, Project, Terminal, TradeFlow

# Same rationale as freight_model's _WINDOW_MONTHS: JODI's earliest years
# have thin country coverage, so a longer-than-necessary window would mix in
# less-reliable historical demand figures.
_WINDOW_MONTHS = 36

# How many years ahead the forward projection extends.
_PROJECTION_YEARS = 5


def historical_capacity_by_year(session: Session) -> dict[int, float]:
    """Cumulative operating liquefaction capacity (Mtpa) reconstructed from
    each terminal's start_year - not a time series GIE/IGU publish directly,
    but a reasonable reconstruction since LNG terminals essentially never
    decommission (the one 'idled' status terminal in our data is excluded)."""
    terminals = session.scalars(
        select(Terminal).where(Terminal.facility_type == "liquefaction", Terminal.status == "operating")
    ).all()
    if not terminals:
        return {}
    years = range(min(t.start_year for t in terminals), date.today().year + 1)
    return {year: sum(t.capacity_mtpa for t in terminals if t.start_year <= year) for year in years}


def _demand_series_mt(session: Session) -> list[tuple[date, float]]:
    rows = session.execute(
        select(TradeFlow.period, TradeFlow.volume_mt).where(
            TradeFlow.direction == "import",
            TradeFlow.partner_country == "WORLD",
            TradeFlow.volume_mt.is_not(None),
        )
    ).all()
    by_period: dict[date, float] = {}
    for period, volume_mt in rows:
        by_period[period] = by_period.get(period, 0.0) + volume_mt
    periods = sorted(by_period)
    if not periods:
        return []
    cutoff = periods[-1] - relativedelta(months=_WINDOW_MONTHS)
    return [(p, by_period[p]) for p in periods if p >= cutoff]


def compute_historical_series(session: Session) -> list[dict]:
    demand = _demand_series_mt(session)
    if not demand:
        return []
    capacity_by_year = historical_capacity_by_year(session)
    if not capacity_by_year:
        return []

    prelim = []
    for period, demand_mt in demand:
        if demand_mt <= 0:
            continue  # most recent month(s) often incomplete - JODI countries report on a lag
        capacity = capacity_by_year.get(period.year)
        if not capacity:
            continue
        demand_annualized = demand_mt * 12
        utilization = demand_annualized / capacity * 100
        reserve_margin = 100 - utilization
        prelim.append((period, capacity, demand_annualized, utilization, reserve_margin))

    if not prelim:
        return []

    margins = sorted(p[4] for p in prelim)
    mid = len(margins) // 2
    median_margin = margins[mid] if len(margins) % 2 else (margins[mid - 1] + margins[mid]) / 2

    return [
        {
            "period": period,
            "period_type": "monthly",
            "supply_capacity_mtpa": round(capacity, 2),
            "demand_annualized_mtpa": round(demand_annualized, 2),
            "utilization_pct": round(utilization, 2),
            "reserve_margin_pct": round(reserve_margin, 2),
            "regime": "tight" if reserve_margin < median_margin else "loose",
        }
        for period, capacity, demand_annualized, utilization, reserve_margin in prelim
    ]


def project_future_supply(session: Session, years_ahead: int = _PROJECTION_YEARS) -> dict[int, float]:
    """Current operating capacity plus the known committed project pipeline
    (Project - per projects_seed.py, everything in this table has already
    reached FID, matching FTI's own "only FID'd or imminently-FID projects"
    approach to forward supply)."""
    capacity_by_year = historical_capacity_by_year(session)
    if not capacity_by_year:
        return {}
    current_year = date.today().year
    base_capacity = capacity_by_year.get(current_year, capacity_by_year[max(capacity_by_year)])

    projects = session.scalars(select(Project)).all()
    result = {}
    running = base_capacity
    for year in range(current_year + 1, current_year + years_ahead + 1):
        running += sum(p.capacity_mtpa for p in projects if p.expected_start_year == year)
        result[year] = round(running, 2)
    return result


def project_future_demand(session: Session, years_ahead: int = _PROJECTION_YEARS) -> dict[int, float]:
    """Simple trailing-growth-rate extrapolation - NOT a bottom-up regional
    demand forecast like IGU/FTI's (out of scope without licensed regional
    data). Growth rate is the CAGR between the earliest and latest full
    year of annualized demand available in our own window."""
    demand = _demand_series_mt(session)
    if len(demand) < 13:
        return {}
    by_year: dict[int, list[float]] = {}
    for period, demand_mt in demand:
        by_year.setdefault(period.year, []).append(demand_mt)
    annualized_by_year = {
        year: (sum(vals) / len(vals)) * 12 for year, vals in by_year.items() if len(vals) >= 6
    }  # require at least half a year of months to trust an annualized figure
    years = sorted(annualized_by_year)
    if len(years) < 2:
        return {}
    first_year, last_year = years[0], years[-1]
    n_years = last_year - first_year
    if n_years <= 0 or annualized_by_year[first_year] <= 0:
        return {}
    cagr = (annualized_by_year[last_year] / annualized_by_year[first_year]) ** (1 / n_years) - 1

    current_year = date.today().year
    latest_demand = annualized_by_year[last_year]
    result = {}
    running = latest_demand
    for year in range(last_year + 1, current_year + years_ahead + 1):
        running *= 1 + cagr
        result[year] = round(running, 2)
    return {y: v for y, v in result.items() if y > current_year or y == current_year}


def forward_outlook(session: Session) -> dict | None:
    supply = project_future_supply(session)
    demand = project_future_demand(session)
    years = sorted(set(supply) & set(demand))
    if not years:
        return None

    points = []
    for year in years:
        utilization = demand[year] / supply[year] * 100
        points.append(
            {
                "year": year,
                "supply_capacity_mtpa": supply[year],
                "demand_annualized_mtpa": demand[year],
                "utilization_pct": round(utilization, 2),
                "reserve_margin_pct": round(100 - utilization, 2),
            }
        )

    first_margin = points[0]["reserve_margin_pct"]
    last_margin = points[-1]["reserve_margin_pct"]
    if last_margin - first_margin > 3:
        signal = "loosening"
    elif first_margin - last_margin > 3:
        signal = "tightening"
    else:
        signal = "broadly balanced"

    return {"points": points, "signal": signal}


def compute_series(session: Session) -> list[dict]:
    historical = compute_historical_series(session)
    outlook = forward_outlook(session)
    projected = []
    if outlook:
        for p in outlook["points"]:
            projected.append(
                {
                    "period": date(p["year"], 1, 1),
                    "period_type": "projected",
                    "supply_capacity_mtpa": p["supply_capacity_mtpa"],
                    "demand_annualized_mtpa": p["demand_annualized_mtpa"],
                    "utilization_pct": p["utilization_pct"],
                    "reserve_margin_pct": p["reserve_margin_pct"],
                    "regime": "tight" if p["reserve_margin_pct"] < 0 else "loose",
                }
            )
    return historical + projected


def price_correlation(session: Session, benchmark: str) -> dict | None:
    """Real computed Pearson correlation between our reserve margin (LNG
    molecule market tightness) and an actual price benchmark, over whatever
    months both series cover - reported as a computed statistic with its
    sample size, not a fitted regression weight."""
    balance_rows = session.execute(
        select(GasSupplyDemandBalance.period, GasSupplyDemandBalance.reserve_margin_pct).where(
            GasSupplyDemandBalance.period_type == "monthly"
        )
    ).all()
    price_rows = session.execute(
        select(GasBenchmarkPrice.period, GasBenchmarkPrice.price_usd_per_mmbtu).where(
            GasBenchmarkPrice.benchmark == benchmark
        )
    ).all()
    if len(balance_rows) < 3 or len(price_rows) < 3:
        return None

    balance_df = pd.DataFrame(balance_rows, columns=["period", "reserve_margin"]).assign(
        month=lambda d: pd.to_datetime(d["period"]).dt.to_period("M")
    )
    price_df = pd.DataFrame(price_rows, columns=["period", "price"]).assign(
        month=lambda d: pd.to_datetime(d["period"]).dt.to_period("M")
    )
    merged = balance_df.groupby("month")["reserve_margin"].mean().to_frame().join(
        price_df.groupby("month")["price"].mean(), how="inner"
    )
    if len(merged) < 3:
        return None
    r = merged["reserve_margin"].corr(merged["price"])
    if pd.isna(r):
        return None
    return {"benchmark": benchmark, "r": round(float(r), 2), "n_months": len(merged)}


def upsert_series(session: Session, series: list[dict]) -> int:
    if not series:
        return 0
    stmt = sqlite_insert(GasSupplyDemandBalance).values(series)
    update_cols = {c: stmt.excluded[c] for c in series[0] if c not in ("period", "period_type")}
    stmt = stmt.on_conflict_do_update(index_elements=["period", "period_type"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(series)


def run_compute(session: Session) -> int:
    """Full replace rather than incremental upsert: unlike JODI/AIS-derived
    tables, this whole series is cheap to recompute from scratch every time,
    and a stale row (e.g. an incomplete trailing month that later gets
    filtered out, or a projected year whose pipeline data has changed)
    should disappear rather than linger."""
    series = compute_series(session)
    session.query(GasSupplyDemandBalance).delete()
    session.commit()
    return upsert_series(session, series)
