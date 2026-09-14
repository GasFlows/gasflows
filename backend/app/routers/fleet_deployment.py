from __future__ import annotations

import dataclasses

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.analytics import fleet_deployment_model as model

router = APIRouter()


class VesselTypeIn(BaseModel):
    key: str
    label: str
    cabin_capacity_m3: float
    cargo_capacity_m3: float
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


class RouteIn(BaseModel):
    key: str
    label: str
    loading_port: str
    discharge_port: str
    round_trip_distance_nm: float
    annual_demand_m3: float
    maneuver_range_pct: float
    annual_min_departure_frequency: float
    cargo_value_usd_per_m3: float


class ModelFactorsIn(BaseModel):
    annual_operating_days: float = 345.0
    voyage_reserve_factor: float = 0.20
    nonproductive_berthing_factor: float = 0.50
    other_reasons_berthing_factor: float = 0.10
    precool_time_days: float = 1 / 24
    purge_time_days: float = 5 / 24
    annual_ownership_cost_factor: float = 0.10
    fuel_surplus_factor: float = 0.0463
    voyage_insurance_rate: float = 0.0010
    crew_cost_covid_multiplier: float = 1.5
    insurance_rate_annual: float = 0.02
    maintenance_rate_annual: float = 0.025
    moistening_rate_of_fuel: float = 0.15
    subsistence_rate_of_crew: float = 0.20
    management_rate_of_crew: float = 0.40
    depreciation_life_years: float = 35.0
    residual_value_rate: float = 0.10
    capital_interest_rate: float = 0.04
    handling_fee_usd_per_m3: float = 0.555


class ComputeRequest(BaseModel):
    fuel_price_usd_per_m3: float
    vessel_types: list[VesselTypeIn]
    routes: list[RouteIn]
    factors: ModelFactorsIn = ModelFactorsIn()
    sensitivity_change_pct: float = 10.0


def _to_vessel(v: VesselTypeIn) -> model.VesselType:
    return model.VesselType(**v.model_dump())


def _to_route(r: RouteIn) -> model.Route:
    return model.Route(**r.model_dump())


def _to_factors(f: ModelFactorsIn) -> model.ModelFactors:
    return model.ModelFactors(**f.model_dump())


def _plan_to_dict(result: model.FleetPlanResult) -> dict:
    return {
        "feasible": result.feasible,
        "infeasibility_reason": result.infeasibility_reason,
        "ships_per_route": [
            {"vessel_key": vk, "route_key": rk, "ships": s} for (vk, rk), s in result.ships_per_route.items()
        ],
        "voyages_per_route": [
            {"vessel_key": vk, "route_key": rk, "voyages": n} for (vk, rk), n in result.voyages_per_route.items()
        ],
        "cargo_per_route": [{"route_key": rk, "cargo_m3": c} for rk, c in result.cargo_per_route.items()],
        "voyage_cost_total_usd": result.voyage_cost_total_usd,
        "running_cost_total_usd": result.running_cost_total_usd,
        "capital_cost_total_usd": result.capital_cost_total_usd,
        "total_cost_usd": result.total_cost_usd,
    }


@router.get("/case-study")
def case_study():
    """The paper's own numbered example (Tables 1-3) - for a "load example" button."""
    vessel_types, routes, factors, fuel_price = model.paper_case_study()
    return {
        "fuel_price_usd_per_m3": fuel_price,
        "vessel_types": [dataclasses.asdict(v) for v in vessel_types],
        "routes": [dataclasses.asdict(r) for r in routes],
        "factors": dataclasses.asdict(factors),
        "sensitivity_change_pct": 10.0,
        "source": (
            "Zhao, Z.; Wang, X.; Wang, H.; Cheng, S.; Liu, W. \"Fleet Deployment Optimization for LNG Shipping "
            "Vessels Considering the Influence of Mixed Factors.\" J. Mar. Sci. Eng. 2022, 10(12), 2034. "
            "https://doi.org/10.3390/jmse10122034 - Tables 1-3's own case study."
        ),
    }


