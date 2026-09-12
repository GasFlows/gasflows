export default function KpiCard({ label, value, unit, hint }) {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-slate-500">{label}</span>
      <span className="text-2xl font-semibold text-slate-100">
        {value ?? "—"}
        {value != null && unit ? <span className="text-sm text-slate-400 ml-1">{unit}</span> : null}
      </span>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}
