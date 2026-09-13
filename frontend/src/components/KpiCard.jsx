export default function KpiCard({ label, value, unit, hint }) {
  return (
    <div className="bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 flex flex-col gap-1 shadow-lg shadow-black/20">
      <span className="text-[11px] uppercase tracking-wide text-slate-500">{label}</span>
      <span className="text-2xl font-semibold text-slate-100">
        {value ?? "—"}
        {value != null && unit ? <span className="text-sm text-slate-400 ml-1">{unit}</span> : null}
      </span>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}
