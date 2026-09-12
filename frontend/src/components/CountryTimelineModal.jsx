import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi } from "../useApi";
import { api } from "../api";

const TITLES = {
  storage: (country) => `${country} — LNG Storage Timeline`,
  export: (country) => `${country} — LNG Export Timeline`,
  import: (country) => `${country} — LNG Import Timeline`,
};

// Storage is daily data (GIE ALSI); export/import is monthly data (JODI-Gas)
// going back to ~2015 for reliably-covered countries - the range options and
// units differ accordingly.
const RANGE_OPTIONS = {
  storage: [
    { label: "30D", value: 30 },
    { label: "90D", value: 90 },
    { label: "6M", value: 180 },
    { label: "1Y", value: 365 },
    { label: "2Y", value: 730 },
    { label: "All", value: 3650 },
  ],
  trade: [
    { label: "1Y", value: 12 },
    { label: "3Y", value: 36 },
    { label: "5Y", value: 60 },
    { label: "10Y", value: 120 },
    { label: "All", value: 240 },
  ],
};

export default function CountryTimelineModal({ country, metric, onClose }) {
  const isStorage = metric === "storage";
  const options = isStorage ? RANGE_OPTIONS.storage : RANGE_OPTIONS.trade;
  const [range, setRange] = useState(isStorage ? 365 : 36);

  const fetcher = isStorage
    ? () => api.storageTrend(country, range)
    : () => api.countryTrend(country, metric, range);
  const { data, loading, error } = useApi(fetcher, [country, metric, range]);

  const points = data?.points ?? [];

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-xl p-5 w-full max-w-3xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3 gap-3">
          <h3 className="text-base font-semibold text-slate-100">{TITLES[metric](country)}</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none px-2"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="flex gap-1 mb-3">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setRange(opt.value)}
              className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                range === opt.value
                  ? "bg-sky-500/20 border-sky-500 text-sky-300"
                  : "bg-transparent border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
        {!loading && !error && points.length === 0 && (
          <p className="text-slate-500 text-sm">No historical data available for {country} in this range.</p>
        )}

        {points.length > 0 && isStorage && (
          <>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="gas_day" stroke="#64748b" fontSize={11} minTickGap={30} />
                <YAxis
                  yAxisId="pct"
                  stroke="#f97316"
                  fontSize={12}
                  unit="%"
                  domain={[0, 100]}
                  width={45}
                />
                <YAxis yAxisId="gwh" orientation="right" stroke="#38bdf8" fontSize={12} width={55} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
                <Line yAxisId="pct" type="monotone" dataKey="fullness_pct" name="Fullness %" stroke="#f97316" strokeWidth={2} dot={false} />
                <Line yAxisId="gwh" type="monotone" dataKey="inventory_gwh" name="Inventory (GWh)" stroke="#38bdf8" strokeWidth={1.5} dot={false} />
                <Line yAxisId="gwh" type="monotone" dataKey="send_out_gwh" name="Send-out (GWh/d)" stroke="#4ade80" strokeWidth={1} dot={false} />
              </LineChart>
            </ResponsiveContainer>
            <p className="text-xs text-slate-500 mt-2">Source: GIE ALSI, daily. Fullness % = inventory / technical capacity.</p>
          </>
        )}

        {points.length > 0 && !isStorage && (
          <>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="period" stroke="#64748b" fontSize={11} minTickGap={30} />
                <YAxis stroke="#64748b" fontSize={12} unit=" bcm" width={55} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="volume_bcm"
                  name="Volume (bcm)"
                  stroke={metric === "export" ? "#38bdf8" : "#4ade80"}
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <p className="text-xs text-slate-500 mt-2">Source: JODI-Gas, monthly.</p>
          </>
        )}
      </div>
    </div>
  );
}
