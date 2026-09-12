import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

function formatRate(f) {
  if (f.rate_usd_per_day != null) return `$${f.rate_usd_per_day.toLocaleString()}/day`;
  if (f.rate_note) return f.rate_note;
  return "undisclosed";
}

export default function CharterRatesPanel() {
  const { data, loading, error } = useApi(api.charterFixtures, []);
  const fixtures = data?.fixtures ?? [];

  return (
    <Panel title="Recent LNGC Time Charter Fixtures" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && fixtures.length === 0 && (
        <p className="text-slate-500 text-sm">No fixtures curated yet.</p>
      )}
      {fixtures.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead className="text-slate-500 text-xs uppercase">
              <tr className="text-left">
                <th className="py-1 pr-2">Date</th>
                <th className="py-1 pr-2">Charterer</th>
                <th className="py-1 pr-2">Owner / Vessel</th>
                <th className="py-1 pr-2">Vessel type</th>
                <th className="py-1 pr-2 text-right">Rate</th>
                <th className="py-1 pr-2">Duration</th>
                <th className="py-1 pr-2">Route</th>
                <th className="py-1">Source</th>
              </tr>
            </thead>
            <tbody>
              {fixtures.map((f, i) => (
                <tr key={i} className="border-t border-slate-800 align-top">
                  <td className="py-1.5 pr-2 text-slate-400 whitespace-nowrap">{f.fixture_date}</td>
                  <td className="py-1.5 pr-2 text-slate-200">{f.charterer}</td>
                  <td className="py-1.5 pr-2 text-slate-300">
                    {f.owner ?? "—"}
                    {f.vessel_name && <span className="text-slate-500"> ({f.vessel_name})</span>}
                  </td>
                  <td className="py-1.5 pr-2 text-slate-400">
                    {[f.vessel_capacity_cbm ? `${f.vessel_capacity_cbm.toLocaleString()} cbm` : null, f.propulsion]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </td>
                  <td className="py-1.5 pr-2 text-right text-slate-200 whitespace-nowrap">{formatRate(f)}</td>
                  <td className="py-1.5 pr-2 text-slate-300 whitespace-nowrap">{f.duration}</td>
                  <td className="py-1.5 pr-2 text-slate-400">{f.route ?? "—"}</td>
                  <td className="py-1.5 text-slate-500">
                    {f.source_url ? (
                      <a className="underline hover:text-slate-300" href={f.source_url} target="_blank" rel="noreferrer">
                        {f.source}
                      </a>
                    ) : (
                      f.source
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-2">
            Individually reported fixtures, not a comprehensive list — too few LNGC fixtures are ever publicly
            disclosed to support a meaningful average rate by vessel class, so these are shown one by one instead.
          </p>
        </div>
      )}
    </Panel>
  );
}
