import { useState } from "react";
import Panel from "./Panel";
import CompanyDetailPanel from "./CompanyDetailPanel";
import { useApi } from "../useApi";
import { api } from "../api";
import { formatCompactCurrency, formatPercent, formatPrice, formatRatio } from "../format";

export default function CompaniesPanel() {
  const { data, loading, error } = useApi(api.companies, []);
  const companies = data?.companies ?? [];
  const [selectedTicker, setSelectedTicker] = useState(null);
  const selected = companies.find((c) => c.ticker === selectedTicker) ?? null;

  return (
    <>
      <Panel title="LNG Shipping Companies" source={data?.source} className="col-span-2">
        {loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
        {companies.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead className="text-slate-500 text-xs uppercase">
                <tr className="text-right">
                  <th className="text-left py-1 pr-2">Company</th>
                  <th className="text-left py-1 pr-2">Segment</th>
                  <th className="py-1 px-2">Price</th>
                  <th className="py-1 px-2">Chg</th>
                  <th className="py-1 px-2">Mkt Cap (USD)</th>
                  <th className="py-1 px-2">P/E</th>
                  <th className="py-1 px-2">P/B</th>
                  <th className="py-1 px-2">Div Yld</th>
                  <th className="py-1 px-2">EV/EBITDA</th>
                  <th className="py-1 px-2">ROE</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr
                    key={c.ticker}
                    onClick={() => setSelectedTicker(c.ticker)}
                    className={`border-t border-slate-800 text-right cursor-pointer hover:bg-slate-800/40 ${
                      c.ticker === selectedTicker ? "bg-sky-500/10" : ""
                    }`}
                  >
                    <td className="py-1.5 pr-2 text-left">
                      <div className="text-slate-200 hover:text-sky-300">{c.name}</div>
                      <div className="text-slate-500 text-xs">
                        {c.ticker} · {c.exchange}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2 text-left text-slate-400 text-xs max-w-[160px]">{c.segment}</td>
                    <td className="py-1.5 px-2 text-slate-200">{formatPrice(c.price, c.currency)}</td>
                    <td className={`py-1.5 px-2 ${c.day_change_pct > 0 ? "text-emerald-400" : c.day_change_pct < 0 ? "text-red-400" : "text-slate-400"}`}>
                      {c.day_change_pct != null ? formatPercent(c.day_change_pct * 100) : "—"}
                    </td>
                    <td className="py-1.5 px-2 text-slate-300">{formatCompactCurrency(c.market_cap_usd, "USD")}</td>
                    <td className="py-1.5 px-2 text-slate-300">{formatRatio(c.pe_ratio)}</td>
                    <td className="py-1.5 px-2 text-slate-300">{formatRatio(c.price_to_book)}</td>
                    <td className="py-1.5 px-2 text-slate-300">{formatPercent(c.dividend_yield_pct)}</td>
                    <td className="py-1.5 px-2 text-slate-300">{formatRatio(c.ev_to_ebitda)}</td>
                    <td className="py-1.5 px-2 text-slate-300">{formatPercent(c.return_on_equity_pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 mt-2">
              Click a company for a detailed financial and credit-ratio breakdown. Several well-known names in this
              space (GasLog, Hoegh LNG, Teekay LNG, Cool Company) were taken private 2021-2026 and are intentionally
              excluded. Diversified carriers (MOL, NYK, K Line, COSCO Energy, MISC, Pan Ocean) carry LNG as one
              segment among several — ratios reflect the whole company, not just LNG.
            </p>
          </div>
        )}
      </Panel>

      {selected && (
        <CompanyDetailPanel company={selected} methodology={data?.methodology} onClose={() => setSelectedTicker(null)} />
      )}
    </>
  );
}
