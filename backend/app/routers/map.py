from fastapi import APIRouter
from sqlalchemy import func, select

from app.analytics.port_activity import compute_route_travel_times
from app.config import AIS_API_KEY
from app.db import get_session
from app.models import DominantRoute, PortVisitEvent, Terminal, VesselPosition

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


@router.get("/congestion")
def congestion():
    """Heatmap data: per-terminal count of currently at-anchor/moored LNG
    carriers nearby (from the latest AIS snapshot) - the most reliable AIS
    use case here since terminals are coastal and well within free AIS
    receiver range, unlike open-ocean transit."""
    session = get_session()
    try:
        terminals = session.scalars(
            select(Terminal).where(Terminal.latitude.is_not(None), Terminal.longitude.is_not(None))
        ).all()
        vessels = session.scalars(
            select(VesselPosition).where(VesselPosition.navigational_status.in_(["at anchor", "moored"]))
        ).all()

        from app.analytics.port_activity import PROXIMITY_THRESHOLD_KM, haversine_km

        points = []
        for t in terminals:
            nearby = [
                v for v in vessels if haversine_km(t.latitude, t.longitude, v.latitude, v.longitude) <= PROXIMITY_THRESHOLD_KM
            ]
            if nearby:
                points.append(
                    {
                        "terminal_name": t.name,
                        "country": t.country,
                        "facility_type": t.facility_type,
                        "latitude": t.latitude,
                        "longitude": t.longitude,
                        "vessels_waiting": len(nearby),
                    }
                )
        points.sort(key=lambda p: p["vessels_waiting"], reverse=True)
        return {"source": AIS_SOURCE_NOTE, "points": points}
    finally:
        session.close()


@router.get("/travel-times")
def travel_times():
    """Average observed transit time between terminal pairs, derived from
    matched AIS departure/arrival events for the same vessel. Needs the AIS
    pipeline to have been running for at least as long as a typical LNG
    voyage (1-4 weeks) before any pairs will have data - empty results early
    on are expected, not a bug."""
    session = get_session()
    try:
        results = compute_route_travel_times(session)
        total_events = session.scalar(select(func.count()).select_from(PortVisitEvent))
        return {
            "source": AIS_SOURCE_NOTE,
            "total_port_visit_events_recorded": total_events,
            "routes": results,
        }
    finally:
        session.close()
