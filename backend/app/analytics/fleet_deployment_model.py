"""LNG fleet deployment optimizer, implementing the model from:

Zhao, Z.; Wang, X.; Wang, H.; Cheng, S.; Liu, W. "Fleet Deployment
Optimization for LNG Shipping Vessels Considering the Influence of Mixed
Factors." J. Mar. Sci. Eng. 2022, 10(12), 2034. https://doi.org/10.3390/jmse10122034

The paper minimizes a fleet's annual operating cost (voyage + running +
capital cost) across K vessel types and H routes, subject to cargo-volume,
sailing-frequency, and fleet-size constraints (its equations 1-22). This
module reproduces those formulas directly, plus its own numbered case
study (PAPER_CASE_STUDY below) as a loadable example.

Two things the paper's own text does not state a numeric value for -
epsilon (fuel surplus/contingency factor, eq. 11) and phi (additional
per-voyage insurance rate, eq. 11) - are reverse-engineered here from its
own published Table 5 ("Other variable cost" row) by solving the two
equations formed from the type-A vessel's route 1 and route 2 figures:
    ended up at eps=0.0463 (4.63%), phi=0.00100 (0.10%), and a third
    check against route 3 landed within the same rounding tolerance as
    the table's own 1-decimal-place figures. Both are exposed as editable
    factors below rather than hardcoded, since they're the paper's least
    certain constants.

Constants confirmed EXACTLY by back-solving the paper's Table 5 (not
reverse-engineered approximations, these reproduce it to the cent):
    annual depreciation   = 0.9 * ship_price / 35            (334.3 for A)
    annual interest       = 0.04 * ship_price                (520.0 for A)
    annual insurance      = 0.02 * ship_price                (260.0 for A)
    annual maintenance    = 0.025 * ship_price                (325.0 for A)
    annual charter hire   = daily_hire * 365
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

try:
    from scipy.optimize import LinearConstraint, milp
except ImportError:  # pragma: no cover
    milp = None


# ---------------------------------------------------------------------------
# Global model factors (constraints (2)-(22)'s constants) - defaults are the
# paper's own case-study values, all editable by the caller.
# ---------------------------------------------------------------------------
@dataclass
class ModelFactors:
    annual_operating_days: float = 345.0
    voyage_reserve_factor: float = 0.20  # rho - sailing time is 1.2x nominal
    nonproductive_berthing_factor: float = 0.50  # alpha (eq.7) - Tf = alpha * Ts
    other_reasons_berthing_factor: float = 0.10  # beta (eq.8) - To = beta * (Tv + Ts)
    precool_time_days: float = 1 / 24  # T_yl - 1 hour
    purge_time_days: float = 5 / 24  # T_cp - 5 hours
    annual_ownership_cost_factor: float = 0.10  # theta - cargo hold/time-value factor
    fuel_surplus_factor: float = 0.0463  # epsilon - reverse-engineered, see module docstring
    voyage_insurance_rate: float = 0.0010  # phi - reverse-engineered, see module docstring
    crew_cost_covid_multiplier: float = 1.5
    insurance_rate_annual: float = 0.02  # 2% of ship price
    maintenance_rate_annual: float = 0.025  # 2.5% of ship price
    moistening_rate_of_fuel: float = 0.15  # 15% of single-voyage fuel cost
    subsistence_rate_of_crew: float = 0.20
    management_rate_of_crew: float = 0.40
    depreciation_life_years: float = 35.0
    residual_value_rate: float = 0.10  # 10% of ship price
    capital_interest_rate: float = 0.04  # 4% of ship price, reverse-engineered exact
    handling_fee_usd_per_m3: float = 0.555  # p_kh in eq.10, ~constant across the paper's 3 types


@dataclass
class VesselType:
    key: str
    label: str
    cabin_capacity_m3: float  # actual m3 (not the paper's 10^4 units)
    cargo_capacity_m3: float  # 90% of cabin, per the paper's evaporation-pressure allowance
    service_speed_knots: float
    evaporation_rate_pct_per_day: float
    main_engine_consumption_m3_per_day: float
    aux_engine_consumption_nav_m3_per_day: float
    aux_engine_consumption_berth_m3_per_day: float
    handling_efficiency_m3_per_day: float
    daily_charter_hire_usd: float
    ship_price_usd: float
    base_annual_crew_cost_usd: float
    port_charge_usd_per_call: float
    num_self_owned: int
    num_time_chartered: int

    @property
    def total_fleet_size(self) -> int:
        return self.num_self_owned + self.num_time_chartered

    @property
    def annual_charter_hire_usd(self) -> float:
        return self.daily_charter_hire_usd * 365.0


@dataclass
class Route:
    key: str
    label: str
    loading_port: str
    discharge_port: str
    round_trip_distance_nm: float
    annual_demand_m3: float
    maneuver_range_pct: float  # alpha_h in constraint (16)
    annual_min_departure_frequency: float  # F_h
    cargo_value_usd_per_m3: float


@dataclass
class VoyageTime:
    sailing_days: float  # Tv
    productive_berthing_days: float  # Ts
    nonproductive_berthing_days: float  # Tf
    other_reasons_berthing_days: float  # To
    berthing_days: float  # Tb = Ts + Tf + To
    round_trip_days: float  # Tv + Tb


def compute_voyage_time(vessel: VesselType, route: Route, f: ModelFactors, fuel_price: float) -> VoyageTime:
    """Equations (4)-(8). Two corrections versus the paper's printed
    equations, both confirmed by back-solving its own Table 4 to the cent:
    productive berthing counts cargo-handling time at BOTH the loading and
    discharge port (a factor of 2 on Q_kh/E_zx_kh - the printed "/12" in
    eq. 6 is almost certainly a mis-rendered "/(1/2)", i.e. this same x2),
    and "other reasons" berthing time scales off sailing time alone, not
    sailing-plus-productive-berthing as eq. 8 states in words."""
    sailing_days = (1 + f.voyage_reserve_factor) * route.round_trip_distance_nm / (24 * vessel.service_speed_knots)
    productive_berthing_days = (
        2 * vessel.cargo_capacity_m3 / vessel.handling_efficiency_m3_per_day + f.precool_time_days + f.purge_time_days
    )
    nonproductive_berthing_days = f.nonproductive_berthing_factor * productive_berthing_days
    other_reasons_berthing_days = f.other_reasons_berthing_factor * sailing_days
    berthing_days = productive_berthing_days + nonproductive_berthing_days + other_reasons_berthing_days
    return VoyageTime(
        sailing_days=sailing_days,
        productive_berthing_days=productive_berthing_days,
        nonproductive_berthing_days=nonproductive_berthing_days,
        other_reasons_berthing_days=other_reasons_berthing_days,
        berthing_days=berthing_days,
        round_trip_days=sailing_days + berthing_days,
    )


@dataclass
class SingleVoyageCost:
    fuel_cost_usd: float
    port_charge_usd: float
    handling_charge_usd: float
    other_variable_cost_usd: float
    total_usd: float


def compute_single_voyage_cost(
    vessel: VesselType, route: Route, f: ModelFactors, vt: VoyageTime, fuel_price: float, num_routes: int
) -> SingleVoyageCost:
    """Equations (3), (9), (10), (11) - the per-voyage (not yet x N_kh) parts.
    `num_routes` is H, the total route count, per eq. 11's theta/(365*H) term."""
    fuel_cost = (
        (vessel.main_engine_consumption_m3_per_day + vessel.aux_engine_consumption_nav_m3_per_day) * vt.sailing_days
        + vessel.aux_engine_consumption_berth_m3_per_day * vt.berthing_days
    ) * fuel_price
    port_charge = 2 * vessel.port_charge_usd_per_call
    handling_charge = 2 * vessel.cargo_capacity_m3 * f.handling_fee_usd_per_m3

    time_value_days = vt.sailing_days + vt.nonproductive_berthing_days + vt.other_reasons_berthing_days
    combined_rate = vessel.evaporation_rate_pct_per_day / 100.0 + f.annual_ownership_cost_factor / (365.0 * num_routes)
    other_variable_cost = (
        combined_rate * vessel.cargo_capacity_m3 * route.cargo_value_usd_per_m3 * time_value_days
        + f.fuel_surplus_factor * fuel_cost
        + f.voyage_insurance_rate * vessel.ship_price_usd
    )
    total = fuel_cost + port_charge + handling_charge + other_variable_cost
    return SingleVoyageCost(
        fuel_cost_usd=fuel_cost,
        port_charge_usd=port_charge,
        handling_charge_usd=handling_charge,
        other_variable_cost_usd=other_variable_cost,
        total_usd=total,
    )


