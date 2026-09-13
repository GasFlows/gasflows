import { Fragment, useMemo, useState } from "react";
import { useApi } from "../useApi";
import { api } from "../api";
import KpiCard from "../components/KpiCard";
import Panel from "../components/Panel";
import PortCongestionMap from "../components/PortCongestionMap";

const TYPE_LABEL = { liquefaction: "LNG Export", regasification: "LNG Import" };

function TypeFilterButton({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
        active ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
      }`}
    >
      {label}
    </button>
  );
}

export default function PortsPage() {
  const { data, loading, error } = useApi(api.mapPortsOverview, []);
  const [typeFilter, setTypeFilter] = useState("all"); // all | liquefaction | regasification
  const [country, setCountry] = useState("all");
  const [sortKey, setSortKey] = useState("vessels_in_port");
  const [sortDir, setSortDir] = useState("desc");
  const [expanded, setExpanded] = useState(null); // terminal_name

  const terminals = data?.terminals ?? [];
  const countries = useMemo(() => [...new Set(terminals.map((t) => t.country))].sort(), [terminals]);

  const filtered = useMemo(() => {
    let rows = terminals;
    if (typeFilter !== "all") rows = rows.filter((t) => t.facility_type === typeFilter);
    if (country !== "all") rows = rows.filter((t) => t.country === country);
    const sorted = [...rows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === "string" ? av.localeCompare(bv) : av - bv;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [terminals, typeFilter, country, sortKey, sortDir]);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const sortArrow = (key) => (sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : " ⇅");

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Ports &amp; Terminals</h1>
        <p className="text-sm text-slate-500">
          {data ? `${terminals.length} terminals` : "Loading…"} · which LNG carriers are currently in port, derived
          from our own AIS arrival/departure detection (not a live proximity check).
        </p>
      </header>

      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <KpiCard label="LNG export terminals" value={data.summary.lng_export_terminals} />
            <KpiCard label="LNG import terminals" value={data.summary.lng_import_terminals} />
            <KpiCard label="Vessels in port right now" value={data.summary.vessels_in_port_now} />
          </div>

          <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 shadow-lg shadow-black/20">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1">
                <TypeFilterButton label="All" active={typeFilter === "all"} onClick={() => setTypeFilter("all")} />
                <TypeFilterButton
                  label="Export"
                  active={typeFilter === "liquefaction"}
                  onClick={() => setTypeFilter("liquefaction")}
                />
                <TypeFilterButton
                  label="Import"
                  active={typeFilter === "regasification"}
                  onClick={() => setTypeFilter("regasification")}
                />
              </div>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="bg-slate-950/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-300"
              >
                <option value="all">🌎 All countries</option>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500 ml-auto">{filtered.length} / {terminals.length} terminals</span>
            </div>
          </div>

          <Panel title="LNG Port Congestion (Vessels In Port)" source={data.source}>
            <PortCongestionMap terminals={filtered} />
            {filtered.every((t) => t.vessels_in_port === 0) && (
              <p className="text-xs text-slate-500 mt-2">
                No vessels currently in port among the filtered terminals — either none are there right now, or the
                AIS pipeline hasn't observed one yet (coastal coverage only, see below).
              </p>
            )}
          </Panel>

          <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 shadow-lg shadow-black/20">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead className="text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="text-left py-1 pr-2 cursor-pointer select-none" onClick={() => toggleSort("terminal_name")}>
                      Terminal{sortArrow("terminal_name")}
                    </th>
                    <th className="text-left py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("country")}>
                      Country{sortArrow("country")}
                    </th>
                    <th className="text-left py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("facility_type")}>
                      Type{sortArrow("facility_type")}
                    </th>
                    <th className="text-right py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("capacity_mtpa")}>
                      Capacity (Mtpa){sortArrow("capacity_mtpa")}
                    </th>
                    <th className="text-right py-1 pl-2 cursor-pointer select-none" onClick={() => toggleSort("vessels_in_port")}>
                      In Port ⚓{sortArrow("vessels_in_port")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t) => (
                    <Fragment key={t.terminal_name}>
                      <tr
                        className="border-t border-slate-800 hover:bg-slate-800/30 cursor-pointer"
                        onClick={() => setExpanded(expanded === t.terminal_name ? null : t.terminal_name)}
                      >
                        <td className="py-1.5 pr-2 text-slate-200">{t.terminal_name}</td>
                        <td className="py-1.5 px-2 text-slate-400">{t.country}</td>
                        <td className="py-1.5 px-2 text-slate-400 text-xs">{TYPE_LABEL[t.facility_type] ?? t.facility_type}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300">{t.capacity_mtpa?.toFixed(1)}</td>
                        <td className={`py-1.5 pl-2 text-right font-medium ${t.vessels_in_port > 0 ? "text-sky-300" : "text-slate-600"}`}>
                          {t.vessels_in_port > 0 ? t.vessels_in_port : "—"}
                        </td>
                      </tr>
                      {expanded === t.terminal_name && t.vessels.length > 0 && (
                        <tr className="bg-slate-950/40">
                          <td colSpan={5} className="px-2 py-2">
                            <table className="w-full text-xs">
                              <thead className="text-slate-500">
                                <tr>
                                  <th className="text-left py-1 pr-2">Vessel</th>
                                  <th className="text-left py-1 px-2">State</th>
                                  <th className="text-left py-1 px-2">Arrived (last observed)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {t.vessels.map((v) => (
                                  <tr key={v.imo} className="border-t border-slate-800/60">
                                    <td className="py-1 pr-2 text-slate-300">{v.vessel_name}</td>
                                    <td className="py-1 px-2 text-slate-400">{v.state ?? "—"}</td>
                                    <td className="py-1 px-2 text-slate-400">{new Date(v.since).toLocaleString()}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            {data.source} "In port" means our AIS pipeline's latest recorded event for that vessel is an arrival at
            this terminal with no departure yet — not every vessel physically in port will have been observed by
            free terrestrial AIS, so these counts are a lower bound, not a census.
          </p>
        </>
      )}
    </div>
  );
}
