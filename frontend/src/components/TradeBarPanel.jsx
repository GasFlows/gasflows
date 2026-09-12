import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";

export default function TradeBarPanel({ title, fetcher, dataKey, color, direction, onSelectCountry }) {
  const { data, loading, error } = useApi(fetcher, [fetcher]);
  const rows = data?.[dataKey] ?? [];
  // Fixed-height charts with many categories crush the per-row band down to
  // almost nothing, which makes recharts drop the top tick label(s) for lack
  // of room - scale height with row count instead, and give the chart real
  // top/bottom margin so the first and last labels aren't clipped.
  const chartHeight = Math.max(280, rows.length * 28);

  return (
    <Panel title={title} source={data?.source ? `${data.source} — ${data.cadence ?? ""}` : undefined}>
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="text-slate-500 text-sm">
          No data yet — this source needs an API key or its first scheduled run hasn't landed.
        </p>
      )}
      {rows.length > 0 && (
        <>
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart data={rows} layout="vertical" margin={{ top: 10, right: 16, bottom: 10, left: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
              <XAxis type="number" stroke="#64748b" fontSize={12} unit=" bcm" />
              <YAxis type="category" dataKey="country" stroke="#94a3b8" fontSize={12} width={110} interval={0} />
              <Tooltip
                contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
                formatter={(v) => [`${v.toFixed(2)} bcm`, "Volume"]}
                labelFormatter={(label, payload) => `${label} (as of ${payload?.[0]?.payload?.period ?? "?"})`}
              />
              <Bar
                dataKey="volume_bcm"
                fill={color}
                radius={[0, 4, 4, 0]}
                cursor="pointer"
                onClick={(entry) => onSelectCountry?.(entry.country, direction)}
              />
            </BarChart>
          </ResponsiveContainer>
          <p className="text-xs text-slate-500 mt-1">Click a bar for that country's full timeline.</p>
        </>
      )}
    </Panel>
  );
}
