import { MapContainer, TileLayer, Polyline, Marker, CircleMarker, Popup, Tooltip } from "react-leaflet";
import L from "leaflet";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

// Standard OpenStreetMap tiles - genuinely free, no API key. Given a dark
// CSS filter (applied where this is used) to roughly match the app's dark
// theme, since free no-key dark-tile providers keep changing their terms.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const STATE_COLORS = {
  laden: "#38bdf8",
  ballast: "#fb923c",
  idle: "#f87171",
  underway: "#94a3b8",
};

function bearingDeg(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function arrowIcon(angleDeg, color) {
  return L.divIcon({
    className: "",
    html: `<div style="transform: rotate(${angleDeg - 90}deg); color:${color}; font-size:16px; line-height:16px;">&#9654;</div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function RouteArrow({ route }) {
  const weight = route.annual_voyages
    ? Math.max(1.5, Math.min(9, route.annual_voyages / 45))
    : Math.max(1.5, Math.min(9, (route.volume_bcm_per_year || 1) / 2));
  const color = route.source.startsWith("IGU") ? "#38bdf8" : "#a78bfa";
  const midLat = lerp(route.origin_lat, route.destination_lat, 0.55);
  const midLon = lerp(route.origin_lon, route.destination_lon, 0.55);
  const angle = bearingDeg(route.origin_lat, route.origin_lon, route.destination_lat, route.destination_lon);

  return (
    <>
      <Polyline
        positions={[
          [route.origin_lat, route.origin_lon],
          [route.destination_lat, route.destination_lon],
        ]}
        pathOptions={{ color, weight, opacity: 0.7 }}
      >
        <Tooltip sticky>
          <div className="text-xs">
            <strong>
              {route.origin_country} &rarr; {route.destination_country}
            </strong>
            <br />
            {route.annual_voyages ? `${route.annual_voyages} voyages/year` : `~${route.volume_bcm_per_year} bcm/year`}
            <br />
            <span className="italic">{route.note}</span>
          </div>
        </Tooltip>
      </Polyline>
      <Marker position={[midLat, midLon]} icon={arrowIcon(angle, color)} interactive={false} />
    </>
  );
}

function VesselDot({ vessel }) {
  const color = STATE_COLORS[vessel.inferred_state] || STATE_COLORS.underway;
  return (
    <CircleMarker
      center={[vessel.latitude, vessel.longitude]}
      radius={4}
      pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: 1 }}
    >
      <Popup>
        <div className="text-xs">
          <strong>{vessel.name}</strong>
          <br />
          State: {vessel.inferred_state}
          <br />
          Status: {vessel.navigational_status ?? "unknown"}
          <br />
          Speed: {vessel.speed_over_ground_knots ?? "?"} kn
          <br />
          As of: {new Date(vessel.observed_at + "Z").toLocaleString()}
        </div>
      </Popup>
    </CircleMarker>
  );
}

export default function TradeFlowMap() {
  const routesQuery = useApi(api.mapRoutes, []);
  const vesselsQuery = useApi(api.mapVessels, []);
  const routes = routesQuery.data?.routes ?? [];
  const vessels = vesselsQuery.data?.vessels ?? [];

  return (
    <Panel
      title="Dominant LNG Trade Flows & Live Vessel Positions"
      source={routesQuery.data?.source}
      className="col-span-2"
    >
      {routesQuery.loading && <p className="text-slate-500 text-sm">Loading…</p>}
      <div className="rounded-lg overflow-hidden border border-slate-800" style={{ height: 480 }}>
        <MapContainer center={[20, 20]} zoom={2} minZoom={2} style={{ height: "100%", width: "100%" }} worldCopyJump>
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          {routes.map((r, i) => (
            <RouteArrow key={i} route={r} />
          ))}
          {vessels.map((v) => (
            <VesselDot key={v.imo} vessel={v} />
          ))}
        </MapContainer>
      </div>
      <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#38bdf8" }} />
          Cited route (IGU)
        </span>
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#a78bfa" }} />
          Estimated route
        </span>
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: STATE_COLORS.laden }} />
          Laden
        </span>
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: STATE_COLORS.ballast }} />
          Ballast
        </span>
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: STATE_COLORS.idle }} />
          Idle (anchored/moored)
        </span>
        <span>
          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: STATE_COLORS.underway }} />
          Underway (unclassified)
        </span>
      </div>
      <p className="text-xs text-slate-500 mt-2">
        Vessel positions: AISstream.io (free), terrestrial receivers only (~40nm/75km from shore) — vessels mid-ocean
        are structurally invisible to any free AIS source, so this shows a partial, coastal-biased sample of the
        fleet, not complete global coverage. Laden/ballast is a best-effort heuristic from static draught data that
        vessels don't always update.
      </p>
    </Panel>
  );
}
