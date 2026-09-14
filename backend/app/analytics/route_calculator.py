"""Free-form "what if I sailed this route" LNG voyage calculator - lets a
user pick any two of this app's LNG terminals plus a vessel size,
propulsion type and age, and their own opex assumptions (charter rate, fuel
price, port fees, speed), and get a full cost breakdown and netback.

This is a separate, more detailed tool than route_profitability.py's
curated trade-lane ranking: that one compares 15 real trade lanes against
each other under one shared set of assumptions; this one lets a single
route's assumptions be changed freely to see how sensitive the economics
are. Both share the same routed sea-distance logic (maritime_routing.py)
and several of the same reference constants (imported below rather than
redefined) so the two tools stay consistent with each other.

Every fuel-consumption, boil-off-rate and age-derating figure below is a
published industry rule-of-thumb or a standard naval-architecture scaling
relationship (cited in each constant's comment), not a per-vessel
measurement - real vessels vary. This tool is for exploring the structure
of LNG voyage economics, not for pricing an actual charter.
"""

from __future__ import annotations

from app.analytics.maritime_routing import (
    CANAL_TOLL_USD_REFERENCE,
    REFERENCE_CARGO_CBM,
    canals_used,
    route_distance_nm,
    route_path,
    route_waypoints,
)
from app.analytics.route_profitability import (
    BASELINE_CHARTER_RATE_USD_PER_DAY,
    CARGO_MMBTU_PER_VOYAGE,
    LADEN_SPEED_KNOTS,
    PORT_TURNAROUND_DAYS,
    REGAS_FEE_USD_PER_MMBTU,
    US_FEEDGAS_HH_MULTIPLIER,
    US_TOLLING_FEE_USD_PER_MMBTU,
    _destination_benchmark,
    _latest_price,
)

# Real LNG carrier size classes actually in service (IGU World LNG Report
# classifications - same taxonomy as app/sources/vessel_values_seed.py).
# capacity_cbm is the tank capacity used for degrees; loaded cargo assumes
# the same 3.4 TBtu-per-174,000cbm ratio as the rest of this app (see
# CARGO_MMBTU_PER_VOYAGE), scaled linearly with capacity.
VESSEL_SIZE_CLASSES = {
    "small_scale": {"label": "Small-scale (~30,000 cbm)", "capacity_cbm": 30_000.0},
    "conventional_145k": {"label": "Conventional (~145,000 cbm)", "capacity_cbm": 145_000.0},
    "modern_174k": {"label": "Modern 2-stroke (~174,000 cbm)", "capacity_cbm": 174_000.0},
    "qflex": {"label": "Q-Flex (~210,000-216,000 cbm)", "capacity_cbm": 216_000.0},
    "qmax": {"label": "Q-Max (~263,000-266,000 cbm)", "capacity_cbm": 266_000.0},
    "qcmax": {"label": "QC-Max (~271,000 cbm)", "capacity_cbm": 271_000.0},
}

# Reference fuel consumption in tonnes/day (fuel-oil-equivalent) for a
# 174,000cbm carrier at its laden service speed (~19.5kn) - typical figures
# widely cited in LNG shipping technical literature; steam turbines are the
# best-documented case of being roughly 60-80% less fuel-efficient than
# modern two-stroke dual-fuel propulsion at the same size/speed, which is
# exactly why they've been displaced from newbuild orders since the 2010s.
PROPULSION_TYPES = {
    "steam": {"label": "Steam turbine", "reference_fuel_tonnes_per_day": 165.0},
    "tfde_dfde": {"label": "TFDE / DFDE (dual-fuel diesel-electric)", "reference_fuel_tonnes_per_day": 125.0},
    "xdf": {"label": "X-DF (2-stroke, low-pressure dual-fuel)", "reference_fuel_tonnes_per_day": 95.0},
    "megi": {"label": "ME-GI / ME-GA (2-stroke, high-pressure dual-fuel)", "reference_fuel_tonnes_per_day": 92.0},
}

