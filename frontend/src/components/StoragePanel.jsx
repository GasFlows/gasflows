import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function StoragePanel({ onSelectCountry }) {
  const { data, loading, error } = useApi(api.storageLatest, []);
  const countries = data?.countries ?? [];

  return (
    <Panel title="EU LNG Terminal Storage" source={data?.source ? `${data.source} — ${data.cadence}` : undefined}>
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && countries.length === 0 && (
        <p className="text-slate-500 text-sm">
          No data yet — set <code className="text-slate-400">GIE_API_KEY</code> in backend/.env (free key at{" "}
          <a className="underline" href="https://alsi.gie.eu/account" target="_blank" rel="noreferrer">
            alsi.gie.eu/account
          </a>
          ) and restart the backend.
        </p>
      )}
      {countries.length > 0 && (
        <div className="overflow-y-auto max-h-72">
          <table className="w-full text-sm">
            <thead className="text-slate-500 text-xs uppercase sticky top-0 bg-slate-900">
              <tr>
                <th className="text-left py-1">Country</th>
                <th className="text-right py-1">Fullness</th>
                <th className="text-right py-1">Inventory (GWh)</th>
                <th className="text-right py-1">Send-out (GWh/d)</th>
              </tr>
            </thead>
            <tbody>
              {countries
                .slice()
                .sort((a, b) => (b.fullness_pct ?? -1) - (a.fullness_pct ?? -1))
                .map((c) => (
                  <tr
                    key={c.country}
                    onClick={() => onSelectCountry?.(c.country, "storage")}
                    className="border-t border-slate-800 cursor-pointer hover:bg-slate-800/60"
                    title={`View ${c.country}'s storage timeline`}
                  >
                    <td className="py-1 text-sky-400 hover:underline">{c.country}</td>
                    <td className="py-1 text-right text-slate-200">
                      {c.fullness_pct != null ? `${c.fullness_pct.toFixed(1)}%` : "—"}
                    </td>
                    <td className="py-1 text-right text-slate-300">
                      {c.inventory_gwh != null ? c.inventory_gwh.toLocaleString(undefined, { maximumFractionDigits: 0 }) : "—"}
                    </td>
                    <td className="py-1 text-right text-slate-400">
                      {c.send_out_gwh != null ? c.send_out_gwh.toFixed(0) : "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-2">
            Fullness % = inventory / technical (tank) capacity. Click a country for its full timeline.
          </p>
        </div>
      )}
    </Panel>
  );
}
