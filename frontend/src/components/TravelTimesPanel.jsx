import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function TravelTimesPanel() {
  const { data, loading, error } = useApi(api.mapTravelTimes, []);
  const routes = data?.routes ?? [];

  return (
    <Panel title="Observed Route Travel Times" source={data?.source} className="col-span-2">
      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}
      {!loading && !error && routes.length === 0 && (
        <p className="text-slate-500 text-sm">
          No completed voyages observed yet ({data?.total_port_visit_events_recorded ?? 0} port visit events
          recorded so far). This needs the AIS pipeline to see a vessel depart one tracked terminal and later arrive
          at another — for an LNG carrier's multi-week voyage, that takes time to accumulate. Check back after the
          pipeline has been running a while.
        </p>
      )}
      {routes.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-xs uppercase">
            <tr className="text-left">
              <th className="py-1 pr-2">Origin</th>
              <th className="py-1 pr-2">Destination</th>
              <th className="py-1 pr-2 text-right">Avg. transit</th>
              <th className="py-1 text-right">Observations</th>
            </tr>
          </thead>
          <tbody>
            {routes.map((r, i) => (
              <tr key={i} className="border-t border-slate-800">
                <td className="py-1.5 pr-2 text-slate-200">{r.origin_terminal}</td>
                <td className="py-1.5 pr-2 text-slate-200">{r.destination_terminal}</td>
                <td className="py-1.5 pr-2 text-right text-slate-300">{r.avg_days} days</td>
                <td className="py-1.5 text-right text-slate-500">{r.sample_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-xs text-slate-500 mt-2">
        Computed from matched AIS departure/arrival events for the same vessel — a real observed transit time, not a
        distance/speed model, though the sample size for any one route may be very small.
      </p>
    </Panel>
  );
}
