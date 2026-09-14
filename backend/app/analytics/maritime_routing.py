"""Shared sea-route distance/waypoint routing, used by both the curated
route-profitability ranking (analytics/route_profitability.py) and the
free-form route calculator (analytics/route_calculator.py).

A pure great-circle line between two ports routinely cuts straight through
a continent whenever either port sits in a basin that's only reachable via
a specific strait or canal - not a hypothetical edge case: Sabine Pass ->
Tokyo's great circle runs through Ohio, Idaho and coastal Canada, and
Qatar -> Tokyo's runs through Iran, Afghanistan and the Gobi Desert
(confirmed by sampling points along each line - this is what
route_profitability.py's sea_route_distance_nm was originally written to
fix). This module routes each enclosed/semi-enclosed basin through its real
gateway chokepoint(s) instead of a straight line.

This is a hand-verified set of corridors for the basins actually reached by
this app's terminal list (Gulf of Mexico, Persian Gulf, Red Sea,
Mediterranean) - not a general-purpose maritime router. Any route added
from/to a basin not covered here should be checked the same way (sample
points along its great circle and confirm none of them land on a
continent) before being trusted; see git history for the original bug this
approach fixed - a first pass at this same generalization also missed that
Nigeria/Trinidad -> Mediterranean-Spain routes' "direct" great circle
crossed Algeria/Spain (only caught once every destination was checked
against real basin membership instead of spot-checked by eye).
"""

from __future__ import annotations

import math

from app.analytics.port_activity import haversine_km

# Real chokepoint coordinates (approximate centerline of each passage).
FLORIDA_STRAITS = (24.5, -81.8)
PANAMA_ATLANTIC_ENTRANCE = (9.35, -79.9)
PANAMA_PACIFIC_ENTRANCE = (8.94, -79.57)
PANAMA_CANAL_TRANSIT_NM = 43.0  # Gatun Lake + locks - not open-water sailing, so not a great-circle leg
STRAIT_OF_HORMUZ = (26.5, 56.25)
STRAIT_OF_MALACCA = (1.43, 103.8)
# A straight line from Hormuz to Bab-el-Mandeb cuts directly across the
# Arabian Peninsula (Saudi Arabia/Yemen's interior) - this waypoint, off
# Oman's southern coast in the open Arabian Sea, routes around it instead.
ARABIAN_SEA_WAYPOINT = (12.0, 55.0)
BAB_EL_MANDEB = (12.6, 43.4)
SUEZ_SOUTH = (29.9, 32.55)  # Gulf of Suez / Red Sea side
SUEZ_NORTH = (31.3, 32.3)  # Port Said / Mediterranean side
SUEZ_CANAL_TRANSIT_NM = 87.0  # ~120nm canal + approaches, not open water
GIBRALTAR = (35.95, -5.6)

# (lat_min, lat_max, lon_min, lon_max) boxes for basins reached by this
# app's terminal list that need chokepoint routing to reach open ocean.
GULF_OF_MEXICO_BOX = (17.0, 31.0, -98.0, -80.5)
PERSIAN_GULF_BOX = (23.0, 30.5, 47.0, 57.0)
RED_SEA_BOX = (12.0, 30.0, 32.0, 44.0)
MEDITERRANEAN_BOX = (30.0, 46.0, -6.0, 36.5)

# Real published (approximate) LNG-carrier canal tolls per transit, for a
# reference ~174,000cbm carrier - both the Panama Canal Authority and Suez
# Canal Authority toll LNG vessels on a tonnage basis with a wide real-world
# range (Panama's drought-driven slot auctions pushed premiums well over
# $1M/transit in 2023-24). These are normal-conditions approximations, not
# quotes, and scale linearly with vessel size in route_calculator.py.
PANAMA_TOLL_USD_REFERENCE = 350_000.0
SUEZ_TOLL_USD_REFERENCE = 400_000.0
REFERENCE_CARGO_CBM = 174_000.0

CANAL_TRANSIT_NM = {"panama": PANAMA_CANAL_TRANSIT_NM, "suez": SUEZ_CANAL_TRANSIT_NM}
CANAL_TOLL_USD_REFERENCE = {"panama": PANAMA_TOLL_USD_REFERENCE, "suez": SUEZ_TOLL_USD_REFERENCE}

