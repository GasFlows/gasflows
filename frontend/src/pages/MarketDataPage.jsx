import MarketBenchmarksPanel from "../components/MarketBenchmarksPanel";
import SupplyDemandPanel from "../components/SupplyDemandPanel";
import CompaniesPanel from "../components/CompaniesPanel";

export default function MarketDataPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — Market Data</h1>
        <p className="text-sm text-slate-500">
          Gas price benchmarks, a fundamentals supply-demand equilibrium reading, and listed LNG shipping
          company quotes/metrics, from free public sources (EIA, World Bank Pink Sheet, JODI, IGU, Yahoo
          Finance).
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4">
        <MarketBenchmarksPanel />
        <SupplyDemandPanel />
        <CompaniesPanel />
      </div>

      <footer className="text-xs text-slate-600 pt-2">
        Sources: EIA (Henry Hub daily spot), World Bank Pink Sheet (Europe/Japan LNG monthly benchmarks —
        approximate but not identical to TTF/JKM), JODI + IGU (supply-demand equilibrium model — see the panel's
        own methodology note), Yahoo Finance (company quotes/metrics, unofficial free API, ~15-20min delayed).
      </footer>
    </div>
  );
}