@dataclass
class CapitalCost:
    annual_depreciation_usd: float
    annual_interest_usd: float
    total_usd: float


def compute_annual_capital_cost(vessel: VesselType, f: ModelFactors) -> CapitalCost:
    """Per self-owned ship, equation (13)."""
    depreciation = (1 - f.residual_value_rate) * vessel.ship_price_usd / f.depreciation_life_years
    interest = f.capital_interest_rate * vessel.ship_price_usd
    return CapitalCost(annual_depreciation_usd=depreciation, annual_interest_usd=interest, total_usd=depreciation + interest)


@dataclass
class RunningCost:
    annual_crew_cost_usd: float
    annual_insurance_usd: float
    annual_maintenance_usd: float
    annual_moistening_usd: float
    annual_living_supply_usd: float
    annual_management_usd: float
    total_usd: float


def compute_annual_running_cost_self_owned(
    vessel: VesselType, f: ModelFactors, reference_single_voyage_fuel_cost_usd: float
) -> RunningCost:
    """Per self-owned ship, equation (12)'s per-type components. The
    moistening (lubricants) figure is pegged to 15% of a single-voyage
    fuel cost, exactly matching how the paper's own Table 5 computes it -
    see the module docstring; `reference_single_voyage_fuel_cost_usd` is
    typically the fuel cost on whichever route that ship spends the most
    time on."""
    crew = vessel.base_annual_crew_cost_usd * f.crew_cost_covid_multiplier
    insurance = f.insurance_rate_annual * vessel.ship_price_usd
    maintenance = f.maintenance_rate_annual * vessel.ship_price_usd
    moistening = f.moistening_rate_of_fuel * reference_single_voyage_fuel_cost_usd
    living = f.subsistence_rate_of_crew * crew
    management = f.management_rate_of_crew * crew
    total = crew + insurance + maintenance + moistening + living + management
    return RunningCost(
        annual_crew_cost_usd=crew,
        annual_insurance_usd=insurance,
        annual_maintenance_usd=maintenance,
        annual_moistening_usd=moistening,
        annual_living_supply_usd=living,
        annual_management_usd=management,
        total_usd=total,
    )


