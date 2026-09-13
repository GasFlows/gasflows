import { Link } from "react-router-dom";

export default function AboutPage() {
  return (
    <div className="space-y-4 max-w-2xl">
      <header>
        <h1 className="text-xl font-bold tracking-tight">About</h1>
      </header>

      <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 space-y-3 text-sm text-slate-300 leading-relaxed">
        <p>
          GasFlows is a hobby project — a single-page dashboard built to give a concise, at-a-glance view of the
          current state of the global seaborne LNG market: trade flows, storage, fleet, freight fundamentals, and
          the companies that ship it. It isn't a commercial product, and it isn't affiliated with any exchange,
          index provider, or data vendor named on the site.
        </p>

        <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide pt-2">Disclaimer</h2>
        <p>
          Everything here is built solely from freely available public data — see the{" "}
          <Link to="/data" className="text-sky-400 hover:underline">
            Data Sources
          </Link>{" "}
          page for the full list. Free sources come with real limits: figures can be delayed, incomplete,
          approximate, or simply wrong, and some panels (the freight tightness index, the LNG supply-demand
          balance, route profitability, the UPI index tracker) are GasFlows' own models built on top of that
          data, not licensed market feeds — each is labeled with its own methodology note where it appears.
        </p>
        <p className="font-medium text-slate-200">
          There is no guarantee of accuracy, completeness, or timeliness for any data on this site. Don't rely on
          it as the sole basis for a trading, investment, or operational decision.
        </p>
      </div>
    </div>
  );
}
