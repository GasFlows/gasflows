import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import KpiCard from "./KpiCard";
import { useApi } from "../useApi";
import { api } from "../api";

const BAR_COLOR = "#38bdf8";

function MiniBarChart({ data, dataKey = "vessel_count", height = 160 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
        <XAxis type="number" stroke="#64748b" fontSize={11} allowDecimals={false} />
        <YAxis type="category" dataKey="label" stroke="#94a3b8" fontSize={11} width={150} interval={0} />
        <Tooltip
          contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
          formatter={(v) => [`${v} vessels`, ""]}
        />
        <Bar dataKey={dataKey} radius={[0, 4, 4, 0]}>
          {data.map((row) => (
            <Cell key={row.label} fill={BAR_COLOR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function OrderbookPanel() {
  const { data, loading, error } = useApi(api.fleetOrderbook, []);

  return (
    <Panel title="LNG Newbuild Orderbook" source={data?.source}>
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Vessels on order" value={data.total_vessels} hint={`as of ${data.as_of}`} />
            <KpiCard
              label="Delivering 2026"
              value={data.by_delivery_year.find((r) => r.label === "2026")?.vessel_count ?? "—"}
              hint="largest single-year wave"
            />
            <KpiCard
              label="Projected fleet, 2029"
              value={data.projected_fleet_size?.["2029"]}
              hint="incl. today's fleet aging past 35yrs"
            />
            <KpiCard
              label="Projected fleet, 2031"
              value={data.projected_fleet_size?.["2031"]}
              hint="deliveries ≈ retirements by then"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">By delivery year</h4>
              <MiniBarChart data={data.by_delivery_year} />
            </div>
            <div>
              <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">By propulsion</h4>
              <MiniBarChart data={data.by_propulsion} />
            </div>
            <div>
              <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">By shipbuilder</h4>
              <MiniBarChart data={data.by_shipbuilder} height={190} />
            </div>
          </div>

          {data.notable_orders?.length > 0 && (
            <div>
              <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">Notable orders</h4>
              <ul className="space-y-1.5 text-sm">
                {data.notable_orders.map((o) => (
                  <li key={o.label} className="text-slate-300">
                    <span className="font-medium text-slate-100">{o.label}</span>
                    {o.note && <span className="text-slate-500"> — {o.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500">{data.source}</p>
        </div>
      )}
    </Panel>
  );
}
