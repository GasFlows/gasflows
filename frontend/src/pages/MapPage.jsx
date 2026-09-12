import FleetStatusStrip from "../components/FleetStatusStrip";
import TradeFlowMap from "../components/TradeFlowMap";
import CongestionHeatmapPanel from "../components/CongestionHeatmapPanel";
import TravelTimesPanel from "../components/TravelTimesPanel";

export default function MapPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — LNG Trade Flow Map</h1>
        <p className="text-sm text-slate-500">
          Dominant trade routes (curated) plus live LNG carrier positions, port congestion, and observed travel
          times from free AIS data (AISstream.io). Coverage is coastal/terrestrial only — see each panel's caption
          for what that means.
        </p>
      </header>

      <FleetStatusStrip />

      <div className="grid grid-cols-1 gap-4">
        <TradeFlowMap />
        <CongestionHeatmapPanel />
        <TravelTimesPanel />
      </div>
    </div>
  );
}