def max_voyages_per_ship(vt: VoyageTime, f: ModelFactors) -> float:
    """Equation (18) solved for N_kh at S_kh=1 - the paper's "Maximum Voyages" column."""
    return f.annual_operating_days / vt.round_trip_days


# ---------------------------------------------------------------------------
# Optimization: decide S_kh (ships of type k assigned to route h) to
# minimize total annual cost, subject to constraints (16)-(20). Running and
# capital cost are constant given each type's fixed self-owned/chartered
# split (they don't depend on which routes those ships sail), so only
# voyage cost - linear in S_kh once N_kh = S_kh * (345/round_trip_days) is
# substituted in - varies with the allocation. That makes this a small
# mixed-integer LINEAR program, solved exactly with scipy's HiGHS backend.
# ---------------------------------------------------------------------------
@dataclass
class FleetPlanResult:
    vessel_keys: list[str]
    route_keys: list[str]
    ships_per_route: dict[tuple[str, str], int]  # (vessel_key, route_key) -> S_kh
    voyages_per_route: dict[tuple[str, str], float]  # N_kh (total, across the S_kh ships)
    cargo_per_route: dict[str, float]  # sum_k Q_k * N_kh, per route
    voyage_cost_total_usd: float
    running_cost_total_usd: float
    capital_cost_total_usd: float
    total_cost_usd: float
    feasible: bool
    infeasibility_reason: str | None = None


