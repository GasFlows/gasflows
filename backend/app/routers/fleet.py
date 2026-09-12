"""Full LNG fleet reference list (IGU World LNG Report 2026), enriched with
whatever else we can attribute to a specific vessel by IMO - the one
reliable join key across our tables (see app/sources/ais.py's docstring on
why matching by name alone is risky).

Charter fixtures and vessel value transactions are deliberately NOT joined
in here even though both tables carry a vessel_name field: those names are
free-text from press releases (single names, "A / B" rename pairs, "X
(renamed Y)", multi-vessel averages like "SK Summit / SK Supreme / ...") and
matching them back to a specific IMO would repeat the exact kind of fragile
name-matching that caused the AIS collision bug fixed earlier - see the
Charter Rates and Vessel Values panels for that data instead.
"""

from datetime import datetime

from fastapi import APIRouter
from sqlalchemy import select

from app.analytics.port_activity import latest_event_by_imo
from app.config import AIS_API_KEY
from app.db import get_session
from app.models import LngVessel, VesselPosition
from app.sources.ais import load_fleet_lookup, normalize_name

router = APIRouter()

SOURCE_NOTE = (
    "Fleet reference: IGU World LNG Report 2026 (Appendix 3, ~800 vessels, large oceangoing LNGCs only - "
    "small-scale/regional carriers below the report's inclusion threshold aren't listed). Live position, "
    "laden/ballast/idle state and last known port activity are AIS-derived (AISstream.io, free terrestrial "
    "receivers only, ~40nm/75km from shore) - most of the fleet is invisible at any given moment simply "
    "because most of a voyage is spent mid-ocean, not because of a data gap here."
)


@router.get("/vessels")
def vessels():
    session = get_session()
    try:
        fleet = session.scalars(select(LngVessel).order_by(LngVessel.name)).all()
        positions = {p.imo: p for p in session.scalars(select(VesselPosition)).all()}
        last_events = latest_event_by_imo(session)
        fleet_lookup = load_fleet_lookup(session)  # normalized name -> list of candidates, for the ambiguity flag

        current_year = datetime.utcnow().year
        rows = []
        for v in fleet:
            pos = positions.get(v.imo)
            evt = last_events.get(v.imo)
            candidates = fleet_lookup.get(normalize_name(v.name), [])

            rows.append(
                {
                    "imo": v.imo,
                    "name": v.name,
                    "capacity_cbm": v.capacity_cbm,
                    "vessel_type": v.vessel_type,
                    "propulsion": v.propulsion,
                    "delivery_year": v.delivery_year,
                    "age_years": current_year - v.delivery_year,
                    "name_ambiguous_in_ais": len(candidates) > 1,
                    "position": (
                        {
                            "latitude": pos.latitude,
                            "longitude": pos.longitude,
                            "speed_over_ground_knots": pos.speed_over_ground_knots,
                            "navigational_status": pos.navigational_status,
                            "draught_m": pos.draught_m,
                            "inferred_state": pos.inferred_state,
                            "destination": pos.destination,
                            "observed_at": pos.observed_at.isoformat(),
                        }
                        if pos
                        else None
                    ),
                    "last_port_activity": (
                        {
                            "terminal_name": evt.terminal_name,
                            "country": evt.country,
                            "event_type": evt.event_type,
                            "event_time": evt.event_time.isoformat(),
                            "vessel_state_at_event": evt.vessel_state_at_event,
                        }
                        if evt
                        else None
                    ),
                }
            )

        by_type: dict[str, int] = {}
        by_propulsion: dict[str, int] = {}
        for v in fleet:
            by_type[v.vessel_type] = by_type.get(v.vessel_type, 0) + 1
            by_propulsion[v.propulsion] = by_propulsion.get(v.propulsion, 0) + 1

        summary = {
            "total_vessels": len(fleet),
            "currently_visible": len(positions),
            "avg_age_years": round(sum(current_year - v.delivery_year for v in fleet) / len(fleet), 1) if fleet else None,
            "by_type": dict(sorted(by_type.items(), key=lambda kv: kv[1], reverse=True)),
            "by_propulsion": dict(sorted(by_propulsion.items(), key=lambda kv: kv[1], reverse=True)),
            "ais_configured": bool(AIS_API_KEY),
        }

        return {"source": SOURCE_NOTE, "summary": summary, "vessels": rows}
    finally:
        session.close()
