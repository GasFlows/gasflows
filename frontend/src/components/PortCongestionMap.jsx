import { useEffect } from "react";
import { MapContainer, TileLayer, useMap, CircleMarker, Popup } from "react-leaflet";
import "leaflet.heat";
import L from "leaflet";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const TYPE_LABEL = { liquefaction: "LNG Export (liquefaction)", regasification: "LNG Import (regasification)" };

function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    const weighted = points.filter((p) => p.portwatch_congestion_7d > 0);
    if (!weighted.length) return undefined;
    const heat = L.heatLayer(
      weighted.map((p) => [p.latitude, p.longitude, p.portwatch_congestion_7d]),
      { radius: 35, blur: 25, maxZoom: 6, max: Math.max(...weighted.map((p) => p.portwatch_congestion_7d), 3) }
    ).addTo(map);
    return () => map.removeLayer(heat);
  }, [map, points]);
  return null;
}

function markerColor(p) {
  if (p.portwatch_congestion_7d > 0) return "#f87171"; // real recent tanker traffic
  if (p.vessels_in_port > 0) return "#fbbf24"; // no PortWatch match, but our own AIS sees one
  return "#64748b"; // no current activity signal from either source
}

function fmtTons(v) {
  if (v == null) return "—";
  return v >= 1000 ? `${(v / 1000).toFixed(0)}k t` : `${v.toFixed(0)} t`;
}

// Takes the same (optionally filtered) terminal rows the ports table renders,
// rather than fetching its own data - so the map always shows exactly what
// the table shows. Every terminal with coordinates gets a point, not just
// ones with current activity - the map is a geographic index of the whole
// list first, a congestion view second.
export default function PortCongestionMap({ terminals }) {
  const points = terminals.filter((t) => t.latitude != null && t.longitude != null);

  return (
    <div className="rounded-lg overflow-hidden border border-slate-800" style={{ height: 420 }}>
      <MapContainer center={[20, 20]} zoom={2} minZoom={2} style={{ height: "100%", width: "100%" }} worldCopyJump>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <HeatLayer points={points} />
        {points.map((p) => (
          <CircleMarker
            key={p.terminal_name}
            center={[p.latitude, p.longitude]}
            radius={p.portwatch_congestion_7d > 0 ? Math.min(4 + p.portwatch_congestion_7d, 12) : 4}
            pathOptions={{ color: markerColor(p), fillColor: markerColor(p), fillOpacity: 0.9, weight: 1 }}
          >
            <Popup>
              <div className="text-xs space-y-1 min-w-[190px]">
                <div className="font-semibold text-sm">{p.terminal_name}</div>
                <div className="text-slate-600">
                  {p.country} · {TYPE_LABEL[p.facility_type] ?? p.facility_type}
                </div>
                {p.operator && <div className="text-slate-500">Operator: {p.operator}</div>}
                <div className="text-slate-500">
                  {p.latitude.toFixed(2)}, {p.longitude.toFixed(2)}
                </div>
                <hr className="my-1" />
                <div>
                  Import capacity: <strong>{p.import_capacity_mtpa != null ? `${p.import_capacity_mtpa.toFixed(1)} Mtpa` : "—"}</strong>
                </div>
                <div>
                  Export capacity: <strong>{p.export_capacity_mtpa != null ? `${p.export_capacity_mtpa.toFixed(1)} Mtpa` : "—"}</strong>
                </div>
                <hr className="my-1" />
                {p.portwatch_matched_port ? (
                  <>
                    <div className="text-slate-500">PortWatch: {p.portwatch_matched_port}</div>
                    <div>
                      Tanker calls/day (7d avg): <strong>{p.portwatch_congestion_7d != null ? p.portwatch_congestion_7d.toFixed(1) : "—"}</strong>
                    </div>
                    <div>
                      Import (30d): <strong>{fmtTons(p.portwatch_import_tanker_tons_30d)}</strong>
                    </div>
                    <div>
                      Export (30d): <strong>{fmtTons(p.portwatch_export_tanker_tons_30d)}</strong>
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">No PortWatch data matched for this terminal.</div>
                )}
                <div>
                  AIS vessels in port now: <strong>{p.vessels_in_port}</strong>
                </div>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
