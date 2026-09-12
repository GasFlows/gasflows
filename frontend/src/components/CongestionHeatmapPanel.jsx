import { useEffect } from "react";
import { MapContainer, TileLayer, useMap, CircleMarker, Tooltip } from "react-leaflet";
import "leaflet.heat";
import L from "leaflet";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return undefined;
    const heat = L.heatLayer(
      points.map((p) => [p.latitude, p.longitude, p.vessels_waiting]),
      { radius: 35, blur: 25, maxZoom: 6, max: Math.max(...points.map((p) => p.vessels_waiting), 3) }
    ).addTo(map);
    return () => map.removeLayer(heat);
  }, [map, points]);
  return null;
}

export default function CongestionHeatmapPanel() {
  const { data, loading, error } = useApi(api.mapCongestion, []);
  const points = data?.points ?? [];

  return (
    <Panel title="LNG Port Congestion (Vessels Waiting)" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      <div className="rounded-lg overflow-hidden border border-slate-800" style={{ height: 420 }}>
        <MapContainer center={[20, 20]} zoom={2} minZoom={2} style={{ height: "100%", width: "100%" }} worldCopyJump>
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          <HeatLayer points={points} />
          {points.map((p) => (
            <CircleMarker
              key={p.terminal_name}
              center={[p.latitude, p.longitude]}
              radius={3}
              pathOptions={{ color: "#fbbf24", fillColor: "#fbbf24", fillOpacity: 1 }}
            >
              <Tooltip>
                <div className="text-xs">
                  <strong>{p.terminal_name}</strong> ({p.country})
                  <br />
                  {p.facility_type} — {p.vessels_waiting} vessel{p.vessels_waiting === 1 ? "" : "s"} at anchor/moored
                </div>
              </Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
      {!loading && !error && points.length === 0 && (
        <p className="text-xs text-slate-500 mt-2">
          No congestion detected yet — either no vessels are currently at anchor/moored near a tracked terminal, or
          the AIS pipeline hasn't observed any yet (coastal coverage only, see below).
        </p>
      )}
      <p className="text-xs text-slate-500 mt-2">
        Terminals are coastal, so this is the strongest use case for free AIS data (unlike open-ocean transit
        tracking). Source: AISstream.io (free), terrestrial receivers only — see the trade flow map panel for the
        full coverage caveat.
      </p>
    </Panel>
  );
}