# Leg overrides are keyed by frozenset({point_a, point_b}) so a leg between
# two chokepoints is recognized regardless of which corridor function or
# direction produced it. "rhumb" replaces the great-circle formula with the
# loxodromic one (see _rhumb_line_nm); "panama"/"suez" replace it entirely
# with the fixed canal-transit length above, since that leg is a real
# geographic distance but the canal itself isn't open water a great circle
# formula means anything for.
_CANAL_LEG_OVERRIDES = {
    frozenset((PANAMA_ATLANTIC_ENTRANCE, PANAMA_PACIFIC_ENTRANCE)): "panama",
    frozenset((SUEZ_NORTH, SUEZ_SOUTH)): "suez",
}


def _in_box(lat: float, lon: float, box: tuple[float, float, float, float]) -> bool:
    lat_min, lat_max, lon_min, lon_max = box
    return lat_min <= lat <= lat_max and lon_min <= lon <= lon_max


def _basin(lat: float, lon: float) -> str:
    if _in_box(lat, lon, GULF_OF_MEXICO_BOX):
        return "gulf_of_mexico"
    if _in_box(lat, lon, PERSIAN_GULF_BOX):
        return "persian_gulf"
    if _in_box(lat, lon, RED_SEA_BOX):
        return "red_sea"
    if _in_box(lat, lon, MEDITERRANEAN_BOX):
        return "mediterranean"
    return "open_ocean"


def _gc_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    return haversine_km(lat1, lon1, lat2, lon2) / 1.852


def _rhumb_line_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Constant-bearing (loxodromic) distance - used only for the leg out of
    Panama's Pacific side toward East Asia, where the great-circle path
    bulges far enough north to cross North America; a real ship sails a
    track closer to this one for exactly that reason. Always slightly
    longer than the great circle, which is realistic (ships don't sail a
    mathematically ideal great circle across an entire open ocean either)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = phi2 - phi1
    dlon = math.radians(lon2 - lon1)
    if dlon > math.pi:
        dlon -= 2 * math.pi
    elif dlon < -math.pi:
        dlon += 2 * math.pi
    dpsi = math.log(math.tan(math.pi / 4 + phi2 / 2) / math.tan(math.pi / 4 + phi1 / 2))
    q = dphi / dpsi if abs(dpsi) > 1e-12 else math.cos(phi1)
    earth_radius_km = 6371.0
    return math.sqrt(dphi**2 + (q * dlon) ** 2) * earth_radius_km / 1.852


def _exit_gulf_of_mexico(lat, lon, dest_lat, dest_lon, dest_basin, dest_lon_raw):
    points = [(lat, lon)]
    overrides: dict = {}
    if dest_basin == "mediterranean":
        points += [FLORIDA_STRAITS, GIBRALTAR]
    elif dest_basin in ("persian_gulf", "red_sea"):
        points += [FLORIDA_STRAITS, GIBRALTAR, SUEZ_NORTH, SUEZ_SOUTH, BAB_EL_MANDEB]
        if dest_basin == "persian_gulf":
            points += [ARABIAN_SEA_WAYPOINT, STRAIT_OF_HORMUZ]
    elif -30.0 <= dest_lon_raw <= 75.0:
        # Atlantic-facing destination (Europe/West Africa): out via the
        # Straits of Florida, then a normal transatlantic crossing.
        points.append(FLORIDA_STRAITS)
    else:
        # Pacific-facing destination (East Asia): via the Panama Canal, then
        # a rhumb line across the Pacific (see _rhumb_line_nm).
        points += [PANAMA_ATLANTIC_ENTRANCE, PANAMA_PACIFIC_ENTRANCE]
        points.append((dest_lat, dest_lon))
        overrides[frozenset((PANAMA_PACIFIC_ENTRANCE, (dest_lat, dest_lon)))] = "rhumb"
        return points, overrides
    points.append((dest_lat, dest_lon))
    return points, overrides


def _exit_persian_gulf(lat, lon, dest_lat, dest_lon, dest_basin, dest_lon_raw):
    points = [(lat, lon), STRAIT_OF_HORMUZ]
    if dest_basin in ("mediterranean", "gulf_of_mexico") or (dest_basin == "open_ocean" and dest_lon_raw < 45.0):
        # Bound for Europe/the Atlantic: back out via the Red Sea and Suez
        # rather than the great circle's overland path through Iran/Arabia.
        points += [ARABIAN_SEA_WAYPOINT, BAB_EL_MANDEB, SUEZ_SOUTH, SUEZ_NORTH]
        if dest_basin == "gulf_of_mexico":
            points += [GIBRALTAR, FLORIDA_STRAITS]
        elif dest_basin != "mediterranean":
            points.append(GIBRALTAR)
    elif dest_lon_raw > 90.0:
        # East/Southeast Asia destination: via Malacca, instead of the great
        # circle's overland path through Central Asia/western China.
        points.append(STRAIT_OF_MALACCA)
    # else: India/Pakistan/direct Arabian Sea destination - Hormuz alone is
    # enough, no further chokepoint needed.
    points.append((dest_lat, dest_lon))
    return points, {}


