import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const TERM_COLORS = {
  spot: "#f87171",
  "1-year": "#fb923c",
  "3-year": "#facc15",
  "5-year": "#a3e635",
  "fleet-average (contracted)": "#60a5fa",
};

export default function CharterRatesPanel() {
  const { data, loading, error } = useApi(api.charterRatesCurrent, []);
  const rows = data?.rates ?? [];
  const chartRows = rows.map((r) => ({
    label: `${r.vessel_segment} (${r.term})`,
    rate_usd_per_day: r.rate_usd_per_day,
    fill: TERM_COLORS[r.term] ?? "#94a3b8",
  }));

  return (
    <Panel title="LNGC Time Charter Rate Levels" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {rows.length > 0 && (
        <>
          <ResponsiveContainer width="100%" height={Math.max(180, chartRows.length * 34)}>
            <BarChart data={chartRows} layout="vertical" margin={{ left: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
              <XAxis type="number" stroke="#64748b" fontSize={12} unit=" $/day" />
              <YAxis type="category" dataKey="label" stroke="#94a3b8" fontSize={11} width={260} />
              <Tooltip
                contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
                formatter={(v) => [`$${v.toLocaleString()}/day`, "Rate"]}
              />
              <Bar dataKey="rate_usd_per_day" radius={[0, 4, 4, 0]}>
                {chartRows.map((row) => (
                  <Cell key={row.label} fill={row.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-500 max-h-40 overflow-y-auto">
            {rows.map((r) => (
              <li key={`${r.vessel_segment}-${r.term}`}>
                <span className="text-slate-300">
                  {r.vessel_segment} · {r.term} · ${r.rate_usd_per_day.toLocaleString()}/day (as of {r.as_of}):
                </span>{" "}
                {r.note} — <span className="italic">{r.source}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
