import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import RangeButtons from "./RangeButtons";
import { useApi } from "../useApi";
import { api } from "../api";

const RANGES = [
  { label: "90D", value: 90 },
  { label: "6M", value: 180 },
  { label: "1Y", value: 365 },
  { label: "2Y", value: 730 },
  { label: "All", value: Infinity },
];

export default function PortHistoryModal({ terminalName, onClose }) {
  const { data, loading, error } = useApi(() => api.portHistory(terminalName), [terminalName]);
  const [range, setRange] = useState(365);

  const allPoints = data?.points ?? [];
  const points = allPoints.slice(-range);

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
          <div>
            <h3 className="text-base font-semibold text-slate-100">{terminalName}</h3>
            {data?.matched_port && (
              <p className="text-xs text-slate-500">Matched to PortWatch port: {data.matched_port}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none px-2"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}

        {!loading && !error && !data?.matched_port && (
          <p className="text-slate-500 text-sm">
            No PortWatch data available for this terminal — it isn't one of the terminals we could confidently
            match to a tracked commercial port (see the methodology note on the Ports page for why that happens
            for some terminals).
          </p>
        )}

        {points.length > 0 && (
          <>
            <div className="flex justify-end mb-2">
              <RangeButtons options={RANGES} value={range} onChange={setRange} />
            </div>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} />
                <YAxis
                  yAxisId="tons"
                  stroke="#64748b"
                  fontSize={11}
                  width={70}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                />
                <YAxis yAxisId="calls" orientation="right" stroke="#a78bfa" fontSize={11} width={40} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="tons" type="monotone" dataKey="export_tons" name="Export (tons)" stroke="#38bdf8" strokeWidth={1.5} dot={false} connectNulls />
                <Line yAxisId="tons" type="monotone" dataKey="import_tons" name="Import (tons)" stroke="#4ade80" strokeWidth={1.5} dot={false} connectNulls />
                <Line yAxisId="calls" type="monotone" dataKey="portcalls_tanker" name="Tanker calls (congestion proxy)" stroke="#a78bfa" strokeWidth={1.5} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </>
        )}

        <p className="text-xs text-slate-500 mt-3">{data?.methodology}</p>
      </div>
    </div>
  );
}
