from fastapi import APIRouter
from sqlalchemy import func, select

from app.analytics.port_activity import vessels_currently_in_port
from app.analytics.route_profitability import METHODOLOGY as ROUTE_PROFITABILITY_METHODOLOGY
from app.analytics.route_profitability import compute_route_profitability
from app.config import AIS_API_KEY
from app.db import get_session
from app.models import DominantRoute, Terminal, VesselPosition
from app.sources import portwatch

router = APIRouter()

AIS_SOURCE_NOTE = (
    "AISstream.io (free) - terrestrial AIS receivers only, ~40nm/75km range from shore. Vessels mid-ocean "
    "are structurally invisible to this or any other free AIS source (satellite AIS is paid-only) - this is a "
    "partial, coastal-biased view of the fleet, not the complete global picture."
)


@router.get("/routes")
def dominant_routes():
    """Curated major LNG trade lanes for the map's arrow overlay."""
    session = get_session()
    try:
        rows = session.scalars(
            select(DominantRoute).order_by(DominantRoute.annual_voyages.desc().nullslast())
        ).all()
        return {
            "source": "Two routes cited to IGU World LNG Report 2026's 2025 voyage counts; the rest are "
            "estimated from known export capacity and buyer relationships - see each route's note",
            "routes": [
                {
                    "origin_country": r.origin_country,
                    "origin_lat": r.origin_lat,
                    "origin_lon": r.origin_lon,
                    "destination_country": r.destination_country,
                    "destination_lat": r.destination_lat,
                    "destination_lon": r.destination_lon,
                    "annual_voyages": r.annual_voyages,
                    "volume_bcm_per_year": r.volume_bcm_per_year,
                    "note": r.note,
                    "source": r.source,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/vessels")
def vessel_positions():
    """Latest known position + inferred state for every LNG carrier currently
    visible via free AIS coverage. Empty (or sparse) until AIS_API_KEY is set
    and the ingestor has been running for a while."""
    session = get_session()
    try:
        rows = session.scalars(select(VesselPosition)).all()
        return {
            "source": AIS_SOURCE_NOTE,
            "ais_configured": bool(AIS_API_KEY),
            "vessels": [
                {
                    "imo": r.imo,
                    "name": r.name,
                    "latitude": r.latitude,
                    "longitude": r.longitude,
                    "speed_over_ground_knots": r.speed_over_ground_knots,
                    "navigational_status": r.navigational_status,
                    "draught_m": r.draught_m,
                    "inferred_state": r.inferred_state,
                    "destination": r.destination,
                    "observed_at": r.observed_at.isoformat(),
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/fleet-summary")
def fleet_summary():
    """Counts of currently-visible vessels by inferred state (laden / ballast
    / idle / underway-unclassified) - a partial snapshot, see AIS_SOURCE_NOTE."""
    session = get_session()
    try:
        rows = session.execute(
            select(VesselPosition.inferred_state, func.count()).group_by(VesselPosition.inferred_state)
        ).all()
        counts = {state or "unknown": count for state, count in rows}
        return {
            "source": AIS_SOURCE_NOTE,
            "ais_configured": bool(AIS_API_KEY),
            "total_visible": sum(counts.values()),
            "counts": counts,
        }
    finally:
        session.close()


@router.get("/ports-overview")
def ports_overview():
    """Per-terminal snapshot modeled on tanker-tracking sites' "ports" pages
    (e.g. terminal / country / type / vessels-in-port-now), built from our
    own AIS-derived PortVisitEvent log - "in port" here means the vessel's
    own latest recorded event at that terminal is an arrival with no
    departure yet. This is the single source of truth for both the ports
    table and its congestion heatmap on the frontend (previously a separate
    /congestion endpoint computed its own anchor/moor-proximity figure;
    retired in favor of this one number so the map always matches the
    table). Same free-AIS coastal-coverage limits apply - see
    AIS_SOURCE_NOTE.

    Also blends in IMF PortWatch's free daily port-activity feed (see
    app/sources/portwatch.py) - a real, much more complete source for
    vessel-call traffic than our own limited free AIS coverage, though
    not LNG-specific (see PORTWATCH_METHODOLOGY). This is a genuinely
    different, complementary signal to vessels_in_port, not a replacement
    for it - both are surfaced side by side, not merged into one number."""
    session = get_session()
    try:
        terminals = session.scalars(select(Terminal).order_by(Terminal.name)).all()
        in_port = vessels_currently_in_port(session)
        congestion_stats = portwatch.congestion_by_portid(session)
        portwatch_stats = portwatch.recent_stats_by_portid(session)

        rows = []
        for t in terminals:
            vessels = sorted(in_port.get(t.name, []), key=lambda v: v["since"], reverse=True)
            mapping = portwatch.TERMINAL_TO_PORTWATCH.get(t.name)
            pw = portwatch_stats.get(mapping[0]) if mapping else None
            cg = congestion_stats.get(mapping[0]) if mapping else None
            rows.append(
                {
                    "terminal_name": t.name,
                    "country": t.country,
                    "operator": t.operator,
                    "facility_type": t.facility_type,  # "liquefaction" | "regasification"
                    "capacity_mtpa": t.capacity_mtpa,
                    "import_capacity_mtpa": t.capacity_mtpa if t.facility_type == "regasification" else None,
                    "export_capacity_mtpa": t.capacity_mtpa if t.facility_type == "liquefaction" else None,
                    "latitude": t.latitude,
                    "longitude": t.longitude,
                    "vessels_in_port": len(vessels),
                    "vessels": [
                        {
                            "imo": v["imo"],
                            "vessel_name": v["vessel_name"],
                            "since": v["since"].isoformat(),
                            "state": v["state"],
                        }
                        for v in vessels
                    ],
                    "portwatch_matched_port": f"{mapping[1]}, {mapping[2]}" if mapping else None,
                    # 7-day rolling average tanker port calls - the map's congestion signal (see
                    # portwatch.congestion_by_portid for why this, not a literal live vessel count).
                    "portwatch_congestion_7d": cg["avg_daily_tanker_calls"] if cg else None,
                    "portwatch_avg_daily_tanker_calls": pw["avg_daily_tanker_calls"] if pw else None,
                    "portwatch_import_tanker_tons_30d": pw["import_tanker_tons"] if pw else None,
                    "portwatch_export_tanker_tons_30d": pw["export_tanker_tons"] if pw else None,
                    "portwatch_as_of": pw["as_of"] if pw else None,
                }
            )
        rows.sort(key=lambda r: r["vessels_in_port"], reverse=True)

        summary = {
            "lng_export_terminals": sum(1 for t in terminals if t.facility_type == "liquefaction"),
            "lng_import_terminals": sum(1 for t in terminals if t.facility_type == "regasification"),
            "vessels_in_port_now": sum(r["vessels_in_port"] for r in rows),
        }
        return {
            "source": AIS_SOURCE_NOTE,
            "portwatch_methodology": portwatch.METHODOLOGY,
            "summary": summary,
            "terminals": rows,
        }
    finally:
        session.close()


@router.get("/route-profitability")
def route_profitability():
    """Ranks the curated trade lanes by estimated netback economics - see
    app/analytics/route_profitability.py for the full methodology and its
    caveats (this is a structural distance/benchmark-price estimate, not a
    market quote)."""
    session = get_session()
    try:
        return {
            "methodology": ROUTE_PROFITABILITY_METHODOLOGY,
            "routes": compute_route_profitability(session),
        }
    finally:
        session.close()
