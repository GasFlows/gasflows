import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, Popup } from "react-leaflet";
import L from "leaflet";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Matches the chokepoint constants in backend/app/analytics/maritime_routing.py
// (rounded to 2dp) so intermediate waypoints can be labeled on the map instead
// of showing as unexplained dots.
const CHOKEPOINT_LABELS = {
  "24.5,-81.8": "Straits of Florida",
  "9.35,-79.9": "Panama Canal (Atlantic side)",
  "8.94,-79.57": "Panama Canal (Pacific side)",
  "26.5,56.25": "Strait of Hormuz",
  "1.43,103.8": "Strait of Malacca",
  "12,55": "Arabian Sea",
  "12.6,43.4": "Bab-el-Mandeb",
  "29.9,32.55": "Suez Canal (Red Sea side)",
  "31.3,32.3": "Suez Canal (Mediterranean side)",
  "35.95,-5.6": "Strait of Gibraltar",
};

function chokepointLabel(lat, lon) {
  return CHOKEPOINT_LABELS[`${lat},${lon}`];
}

function portIcon(color) {
  return L.divIcon({
    className: "",
    html: `<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 0 4px rgba(0,0,0,0.6);"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

export default function RouteCalculatorMap({ waypoints, path, origin, destination }) {
  if (!waypoints?.length) return null;
  const positions = waypoints.map((w) => [w.latitude, w.longitude]);
  // The backend already curves this along the great circle (or rhumb line,
  // for the one leg measured that way) each cost leg actually uses - a
  // Leaflet Polyline only ever draws straight segments in Mercator, which
  // is exactly a rhumb line, so feeding it the sparse waypoints directly
  // would silently swap in the wrong curve for every great-circle leg.
  // Fall back to the sparse waypoints only if an older API response has no
  // `path` yet.
  const curvePositions = path?.length ? path.map((w) => [w.latitude, w.longitude]) : positions;
  const intermediate = waypoints.slice(1, -1);

  return (
    <div className="rounded-lg overflow-hidden border border-slate-800" style={{ height: 380 }}>
      <MapContainer
        bounds={positions}
        boundsOptions={{ padding: [30, 30] }}
        style={{ height: "100%", width: "100%" }}
        worldCopyJump
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <Polyline positions={curvePositions} pathOptions={{ color: "#38bdf8", weight: 2.5, opacity: 0.85 }} />
        {intermediate.map((w, i) => {
          const label = chokepointLabel(w.latitude, w.longitude);
          return (
            <CircleMarker
              key={i}
              center={[w.latitude, w.longitude]}
              radius={5}
              pathOptions={{ color: "#fbbf24", fillColor: "#fbbf24", fillOpacity: 0.9, weight: 1 }}
            >
              {label && (
                <Popup>
                  <div className="text-xs font-semibold">{label}</div>
                </Popup>
              )}
            </CircleMarker>
          );
        })}
        <Marker position={positions[0]} icon={portIcon("#34d399")}>
          <Popup>
            <div className="text-xs">
              <strong>{origin.name}</strong>
              <br />
              {origin.country} · export
            </div>
          </Popup>
        </Marker>
        <Marker position={positions[positions.length - 1]} icon={portIcon("#f87171")}>
          <Popup>
            <div className="text-xs">
              <strong>{destination.name}</strong>
              <br />
              {destination.country} · import
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
