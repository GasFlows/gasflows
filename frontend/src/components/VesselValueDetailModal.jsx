import { useApi } from "../useApi";
import { api } from "../api";

export default function VesselValueDetailModal({ segment, valueType, onClose }) {
  const { data, loading, error } = useApi(() => api.vesselValuesList(segment, valueType), [segment, valueType]);
  const rows = data?.values ?? [];
  const included = rows.filter((r) => r.include_in_average);
  const avg = included.length
    ? included.reduce((sum, r) => sum + r.price_usd_million, 0) / included.length
    : null;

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
        <div className="flex items-center justify-between mb-1 gap-3">
          <h3 className="text-base font-semibold text-slate-100">
            {segment} — {valueType === "newbuild" ? "Newbuild" : "Secondhand"}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none px-2"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {avg != null && (
          <p className="text-sm text-slate-400 mb-3">
            Current average: <span className="text-slate-200 font-medium">${avg.toFixed(1)}m</span> across{" "}
            {included.length} data point{included.length === 1 ? "" : "s"}
            {rows.length > included.length ? ` (+${rows.length - included.length} shown below for context, excluded from the average)` : ""}
          </p>
        )}

        {loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
        {!loading && !error && rows.length === 0 && <p className="text-slate-500 text-sm">No data points found.</p>}

        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead className="text-slate-500 text-xs uppercase">
                <tr className="text-left">
                  <th className="py-1 pr-2">Date</th>
                  <th className="py-1 pr-2">Vessel / Counterparty</th>
                  {valueType === "secondhand" && <th className="py-1 pr-2">Age</th>}
                  <th className="py-1 pr-2 text-right">Price ($m)</th>
                  <th className="py-1 pr-2">Note</th>
                  <th className="py-1">Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr
                    key={i}
                    className={`border-t border-slate-800 align-top ${r.include_in_average ? "" : "opacity-50"}`}
                  >
                    <td className="py-1.5 pr-2 text-slate-400 whitespace-nowrap">{r.as_of}</td>
                    <td className="py-1.5 pr-2 text-slate-200">
                      {r.vessel_name ?? "—"}
                      {r.buyer && <div className="text-slate-500 text-xs">buyer: {r.buyer}</div>}
                      {r.seller && <div className="text-slate-500 text-xs">seller: {r.seller}</div>}
                    </td>
                    {valueType === "secondhand" && (
                      <td className="py-1.5 pr-2 text-slate-400">{r.age_years != null ? `${r.age_years}yr` : "—"}</td>
                    )}
                    <td className="py-1.5 pr-2 text-right text-slate-200 whitespace-nowrap">
                      ${r.price_usd_million.toLocaleString()}m
                    </td>
                    <td className="py-1.5 pr-2 text-slate-500 text-xs max-w-[220px]">{r.note ?? "—"}</td>
                    <td className="py-1.5 text-slate-500 text-xs whitespace-nowrap">
                      {r.source_url ? (
                        <a className="underline hover:text-slate-300" href={r.source_url} target="_blank" rel="noreferrer">
                          {r.source}
                        </a>
                      ) : (
                        r.source
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
