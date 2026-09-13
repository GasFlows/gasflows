"""Real-time AIS ingestion for LNG carrier positions, via AISstream.io
(free, wss://stream.aisstream.io/v0/stream - see https://aisstream.io).

Two structural limitations, not implementation bugs:

1. **Coverage is terrestrial-only.** AISstream aggregates shore-based VHF
   AIS receivers (~40nm/~75km range each). Vessels mid-ocean - which for
   an LNG carrier is most of a voyage - are simply invisible to it or any
   other free AIS source; true global real-time tracking is a paid-only
   capability (satellite AIS: Spire, exactEarth, ORBCOMM). This means the
   "current fleet" this module sees is a partial, coastal-biased sample:
   vessels near a port, in a strait, or hugging a coastline, not vessels
   mid-Pacific or mid-Atlantic. The map UI must say this, not just this
   comment.

2. **No AIS field identifies "LNG carrier" specifically.** The ship-type
   code (in ShipStaticData) only distinguishes broad hazard categories
   within "tanker" (codes 80-89, per ITU-R M.1371) - LPG, LNG, oil, and
   chemical tankers are indistinguishable by code alone. This module
   instead matches each contact's broadcast ship name against
   app/data/lng_fleet.json (IGU's ~800-vessel fleet register) - see
   app/sources/lng_fleet_seed.py.

Laden/ballast inference is a best-effort heuristic, not authoritative: AIS's
"static draught" field is meant to be updated by the crew per voyage but
often isn't, and there is no universal empty-vs-laden draught reference
per vessel here - a single depth threshold (10.0m) is used across almost
all conventional LNGC classes, which is only approximately right. This is
exactly the kind of inference commercial AIS-analytics vendors charge for;
free data does not support doing it precisely.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone

import websockets

from app.config import AIS_API_KEY
from app.db import get_session

logger = logging.getLogger(__name__)

WS_URL = "wss://stream.aisstream.io/v0/stream"

# Standard ITU-R M.1371 navigational status codes.
NAV_STATUS = {
    0: "underway using engine",
    1: "at anchor",
    2: "not under command",
    3: "restricted manoeuvrability",
    4: "constrained by draught",
    5: "moored",
    6: "aground",
    7: "fishing",
    8: "underway sailing",
    9: "reserved",
    10: "reserved",
    11: "towing astern",
    12: "pushing ahead / towing alongside",
    13: "reserved",
    14: "AIS-SART/MOB/EPIRB",
    15: "not defined",
}
_IDLE_STATUSES = {"at anchor", "moored"}

# Approximate universal laden/ballast draught split for conventional LNGCs -
# see module docstring caveat. Vessels this doesn't fit (small-scale, FSRUs)
# will simply get less reliable classification, not a crash.
_LADEN_DRAUGHT_THRESHOLD_M = 10.0

_FLUSH_INTERVAL_SECONDS = 20
# Reconnect backoff: doubles on each failure that happens quickly (within
# _STABLE_CONNECTION_SECONDS of the attempt), capped at _RECONNECT_MAX_DELAY.
# A fixed short delay here is actively harmful against a rate limit (HTTP
# 429) - AISstream.io does rate-limit repeated connection attempts, and
# retrying every 15s regardless of *why* the last attempt failed just
# re-triggers the same limit forever instead of backing off from it. A
# connection that stays up for a while resets the backoff, so a genuinely
# transient blip still recovers quickly.
_RECONNECT_BASE_DELAY_SECONDS = 15
_RECONNECT_MAX_DELAY_SECONDS = 300
_STABLE_CONNECTION_SECONDS = 60


def _normalize_name(name: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", name.upper())


# Public alias - other modules (e.g. app/routers/fleet.py) reuse this exact
# normalization to reproduce the same name-collision grouping consistently.
normalize_name = _normalize_name


def load_fleet_lookup(session) -> dict[str, list[dict]]:
    """Maps normalized vessel name -> list of fleet candidates sharing that
    name. Several IGU fleet entries collide on normalized name (e.g. owner
    brand names like "GasLog"/"BW"/"Flex" are also literal prefixes of their
    own ships' real names, e.g. "GasLog Houston" - stripping the owner
    column during fleet-list parsing occasionally over-trimmed those ships'
    own names down to just the brand word, so multiple different vessels
    ended up sharing one normalized key). A single-value dict here would
    silently keep only the last-loaded vessel per key and drop the rest -
    see AisIngestor._resolve for how the list is disambiguated via IMO."""
    from app.models import LngVessel

    lookup: dict[str, list[dict]] = {}
    for v in session.query(LngVessel).all():
        key = _normalize_name(v.name)
        if key:
            lookup.setdefault(key, []).append(
                {
                    "imo": v.imo,
                    "capacity_cbm": v.capacity_cbm,
                    "vessel_type": v.vessel_type,
                }
            )
    return lookup


def infer_state(nav_status_label: str | None, draught_m: float | None) -> str | None:
    if nav_status_label in _IDLE_STATUSES:
        return "idle"
    if draught_m and draught_m > 0:
        return "laden" if draught_m >= _LADEN_DRAUGHT_THRESHOLD_M else "ballast"
    return "underway"  # underway but not classifiable as laden/ballast


class AisIngestor:
    """Owns the websocket connection and an in-memory write buffer, flushed
    to the DB periodically rather than on every message (a global AIS feed
    can push ~300 msg/s; per-message DB writes would fall behind)."""

    def __init__(self) -> None:
        self._fleet_lookup: dict[str, list[dict]] = {}
        self._buffer: dict[str, dict] = {}  # imo -> pending VesselPosition fields
        # Name-only matching has real false-positive risk for short/generic
        # names (e.g. an unrelated vessel literally named "Excellence" or
        # "Explorer" sharing a name with a fleet entry). ShipStaticData's
        # ImoNumber, when broadcast (often 0/unset - see module docstring),
        # lets us catch and permanently reject those once confirmed; this
        # set remembers rejections since PositionReport carries no IMO to
        # re-check against on every subsequent message from that MMSI.
        self._rejected_mmsi: set[str] = set()
        # Once a name match is confirmed for an MMSI (uniquely, or via a
        # broadcast IMO when the name is ambiguous - see _resolve), cache it
        # here so every later PositionReport from that MMSI resolves in O(1)
        # without re-matching by name.
        self._mmsi_to_imo: dict[str, str] = {}
        self._running = False
        self._ws = None  # the live websocket connection, if any - see stop()

    def _refresh_fleet_lookup(self) -> None:
        from app.sources import lng_fleet_seed

        session = get_session()
        try:
            lng_fleet_seed.run_seed(session)  # ensure the reference list exists regardless of job ordering
            self._fleet_lookup = load_fleet_lookup(session)
            total_vessels = sum(len(v) for v in self._fleet_lookup.values())
            ambiguous_names = {k: v for k, v in self._fleet_lookup.items() if len(v) > 1}
            ambiguous_vessels = sum(len(v) for v in ambiguous_names.values())
            logger.info(
                "AIS: loaded %d known LNG vessels (%d distinct names); %d vessels across %d names "
                "share a normalized name with another fleet vessel and can only be matched once AIS "
                "broadcasts a confirming IMO number",
                total_vessels, len(self._fleet_lookup), ambiguous_vessels, len(ambiguous_names),
            )
        finally:
            session.close()

    def _resolve(self, mmsi: str, ship_name: str, reported_imo: str | None = None) -> dict | None:
        """Resolves an AIS contact to a single fleet vessel, or None if it
        can't be resolved (no name match, or an ambiguous name match that
        AIS hasn't confirmed with a matching IMO yet)."""
        cached_imo = self._mmsi_to_imo.get(mmsi)
        if cached_imo:
            for c in self._fleet_lookup.get(_normalize_name(ship_name), []):
                if c["imo"] == cached_imo:
                    return c
            return None

        candidates = self._fleet_lookup.get(_normalize_name(ship_name))
        if not candidates:
            return None

        if len(candidates) == 1:
            match = candidates[0]
        elif reported_imo:
            match = next((c for c in candidates if c["imo"] == reported_imo), None)
            if not match:
                return None  # broadcasts an IMO but matches none of our same-named fleet entries
        else:
            return None  # ambiguous name, no IMO yet to disambiguate with - stay unresolved

        self._mmsi_to_imo[mmsi] = match["imo"]
        return match

    def _handle_position_report(self, msg: dict) -> None:
        meta = msg.get("MetaData", {})
        report = msg.get("Message", {}).get("PositionReport", {})
        mmsi = str(meta.get("MMSI", ""))
        if mmsi in self._rejected_mmsi:
            return
        ship_name = meta.get("ShipName", "")
        match = self._resolve(mmsi, ship_name)
        if not match:
            return

        nav_code = report.get("NavigationalStatus")
        nav_label = NAV_STATUS.get(nav_code)
        existing = self._buffer.get(match["imo"], {})
        draught = existing.get("draught_m")

        self._buffer[match["imo"]] = {
            "imo": match["imo"],
            "mmsi": str(meta.get("MMSI", "")),
            "name": ship_name.strip(),
            "latitude": meta.get("latitude"),
            "longitude": meta.get("longitude"),
            "speed_over_ground_knots": report.get("Sog"),
            "navigational_status": nav_label,
            "draught_m": draught,
            "inferred_state": infer_state(nav_label, draught),
            "destination": existing.get("destination"),
            "observed_at": datetime.now(timezone.utc),
        }

    def _handle_ship_static_data(self, msg: dict) -> None:
        meta = msg.get("MetaData", {})
        static = msg.get("Message", {}).get("ShipStaticData", {})
        mmsi = str(meta.get("MMSI", ""))
        if mmsi in self._rejected_mmsi:
            return
        ship_name = meta.get("ShipName", "")
        reported_imo = static.get("ImoNumber")
        reported_imo_str = str(reported_imo) if reported_imo else None

        candidates = self._fleet_lookup.get(_normalize_name(ship_name))
        if not candidates:
            return

        # Cross-check against our own (IGU-sourced) IMO when AIS actually
        # broadcasts one (often 0/unset in practice) and the name uniquely
        # identifies one fleet vessel. A mismatch means this is a different
        # vessel that happens to share a name with a fleet entry - reject it
        # rather than storing a wrong position. (When the name is ambiguous
        # among several fleet vessels, _resolve() below uses the IMO to pick
        # the right one instead of treating a non-match as a rejection.)
        if len(candidates) == 1 and reported_imo_str and reported_imo_str != candidates[0]["imo"]:
            logger.info(
                "AIS: rejecting name match for %r (MMSI %s) - reported IMO %s != fleet IMO %s",
                ship_name, mmsi, reported_imo, candidates[0]["imo"],
            )
            self._rejected_mmsi.add(mmsi)
            self._buffer.pop(candidates[0]["imo"], None)
            self._mmsi_to_imo.pop(mmsi, None)
            return

        match = self._resolve(mmsi, ship_name, reported_imo_str)
        if not match:
            return  # name is shared by multiple fleet vessels and AIS hasn't confirmed an IMO yet

        draught = static.get("MaximumStaticDraught") or None
        destination = (static.get("Destination") or "").strip() or None
        existing = self._buffer.get(match["imo"])
        if existing:
            existing["draught_m"] = draught or existing.get("draught_m")
            existing["destination"] = destination or existing.get("destination")
            existing["inferred_state"] = infer_state(existing.get("navigational_status"), existing["draught_m"])
        else:
            # Static data arrived before we've seen a position for this
            # vessel yet - stash what we know; the next position report
            # will merge in lat/lon.
            self._buffer[match["imo"]] = {
                "imo": match["imo"],
                "mmsi": str(meta.get("MMSI", "")),
                "name": ship_name.strip(),
                "latitude": meta.get("latitude"),
                "longitude": meta.get("longitude"),
                "speed_over_ground_knots": None,
                "navigational_status": None,
                "draught_m": draught,
                "inferred_state": None,
                "destination": destination,
                "observed_at": datetime.now(timezone.utc),
            }

    def _flush(self) -> None:
        if not self._buffer:
            return
        from sqlalchemy.dialects.sqlite import insert as sqlite_insert

        from app.models import VesselPosition

        rows = list(self._buffer.values())
        self._buffer.clear()
        session = get_session()
        try:
            stmt = sqlite_insert(VesselPosition).values(rows)
            update_cols = {c: stmt.excluded[c] for c in rows[0] if c != "imo"}
            stmt = stmt.on_conflict_do_update(index_elements=["imo"], set_=update_cols)
            session.execute(stmt)
            session.commit()
            logger.info("AIS: flushed %d LNG vessel position updates", len(rows))
        finally:
            session.close()

    async def _flush_loop(self) -> None:
        while self._running:
            await asyncio.sleep(_FLUSH_INTERVAL_SECONDS)
            try:
                self._flush()
            except Exception:
                logger.exception("AIS: flush failed")

    async def _consume(self) -> None:
        async with websockets.connect(WS_URL, max_size=2**22) as ws:
            self._ws = ws
            try:
                subscribe = {
                    "APIKey": AIS_API_KEY,
                    "BoundingBoxes": [[[-90, -180], [90, 180]]],
                    "FilterMessageTypes": ["PositionReport", "ShipStaticData"],
                }
                await ws.send(json.dumps(subscribe))
                logger.info("AIS: subscribed to global feed")

                async for raw in ws:
                    if not self._running:
                        break
                    try:
                        msg = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    mtype = msg.get("MessageType")
                    if mtype == "PositionReport":
                        self._handle_position_report(msg)
                    elif mtype == "ShipStaticData":
                        self._handle_ship_static_data(msg)
            finally:
                self._ws = None

    async def run(self) -> None:
        if not AIS_API_KEY:
            logger.warning("AIS_API_KEY not set — skipping AIS ingestion (free key at https://aisstream.io/authenticate)")
            return

        self._running = True
        self._refresh_fleet_lookup()
        flush_task = asyncio.create_task(self._flush_loop())

        consecutive_failures = 0
        try:
            while self._running:
                attempt_started_at = time.monotonic()
                try:
                    await self._consume()
                except (websockets.exceptions.ConnectionClosed, OSError):
                    logger.warning("AIS: connection lost")
                except Exception:
                    logger.exception("AIS: unexpected error")

                if time.monotonic() - attempt_started_at >= _STABLE_CONNECTION_SECONDS:
                    consecutive_failures = 0
                else:
                    consecutive_failures += 1

                if self._running:
                    delay = min(
                        _RECONNECT_BASE_DELAY_SECONDS * (2 ** (consecutive_failures - 1)),
                        _RECONNECT_MAX_DELAY_SECONDS,
                    )
                    logger.warning("AIS: reconnecting in %ds (failure #%d)", delay, consecutive_failures)
                    await asyncio.sleep(delay)
        finally:
            self._flush()
            flush_task.cancel()

    def stop(self) -> None:
        self._running = False
        # Close the live connection immediately rather than waiting for the
        # next incoming message to notice self._running went False (or for
        # task cancellation to unwind the stack) - AISstream.io's free tier
        # allows only one live connection per API key, so on a slow/unclean
        # shutdown (e.g. Render replacing this instance during a redeploy)
        # a connection left open a few extra seconds is enough to make the
        # *next* instance's very first connection attempt get rejected.
        if self._ws is not None:
            asyncio.create_task(self._ws.close())


ingestor = AisIngestor()
