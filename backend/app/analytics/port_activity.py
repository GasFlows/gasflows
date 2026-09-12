"""Derives port arrival/departure events from AIS vessel positions, and
travel times between terminals from consecutive events for the same vessel.

Both are necessarily slow-building: a vessel has to be freshly observed
near a terminal (within free AIS's coastal coverage - see
app/sources/ais.py) for an event to exist at all, and a travel time needs
BOTH a departure and a later arrival for the same ship, which for an LNG
carrier's multi-week voyage means this needs the ingestion pipeline running
for a while before results are meaningful. Empty results early on are
expected, not a bug.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PortVisitEvent, Terminal, VesselPosition

# Designated waiting anchorages are often noticeably further offshore than
# the terminal itself (observed empirically: several real anchored LNGCs
# sat 35-48km from their obvious nearest terminal, just outside an earlier
# 30km cutoff) - widened to 50km to capture those without being so loose it
# starts attributing vessels to the wrong terminal in busy multi-terminal
# regions.
PROXIMITY_THRESHOLD_KM = 50.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _nearest_terminal(lat: float, lon: float, terminals: list[Terminal]) -> Terminal | None:
    best, best_dist = None, PROXIMITY_THRESHOLD_KM
    for t in terminals:
        d = haversine_km(lat, lon, t.latitude, t.longitude)
        if d <= best_dist:
            best, best_dist = t, d
    return best


def detect_port_visits(session: Session) -> int:
    terminals = session.scalars(
        select(Terminal).where(Terminal.latitude.is_not(None), Terminal.longitude.is_not(None))
    ).all()
    if not terminals:
        return 0

    positions = session.scalars(select(VesselPosition)).all()
    new_events = 0

    for pos in positions:
        nearest = _nearest_terminal(pos.latitude, pos.longitude, terminals)

        last_event = session.scalars(
            select(PortVisitEvent)
            .where(PortVisitEvent.imo == pos.imo)
            .order_by(PortVisitEvent.event_time.desc())
            .limit(1)
        ).first()
        currently_at = last_event.terminal_name if (last_event and last_event.event_type == "arrival") else None

        if nearest and nearest.name != currently_at:
            if currently_at:
                session.add(
                    PortVisitEvent(
                        imo=pos.imo,
                        vessel_name=pos.name,
                        terminal_name=currently_at,
                        country=last_event.country,
                        event_type="departure",
                        event_time=pos.observed_at,
                        vessel_state_at_event=pos.inferred_state,
                    )
                )
                new_events += 1
            session.add(
                PortVisitEvent(
                    imo=pos.imo,
                    vessel_name=pos.name,
                    terminal_name=nearest.name,
                    country=nearest.country,
                    event_type="arrival",
                    event_time=pos.observed_at,
                    vessel_state_at_event=pos.inferred_state,
                )
            )
            new_events += 1
        elif not nearest and currently_at:
            session.add(
                PortVisitEvent(
                    imo=pos.imo,
                    vessel_name=pos.name,
                    terminal_name=currently_at,
                    country=last_event.country,
                    event_type="departure",
                    event_time=pos.observed_at,
                    vessel_state_at_event=pos.inferred_state,
                )
            )
            new_events += 1

    session.commit()
    return new_events


def latest_event_by_imo(session: Session) -> dict[str, PortVisitEvent]:
    """Each vessel's single most recent PortVisitEvent, regardless of type -
    the basis for both vessels_currently_in_port (filtered to arrivals) and
    the fleet page's "last known activity" column (every vessel that has
    ever been observed near a tracked terminal, arrival or departure)."""
    events = session.scalars(select(PortVisitEvent).order_by(PortVisitEvent.imo, PortVisitEvent.event_time)).all()
    latest_by_imo: dict[str, PortVisitEvent] = {}
    for e in events:
        latest_by_imo[e.imo] = e  # ordered ascending per imo, so the last write is the latest event
    return latest_by_imo


def vessels_currently_in_port(session: Session) -> dict[str, list[dict]]:
    """Terminal name -> vessels currently there, i.e. each vessel's single
    most recent PortVisitEvent (across all terminals) is an arrival that
    hasn't been followed by a departure yet - the same "currently_at" logic
    detect_port_visits() uses per-vessel, exposed here grouped by terminal
    for the ports overview."""
    in_port: dict[str, list[dict]] = {}
    for e in latest_event_by_imo(session).values():
        if e.event_type == "arrival":
            in_port.setdefault(e.terminal_name, []).append(
                {
                    "imo": e.imo,
                    "vessel_name": e.vessel_name,
                    "since": e.event_time,
                    "state": e.vessel_state_at_event,
                }
            )
    return in_port


def compute_route_travel_times(session: Session) -> list[dict]:
    """Average transit time between terminal pairs, from matched
    departure->arrival event pairs for the same vessel."""
    events = session.scalars(select(PortVisitEvent).order_by(PortVisitEvent.imo, PortVisitEvent.event_time)).all()

    durations: dict[tuple[str, str], list[float]] = {}
    by_imo: dict[str, list[PortVisitEvent]] = {}
    for e in events:
        by_imo.setdefault(e.imo, []).append(e)

    for imo_events in by_imo.values():
        for i in range(len(imo_events) - 1):
            dep, arr = imo_events[i], imo_events[i + 1]
            if dep.event_type == "departure" and arr.event_type == "arrival" and dep.terminal_name != arr.terminal_name:
                days = (arr.event_time - dep.event_time).total_seconds() / 86400
                if 0.5 <= days <= 90:  # sanity bounds - discard obviously-bad matches
                    key = (dep.terminal_name, arr.terminal_name)
                    durations.setdefault(key, []).append(days)

    results = []
    for (origin, destination), days_list in durations.items():
        results.append(
            {
                "origin_terminal": origin,
                "destination_terminal": destination,
                "avg_days": round(sum(days_list) / len(days_list), 1),
                "sample_count": len(days_list),
            }
        )
    results.sort(key=lambda r: r["sample_count"], reverse=True)
    return results