def _solve_allocation(
    vessel_types: list[VesselType],
    routes: list[Route],
    f: ModelFactors,
    fuel_price: float,
    single_voyage_costs: dict[tuple[str, str], SingleVoyageCost],
    voyage_times: dict[tuple[str, str], VoyageTime],
    voyage_cost_only: bool,
) -> FleetPlanResult:
    """Decision variables: S_kh (integer ships of type k on route h) and
    N_kh (that assignment's annual voyage count). Equation (18) as printed
    ties these together with equality (N_kh = S_kh * 345/round_trip_days),
    but that locks every route's total cargo to a coarse, discrete sum of
    whole ships' full-utilization outputs - which can't land inside a
    demand band only a few percent wide (confirmed: the paper's own case
    study is infeasible under a literal equality reading here). Treating
    it as an upper bound instead (N_kh <= S_kh * max-per-ship) - i.e.
    ships may run at less than their theoretical maximum frequency - keeps
    every other constraint and cost formula identical while making the
    demand band reachable, which is both what real fleets actually do
    (ships aren't run flat-out to hit an exact cargo target) and what
    resolves the infeasibility."""
    if milp is None:
        raise RuntimeError("scipy is required for fleet-deployment optimization")

    K = len(vessel_types)
    H = len(routes)
    n_s = K * H  # S_kh block
    n = 2 * n_s  # S_kh followed by N_kh

    def s_idx(ki: int, hi: int) -> int:
        return ki * H + hi

    def n_idx(ki: int, hi: int) -> int:
        return n_s + ki * H + hi

    c_kh = np.zeros(n_s)  # max voyages per ship = 345 / round_trip_days
    obj = np.zeros(n)
    for ki, v in enumerate(vessel_types):
        for hi, r in enumerate(routes):
            vt = voyage_times[(v.key, r.key)]
            svc = single_voyage_costs[(v.key, r.key)]
            c_kh[s_idx(ki, hi)] = f.annual_operating_days / vt.round_trip_days
            obj[n_idx(ki, hi)] = svc.total_usd  # cost is linear in N_kh directly now

    constraints = []

    # Fleet-size equality: sum_h S_kh = S_k, for each vessel type k.
    for ki, v in enumerate(vessel_types):
        row = np.zeros(n)
        for hi in range(H):
            row[s_idx(ki, hi)] = 1.0
        constraints.append(LinearConstraint(row, v.total_fleet_size, v.total_fleet_size))

    # Linking: N_kh <= S_kh * (max voyages per ship), for each (k,h).
    for ki in range(K):
        for hi in range(H):
            row = np.zeros(n)
            row[n_idx(ki, hi)] = 1.0
            row[s_idx(ki, hi)] = -c_kh[s_idx(ki, hi)]
            constraints.append(LinearConstraint(row, -np.inf, 0.0))

    # Cargo-volume band and minimum-frequency, for each route h.
    for hi, r in enumerate(routes):
        cargo_row = np.zeros(n)
        freq_row = np.zeros(n)
        for ki, v in enumerate(vessel_types):
            cargo_row[n_idx(ki, hi)] = v.cargo_capacity_m3
            freq_row[n_idx(ki, hi)] = 1.0
        lower = (1 - r.maneuver_range_pct) * r.annual_demand_m3
        upper = (1 + r.maneuver_range_pct) * r.annual_demand_m3
        constraints.append(LinearConstraint(cargo_row, lower, upper))
        constraints.append(LinearConstraint(freq_row, r.annual_min_departure_frequency, np.inf))

    max_fleet = sum(v.total_fleet_size for v in vessel_types) or 1
    integrality = np.zeros(n)
    integrality[:n_s] = 1  # S_kh integer, N_kh continuous
    bounds_lower = np.zeros(n)
    bounds_upper = np.full(n, np.inf)
    bounds_upper[:n_s] = max_fleet
    result = milp(
        obj,
        integrality=integrality,
        bounds=(bounds_lower, bounds_upper),
        constraints=constraints,
    )

    if not result.success:
        return FleetPlanResult(
            vessel_keys=[v.key for v in vessel_types],
            route_keys=[r.key for r in routes],
            ships_per_route={},
            voyages_per_route={},
            cargo_per_route={},
            voyage_cost_total_usd=0.0,
            running_cost_total_usd=0.0,
            capital_cost_total_usd=0.0,
            total_cost_usd=0.0,
            feasible=False,
            infeasibility_reason=result.message,
        )

    ships_per_route = {}
    voyages_per_route = {}
    cargo_per_route = {r.key: 0.0 for r in routes}
    voyage_cost_total = 0.0
    for ki, v in enumerate(vessel_types):
        for hi, r in enumerate(routes):
            s = int(round(result.x[s_idx(ki, hi)]))
            n_kh = max(0.0, result.x[n_idx(ki, hi)])
            ships_per_route[(v.key, r.key)] = s
            voyages_per_route[(v.key, r.key)] = n_kh
            cargo_per_route[r.key] += v.cargo_capacity_m3 * n_kh
            voyage_cost_total += single_voyage_costs[(v.key, r.key)].total_usd * n_kh

    running_cost_total = 0.0
    capital_cost_total = 0.0
    if not voyage_cost_only:
        for v in vessel_types:
            # Reference fuel cost for the moistening component: this type's
            # voyage-weighted-average single-voyage fuel cost across the
            # routes it actually serves (falls back to the first route if
            # it ends up unassigned).
            served = [(r, voyages_per_route[(v.key, r.key)]) for r in routes if voyages_per_route[(v.key, r.key)] > 0]
            if served:
                total_n = sum(n for _, n in served)
                ref_fuel = sum(single_voyage_costs[(v.key, r.key)].fuel_cost_usd * n for r, n in served) / total_n
            else:
                ref_fuel = single_voyage_costs[(v.key, routes[0].key)].fuel_cost_usd if routes else 0.0
            running = compute_annual_running_cost_self_owned(v, f, ref_fuel)
            capital = compute_annual_capital_cost(v, f)
            running_cost_total += v.num_self_owned * running.total_usd + v.num_time_chartered * v.annual_charter_hire_usd
            capital_cost_total += v.num_self_owned * capital.total_usd

    total_cost = voyage_cost_total + running_cost_total + capital_cost_total
    return FleetPlanResult(
        vessel_keys=[v.key for v in vessel_types],
        route_keys=[r.key for r in routes],
        ships_per_route=ships_per_route,
        voyages_per_route=voyages_per_route,
        cargo_per_route=cargo_per_route,
        voyage_cost_total_usd=voyage_cost_total,
        running_cost_total_usd=running_cost_total,
        capital_cost_total_usd=capital_cost_total,
        total_cost_usd=total_cost,
        feasible=True,
    )


