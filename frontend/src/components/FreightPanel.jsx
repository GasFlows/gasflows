import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const REGIME_COLOR = { tight: "text-red-400", loose: "text-emerald-400" };

export default function FreightPanel() {
  const { data, loading, error } = useApi(api.freightIndex, []);
  const { data: latestData } = useApi(api.freightLatest, []);
  const points = data?.points ?? [];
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
            <LineChart data={points}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="period" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={12} domain={["auto", "auto"]} />
              <ReferenceLine y={100} stroke="#475569" strokeDasharray="4 4" />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
              <Line type="monotone" dataKey="tightness_index" stroke="#f97316" strokeWidth={2} dot={false} name="Tightness" />
              <Line type="monotone" dataKey="ton_mile_demand_index" stroke="#38bdf8" strokeWidth={1.5} dot={false} name="Demand" />
              <Line type="monotone" dataKey="fleet_supply_index" stroke="#4ade80" strokeWidth={1.5} dot={false} name="Fleet" />
            </LineChart>
          </ResponsiveContainer>
          <p className="text-xs text-slate-500 mt-2">{data.methodology}</p>
        </>
      )}
    </Panel>
  );
}