REFERENCE_SPEED_KNOTS = LADEN_SPEED_KNOTS  # 19.5kn - the speed the figures above are quoted at

# Heating value used to convert a tonne of fuel oil into its MMBtu-equivalent
# energy content, for netting boil-off gas against the bunker fuel it
# displaces - ~39-40 GJ/tonne is standard for HFO/VLSFO, converted to MMBtu
# (1 GJ = 0.94781 MMBtu).
FUEL_MMBTU_PER_TONNE = 37.9

# Boil-off rate (%/day of cargo), by tank/containment technology - modern
# membrane tanks with reliquefaction run closer to 0.10%/day, older
# systems (and steam-turbine vessels, which burn boil-off gas as their main
# fuel rather than reliquefying it) closer to 0.15%/day. This is the
# well-known real reason LNG cargoes shrink slightly in transit.
BOILOFF_RATE_PCT_PER_DAY = {
    "steam": 0.15,
    "tfde_dfde": 0.12,
    "xdf": 0.10,
    "megi": 0.10,
}
OLDER_VESSEL_BOILOFF_AGE_YEARS = 20.0
OLDER_VESSEL_BOILOFF_ADD_PCT = 0.02  # aging tank insulation loses some efficiency

# Fuel-consumption age derating - hull fouling and engine wear increase
# fuel burn over a vessel's life; this is a standard illustrative step
# curve (not a specific vessel's measured degradation).
AGE_FUEL_MULTIPLIER_BRACKETS = [
    (5.0, 1.00),
    (10.0, 1.03),
    (15.0, 1.07),
    (20.0, 1.12),
    (float("inf"), 1.20),
]

# Real ships lose speed to wind/waves; a "sea margin" allowance is standard
# passage-planning practice. This scales with how far a route's chokepoints
# range from the equator, as a proxy for how much of it crosses
# historically rougher higher-latitude water (North Atlantic/North
# Pacific) versus calmer tropical/equatorial water - an average annual
# planning assumption, not a seasonal or real-time forecast.
WEATHER_DERATE_MIN_PCT = 3.0
WEATHER_DERATE_MAX_PCT = 13.0
WEATHER_DERATE_MAX_LATITUDE = 60.0

DEFAULT_INPUTS = {
    "vessel_size": "modern_174k",
    "propulsion": "xdf",
    "vessel_age_years": 10.0,
    "charter_rate_usd_per_day": BASELINE_CHARTER_RATE_USD_PER_DAY,
    "fuel_cost_usd_per_tonne": 650.0,
    "port_fees_usd": 100_000.0,
    "speed_knots": LADEN_SPEED_KNOTS,
}


def _age_fuel_multiplier(age_years: float) -> float:
    for max_age, multiplier in AGE_FUEL_MULTIPLIER_BRACKETS:
        if age_years <= max_age:
            return multiplier
    return AGE_FUEL_MULTIPLIER_BRACKETS[-1][1]


def _boiloff_rate_pct_per_day(propulsion: str, age_years: float) -> float:
    rate = BOILOFF_RATE_PCT_PER_DAY[propulsion]
    if age_years > OLDER_VESSEL_BOILOFF_AGE_YEARS:
        rate += OLDER_VESSEL_BOILOFF_ADD_PCT
    return rate


def default_weather_derate_pct(waypoints: list[tuple[float, float]]) -> float:
    max_abs_lat = max(abs(lat) for lat, _lon in waypoints)
    span = min(max_abs_lat, WEATHER_DERATE_MAX_LATITUDE) / WEATHER_DERATE_MAX_LATITUDE
    return round(WEATHER_DERATE_MIN_PCT + span * (WEATHER_DERATE_MAX_PCT - WEATHER_DERATE_MIN_PCT), 1)


