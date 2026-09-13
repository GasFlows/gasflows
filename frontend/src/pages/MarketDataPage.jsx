import { Link } from "react-router-dom";
import MarketBenchmarksPanel from "../components/MarketBenchmarksPanel";
import CompaniesPanel from "../components/CompaniesPanel";
import UpiIndexPanel from "../components/UpiIndexPanel";

export default function MarketDataPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Market Data</h1>
        <p className="text-sm text-slate-500">
          Gas price benchmarks and listed LNG shipping company quotes/metrics, from free public sources
          (EIA, World Bank Pink Sheet, Yahoo Finance).
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4">
        <MarketBenchmarksPanel />
        <UpiIndexPanel />
        <CompaniesPanel />
      </div>

      <footer className="text-xs text-slate-600 pt-2">
        Sources: EIA (Henry Hub daily spot), World Bank Pink Sheet (Europe/Japan LNG monthly benchmarks —
        approximate but not identical to TTF/JKM), Yahoo Finance (company quotes/metrics, unofficial free API,
        ~15-20min delayed). The freight tightness index and LNG supply-demand equilibrium model are on the{" "}
        <Link to="/fundamentals" className="text-sky-400 hover:underline">Fundamentals</Link> tab.
      </footer>
    </div>
  );
}