@router.post("/compute")
def compute(req: ComputeRequest):
    if not req.vessel_types:
        raise HTTPException(422, "At least one vessel type is required")
    if not req.routes:
        raise HTTPException(422, "At least one route is required")

    vessel_types = [_to_vessel(v) for v in req.vessel_types]
    routes = [_to_route(r) for r in req.routes]
    factors = _to_factors(req.factors)
    fuel_price = req.fuel_price_usd_per_m3

    voyage_time_table = []
    cost_calculation_table = []
    for v in vessel_types:
        capital = model.compute_annual_capital_cost(v, factors)
        for r in routes:
            vt = model.compute_voyage_time(v, r, factors, fuel_price)
            svc = model.compute_single_voyage_cost(v, r, factors, vt, fuel_price, len(routes))
            running = model.compute_annual_running_cost_self_owned(v, factors, svc.fuel_cost_usd)
            voyage_time_table.append(
                {
                    "vessel_key": v.key,
                    "vessel_label": v.label,
                    "route_key": r.key,
                    "route_label": r.label,
                    "sailing_days": vt.sailing_days,
                    "productive_berthing_days": vt.productive_berthing_days,
                    "nonproductive_berthing_days": vt.nonproductive_berthing_days,
                    "other_reasons_berthing_days": vt.other_reasons_berthing_days,
                    "berthing_days": vt.berthing_days,
                    "round_trip_days": vt.round_trip_days,
                    "max_voyages_per_ship": model.max_voyages_per_ship(vt, factors),
                }
            )
            cost_calculation_table.append(
                {
                    "vessel_key": v.key,
                    "vessel_label": v.label,
                    "route_key": r.key,
                    "route_label": r.label,
                    "fuel_cost_usd": svc.fuel_cost_usd,
                    "port_charge_usd": svc.port_charge_usd,
                    "handling_charge_usd": svc.handling_charge_usd,
                    "other_variable_cost_usd": svc.other_variable_cost_usd,
                    "single_voyage_total_usd": svc.total_usd,
                    "annual_depreciation_usd": capital.annual_depreciation_usd,
                    "annual_interest_usd": capital.annual_interest_usd,
                    "annual_capital_cost_usd": capital.total_usd,
                    "annual_crew_cost_usd": running.annual_crew_cost_usd,
                    "annual_insurance_usd": running.annual_insurance_usd,
                    "annual_maintenance_usd": running.annual_maintenance_usd,
                    "annual_moistening_usd": running.annual_moistening_usd,
                    "annual_living_supply_usd": running.annual_living_supply_usd,
                    "annual_management_usd": running.annual_management_usd,
                    "annual_running_cost_self_owned_usd": running.total_usd,
                    "annual_charter_hire_usd": v.annual_charter_hire_usd,
                }
            )

    optimal_result, _, _ = model.optimize_fleet(vessel_types, routes, factors, fuel_price)
    traditional_result = model.optimize_fleet_traditional_baseline(vessel_types, routes, factors, fuel_price)

    savings_pct = None
    if optimal_result.feasible and traditional_result.feasible and traditional_result.total_cost_usd:
        savings_pct = (
            (traditional_result.total_cost_usd - optimal_result.total_cost_usd) / traditional_result.total_cost_usd * 100
        )

    sensitivity = model.run_sensitivity_analysis(
        vessel_types, routes, factors, fuel_price, change_pct=req.sensitivity_change_pct
    )

    return {
        "voyage_time_table": voyage_time_table,
        "cost_calculation_table": cost_calculation_table,
        "optimal_deployment": _plan_to_dict(optimal_result),
        "traditional_baseline": _plan_to_dict(traditional_result),
        "savings_pct": savings_pct,
        "sensitivity_analysis": [dataclasses.asdict(row) for row in sensitivity],
        "methodology": (
            "Implements Zhao et al. 2022 (J. Mar. Sci. Eng. 10(12), 2034) - see app/analytics/"
            "fleet_deployment_model.py's module docstring for the handful of formula corrections and "
            "reverse-engineered constants confirmed against that paper's own published tables."
        ),
    }