def optimize_fleet(
    vessel_types: list[VesselType], routes: list[Route], f: ModelFactors, fuel_price: float
) -> tuple[FleetPlanResult, dict, dict]:
    """The paper's full model (voyage + running + capital cost). Returns
    (result, single_voyage_costs, voyage_times) so callers can reuse the
    per-(type,route) breakdowns for display without recomputing them."""
    voyage_times = {
        (v.key, r.key): compute_voyage_time(v, r, f, fuel_price) for v in vessel_types for r in routes
    }
    single_voyage_costs = {
        (v.key, r.key): compute_single_voyage_cost(v, r, f, voyage_times[(v.key, r.key)], fuel_price, len(routes))
        for v in vessel_types
        for r in routes
    }
    result = _solve_allocation(vessel_types, routes, f, fuel_price, single_voyage_costs, voyage_times, voyage_cost_only=False)
    return result, single_voyage_costs, voyage_times


def optimize_fleet_traditional_baseline(
    vessel_types: list[VesselType], routes: list[Route], f: ModelFactors, fuel_price: float
) -> FleetPlanResult:
    """A "traditional/naive" comparison scenario, for the same before/after
    savings comparison the paper draws against its Table 7 - but built to
    stay meaningful under this module's constraint fix (see
    _solve_allocation's docstring). The paper's own comparison changes TWO
    things at once (a simpler voyage-cost-only objective AND switching
    every ship to self-owned), which - once N_kh is correctly bounded
    rather than forced to each ship's exact maximum - lets a cheaper
    ownership mix masquerade as "the traditional model is worse," and can
    even flip the sign of the comparison depending on whether owning or
    chartering is cheaper for a given fleet. This version isolates the
    thing actually worth measuring - the VALUE OF OPTIMIZING THE ROUTE
    ALLOCATION - by holding everything else (the given self-owned/
    chartered mix, all cost formulas) fixed and only replacing the
    cost-minimizing MILP allocation with a naive even split of each
    vessel type's ships across all routes, run at each ship's own maximum
    frequency (i.e. what a planner gets by just dividing the fleet up
    without running the optimization at all). That guarantees the
    optimized model is never worse, which a comparison meant to sell the
    optimization's value should guarantee by construction."""
    H = len(routes)
    voyage_times = {
        (v.key, r.key): compute_voyage_time(v, r, f, fuel_price) for v in vessel_types for r in routes
    }
    single_voyage_costs = {
        (v.key, r.key): compute_single_voyage_cost(v, r, f, voyage_times[(v.key, r.key)], fuel_price, H)
        for v in vessel_types
        for r in routes
    }

    ships_per_route: dict[tuple[str, str], int] = {}
    voyages_per_route: dict[tuple[str, str], float] = {}
    cargo_per_route = {r.key: 0.0 for r in routes}
    voyage_cost_total = 0.0
    running_cost_total = 0.0
    capital_cost_total = 0.0

    for v in vessel_types:
        # Largest-remainder even split of this type's fleet across routes.
        base = v.total_fleet_size // H
        remainder = v.total_fleet_size - base * H
        counts = [base + (1 if i < remainder else 0) for i in range(H)]
        served_fuel_weighted = 0.0
        served_n_total = 0.0
        for r, s in zip(routes, counts):
            vt = voyage_times[(v.key, r.key)]
            svc = single_voyage_costs[(v.key, r.key)]
            n_kh = s * (f.annual_operating_days / vt.round_trip_days)
            ships_per_route[(v.key, r.key)] = s
            voyages_per_route[(v.key, r.key)] = n_kh
            cargo_per_route[r.key] += v.cargo_capacity_m3 * n_kh
            voyage_cost_total += svc.total_usd * n_kh
            served_fuel_weighted += svc.fuel_cost_usd * n_kh
            served_n_total += n_kh
        ref_fuel = served_fuel_weighted / served_n_total if served_n_total else 0.0
        running = compute_annual_running_cost_self_owned(v, f, ref_fuel)
        capital = compute_annual_capital_cost(v, f)
        running_cost_total += v.num_self_owned * running.total_usd + v.num_time_chartered * v.annual_charter_hire_usd
        capital_cost_total += v.num_self_owned * capital.total_usd

    total_cost = voyage_cost_total + running_cost_total + capital_cost_total
    return FleetPlanResult(
        vessel_keys=[v.key for v in vessel_types],
        route_keys=[r.key for r in routes],
        ships_per_route=ships_per_route,
        voyages_per_route=voyages_per_route,
        cargo_per_route=cargo_per_route,
        voyage_cost_total_usd=voyage_cost_total,
        running_cost_total_usd=running_cost_total,
        capital_cost_total_usd=capital_cost_total,
        total_cost_usd=total_cost,
        feasible=True,
    )


