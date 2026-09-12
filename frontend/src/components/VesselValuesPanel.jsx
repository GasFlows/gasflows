import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import VesselValueDetailModal from "./VesselValueDetailModal";
import { useApi } from "../useApi";
import { api } from "../api";

const SEGMENT_ORDER = [
  "Small-scale",
  "Mid-scale",
  "Steam turbine",
  "TFDE/DFDE",
  "Modern 2-stroke",
  "Q-Flex",
  "Q-Max",
  "QC-Max",
];

function sortKey(segment) {
  const idx = SEGMENT_ORDER.findIndex((prefix) => segment.startsWith(prefix));
  return idx === -1 ? SEGMENT_ORDER.length : idx;
}

function Chart({ title, rows, color, onSelect }) {
  const sorted = [...rows].sort((a, b) => sortKey(a.vessel_segment) - sortKey(b.vessel_segment));
  const chartRows = sorted.map((r) => ({
    label: r.vessel_segment,
    avg_price_usd_million: r.avg_price_usd_million,
    count: r.count,
    minMax: `$${r.min_price_usd_million}m - $${r.max_price_usd_million}m`,
  }));

  if (chartRows.length === 0) return null;

  return (
    <div>
      <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">{title}</h4>
      <ResponsiveContainer width="100%" height={Math.max(140, chartRows.length * 36)}>
        <BarChart data={chartRows} layout="vertical" margin={{ top: 10, right: 16, bottom: 10, left: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
          <XAxis type="number" stroke="#64748b" fontSize={12} unit="m" />
          <YAxis type="category" dataKey="label" stroke="#94a3b8" fontSize={11} width={230} interval={0} />
          <Tooltip
            contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
            formatter={(v, _name, entry) => [`$${v}m avg (range ${entry.payload.minMax}, n=${entry.payload.count})`, "Price"]}
          />
          <Bar
            dataKey="avg_price_usd_million"
            radius={[0, 4, 4, 0]}
            cursor="pointer"
            onClick={(entry) => onSelect(entry.label)}
          >
            {chartRows.map((row) => (
              <Cell key={row.label} fill={color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function VesselValuesPanel() {
  const { data, loading, error } = useApi(api.vesselValuesBySegment, []);
  const [selected, setSelected] = useState(null); // { segment, valueType }
  const segments = data?.segments ?? [];
  const newbuilds = segments.filter((s) => s.value_type === "newbuild");
  const secondhand = segments.filter((s) => s.value_type === "secondhand");

  return (
    <Panel title="LNGC Newbuild &amp; Secondhand Values" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && segments.length === 0 && (
        <p className="text-slate-500 text-sm">No vessel value data curated yet.</p>
      )}
      {segments.length > 0 && (
        <div className="space-y-4">
          <Chart title="Newbuild prices (current average)" rows={newbuilds} color="#38bdf8" onSelect={(segment) => setSelected({ segment, valueType: "newbuild" })} />
          <Chart title="Secondhand values (current average)" rows={secondhand} color="#4ade80" onSelect={(segment) => setSelected({ segment, valueType: "secondhand" })} />
          <p className="text-xs text-slate-500">
            Click a bar to see the individual vessels/assessments behind that average. Curated benchmark assessments
            and sale/order transactions from public sources — not a live feed or a substitute for a licensed
            Clarksons SIN/VesselsValue/Fearnleys assessment.
          </p>
        </div>
      )}
      {selected && (
        <VesselValueDetailModal
          segment={selected.segment}
          valueType={selected.valueType}
          onClose={() => setSelected(null)}
        />
      )}
    </Panel>
  );
}
