"""Ranks the curated LNG trade lanes (see app/sources/dominant_routes_seed.py)
by estimated netback economics, using real destination gas-price benchmarks
already in this app (GasBenchmarkPrice) plus a mechanically-derived shipping
cost - not a fabricated per-route "profit" figure.

Three deliberate limits, stated up front because this is inherently a modeled
estimate (same spirit as freight_model.py's tightness index):

1. Origin production/liquefaction cost is only genuinely knowable for US
   exports, where contracts are conventionally priced off Henry Hub - 115%
   of HH for feedgas plus a fixed tolling fee, per Argus/S&P Global/Global
   LNG Hub reporting on recent US SPAs (e.g. ADNOC-NextDecade), which puts
   the fixed fee at roughly $2.25-3.50/MMBtu; this uses the $2.75 midpoint.
   No equivalent public per-country cash-cost benchmark exists for Qatar,
   Australia, Nigeria, Algeria, Trinidad or Russia, so origin cost is left
   blank for those rather than guessed at.
2. The reference charter rate is a single static baseline (Global LNG Hub /
   Riviera reporting on modern 174,000cbm tonnage in a "normal" market),
   not this app's own freight tightness index (which is a unitless relative
   signal, not a $/day figure). Real spot rates for this exact tonnage have
   ranged from roughly $30k/day in soft markets to over $300k/day during
   acute tightness per that same reporting, so the shipping-cost figure
   here is a structural, distance-driven estimate, not a market quote.
3. Distance is a routed sea distance (see sea_route_distance_nm below), not
   a raw point-to-point figure, but it still doesn't price the Panama Canal
   toll itself (real LNGCs pay a real, tonnage-based fee to transit it,
   separate from and on top of charter hire) or boil-off/fuel burn - both
   real cost components this model omits, so US->Asia routes in particular
   are somewhat cheaper here than their true all-in freight cost.

Given those limits, "netback after shipping" (destination benchmark price
minus estimated freight cost minus a typical regas fee) is the primary,
comparable-across-all-routes ranking metric. The extra "margin over US
feedgas cost" field is only populated for US-origin routes, where a real
public cost floor exists.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics.maritime_routing import sea_route_distance_nm
from app.models import DominantRoute, GasBenchmarkPrice

# A modern ~174,000 m3 LNG carrier delivers roughly 3.4 TBtu (3,400,000
# MMBtu) per cargo - a widely used industry rule of thumb.
CARGO_MMBTU_PER_VOYAGE = 3_400_000.0
LADEN_SPEED_KNOTS = 19.5
PORT_TURNAROUND_DAYS = 3.0  # loading + discharge + queueing allowance, illustrative
# Reference baseline day rate for a modern 174,000cbm carrier in a "normal"
# market - see module docstring; actual spot rates are far more volatile.
BASELINE_CHARTER_RATE_USD_PER_DAY = 60_000.0

US_FEEDGAS_HH_MULTIPLIER = 1.15
US_TOLLING_FEE_USD_PER_MMBTU = 2.75
REGAS_FEE_USD_PER_MMBTU = 0.35

EUROPE_DESTINATIONS = {
    "Netherlands", "France", "Spain", "Belgium", "United Kingdom", "Italy",
    # app/countries.py's country_name("TR") returns the ISO name "Türkiye", not
    # "Turkey" - without this exact spelling Marmara Ereğlisi silently got no
    # benchmark price despite Turkey conceptually belonging in this set.
    "Türkiye",
    "Poland", "Lithuania", "Greece", "Portugal", "Croatia", "Germany", "Finland",
}
ASIA_DESTINATIONS = {
    "Japan", "South Korea", "China", "India", "Taiwan", "Thailand", "Singapore",
    "Pakistan", "Bangladesh", "Kuwait", "United Arab Emirates",
}

# Short-haul vs long-haul split, and which vessel size/propulsion suits each.
# Real basis, not arbitrary: Qatar's Q-Flex (~210-216,000cbm) and Q-Max
# (~266,000cbm) classes were purpose-built for exactly this reason - their
# larger cargo amortizes the fixed cost of a voyage over more MMBtu, which
# only pays off once a route is long enough for that scale advantage to
# outweigh their worse port/canal access (many terminals and the Panama
# Canal's older locks can't take them). Shorter regional runs are
# conventionally served by the smaller ~145,000-174,000cbm "Conventional"
# size instead, including older steam-turbine tonnage that's been displaced
# from long-haul service by more fuel-efficient modern propulsion. This is a
# general economies-of-scale rule of thumb (the same one used to size the
# curated fleet segments in app/sources/vessel_values_seed.py), not a full
# routing/canal-draft feasibility model.
SHORT_HAUL_MAX_NM = 3_000
LONG_HAUL_QMAX_MIN_NM = 5_500


def _haul_and_vessel(distance_nm: float) -> tuple[str, str]:
    if distance_nm < SHORT_HAUL_MAX_NM:
        return (
            "Short-haul",
            "Conventional (~145,000-174,000cbm), steam turbine or DFDE - a large Q-Flex/Q-Max gains little on "
            "a run this short and many regional terminals can't berth one",
        )
    if distance_nm < LONG_HAUL_QMAX_MIN_NM:
        return (
            "Long-haul",
            "Modern two-stroke Conventional (~174,000cbm, X-DF/ME-GI) - the versatile workhorse size for most "
            "intercontinental trade",
        )
    return (
        "Long-haul",
        "Q-Flex/Q-Max (~210,000-266,000cbm) - built for exactly this kind of ultra-long-haul volume, where "
        "their larger cargo cuts $/MMBtu shipping cost the most",
    )


METHODOLOGY = (
    "Ranks the curated trade lanes (see /api/map/routes) by estimated netback: each destination's real "
    "World-Bank-derived gas price benchmark, minus a distance-based shipping cost (real terminal "
    "coordinates routed through the Panama Canal or Strait of Hormuz/Malacca where the origin's own "
    "enclosed basin makes a raw great-circle line physically impossible, a standard 174,000cbm cargo, and "
    "a static reference charter rate - not this app's own live freight tightness index, which is unitless; "
    "canal tolls and boil-off are still not priced in) and a typical regasification fee. US-origin routes "
    "additionally show margin over their real Henry-Hub-linked feedgas + tolling cost; no equivalent public "
    "per-country production-cost benchmark exists for the other exporters, so that field is left blank "
    "for them rather than guessed at. Each route is also tagged short-haul (<3,000nm) or long-haul, with a "
    "suitable vessel size/propulsion based on standard LNGC economies-of-scale conventions (not a canal-draft "
    "or berth-feasibility check). This is a structural estimate for comparing lanes, not a trading signal."
)


def _latest_price(session: Session, benchmark: str) -> float | None:
    row = session.scalars(
        select(GasBenchmarkPrice)
        .where(GasBenchmarkPrice.benchmark == benchmark)
        .order_by(GasBenchmarkPrice.period.desc())
    ).first()
    return row.price_usd_per_mmbtu if row else None


def _destination_benchmark(country: str) -> str | None:
    if country in EUROPE_DESTINATIONS:
        return "europe"
    if country in ASIA_DESTINATIONS:
        return "japan_lng"
    return None


def compute_route_profitability(session: Session) -> list[dict]:
    henry_hub = _latest_price(session, "henry_hub")
    dest_prices = {
        "europe": _latest_price(session, "europe"),
        "japan_lng": _latest_price(session, "japan_lng"),
    }

    routes = session.scalars(select(DominantRoute)).all()
    results = []
    for r in routes:
        benchmark = _destination_benchmark(r.destination_country)
        dest_price = dest_prices.get(benchmark) if benchmark else None
        if dest_price is None:
            continue

        distance_nm = sea_route_distance_nm(r.origin_lat, r.origin_lon, r.destination_lat, r.destination_lon)
        one_way_days = distance_nm / (LADEN_SPEED_KNOTS * 24)
        round_trip_days = 2 * one_way_days + PORT_TURNAROUND_DAYS
        freight_cost = BASELINE_CHARTER_RATE_USD_PER_DAY * round_trip_days / CARGO_MMBTU_PER_VOYAGE

        netback_after_shipping = dest_price - freight_cost - REGAS_FEE_USD_PER_MMBTU
        haul_category, suitable_vessel = _haul_and_vessel(distance_nm)

        margin_over_feedgas = None
        if r.origin_country == "United States" and henry_hub is not None:
            origin_cost = henry_hub * US_FEEDGAS_HH_MULTIPLIER + US_TOLLING_FEE_USD_PER_MMBTU
            margin_over_feedgas = netback_after_shipping - origin_cost

        results.append(
            {
                "origin_country": r.origin_country,
                "destination_country": r.destination_country,
                "destination_benchmark": benchmark,
                "destination_price_usd_per_mmbtu": round(dest_price, 2),
                "distance_nm": round(distance_nm),
                "haul_category": haul_category,
                "suitable_vessel_type": suitable_vessel,
                "estimated_freight_cost_usd_per_mmbtu": round(freight_cost, 2),
                "netback_after_shipping_usd_per_mmbtu": round(netback_after_shipping, 2),
                "margin_over_us_feedgas_usd_per_mmbtu": (
                    round(margin_over_feedgas, 2) if margin_over_feedgas is not None else None
                ),
                "route_note": r.note,
                "route_source": r.source,
            }
        )

    results.sort(key=lambda x: x["netback_after_shipping_usd_per_mmbtu"], reverse=True)
    return results
