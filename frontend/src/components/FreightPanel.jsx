import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const REGIME_COLOR = { tight: "text-red-400", loose: "text-emerald-400" };
const SIGNAL_COLOR = { tightening: "text-red-400", loosening: "text-emerald-400", "broadly balanced": "text-slate-300" };

function buildChartData(points, projected) {
  const rows = points.map((p) => ({
    period: p.period,
    tightness_hist: p.tightness_index,
    demand_hist: p.ton_mile_demand_index,
    fleet_hist: p.fleet_supply_index,
  }));
  if (points.length > 0 && projected.length > 0) {
    // Duplicate the last historical point as the first projected point so the lines connect visually.
    const last = points[points.length - 1];
    rows.push({
      period: last.period + " (proj.)",
      tightness_proj: last.tightness_index,
      demand_proj: last.ton_mile_demand_index,
      fleet_proj: last.fleet_supply_index,
    });
  }
  projected.forEach((p) => {
    rows.push({
      period: p.period.slice(0, 4),
      tightness_proj: p.tightness_index,
      demand_proj: p.ton_mile_demand_index,
      fleet_proj: p.fleet_supply_index,
    });
  });
  return rows;
}

export default function FreightPanel() {
  const { data, loading, error } = useApi(api.freightIndex, []);
  const { data: latestData } = useApi(api.freightLatest, []);
  const points = data?.points ?? [];
  const projected = data?.projected ?? [];
  const chartData = buildChartData(points, projected);
  const latest = latestData?.latest;
  const corr = latestData?.price_correlation;

  return (
    <Panel title="LNGC Freight Tightness Index (fundamentals model)" source="Derived — not a market rate quote" className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {points.length > 0 && (
        <>
          {latest && (
            <div className="flex flex-wrap items-center gap-4 mb-2 text-xs">
              <span>
                Regime:{" "}
                <span className={`font-semibold uppercase ${REGIME_COLOR[latest.regime] ?? "text-slate-300"}`}>
                  {latest.regime ?? "—"}
                </span>
              </span>
              <span className="text-slate-400">
                Reserve margin: <span className="text-slate-200">{latest.reserve_margin_pct?.toFixed(1)}%</span>
              </span>
              {latestData?.forward_signal && (
                <span>
                  {projected.length > 0 ? `${projected.length}yr outlook` : "Outlook"}:{" "}
                  <span className={`font-semibold uppercase ${SIGNAL_COLOR[latestData.forward_signal] ?? "text-slate-300"}`}>
                    {latestData.forward_signal}
                  </span>
                </span>
              )}
              {corr?.japan_lng && (
                <span className="text-slate-500">
                  vs Japan LNG price: r={corr.japan_lng.r} (n={corr.japan_lng.n_months}mo)
                </span>
              )}
              {corr?.europe && (
                <span className="text-slate-500">
                  vs Europe price: r={corr.europe.r} (n={corr.europe.n_months}mo)
                </span>
              )}
            </div>
          )}
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
              <YAxis stroke="#64748b" fontSize={12} domain={["auto", "auto"]} />
              <ReferenceLine y={100} stroke="#475569" strokeDasharray="4 4" />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line type="monotone" dataKey="tightness_hist" stroke="#f97316" strokeWidth={2} dot={false} name="Tightness" connectNulls />
              <Line type="monotone" dataKey="demand_hist" stroke="#38bdf8" strokeWidth={1.5} dot={false} name="Demand" connectNulls />
              <Line type="monotone" dataKey="fleet_hist" stroke="#4ade80" strokeWidth={1.5} dot={false} name="Fleet" connectNulls />
              <Line type="monotone" dataKey="tightness_proj" stroke="#f97316" strokeWidth={2} strokeDasharray="5 4" dot={false} name="Tightness (proj.)" connectNulls legendType="none" />
              <Line type="monotone" dataKey="demand_proj" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="5 4" dot={false} name="Demand (proj.)" connectNulls legendType="none" />
              <Line type="monotone" dataKey="fleet_proj" stroke="#4ade80" strokeWidth={1.5} strokeDasharray="5 4" dot={false} name="Fleet (proj.)" connectNulls legendType="none" />
            </LineChart>
          </ResponsiveContainer>
          <p className="text-xs text-slate-500 mt-2">{data.methodology}</p>
          {projected.length > 0 && <p className="text-xs text-slate-500 mt-1">{data.projection_methodology}</p>}
        </>
      )}
    </Panel>
  );
}
