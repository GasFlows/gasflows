import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

function FacilityChart({ title, rows, color, onSelect }) {
  return (
    <div>
      <p className="text-[11px] text-slate-500 mb-1">{title} — click a bar for its history</p>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={rows} layout="vertical" margin={{ left: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
          <XAxis type="number" stroke="#64748b" fontSize={12} unit=" Mtpa" />
          <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} width={150} interval={0} />
          <Tooltip
            contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
            formatter={(v) => [`${v.toFixed(1)} Mtpa`, "Capacity"]}
          />
          <Bar dataKey="capacity_mtpa" radius={[0, 4, 4, 0]} cursor="pointer" onClick={(d) => onSelect(d.name)}>
            {rows.map((r) => (
              <Cell key={r.name} fill={r.has_portwatch_data ? color : `${color}66`} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function TopFacilitiesChart({ onSelectFacility }) {
  const { data, loading, error } = useApi(api.portsTopFacilities, []);

  return (
    <Panel title="Top 10 LNG Import &amp; Export Facilities" source={data?.source}>
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FacilityChart
              title="Export (liquefaction)"
              rows={data.top_exporters}
              color="#38bdf8"
              onSelect={onSelectFacility}
            />
            <FacilityChart
              title="Import (regasification)"
              rows={data.top_importers}
              color="#4ade80"
              onSelect={onSelectFacility}
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Ranked by nameplate operating capacity (Mtpa), not throughput. Faded bars mark facilities with no
            matched IMF PortWatch history — clicking one still opens the panel, just with no chart to show.
          </p>
        </>
      )}
    </Panel>
  );
}
