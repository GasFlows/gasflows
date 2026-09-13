import { Fragment, useMemo, useState } from "react";
import { useApi } from "../useApi";
import { api } from "../api";
import { timeAgo } from "../format";
import KpiCard from "../components/KpiCard";
import OrderbookPanel from "../components/OrderbookPanel";

const STATE_COLOR = {
  laden: "text-emerald-400",
  ballast: "text-sky-400",
  idle: "text-amber-400",
  underway: "text-slate-300",
};

function StatusBadge({ vessel }) {
  const pos = vessel.position;
  if (!pos) return <span className="text-xs text-slate-600">Not tracked</span>;
  const label = pos.inferred_state ?? pos.navigational_status ?? "underway";
  return (
    <span className={`text-xs font-medium capitalize ${STATE_COLOR[label] ?? "text-slate-300"}`}>
      ● {label}
    </span>
  );
}

function LastActivity({ vessel }) {
  const pos = vessel.position;
  if (pos) {
    return (
      <span className="text-xs text-slate-400">
        {pos.destination ? `→ ${pos.destination}` : "live position"} · {timeAgo(pos.observed_at)}
      </span>
    );
  }
  const evt = vessel.last_port_activity;
  if (evt) {
    return (
      <span className="text-xs text-slate-500">
        {evt.event_type === "arrival" ? "Arrived" : "Departed"} {evt.terminal_name} · {timeAgo(evt.event_time)}
      </span>
    );
  }
  return <span className="text-xs text-slate-600">—</span>;
}

function VesselDetail({ vessel }) {
  const pos = vessel.position;
  const evt = vessel.last_port_activity;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
      <div>
        <h4 className="text-slate-500 uppercase tracking-wide mb-1">Live AIS position</h4>
        {pos ? (
          <ul className="space-y-0.5 text-slate-300">
            <li>Position: {pos.latitude.toFixed(3)}, {pos.longitude.toFixed(3)}</li>
            <li>Speed: {pos.speed_over_ground_knots != null ? `${pos.speed_over_ground_knots} kn` : "—"}</li>
            <li>Navigational status: {pos.navigational_status ?? "—"}</li>
            <li>Draught: {pos.draught_m != null ? `${pos.draught_m} m` : "—"}</li>
            <li>Inferred state: {pos.inferred_state ?? "—"}</li>
            <li>Destination (AIS-reported): {pos.destination ?? "—"}</li>
            <li>Last observed: {new Date(pos.observed_at).toLocaleString()}</li>
          </ul>
        ) : (
          <p className="text-slate-600">Not currently visible via free terrestrial AIS.</p>
        )}
      </div>
      <div>
        <h4 className="text-slate-500 uppercase tracking-wide mb-1">Last known port activity</h4>
        {evt ? (
          <ul className="space-y-0.5 text-slate-300">
            <li>{evt.event_type === "arrival" ? "Arrived at" : "Departed from"} {evt.terminal_name} ({evt.country})</li>
            <li>{new Date(evt.event_time).toLocaleString()}</li>
            <li>Vessel state at the time: {evt.vessel_state_at_event ?? "—"}</li>
          </ul>
        ) : (
          <p className="text-slate-600">No recorded arrival/departure near a tracked terminal yet.</p>
        )}
      </div>
      {vessel.name_ambiguous_in_ais && (
        <p className="sm:col-span-2 text-amber-500/80">
          This name is shared by more than one vessel in our fleet reference. AIS position matching only
          attributes a contact here once AIS broadcasts a confirming IMO number — until then, contacts with this
          name stay unresolved rather than being guessed at.
        </p>
      )}
    </div>
  );
}

