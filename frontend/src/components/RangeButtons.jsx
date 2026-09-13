// Small time-horizon filter control, same interaction pattern as the
// Dashboard tab's per-country timeline modal (CountryTimelineModal.jsx).
export default function RangeButtons({ options, value, onChange }) {
  return (
    <div className="flex gap-1">
      {options.map((opt) => (
        <button
          key={opt.label}
          onClick={() => onChange(opt.value)}
          className={`text-[11px] px-2 py-0.5 rounded-md border transition-colors ${
            value === opt.value
              ? "bg-sky-500/20 border-sky-500 text-sky-300"
              : "bg-transparent border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
