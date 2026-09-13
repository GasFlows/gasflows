import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function TerminalsPanel() {
  const { data, loading, error } = useApi(api.terminalsByCountry, []);
  const rows = (data?.countries ?? []).slice(0, 12);

  return (
    <Panel title="Liquefaction Capacity by Country" source={data?.source}>
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {rows.length > 0 && (
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={rows} layout="vertical" margin={{ left: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
            <XAxis type="number" stroke="#64748b" fontSize={12} unit=" Mtpa" />
            <YAxis type="category" dataKey="country" stroke="#94a3b8" fontSize={12} width={110} interval={0} />
            <Tooltip
              contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
              formatter={(v) => [`${v.toFixed(1)} Mtpa`, "Operating capacity"]}
            />
            <Bar dataKey="capacity_mtpa" fill="#22d3ee" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Panel>
  );
}
