const BASE = import.meta.env.VITE_API_BASE || "";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json();
}

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(detail?.detail ? JSON.stringify(detail.detail) : `${path} -> ${res.status}`);
  }
  return res.json();
}

export const api = {
  overview: () => get("/api/overview/summary"),
  exporters: () => get("/api/trade/exporters"),
  importers: () => get("/api/trade/importers"),
  countryTrend: (country, direction, months = 36) =>
    get(`/api/trade/country/${encodeURIComponent(country)}?direction=${direction}&months=${months}`),
  storageLatest: () => get("/api/storage/latest"),
  storageTrend: (country, days = 365) =>
    get(`/api/storage/trend?country=${encodeURIComponent(country)}&days=${days}`),
  terminalsByCountry: () => get("/api/terminals/by-country"),
  terminalsList: () => get("/api/terminals/list"),
  projectsByYear: () => get("/api/projects/by-year"),
  projectsList: () => get("/api/projects/list"),
  freightIndex: () => get("/api/freight/index"),
  freightLatest: () => get("/api/freight/latest"),
  lngBalance: () => get("/api/equilibrium/lng-balance"),
  companies: () => get("/api/companies/list"),
  upiIndex: () => get("/api/companies/upi-index"),
  charterFixtures: () => get("/api/charter-rates/fixtures"),
  vesselValuesBySegment: () => get("/api/vessel-values/by-segment"),
  vesselValuesList: (segment, valueType) =>
    get(`/api/vessel-values/list?segment=${encodeURIComponent(segment)}&value_type=${encodeURIComponent(valueType)}`),
  mapRoutes: () => get("/api/map/routes"),
  mapVessels: () => get("/api/map/vessels"),
  mapFleetSummary: () => get("/api/map/fleet-summary"),
  mapRouteProfitability: () => get("/api/map/route-profitability"),
  mapPortsOverview: () => get("/api/map/ports-overview"),
  portsTopFacilities: (limit = 10) => get(`/api/ports/top-facilities?limit=${limit}`),
  portHistory: (terminalName) => get(`/api/ports/history?terminal_name=${encodeURIComponent(terminalName)}`),
  marketBenchmarks: () => get("/api/market/benchmarks"),
  newsArticles: () => get("/api/news/articles?limit=150"),
  fleetVessels: () => get("/api/fleet/vessels"),
  fleetOrderbook: () => get("/api/fleet/orderbook"),
  routeCalculatorOptions: () => get("/api/route-calculator/options"),
  routeCalculatorCompute: (params) => get(`/api/route-calculator/compute?${new URLSearchParams(params).toString()}`),
  fleetDeploymentCaseStudy: () => get("/api/fleet-deployment/case-study"),
  fleetDeploymentCompute: (body) => post("/api/fleet-deployment/compute", body),
};
