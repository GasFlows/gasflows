import { CartesianGrid, Line, LineChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

const CARD_COLOR = {
  henry_hub: "#f97316",
  europe: "#38bdf8",
  japan_lng: "#4ade80",
};

function LatestCard({ benchmark, point }) {
  if (!point) return null;
  return (
    <div className="bg-slate-950/50 border border-slate-800 rounded-lg px-3 py-2 flex-1 min-w-[140px]">
      <p className="text-[11px] text-slate-500 uppercase tracking-wide">{point.label}</p>
      <p className="text-lg font-semibold" style={{ color: CARD_COLOR[benchmark] }}>
        ${point.price_usd_per_mmbtu.toFixed(2)}
        <span className="text-xs text-slate-500 font-normal"> /MMBtu</span>
      </p>
      <p className="text-[11px] text-slate-500">{point.period}{point.period_type === "monthly" ? " (monthly avg)" : ""}</p>
    </div>
  );
}

export default function MarketBenchmarksPanel() {
  const { data, loading, error } = useApi(api.marketBenchmarks, []);
  const series = data?.series ?? {};
  const latest = data?.latest ?? {};

  const henryHubDaily = (series.henry_hub ?? []).slice(-30);
  const monthlyCombined = (() => {
    const byPeriod = {};
    for (const point of series.europe ?? []) {
      byPeriod[point.period] = { ...(byPeriod[point.period] || {}), period: point.period, europe: point.price_usd_per_mmbtu };
    }
    for (const point of series.japan_lng ?? []) {
      byPeriod[point.period] = { ...(byPeriod[point.period] || {}), period: point.period, japan_lng: point.price_usd_per_mmbtu };
    }
    return Object.values(byPeriod).sort((a, b) => a.period.localeCompare(b.period));
  })();

  return (
    <Panel
      title="Gas Price Benchmarks"
      source="EIA (Henry Hub, daily) + World Bank Pink Sheet (Europe/Japan LNG, monthly)"
      className="col-span-2"
    >
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            <LatestCard benchmark="henry_hub" point={latest.henry_hub} />
            <LatestCard benchmark="europe" point={latest.europe} />
            <LatestCard benchmark="japan_lng" point={latest.japan_lng} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] text-slate-500 mb-1">Henry Hub (US) — last 30 days</p>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={henryHubDaily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="period" stroke="#64748b" fontSize={10} tick={false} />
                  <YAxis stroke="#64748b" fontSize={11} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
                  <Line type="monotone" dataKey="price_usd_per_mmbtu" stroke={CARD_COLOR.henry_hub} strokeWidth={2} dot={false} name="Henry Hub $/MMBtu" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 mb-1">Europe vs Japan LNG — monthly, last 24 months</p>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={monthlyCombined}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="period" stroke="#64748b" fontSize={10} tick={false} />
                  <YAxis stroke="#64748b" fontSize={11} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="europe" stroke={CARD_COLOR.europe} strokeWidth={2} dot={false} name="Europe" connectNulls />
                  <Line type="monotone" dataKey="japan_lng" stroke={CARD_COLOR.japan_lng} strokeWidth={2} dot={false} name="Japan LNG" connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">{data.methodology}</p>
        </>
      )}
    </Panel>
  );
}
