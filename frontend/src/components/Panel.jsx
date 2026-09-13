export default function Panel({ title, source, actions, children, className = "" }) {
  return (
    <section className={`bg-slate-900/45 backdrop-blur-md border border-slate-700/60 rounded-xl p-4 flex flex-col gap-3 min-w-0 shadow-lg shadow-black/20 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide">{title}</h2>
        <div className="flex items-center gap-3">
          {source && <span className="text-[11px] text-slate-500">{source}</span>}
          {actions}
        </div>
      </div>
      <div className="flex-1 min-h-0 min-w-0">{children}</div>
    </section>
  );
}
