import { useMemo, useState } from "react";
import { useApi } from "../useApi";
import { api } from "../api";

function timeAgo(isoString) {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
}

function ArticleCard({ article }) {
  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block bg-slate-900/60 border border-slate-800 rounded-lg p-4 hover:border-sky-700 hover:bg-slate-800/40 transition-colors"
    >
      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
        <span className="text-sky-400 font-medium">{article.source}</span>
        <span>·</span>
        <span>{timeAgo(article.published_at)}</span>
      </div>
      <h3 className="text-sm font-semibold text-slate-100 leading-snug">{article.title}</h3>
      {article.summary && <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{article.summary}</p>}
    </a>
  );
}

export default function NewsPage() {
  const { data, loading, error } = useApi(api.newsArticles, []);
  const [source, setSource] = useState("all");

  const articles = data?.articles ?? [];
  const sources = useMemo(() => [...new Set(articles.map((a) => a.source))].sort(), [articles]);
  const filtered = source === "all" ? articles : articles.filter((a) => a.source === source);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">GasFlows — LNG Shipping News</h1>
        <p className="text-sm text-slate-500">
          {data ? `${articles.length} articles` : "Loading…"} from free public RSS feeds of maritime and energy
          trade publications, filtered to the LNG sector — see the methodology note below.
        </p>
      </header>

      {loading && <p className="text-slate-500 text-sm">Loading…</p>}
      {error && <p className="text-red-400 text-sm">Failed to load ({error.message})</p>}

      {data && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="bg-slate-900/60 border border-slate-800 rounded-md text-sm px-2 py-1.5 text-slate-300"
            >
              <option value="all">All sources</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500 ml-auto">{filtered.length} / {articles.length} articles</span>
          </div>

          {filtered.length === 0 && (
            <p className="text-slate-500 text-sm">
              No articles yet — the news feed job runs every 20 minutes; give it a few minutes after first startup.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>

          <p className="text-xs text-slate-500 pt-2">{data.source}</p>
        </>
      )}
    </div>
  );
}