def compute_custom_route(
    session,
    origin_name: str,
    origin_country: str,
    origin_lat: float,
    origin_lon: float,
    destination_name: str,
    destination_country: str,
    destination_lat: float,
    destination_lon: float,
    vessel_size: str,
    propulsion: str,
    vessel_age_years: float,
    charter_rate_usd_per_day: float,
    fuel_cost_usd_per_tonne: float,
    port_fees_usd: float,
    speed_knots: float,
    weather_derate_pct: float | None = None,
) -> dict:
    if vessel_size not in VESSEL_SIZE_CLASSES:
        raise ValueError(f"Unknown vessel_size '{vessel_size}'")
    if propulsion not in PROPULSION_TYPES:
        raise ValueError(f"Unknown propulsion '{propulsion}'")

    vessel = VESSEL_SIZE_CLASSES[vessel_size]
    capacity_cbm = vessel["capacity_cbm"]
    cargo_mmbtu = capacity_cbm * (CARGO_MMBTU_PER_VOYAGE / REFERENCE_CARGO_CBM)

    waypoints, overrides = route_waypoints(origin_lat, origin_lon, destination_lat, destination_lon)
    distance_nm = route_distance_nm(origin_lat, origin_lon, destination_lat, destination_lon)
    canals = canals_used(overrides)
    path = route_path(origin_lat, origin_lon, destination_lat, destination_lon)

    if weather_derate_pct is None:
        weather_derate_pct = default_weather_derate_pct(waypoints)
    effective_speed_knots = speed_knots * (1 - weather_derate_pct / 100.0)

    one_way_days = distance_nm / (effective_speed_knots * 24.0)
    round_trip_days = 2 * one_way_days + PORT_TURNAROUND_DAYS

    age_multiplier = _age_fuel_multiplier(vessel_age_years)
    size_scaling = (capacity_cbm / REFERENCE_CARGO_CBM) ** (2.0 / 3.0)  # power/resistance scale with displacement^(2/3)
    speed_scaling = (speed_knots / REFERENCE_SPEED_KNOTS) ** 3  # fuel burn scales with speed cubed ("Admiralty law")
    fuel_tonnes_per_day = (
        PROPULSION_TYPES[propulsion]["reference_fuel_tonnes_per_day"] * size_scaling * speed_scaling * age_multiplier
    )
    fuel_consumed_tonnes = fuel_tonnes_per_day * round_trip_days
    fuel_cost_usd = fuel_consumed_tonnes * fuel_cost_usd_per_tonne

    charter_cost_usd = charter_rate_usd_per_day * round_trip_days

    canal_toll_usd = sum(CANAL_TOLL_USD_REFERENCE[c] * (capacity_cbm / REFERENCE_CARGO_CBM) for c in canals)

    boiloff_rate_pct = _boiloff_rate_pct_per_day(propulsion, vessel_age_years)
    boiloff_mmbtu = cargo_mmbtu * (boiloff_rate_pct / 100.0) * round_trip_days
    boiloff_fuel_value_offset_usd = (boiloff_mmbtu / FUEL_MMBTU_PER_TONNE) * fuel_cost_usd_per_tonne

    destination_benchmark = _destination_benchmark(destination_country)
    destination_price = _latest_price(session, destination_benchmark) if destination_benchmark else None

    boiloff_cargo_value_usd = boiloff_mmbtu * destination_price if destination_price is not None else None
    net_boiloff_cost_usd = (
        boiloff_cargo_value_usd - boiloff_fuel_value_offset_usd if boiloff_cargo_value_usd is not None else None
    )

    total_shipping_cost_usd = charter_cost_usd + fuel_cost_usd + canal_toll_usd + port_fees_usd + (
        net_boiloff_cost_usd or 0.0
    )
    shipping_cost_usd_per_mmbtu = total_shipping_cost_usd / cargo_mmbtu

    netback_usd_per_mmbtu = None
    total_revenue_usd = None
    total_profit_usd = None
    if destination_price is not None:
        netback_usd_per_mmbtu = destination_price - REGAS_FEE_USD_PER_MMBTU - shipping_cost_usd_per_mmbtu
        total_revenue_usd = cargo_mmbtu * destination_price
        total_profit_usd = total_revenue_usd - total_shipping_cost_usd - REGAS_FEE_USD_PER_MMBTU * cargo_mmbtu

    henry_hub = _latest_price(session, "henry_hub")
    margin_over_us_feedgas_usd_per_mmbtu = None
    if origin_country == "United States" and henry_hub is not None and netback_usd_per_mmbtu is not None:
        origin_cost = henry_hub * US_FEEDGAS_HH_MULTIPLIER + US_TOLLING_FEE_USD_PER_MMBTU
        margin_over_us_feedgas_usd_per_mmbtu = netback_usd_per_mmbtu - origin_cost

    return {
        "origin": {"name": origin_name, "country": origin_country, "latitude": origin_lat, "longitude": origin_lon},
        "destination": {
            "name": destination_name,
            "country": destination_country,
            "latitude": destination_lat,
            "longitude": destination_lon,
        },
        "vessel": {
            "size_key": vessel_size,
            "size_label": vessel["label"],
            "capacity_cbm": capacity_cbm,
            "propulsion_key": propulsion,
            "propulsion_label": PROPULSION_TYPES[propulsion]["label"],
            "age_years": vessel_age_years,
            "cargo_mmbtu": round(cargo_mmbtu),
        },
        "route": {
            "waypoints": [{"latitude": lat, "longitude": lon} for lat, lon in waypoints],
            "path": [{"latitude": lat, "longitude": lon} for lat, lon in path],
            "distance_nm": round(distance_nm),
            "canals_used": canals,
            "speed_knots": speed_knots,
            "weather_derate_pct": round(weather_derate_pct, 1),
            "effective_speed_knots": round(effective_speed_knots, 2),
            "one_way_days": round(one_way_days, 2),
            "round_trip_days": round(round_trip_days, 2),
        },
        "costs": {
            "charter_rate_usd_per_day": charter_rate_usd_per_day,
            "charter_cost_usd": round(charter_cost_usd),
            "fuel_tonnes_per_day": round(fuel_tonnes_per_day, 1),
            "fuel_consumed_tonnes": round(fuel_consumed_tonnes),
            "fuel_cost_usd_per_tonne": fuel_cost_usd_per_tonne,
            "fuel_cost_usd": round(fuel_cost_usd),
            "canal_toll_usd": round(canal_toll_usd),
            "port_fees_usd": round(port_fees_usd),
            "boiloff_rate_pct_per_day": boiloff_rate_pct,
            "boiloff_mmbtu": round(boiloff_mmbtu),
            "boiloff_cargo_value_usd": round(boiloff_cargo_value_usd) if boiloff_cargo_value_usd is not None else None,
            "boiloff_fuel_value_offset_usd": round(boiloff_fuel_value_offset_usd),
            "net_boiloff_cost_usd": round(net_boiloff_cost_usd) if net_boiloff_cost_usd is not None else None,
            "regas_fee_usd_per_mmbtu": REGAS_FEE_USD_PER_MMBTU,
            "total_shipping_cost_usd": round(total_shipping_cost_usd),
            "shipping_cost_usd_per_mmbtu": round(shipping_cost_usd_per_mmbtu, 3),
        },
        "result": {
            "destination_benchmark": destination_benchmark,
            "destination_price_usd_per_mmbtu": round(destination_price, 2) if destination_price is not None else None,
            "netback_usd_per_mmbtu": round(netback_usd_per_mmbtu, 3) if netback_usd_per_mmbtu is not None else None,
            "total_revenue_usd": round(total_revenue_usd) if total_revenue_usd is not None else None,
            "total_profit_usd": round(total_profit_usd) if total_profit_usd is not None else None,
            "margin_over_us_feedgas_usd_per_mmbtu": (
                round(margin_over_us_feedgas_usd_per_mmbtu, 3)
                if margin_over_us_feedgas_usd_per_mmbtu is not None
                else None
            ),
        },
    }
