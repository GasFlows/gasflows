export default function Panel({ title, source, children, className = "" }) {
  return (
    <section className={`bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col gap-3 min-w-0 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide">{title}</h2>
        {source && <span className="text-[11px] text-slate-500">{source}</span>}
      </div>
      <div className="flex-1 min-h-0 min-w-0">{children}</div>
    </section>
  );
}
