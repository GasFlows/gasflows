import { Link } from "react-router-dom";
import FleetStatusStrip from "../components/FleetStatusStrip";
import TradeFlowMap from "../components/TradeFlowMap";
import RouteProfitabilityPanel from "../components/RouteProfitabilityPanel";

export default function MapPage() {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">LNG Trade Flow Map</h1>
        <p className="text-sm text-slate-500">
          Dominant trade routes (curated) plus live LNG carrier positions and observed travel times from free AIS
          data (AISstream.io). Coverage is coastal/terrestrial only — see each panel's caption for what that means.
          Port congestion has moved to the <Link to="/ports" className="text-sky-400 hover:underline">Ports</Link>{" "}
          tab.
        </p>
      </header>

      <FleetStatusStrip />

      <div className="grid grid-cols-1 gap-4">
        <TradeFlowMap />
        <RouteProfitabilityPanel />
      </div>
    </div>
  );
}
