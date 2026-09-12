import { useState } from "react";
import OverviewStrip from "../components/OverviewStrip";
import TradeBarPanel from "../components/TradeBarPanel";
import StoragePanel from "../components/StoragePanel";
import TerminalsPanel from "../components/TerminalsPanel";
import ProjectsPanel from "../components/ProjectsPanel";
import FreightPanel from "../components/FreightPanel";
import MarketBenchmarksPanel from "../components/MarketBenchmarksPanel";
import CompaniesPanel from "../components/CompaniesPanel";
import CharterRatesPanel from "../components/CharterRatesPanel";
import VesselValuesPanel from "../components/VesselValuesPanel";
import CountryTimelineModal from "../components/CountryTimelineModal";
import { api } from "../api";

export default function DashboardPage() {
  const [selected, setSelected] = useState(null); // { country, metric: "storage" | "export" | "import" }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — Global LNG Trade Flow Dashboard</h1>
        <p className="text-sm text-slate-500">
          Seaborne LNG trade, storage, liquefaction supply, and freight fundamentals, aggregated from free public
          sources (JODI, GIE ALSI, IGU). Not a substitute for licensed AIS/market data.
        </p>
      </header>

      <OverviewStrip />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TradeBarPanel
          title="Top LNG Exporters"
          fetcher={api.exporters}
          dataKey="exporters"
          color="#38bdf8"
          direction="export"
          onSelectCountry={(country, direction) => setSelected({ country, metric: direction })}
        />
        <TradeBarPanel
          title="Top LNG Importers"
          fetcher={api.importers}
          dataKey="importers"
          color="#4ade80"
          direction="import"
          onSelectCountry={(country, direction) => setSelected({ country, metric: direction })}
        />
        <StoragePanel onSelectCountry={(country, metric) => setSelected({ country, metric })} />
        <TerminalsPanel />
        <ProjectsPanel />
        <FreightPanel />
        <MarketBenchmarksPanel />
        <CompaniesPanel />
        <CharterRatesPanel />
        <VesselValuesPanel />
      </div>

      <footer className="text-xs text-slate-600 pt-2">
        Sources: JODI-Gas World Database (monthly trade), GIE ALSI (daily EU terminal storage), IGU World LNG Report
        2026 (liquefaction capacity &amp; project pipeline, annual), Yahoo Finance (company quotes/metrics), EIA
        (Henry Hub daily spot) &amp; World Bank Pink Sheet (Europe/Japan LNG monthly benchmarks), curated
        trade-press samples (charter fixtures, vessel values). Freight index is model-derived; charter fixtures and
        vessel values are individually-sourced samples, not market rate quotes; Europe/Japan LNG benchmarks
        approximate but are not identical to TTF/JKM.
      </footer>

      {selected && (
        <CountryTimelineModal
          country={selected.country}
          metric={selected.metric}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
