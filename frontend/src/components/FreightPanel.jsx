import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function FreightPanel() {
  const { data, loading, error } = useApi(api.freightIndex, []);
  const points = data?.points ?? [];

  return (
    <Panel title="LNGC Freight Tightness Index (fundamentals model)" source="Derived — not a market rate quote" className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {points.length > 0 && (
        <>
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
