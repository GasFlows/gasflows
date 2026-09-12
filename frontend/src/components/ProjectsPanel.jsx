import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "./Panel";
import { useApi } from "../useApi";
import { api } from "../api";

export default function ProjectsPanel() {
  const byYear = useApi(api.projectsByYear, []);
  const list = useApi(api.projectsList, []);
  const rows = byYear.data?.years ?? [];
  const projects = (list.data?.projects ?? []).slice(0, 8);

  return (
    <Panel title="Upcoming Liquefaction Supply" source={byYear.data?.source}>
      {byYear.loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {rows.length > 0 && (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={12} unit=" Mtpa" width={60} />
            <Tooltip
              contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 12 }}
              formatter={(v) => [`${v.toFixed(1)} Mtpa`, "New capacity"]}
            />
            <Bar dataKey="capacity_mtpa" fill="#a78bfa" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
      {projects.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm max-h-40 overflow-y-auto">
          {projects.map((p) => (
            <li key={p.name} className="flex justify-between border-t border-slate-800 pt-1">
              <span className="text-slate-300 truncate pr-2">
                {p.name} <span className="text-slate-500">({p.country})</span>
              </span>
              <span className="text-slate-400 shrink-0">
                {p.capacity_mtpa.toFixed(1)} Mtpa · {p.expected_start_year}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