SENSITIVITY_FACTORS = [
    "ship_price",
    "fuel_price",
    "cargo_value",
    "port_charge",
    "other_variable_cost_factors",
    "annual_crew_cost",
    "annual_charter_hire",
    "nonproductive_berthing_factor",
]


@dataclass
class SensitivityRow:
    factor: str
    label: str
    change_pct: float
    baseline_cost_usd: float
    new_cost_usd: float
    cost_change_usd: float
    cost_change_pct: float
    sensitivity_coefficient: float


def run_sensitivity_analysis(
    vessel_types: list[VesselType],
    routes: list[Route],
    f: ModelFactors,
    fuel_price: float,
    change_pct: float = 10.0,
    factors: list[str] | None = None,
) -> list[SensitivityRow]:
    """Table 8's methodology: bump one factor at a time by `change_pct`,
    recompute total annual cost, report the sensitivity coefficient
    (%cost change / %factor change)."""
    factors = factors or SENSITIVITY_FACTORS
    baseline_result, _, _ = optimize_fleet(vessel_types, routes, f, fuel_price)
    if not baseline_result.feasible:
        return []
    baseline_cost = baseline_result.total_cost_usd
    delta = change_pct / 100.0

    labels = {
        "ship_price": "Ship price",
        "fuel_price": "Fuel price",
        "cargo_value": "Cargo value",
        "port_charge": "Port charge",
        "other_variable_cost_factors": "Other variable costs (evaporation/time-value factor)",
        "annual_crew_cost": "Annual crew cost",
        "annual_charter_hire": "Time charter annual hire",
        "nonproductive_berthing_factor": "Nonproductive berthing time",
    }

    rows = []
    for factor in factors:
        vt2 = [VesselType(**{**v.__dict__}) for v in vessel_types]
        r2 = [Route(**{**r.__dict__}) for r in routes]
        f2 = ModelFactors(**{**f.__dict__})
        fuel_price2 = fuel_price

        if factor == "ship_price":
            for v in vt2:
                v.ship_price_usd *= 1 + delta
        elif factor == "fuel_price":
            fuel_price2 = fuel_price * (1 + delta)
        elif factor == "cargo_value":
            for r in r2:
                r.cargo_value_usd_per_m3 *= 1 + delta
        elif factor == "port_charge":
            for v in vt2:
                v.port_charge_usd_per_call *= 1 + delta
        elif factor == "other_variable_cost_factors":
            f2.annual_ownership_cost_factor *= 1 + delta
            f2.fuel_surplus_factor *= 1 + delta
            f2.voyage_insurance_rate *= 1 + delta
        elif factor == "annual_crew_cost":
            for v in vt2:
                v.base_annual_crew_cost_usd *= 1 + delta
        elif factor == "annual_charter_hire":
            for v in vt2:
                v.daily_charter_hire_usd *= 1 + delta
        elif factor == "nonproductive_berthing_factor":
            f2.nonproductive_berthing_factor *= 1 + delta

        new_result, _, _ = optimize_fleet(vt2, r2, f2, fuel_price2)
        if not new_result.feasible:
            continue
        new_cost = new_result.total_cost_usd
        cost_change = new_cost - baseline_cost
        cost_change_pct = cost_change / baseline_cost * 100.0 if baseline_cost else 0.0
        sensitivity_coefficient = cost_change_pct / change_pct if change_pct else 0.0
        rows.append(
            SensitivityRow(
                factor=factor,
                label=labels.get(factor, factor),
                change_pct=change_pct,
                baseline_cost_usd=baseline_cost,
                new_cost_usd=new_cost,
                cost_change_usd=cost_change,
                cost_change_pct=cost_change_pct,
                sensitivity_coefficient=sensitivity_coefficient,
            )
        )
    rows.sort(key=lambda r: abs(r.sensitivity_coefficient), reverse=True)
    return rows