def _exit_red_sea(lat, lon, dest_lat, dest_lon, dest_basin, dest_lon_raw):
    points = [(lat, lon)]
    if dest_basin == "mediterranean":
        points.append(SUEZ_NORTH)
    else:
        points.append(BAB_EL_MANDEB)
        if dest_basin == "persian_gulf":
            points += [ARABIAN_SEA_WAYPOINT, STRAIT_OF_HORMUZ]
        elif dest_basin == "gulf_of_mexico":
            points += [GIBRALTAR, FLORIDA_STRAITS]
        elif dest_basin == "open_ocean" and dest_lon_raw > 90.0:
            points.append(STRAIT_OF_MALACCA)
    points.append((dest_lat, dest_lon))
    return points, {}


def _exit_mediterranean(lat, lon, dest_lat, dest_lon, dest_basin, dest_lon_raw):
    points = [(lat, lon)]
    if dest_basin in ("persian_gulf", "red_sea") or (dest_basin == "open_ocean" and dest_lon_raw > 45.0):
        points += [SUEZ_NORTH, SUEZ_SOUTH, BAB_EL_MANDEB]
        if dest_basin == "persian_gulf":
            points += [ARABIAN_SEA_WAYPOINT, STRAIT_OF_HORMUZ]
    else:
        points.append(GIBRALTAR)
        if dest_basin == "gulf_of_mexico":
            points.append(FLORIDA_STRAITS)
    points.append((dest_lat, dest_lon))
    return points, {}


def _apply_canal_overrides(points: list, overrides: dict) -> dict:
    """Adds a canal-transit override for any consecutive pair in `points`
    that's actually one of the known canal endpoint pairs - as opposed to
    blanket-merging the full _CANAL_LEG_OVERRIDES table, which would mark a
    canal "used" even on a route whose waypoint chain never visits it."""
    merged = dict(overrides)
    for (lat1, lon1), (lat2, lon2) in zip(points, points[1:]):
        key = frozenset(((lat1, lon1), (lat2, lon2)))
        if key in _CANAL_LEG_OVERRIDES:
            merged[key] = _CANAL_LEG_OVERRIDES[key]
    return merged


_EXIT_FUNCS = {
    "gulf_of_mexico": _exit_gulf_of_mexico,
    "persian_gulf": _exit_persian_gulf,
    "red_sea": _exit_red_sea,
    "mediterranean": _exit_mediterranean,
}


def route_waypoints(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float):
    """Returns (waypoints, leg_overrides): waypoints is an ordered list of
    (lat, lon) pairs from origin to destination inclusive. leg_overrides
    maps frozenset({point_a, point_b}) -> "rhumb" | "panama" | "suez" for
    any leg between consecutive waypoints that should NOT be measured as a
    plain great circle (see route_distance_nm)."""
    origin_basin = _basin(origin_lat, origin_lon)
    dest_basin = _basin(dest_lat, dest_lon)

    if origin_basin != "open_ocean":
        exit_fn = _EXIT_FUNCS[origin_basin]
        points, overrides = exit_fn(origin_lat, origin_lon, dest_lat, dest_lon, dest_basin, dest_lon)
        return points, _apply_canal_overrides(points, overrides)

    if dest_basin != "open_ocean":
        # Mirror: work out the corridor as if sailing FROM the destination's
        # basin TO this origin, then reverse it - keeps the corridor logic
        # above one-directional instead of duplicating it both ways.
        exit_fn = _EXIT_FUNCS[dest_basin]
        points, overrides = exit_fn(dest_lat, dest_lon, origin_lat, origin_lon, origin_basin, origin_lon)
        points = list(reversed(points))
        return points, _apply_canal_overrides(points, overrides)

    return [(origin_lat, origin_lon), (dest_lat, dest_lon)], {}


def canals_used(leg_overrides: dict) -> list[str]:
    return sorted({kind for kind in leg_overrides.values() if kind in CANAL_TRANSIT_NM})


