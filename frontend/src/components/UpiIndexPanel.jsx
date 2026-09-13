import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import RangeButtons from "./RangeButtons";
import { useApi } from "../useApi";
import { api } from "../api";
import { formatPercent, formatRatio } from "../format";

const HISTORY_RANGES = [
  { label: "30D", value: 30 },
  { label: "90D", value: 90 },
  { label: "6M", value: 180 },
  { label: "1Y", value: 365 },
  { label: "All", value: Infinity },
];

export default function UpiIndexPanel() {
  const { data, loading, error } = useApi(api.upiIndex, []);
  const fullHistory = data?.history ?? [];
  const latest = data?.latest;
  const movers = data?.top_movers_today ?? [];
  const [range, setRange] = useState(180);
  const history = fullHistory.slice(-range);

  return (
    <Panel title="UPI — World LNG Shipping Index Tracker" source="GasFlows tracker — not the licensed UP Indices feed" className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {latest && (
        <>
          <div className="flex flex-wrap items-baseline gap-4 mb-3">
            <span className="text-2xl font-bold text-slate-100">{formatRatio(latest.index_level, 2)}</span>
            <span className={`text-sm font-medium ${latest.daily_return_pct > 0 ? "text-emerald-400" : latest.daily_return_pct < 0 ? "text-red-400" : "text-slate-400"}`}>
              {latest.daily_return_pct != null ? formatPercent(latest.daily_return_pct, 2) : "—"} latest move
            </span>
            <span className="text-xs text-slate-500">
              As of {latest.date} · {latest.constituents_with_data} constituents with data
            </span>
          </div>

          <div className="flex items-center justify-end mb-1">
            <RangeButtons options={HISTORY_RANGES} value={range} onChange={setRange} />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" fontSize={10} />
              <YAxis stroke="#64748b" fontSize={12} domain={["auto", "auto"]} />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
              <Line type="monotone" dataKey="index_level" stroke="#38bdf8" strokeWidth={2} dot={history.length < 20} name="Index level" />
            </LineChart>
          </ResponsiveContainer>
          {fullHistory.length < 5 && (
            <p className="text-xs text-slate-500 mt-1">
              History is short because this tracker only started accumulating points recently — it grows by one
              point per stock-ingest cycle (every 30 minutes, at most once per day), so a meaningful chart will
              build up over the coming days and weeks.
            </p>
          )}

          {movers.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
                Today's biggest index movers
              </h3>
              <table className="w-full text-sm">
                <thead className="text-slate-500 text-xs uppercase">
                  <tr className="text-right">
                    <th className="text-left py-1 pr-2">Company</th>
                    <th className="py-1 px-2">UPI weight</th>
                    <th className="py-1 px-2">Day change</th>
                    <th className="py-1 pl-2">Index contribution</th>
                  </tr>
                </thead>
                <tbody>
                  {movers.map((m) => (
                    <tr key={m.ticker} className="border-t border-slate-800 text-right">
                      <td className="py-1.5 pr-2 text-left text-slate-200">
                        {m.name} <span className="text-slate-500 text-xs">{m.ticker}</span>
                      </td>
                      <td className="py-1.5 px-2 text-slate-400">{formatPercent(m.upi_weight_pct, 2)}</td>
                      <td className={`py-1.5 px-2 ${m.day_change_pct > 0 ? "text-emerald-400" : m.day_change_pct < 0 ? "text-red-400" : "text-slate-400"}`}>
                        {formatPercent(m.day_change_pct, 2)}
                      </td>
                      <td className={`py-1.5 pl-2 font-medium ${m.contribution_pct > 0 ? "text-emerald-400" : m.contribution_pct < 0 ? "text-red-400" : "text-slate-400"}`}>
                        {m.contribution_pct > 0 ? "+" : ""}
                        {formatRatio(m.contribution_pct, 3)}pp
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-xs text-slate-500 mt-3">{data.methodology}</p>
        </>
      )}
    </Panel>
  );
}
