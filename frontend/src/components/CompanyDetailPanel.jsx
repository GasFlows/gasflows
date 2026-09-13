import Panel from "./Panel";
import { formatCompactCurrency, formatPercent, formatPrice, formatRatio } from "../format";

function Stat({ label, value }) {
  return (
    <div>
      <div className="text-[11px] text-slate-500 uppercase tracking-wide">{label}</div>
      <div className="text-slate-200 text-sm">{value}</div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wide mb-2">{title}</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{children}</div>
    </div>
  );
}

function ratioX(value, digits = 2) {
  return value == null ? "—" : `${formatRatio(value, digits)}x`;
}

export default function CompanyDetailPanel({ company, methodology, onClose }) {
  if (!company) return null;
  const c = company;

  return (
    <Panel
      title={`${c.name} (${c.ticker})`}
      source={c.most_recent_quarter ? `Most recent quarter: ${c.most_recent_quarter}` : undefined}
      actions={
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-100 text-xs px-2 py-0.5 rounded hover:bg-slate-800/60"
        >
          ✕ Close
        </button>
      }
      className="col-span-2"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-4 pb-3 border-b border-slate-800">
        <span className="text-2xl font-bold text-slate-100">{formatPrice(c.price, c.currency)}</span>
        <span className={`text-sm font-medium ${c.day_change_pct > 0 ? "text-emerald-400" : c.day_change_pct < 0 ? "text-red-400" : "text-slate-400"}`}>
          {c.day_change_pct != null ? formatPercent(c.day_change_pct * 100) : "—"} today
        </span>
        <span className="text-xs text-slate-500">
          {c.exchange} · {c.segment}
        </span>
        <span className="text-xs text-slate-500">
          52wk range: {formatPrice(c.fifty_two_week_low, c.currency)} – {formatPrice(c.fifty_two_week_high, c.currency)}
        </span>
      </div>

      <div className="space-y-4">
        <Section title="Size">
          <Stat label="Market cap" value={formatCompactCurrency(c.market_cap_usd, "USD")} />
          <Stat label="Enterprise value" value={formatCompactCurrency(c.enterprise_value, c.currency)} />
          <Stat label="Revenue (TTM)" value={formatCompactCurrency(c.revenue_ttm, c.currency)} />
          <Stat label="EBITDA (TTM)" value={formatCompactCurrency(c.ebitda_ttm, c.currency)} />
          <Stat label="Net income (TTM)" value={formatCompactCurrency(c.net_income_ttm, c.currency)} />
          <Stat label="EPS (TTM)" value={c.eps_ttm != null ? formatPrice(c.eps_ttm, c.currency) : "—"} />
        </Section>

        <Section title="Valuation (equity)">
          <Stat label="P/E" value={formatRatio(c.pe_ratio)} />
          <Stat label="Forward P/E" value={formatRatio(c.forward_pe)} />
          <Stat label="PEG ratio" value={formatRatio(c.peg_ratio)} />
          <Stat label="P/B" value={formatRatio(c.price_to_book)} />
          <Stat label="Book value/share" value={c.book_value_per_share != null ? formatPrice(c.book_value_per_share, c.currency) : "—"} />
          <Stat label="EV/EBITDA" value={ratioX(c.ev_to_ebitda)} />
          <Stat label="Dividend yield" value={formatPercent(c.dividend_yield_pct)} />
          <Stat label="Payout ratio" value={formatPercent(c.payout_ratio_pct)} />
        </Section>

        <Section title="Profitability">
          <Stat label="Profit margin" value={formatPercent(c.profit_margin_pct)} />
          <Stat label="Operating margin" value={formatPercent(c.operating_margin_pct)} />
          <Stat label="EBITDA margin" value={formatPercent(c.ebitda_margin_pct)} />
          <Stat label="Return on equity" value={formatPercent(c.return_on_equity_pct)} />
          <Stat label="Return on assets" value={formatPercent(c.return_on_assets_pct)} />
        </Section>

        <Section title="Credit & liquidity">
          <Stat label="Debt/Equity" value={formatRatio(c.debt_to_equity)} />
          <Stat label="Debt/EBITDA" value={ratioX(c.debt_to_ebitda)} />
          <Stat label="Net Debt/EBITDA" value={ratioX(c.net_debt_to_ebitda)} />
          <Stat label="Current ratio" value={ratioX(c.current_ratio)} />
          <Stat label="Quick ratio" value={ratioX(c.quick_ratio)} />
          <Stat label="Total debt" value={formatCompactCurrency(c.total_debt, c.currency)} />
          <Stat label="Total cash" value={formatCompactCurrency(c.total_cash, c.currency)} />
          <Stat label="Operating cash flow" value={formatCompactCurrency(c.operating_cashflow, c.currency)} />
          <Stat label="Free cash flow" value={formatCompactCurrency(c.free_cashflow, c.currency)} />
        </Section>

        <Section title="Growth & risk">
          <Stat label="Revenue growth" value={formatPercent(c.revenue_growth_pct)} />
          <Stat label="Earnings growth" value={formatPercent(c.earnings_growth_pct)} />
          <Stat label="Beta" value={formatRatio(c.beta)} />
        </Section>
      </div>

      {c.notes && <p className="text-xs text-slate-500 mt-4 pt-3 border-t border-slate-800">{c.notes}</p>}
      {methodology && <p className="text-xs text-slate-600 mt-2">{methodology}</p>}
    </Panel>
  );
}