def route_distance_nm(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float) -> float:
    """Total routed sea distance in nautical miles, including canal transit
    legs (Panama/Suez) at their real (non-open-water) length."""
    points, overrides = route_waypoints(origin_lat, origin_lon, dest_lat, dest_lon)
    total = 0.0
    for (lat1, lon1), (lat2, lon2) in zip(points, points[1:]):
        kind = overrides.get(frozenset(((lat1, lon1), (lat2, lon2))))
        if kind == "rhumb":
            total += _rhumb_line_nm(lat1, lon1, lat2, lon2)
        elif kind in CANAL_TRANSIT_NM:
            total += CANAL_TRANSIT_NM[kind]
        else:
            total += _gc_nm(lat1, lon1, lat2, lon2)
    return total


# Kept as the original name for backward compatibility with existing callers.
def sea_route_distance_nm(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float) -> float:
    return route_distance_nm(origin_lat, origin_lon, dest_lat, dest_lon)


def _gc_interpolate(lat1: float, lon1: float, lat2: float, lon2: float, segments: int) -> list[tuple[float, float]]:
    """Points along the great circle between two points, via spherical
    linear interpolation (slerp) - NOT the same as linearly interpolating
    lat/lon, which is only valid for a rhumb line. Used so a map drawing
    straight segments between these points renders the same curved path
    the distance was actually computed from, instead of a Mercator-straight
    rhumb line that only coincidentally matches a great circle along the
    equator or a meridian."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    lam1, lam2 = math.radians(lon1), math.radians(lon2)
    angular_dist = 2 * math.asin(
        math.sqrt(math.sin((phi2 - phi1) / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin((lam2 - lam1) / 2) ** 2)
    )
    if angular_dist < 1e-12:
        return [(lat1, lon1)]
    points = []
    for i in range(segments + 1):
        f = i / segments
        a = math.sin((1 - f) * angular_dist) / math.sin(angular_dist)
        b = math.sin(f * angular_dist) / math.sin(angular_dist)
        x = a * math.cos(phi1) * math.cos(lam1) + b * math.cos(phi2) * math.cos(lam2)
        y = a * math.cos(phi1) * math.sin(lam1) + b * math.cos(phi2) * math.sin(lam2)
        z = a * math.sin(phi1) + b * math.sin(phi2)
        lat = math.atan2(z, math.sqrt(x * x + y * y))
        lon = math.atan2(y, x)
        points.append((math.degrees(lat), math.degrees(lon)))
    return points


def _rhumb_interpolate(lat1: float, lon1: float, lat2: float, lon2: float, segments: int) -> list[tuple[float, float]]:
    """Points along a rhumb line - unlike the great circle above, this DOES
    match what a straight Leaflet Polyline segment already draws in Web
    Mercator, so it's included for consistency/explicitness rather than to
    fix a rendering mismatch."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dlon = math.radians(lon2 - lon1)
    if dlon > math.pi:
        dlon -= 2 * math.pi
    elif dlon < -math.pi:
        dlon += 2 * math.pi
    points = []
    for i in range(segments + 1):
        f = i / segments
        phi = phi1 + f * (phi2 - phi1)
        lam = math.radians(lon1) + f * dlon
        points.append((math.degrees(phi), (math.degrees(lam) + 540) % 360 - 180))
    return points


_PATH_SEGMENTS_PER_LEG = 24


def route_path(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float) -> list[tuple[float, float]]:
    """A dense list of (lat, lon) points tracing the actual routed path -
    great-circle-interpolated for a plain leg, rhumb-interpolated for the
    one leg measured that way, and just its two endpoints for a canal
    transit (too short, and not open water, for either formula to mean
    anything). Meant for map rendering: a Leaflet Polyline drawn through
    these points matches the curved path route_distance_nm actually
    measured, instead of the misleadingly straight chord you'd get from
    connecting route_waypoints()'s sparse chokepoints directly."""
    waypoints, overrides = route_waypoints(origin_lat, origin_lon, dest_lat, dest_lon)
    path: list[tuple[float, float]] = []
    for (lat1, lon1), (lat2, lon2) in zip(waypoints, waypoints[1:]):
        kind = overrides.get(frozenset(((lat1, lon1), (lat2, lon2))))
        if kind in CANAL_TRANSIT_NM:
            leg_points = [(lat1, lon1), (lat2, lon2)]
        elif kind == "rhumb":
            leg_points = _rhumb_interpolate(lat1, lon1, lat2, lon2, _PATH_SEGMENTS_PER_LEG)
        else:
            leg_points = _gc_interpolate(lat1, lon1, lat2, lon2, _PATH_SEGMENTS_PER_LEG)
        path.extend(leg_points if not path else leg_points[1:])
    return path
