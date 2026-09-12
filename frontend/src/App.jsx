import OverviewStrip from "./components/OverviewStrip";
import TradeBarPanel from "./components/TradeBarPanel";
import StoragePanel from "./components/StoragePanel";
import TerminalsPanel from "./components/TerminalsPanel";
import ProjectsPanel from "./components/ProjectsPanel";
import FreightPanel from "./components/FreightPanel";
import CompaniesPanel from "./components/CompaniesPanel";
import CharterRatesPanel from "./components/CharterRatesPanel";
import { api } from "./api";

export default function App() {
  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100 p-4 md:p-6 space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — Global LNG Trade Flow Dashboard</h1>
        <p className="text-sm text-slate-500">
          Seaborne LNG trade, storage, liquefaction supply, and freight fundamentals, aggregated from free public
          sources (JODI, GIE ALSI, IGU). Not a substitute for licensed AIS/market data.
        </p>
      </header>

      <OverviewStrip />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TradeBarPanel title="Top LNG Exporters" fetcher={api.exporters} dataKey="exporters" color="#38bdf8" />
        <TradeBarPanel title="Top LNG Importers" fetcher={api.importers} dataKey="importers" color="#4ade80" />
        <StoragePanel />
        <TerminalsPanel />
        <ProjectsPanel />
        <FreightPanel />
        <CompaniesPanel />
        <CharterRatesPanel />
      </div>

      <footer className="text-xs text-slate-600 pt-2">
        Sources: JODI-Gas World Database (monthly trade), GIE ALSI (daily EU terminal storage), IGU World LNG Report
        2026 (liquefaction capacity &amp; project pipeline, annual), Yahoo Finance (company quotes/metrics), curated
        trade-press samples (time charter rates). Freight index and charter-rate levels are model/sample-derived, not
        market rate quotes.
      </footer>
    </div>
  );
}
