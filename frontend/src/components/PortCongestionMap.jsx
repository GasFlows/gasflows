import { useEffect } from "react";
import { MapContainer, TileLayer, useMap, CircleMarker, Tooltip } from "react-leaflet";
import "leaflet.heat";
import L from "leaflet";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return undefined;
    const heat = L.heatLayer(
      points.map((p) => [p.latitude, p.longitude, p.vessels_in_port]),
      { radius: 35, blur: 25, maxZoom: 6, max: Math.max(...points.map((p) => p.vessels_in_port), 3) }
    ).addTo(map);
    return () => map.removeLayer(heat);
  }, [map, points]);
  return null;
}

// Takes the same (optionally filtered) terminal rows the ports table renders,
// rather than fetching its own data - so the map always shows exactly what
// the table shows, using the same vessels_in_port count for both.
export default function PortCongestionMap({ terminals }) {
  const points = terminals.filter((t) => t.vessels_in_port > 0 && t.latitude != null && t.longitude != null);

  return (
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
                {p.facility_type} — {p.vessels_in_port} vessel{p.vessels_in_port === 1 ? "" : "s"} in port
              </div>
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
