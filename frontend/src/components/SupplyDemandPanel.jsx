import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const REGIME_COLOR = { tight: "text-red-400", loose: "text-emerald-400" };
const SIGNAL_COLOR = { tightening: "text-red-400", loosening: "text-emerald-400", "broadly balanced": "text-slate-300" };

function buildChartData(historical, projected) {
  const rows = historical.map((p) => ({ period: p.period.slice(0, 7), utilization_hist: p.utilization_pct }));
  if (historical.length > 0 && projected.length > 0) {
    // Duplicate the last historical point as the first projected point so the two lines connect visually.
    const last = historical[historical.length - 1];
    rows.push({ period: last.period.slice(0, 7) + " (proj.)", utilization_hist: null, utilization_proj: last.utilization_pct });
  }
  projected.forEach((p) => {
    rows.push({ period: p.period.slice(0, 4), utilization_proj: p.utilization_pct });
  });
  return rows;
}

export default function SupplyDemandPanel() {
  const { data, loading, error } = useApi(api.lngBalance, []);
  const historical = data?.historical ?? [];
  const projected = data?.projected ?? [];
  const chartData = buildChartData(historical, projected);
  const corr = data?.price_correlation;

  return (
    <Panel
      title="LNG Supply–Demand Equilibrium (molecule market, not shipping)"
      source="Derived — a fundamentals reading, not a price forecast"
      className="col-span-2"
    >
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {data && historical.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-4 mb-2 text-xs">
            <span>
              Current regime:{" "}
              <span className={`font-semibold uppercase ${REGIME_COLOR[data.latest?.regime] ?? "text-slate-300"}`}>
                {data.latest?.regime ?? "—"}
              </span>
            </span>
            <span className="text-slate-400">
              Utilization: <span className="text-slate-200">{data.latest?.utilization_pct?.toFixed(1)}%</span>
            </span>
            <span className="text-slate-400">
              Reserve margin: <span className="text-slate-200">{data.latest?.reserve_margin_pct?.toFixed(1)}%</span>
            </span>
            {data.forward_signal && (
              <span>
                5yr outlook:{" "}
                <span className={`font-semibold uppercase ${SIGNAL_COLOR[data.forward_signal] ?? "text-slate-300"}`}>
                  {data.forward_signal}
                </span>
              </span>
            )}
          </div>

          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
              <YAxis stroke="#64748b" fontSize={12} unit="%" domain={["auto", "auto"]} />
              <ReferenceLine y={100} stroke="#475569" strokeDasharray="4 4" label={{ value: "full utilization", fontSize: 10, fill: "#64748b" }} />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="utilization_hist" stroke="#38bdf8" strokeWidth={2} dot={false} name="Utilization (historical)" connectNulls />
              <Line type="monotone" dataKey="utilization_proj" stroke="#38bdf8" strokeWidth={2} strokeDasharray="5 4" dot={false} name="Utilization (projected)" connectNulls />
            </LineChart>
          </ResponsiveContainer>

          <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-500">
            {corr?.japan_lng && <span>Reserve margin vs Japan LNG price: r={corr.japan_lng.r} (n={corr.japan_lng.n_months}mo)</span>}
            {corr?.europe && <span>vs Europe price: r={corr.europe.r} (n={corr.europe.n_months}mo)</span>}
          </div>

          <p className="text-xs text-slate-500 mt-2">{data.methodology}</p>
        </>
      )}
    </Panel>
  );
}
