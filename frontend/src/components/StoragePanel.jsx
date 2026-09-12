import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function StoragePanel() {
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
                <th className="text-right py-1">Inventory (GWh)</th>
                <th className="text-right py-1">Send-out (GWh/d)</th>
              </tr>
            </thead>
            <tbody>
              {countries
                .slice()
                .sort((a, b) => (b.inventory_gwh ?? 0) - (a.inventory_gwh ?? 0))
                .map((c) => (
                  <tr key={c.country} className="border-t border-slate-800">
                    <td className="py-1 text-slate-300">{c.country}</td>
                    <td className="py-1 text-right text-slate-200">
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
            ALSI doesn't report a tank-fullness percentage for LNG import terminals the way AGSI does for
            underground gas storage — inventory and send-out volumes are what's available.
          </p>
        </div>
      )}
    </Panel>
  );
}
