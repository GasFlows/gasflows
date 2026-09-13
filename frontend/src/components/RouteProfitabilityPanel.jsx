import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function RouteProfitabilityPanel() {
  const { data, loading, error } = useApi(api.mapRouteProfitability, []);
  const routes = data?.routes ?? [];

  return (
    <Panel title="Most Profitable LNG Trade Routes (Estimated Netback)" className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && routes.length === 0 && (
        <p className="text-slate-500 text-sm">
          Not enough benchmark price data yet to rank routes — check back once the market benchmarks job has run.
        </p>
      )}
      {routes.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[960px]">
            <thead className="text-slate-500 text-xs uppercase">
              <tr className="text-left">
                <th className="py-1 pr-2">Route</th>
                <th className="py-1 px-2 text-right">Distance</th>
                <th className="py-1 px-2">Haul / suitable vessel</th>
                <th className="py-1 px-2 text-right">Destination price</th>
                <th className="py-1 px-2 text-right">Est. freight cost</th>
                <th className="py-1 px-2 text-right">Netback after shipping</th>
                <th className="py-1 pl-2 text-right">Margin over US feedgas</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((r, i) => (
                <tr key={i} className="border-t border-slate-800">
                  <td className="py-1.5 pr-2 text-slate-200">
                    {r.origin_country} → {r.destination_country}
                    {r.route_note && <div className="text-[11px] text-slate-500 font-normal">{r.route_note}</div>}
                  </td>
                  <td className="py-1.5 px-2 text-right text-slate-400 whitespace-nowrap">
                    {r.distance_nm.toLocaleString()} nm
                  </td>
                  <td className="py-1.5 px-2">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-medium ${
                        r.haul_category === "Short-haul"
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-violet-500/20 text-violet-300"
                      }`}
                    >
                      {r.haul_category}
                    </span>
                    <div className="text-[11px] text-slate-500 mt-0.5">{r.suitable_vessel_type}</div>
                  </td>
                  <td className="py-1.5 px-2 text-right text-slate-300">
                    ${r.destination_price_usd_per_mmbtu.toFixed(2)}
                  </td>
                  <td className="py-1.5 px-2 text-right text-slate-400">
                    ${r.estimated_freight_cost_usd_per_mmbtu.toFixed(2)}
                  </td>
                  <td
                    className={`py-1.5 px-2 text-right font-semibold ${
                      r.netback_after_shipping_usd_per_mmbtu >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    ${r.netback_after_shipping_usd_per_mmbtu.toFixed(2)}/MMBtu
                  </td>
                  <td className="py-1.5 pl-2 text-right text-slate-400">
                    {r.margin_over_us_feedgas_usd_per_mmbtu != null
                      ? `$${r.margin_over_us_feedgas_usd_per_mmbtu.toFixed(2)}/MMBtu`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500 mt-2">{data?.methodology}</p>
    </Panel>
  );
}
