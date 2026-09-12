import KpiCard from "./KpiCard";
import { useApi } from "../useApi";
import { api } from "../api";

export default function FleetStatusStrip() {
  const { data, loading, error } = useApi(api.mapFleetSummary, []);

  if (loading) return <p className="text-slate-500 text-sm">Loading fleet status…</p>;
  if (error) return <p className="text-red-400 text-sm">Failed to load fleet status ({error.message})</p>;
  if (!data) return null;

  const counts = data.counts ?? {};

  if (!data.ais_configured) {
    return (
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 text-sm text-slate-400">
        AIS tracking isn't configured — set <code className="text-slate-300">AIS_API_KEY</code> in backend/.env
        (free key at{" "}
        <a className="underline" href="https://aisstream.io/authenticate" target="_blank" rel="noreferrer">
          aisstream.io/authenticate
        </a>
        ) and restart the backend.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <KpiCard label="Vessels currently visible" value={data.total_visible} hint="via free coastal AIS coverage" />
      <KpiCard label="Laden" value={counts.laden ?? 0} />
      <KpiCard label="Ballast" value={counts.ballast ?? 0} />
      <KpiCard label="Idle (anchored/moored)" value={counts.idle ?? 0} />
      <KpiCard label="Underway (unclassified)" value={counts.underway ?? 0} hint="no draught data yet" />
    </div>
  );
}
