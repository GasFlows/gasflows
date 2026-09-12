import { BrowserRouter, Routes, Route } from "react-router-dom";
import NavBar from "./components/NavBar";
import DashboardPage from "./pages/DashboardPage";
import MapPage from "./pages/MapPage";
import MarketDataPage from "./pages/MarketDataPage";
import PortsPage from "./pages/PortsPage";
import NewsPage from "./pages/NewsPage";
import FleetPage from "./pages/FleetPage";
import FundamentalsPage from "./pages/FundamentalsPage";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#0b1220] text-slate-100 p-4 md:p-6">
        <NavBar />
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/market" element={<MarketDataPage />} />
          <Route path="/ports" element={<PortsPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/fleet" element={<FleetPage />} />
          <Route path="/fundamentals" element={<FundamentalsPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
