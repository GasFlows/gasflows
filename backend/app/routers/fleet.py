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

from app.analytics.freight_model import fleet_size_for_year
from app.analytics.port_activity import latest_event_by_imo
from app.config import AIS_API_KEY
from app.db import get_session
from app.models import LngVessel, OrderbookEntry, VesselPosition
from app.sources import orderbook_seed
from app.sources.ais import load_fleet_lookup, normalize_name

router = APIRouter()

SOURCE_NOTE = (
    "Fleet reference: IGU World LNG Report 2026 (Appendix 3, ~800 vessels, large oceangoing LNGCs only - "
    "small-scale/regional carriers below the report's inclusion threshold aren't listed). Live position, "
    "laden/ballast/idle state and last known port activity are AIS-derived (AISstream.io, free terrestrial "
    "receivers only, ~40nm/75km from shore) - most of the fleet is invisible at any given moment simply "
    "because most of a voyage is spent mid-ocean, not because of a data gap here."
)

ORDERBOOK_SOURCE_NOTE = (
    "IGU World LNG Report 2026, Section 6.4 (LNG Orderbook), end-2025 - a curated annual snapshot (301 vessels "
    "under construction), not a live feed; refreshed manually against next year's report. These same "
    "by-delivery-year figures are what the Fundamentals page's freight tightness index uses to project fleet "
    "supply in upcoming years, netted against today's fleet aging past a 35-year retirement assumption - see "
    "that panel's methodology note."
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


@router.get("/orderbook")
def orderbook():
    session = get_session()
    try:
        entries = session.scalars(select(OrderbookEntry).order_by(OrderbookEntry.category, OrderbookEntry.label)).all()
        by_category: dict[str, list[dict]] = {}
        for e in entries:
            by_category.setdefault(e.category, []).append(
                {"label": e.label, "vessel_count": e.vessel_count, "note": e.note}
            )
        # by_delivery_year sorts numerically, not alphabetically ("2031" < "2026" as strings)
        if "by_delivery_year" in by_category:
            by_category["by_delivery_year"].sort(key=lambda r: int(r["label"]))
        for cat in ("by_propulsion", "by_shipbuilder", "notable_order"):
            if cat in by_category:
                by_category[cat].sort(key=lambda r: r["vessel_count"], reverse=True)

        total = sum(r["vessel_count"] for r in by_category.get("by_delivery_year", []))
        current_year = datetime.utcnow().year
        projected_fleet_size = {
            year: round(fleet_size_for_year(session, year))
            for year in sorted(orderbook_seed.delivery_schedule())
            if year >= current_year
        }

        return {
            "source": ORDERBOOK_SOURCE_NOTE,
            "as_of": entries[0].as_of.isoformat() if entries else None,
            "total_vessels": total,
            "by_delivery_year": by_category.get("by_delivery_year", []),
            "by_propulsion": by_category.get("by_propulsion", []),
            "by_shipbuilder": by_category.get("by_shipbuilder", []),
            "notable_orders": by_category.get("notable_order", []),
            "projected_fleet_size": projected_fleet_size,
        }
    finally:
        session.close()
