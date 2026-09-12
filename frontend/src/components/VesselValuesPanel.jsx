import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

function ageLabel(v) {
  if (v.value_type === "newbuild") return "New";
  if (v.age_years == null) return "—";
  return `${v.age_years}yr`;
}

function counterparty(v) {
  const parts = [];
  if (v.vessel_name) parts.push(v.vessel_name);
  if (v.buyer) parts.push(`buyer: ${v.buyer}`);
  if (v.seller) parts.push(`seller: ${v.seller}`);
  return parts.length ? parts.join(" · ") : "—";
}

export default function VesselValuesPanel() {
  const { data, loading, error } = useApi(api.vesselValues, []);
  const values = data?.values ?? [];
  const newbuilds = values.filter((v) => v.value_type === "newbuild");
  const secondhand = values.filter((v) => v.value_type === "secondhand");

  return (
    <Panel title="LNGC Newbuild &amp; Secondhand Values" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && values.length === 0 && (
        <p className="text-slate-500 text-sm">No vessel value data curated yet.</p>
      )}
      {values.length > 0 && (
        <div className="space-y-4">
          {[
            { title: "Newbuild prices", rows: newbuilds },
            { title: "Secondhand values", rows: secondhand },
          ]
            .filter((section) => section.rows.length > 0)
            .map((section) => (
              <div key={section.title} className="overflow-x-auto">
                <h4 className="text-xs uppercase tracking-wide text-slate-400 mb-1">{section.title}</h4>
                <table className="w-full text-sm min-w-[760px]">
                  <thead className="text-slate-500 text-xs uppercase">
                    <tr className="text-left">
                      <th className="py-1 pr-2">Segment</th>
                      <th className="py-1 pr-2">Age</th>
                      <th className="py-1 pr-2 text-right">Price ($m)</th>
                      <th className="py-1 pr-2">Vessel / Counterparty</th>
                      <th className="py-1 pr-2">Date</th>
                      <th className="py-1">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((v, i) => (
                      <tr key={i} className="border-t border-slate-800 align-top">
                        <td className="py-1.5 pr-2 text-slate-200">{v.vessel_segment}</td>
                        <td className="py-1.5 pr-2 text-slate-400">{ageLabel(v)}</td>
                        <td className="py-1.5 pr-2 text-right text-slate-200 whitespace-nowrap">
                          ${v.price_usd_million.toLocaleString()}m
                        </td>
                        <td className="py-1.5 pr-2 text-slate-400">{counterparty(v)}</td>
                        <td className="py-1.5 pr-2 text-slate-400 whitespace-nowrap">{v.as_of}</td>
                        <td className="py-1.5 text-slate-500">
                          {v.source_url ? (
                            <a className="underline hover:text-slate-300" href={v.source_url} target="_blank" rel="noreferrer">
                              {v.source}
                            </a>
                          ) : (
                            v.source
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          <p className="text-xs text-slate-500">
            Curated benchmark assessments and individual sale/order transactions from public sources — not a live
            feed or a substitute for a licensed Clarksons SIN/VesselsValue/Fearnleys assessment.
          </p>
        </div>
      )}
    </Panel>
  );
}