export default function FleetPage() {
  const { data, loading, error } = useApi(api.fleetVessels, []);
  const [typeFilter, setTypeFilter] = useState("all");
  const [propulsionFilter, setPropulsionFilter] = useState("all");
  const [liveOnly, setLiveOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [expanded, setExpanded] = useState(null);

  const fleet = data?.vessels ?? [];

  const filtered = useMemo(() => {
    let rows = fleet;
    if (typeFilter !== "all") rows = rows.filter((v) => v.vessel_type === typeFilter);
    if (propulsionFilter !== "all") rows = rows.filter((v) => v.propulsion === propulsionFilter);
    if (liveOnly) rows = rows.filter((v) => v.position);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter((v) => v.name.toLowerCase().includes(q) || v.imo.includes(q));
    }
    const sorted = [...rows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === "string" ? av.localeCompare(bv) : (av ?? 0) - (bv ?? 0);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [fleet, typeFilter, propulsionFilter, liveOnly, search, sortKey, sortDir]);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  }

  const sortArrow = (key) => (sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : " ⇅");

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">LNG Fleet</h1>
        <p className="text-sm text-slate-500">
          {data ? `${fleet.length} vessels` : "Loading…"} in the IGU World LNG Report 2026 fleet reference, enriched
          with live AIS position and port-activity history where we have it.
        </p>
      </header>

      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Total vessels" value={data.summary.total_vessels} />
            <KpiCard
              label="Currently visible"
              value={data.summary.currently_visible}
              hint={`${((data.summary.currently_visible / data.summary.total_vessels) * 100).toFixed(1)}% of fleet`}
            />
            <KpiCard label="Average age" value={data.summary.avg_age_years} unit="yrs" />
            <KpiCard
              label="Most common type"
              value={Object.keys(data.summary.by_type)[0]}
              hint={`${Object.values(data.summary.by_type)[0]} vessels`}
            />
          </div>

          <OrderbookPanel />

          <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 shadow-lg shadow-black/20">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                placeholder="Search name or IMO…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-slate-950/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-300 w-48"
              />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-slate-950/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-300"
              >
                <option value="all">All types</option>
                {Object.keys(data.summary.by_type).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={propulsionFilter}
                onChange={(e) => setPropulsionFilter(e.target.value)}
                className="bg-slate-950/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-300"
              >
                <option value="all">All propulsion</option>
                {Object.keys(data.summary.by_propulsion).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setLiveOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  liveOnly ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                }`}
              >
                Live only
              </button>
              <span className="text-xs text-slate-500 ml-auto">{filtered.length} / {fleet.length} vessels</span>
            </div>
          </div>

          <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 shadow-lg shadow-black/20">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[820px]">
                <thead className="text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="text-left py-1 pr-2 cursor-pointer select-none" onClick={() => toggleSort("name")}>
                      Name{sortArrow("name")}
                    </th>
                    <th className="text-left py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("imo")}>
                      IMO{sortArrow("imo")}
                    </th>
                    <th className="text-right py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("capacity_cbm")}>
                      Capacity (cbm){sortArrow("capacity_cbm")}
                    </th>
                    <th className="text-left py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("vessel_type")}>
                      Type{sortArrow("vessel_type")}
                    </th>
                    <th className="text-left py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("propulsion")}>
                      Propulsion{sortArrow("propulsion")}
                    </th>
                    <th className="text-right py-1 px-2 cursor-pointer select-none" onClick={() => toggleSort("age_years")}>
                      Age{sortArrow("age_years")}
                    </th>
                    <th className="text-left py-1 px-2">Status</th>
                    <th className="text-left py-1 pl-2">Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((v) => (
                    <Fragment key={v.imo}>
                      <tr
                        className="border-t border-slate-800 hover:bg-slate-800/30 cursor-pointer"
                        onClick={() => setExpanded(expanded === v.imo ? null : v.imo)}
                      >
                        <td className="py-1.5 pr-2 text-slate-200">
                          {v.name}
                          {v.name_ambiguous_in_ais && <span className="text-amber-500 ml-1" title="Name shared by multiple fleet vessels">⚠</span>}
                        </td>
                        <td className="py-1.5 px-2 text-slate-500 text-xs">{v.imo}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300">{v.capacity_cbm.toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-slate-400 text-xs">{v.vessel_type}</td>
                        <td className="py-1.5 px-2 text-slate-400 text-xs">{v.propulsion}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300">{v.age_years}</td>
                        <td className="py-1.5 px-2"><StatusBadge vessel={v} /></td>
                        <td className="py-1.5 pl-2"><LastActivity vessel={v} /></td>
                      </tr>
                      {expanded === v.imo && (
                        <tr className="bg-slate-950/40">
                          <td colSpan={8} className="px-3 py-3">
                            <VesselDetail vessel={v} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-slate-500">{data.source}</p>
        </>
      )}
    </div>
  );
}
