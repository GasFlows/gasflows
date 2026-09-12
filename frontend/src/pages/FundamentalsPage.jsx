import FreightPanel from "../components/FreightPanel";
import SupplyDemandPanel from "../components/SupplyDemandPanel";

export default function FundamentalsPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — Freight & Supply-Demand Fundamentals</h1>
        <p className="text-sm text-slate-500">
          Two separate fundamentals models, not market rate/price forecasts: an LNGC shipping tightness index
          (fleet supply vs. ton-mile demand) and an LNG molecule supply-demand equilibrium reading (liquefaction
          capacity vs. import demand). Both improved after reviewing FTI Consulting's ACCC-commissioned "LNG
          Freight Rate Estimates" report (June 2024) — see each panel's methodology note for what changed.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4">
        <FreightPanel />
        <SupplyDemandPanel />
      </div>

      <footer className="text-xs text-slate-600 pt-2">
        Sources: JODI-Gas (export/import volumes), IGU World LNG Report 2026 (fleet reference, terminal capacity,
        project pipeline), World Bank Pink Sheet (Europe/Japan LNG price benchmarks, for the reported
        correlations). Neither model outputs a specific price forecast.
      </footer>
    </div>
  );
}
