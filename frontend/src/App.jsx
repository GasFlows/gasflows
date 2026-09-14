import { BrowserRouter, Routes, Route } from "react-router-dom";
import NavBar from "./components/NavBar";
import SiteFooter from "./components/SiteFooter";
import DashboardPage from "./pages/DashboardPage";
import MapPage from "./pages/MapPage";
import MarketDataPage from "./pages/MarketDataPage";
import PortsPage from "./pages/PortsPage";
import RouteCalculatorPage from "./pages/RouteCalculatorPage";
import FleetDeploymentPage from "./pages/FleetDeploymentPage";
import NewsPage from "./pages/NewsPage";
import FleetPage from "./pages/FleetPage";
import FundamentalsPage from "./pages/FundamentalsPage";
import AboutPage from "./pages/AboutPage";
import DataSourcesPage from "./pages/DataSourcesPage";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen text-slate-100 p-4 md:p-6">
        <NavBar />
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/market" element={<MarketDataPage />} />
          <Route path="/ports" element={<PortsPage />} />
          <Route path="/route-calculator" element={<RouteCalculatorPage />} />
          <Route path="/fleet-deployment" element={<FleetDeploymentPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/fleet" element={<FleetPage />} />
          <Route path="/fundamentals" element={<FundamentalsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/data" element={<DataSourcesPage />} />
        </Routes>
        <SiteFooter />
      </div>
    </BrowserRouter>
  );
}