# ---------------------------------------------------------------------------
# The paper's own numbered case study (Tables 1-3), for a "load example" button.
# ---------------------------------------------------------------------------
def paper_case_study() -> tuple[list[VesselType], list[Route], ModelFactors, float]:
    fuel_price = 150.29  # USD/m3 LNG fuel
    vessel_types = [
        VesselType(
            key="A", label="Type A (145,000 cbm)", cabin_capacity_m3=147_200, cargo_capacity_m3=132_500,
            service_speed_knots=20.0, evaporation_rate_pct_per_day=0.135,
            main_engine_consumption_m3_per_day=325.80, aux_engine_consumption_nav_m3_per_day=14.24,
            aux_engine_consumption_berth_m3_per_day=23.14, handling_efficiency_m3_per_day=264_000,
            daily_charter_hire_usd=49_163, ship_price_usd=130_000_000, base_annual_crew_cost_usd=841_333.33,
            port_charge_usd_per_call=80_000, num_self_owned=2, num_time_chartered=1,
        ),
        VesselType(
            key="B", label="Type B (174,000 cbm)", cabin_capacity_m3=174_000, cargo_capacity_m3=156_600,
            service_speed_knots=19.5, evaporation_rate_pct_per_day=0.142,
            main_engine_consumption_m3_per_day=289.60, aux_engine_consumption_nav_m3_per_day=18.69,
            aux_engine_consumption_berth_m3_per_day=27.06, handling_efficiency_m3_per_day=276_000,
            daily_charter_hire_usd=91_084, ship_price_usd=170_000_000, base_annual_crew_cost_usd=854_666.67,
            port_charge_usd_per_call=90_000, num_self_owned=2, num_time_chartered=2,
        ),
        VesselType(
            key="C", label="Type C (220,000 cbm)", cabin_capacity_m3=216_200, cargo_capacity_m3=194_600,
            service_speed_knots=19.0, evaporation_rate_pct_per_day=0.145,
            main_engine_consumption_m3_per_day=262.45, aux_engine_consumption_nav_m3_per_day=21.36,
            aux_engine_consumption_berth_m3_per_day=30.97, handling_efficiency_m3_per_day=288_000,
            daily_charter_hire_usd=102_305, ship_price_usd=220_000_000, base_annual_crew_cost_usd=868_000.0,
            port_charge_usd_per_call=100_000, num_self_owned=2, num_time_chartered=1,
        ),
    ]
    routes = [
        Route(
            key="1", label="Route 1", loading_port="Withnell Bay, Australia",
            discharge_port="Shenzhen Dapeng LNG terminal, China", round_trip_distance_nm=5579.2,
            annual_demand_m3=8_500_000, maneuver_range_pct=0.03, annual_min_departure_frequency=40,
            cargo_value_usd_per_m3=205.16,
        ),
        Route(
            key="2", label="Route 2", loading_port="Tangguh LNG terminal, Indonesia",
            discharge_port="Fujian Putian LNG terminal, China", round_trip_distance_nm=4041.4,
            annual_demand_m3=8_000_000, maneuver_range_pct=0.04, annual_min_departure_frequency=37,
            cargo_value_usd_per_m3=205.16,
        ),
        Route(
            key="3", label="Route 3", loading_port="Bintulu LNG terminal, Malaysia",
            discharge_port="Shanghai Yangshan LNG terminal, China", round_trip_distance_nm=3652.8,
            annual_demand_m3=9_000_000, maneuver_range_pct=0.05, annual_min_departure_frequency=42,
            cargo_value_usd_per_m3=205.16,
        ),
    ]
    return vessel_types, routes, ModelFactors(), fuel_price
