import type { Stats } from "../api/client";

export default function StatsCards({
  stats,
  totalFromList = 0,
  loading = false,
}: {
  stats: Stats | null;
  totalFromList?: number;
  loading?: boolean;
}) {
  if (!stats && !loading) return null;
  if (!stats) {
    return (
      <div className="grid gap-4 sm:grid-cols-3" aria-busy="true" aria-label="Loading stats">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
        ))}
      </div>
    );
  }

  const solved = stats.solved_count ?? 0;
  const total = stats.total_problems ?? totalFromList;
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
  const topTopic = Object.entries(stats.topic_distribution ?? {}).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card !p-5">
          <p className="text-sm text-slate-500">Solved</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">
            {solved}
            <span className="ml-1 text-base font-medium text-slate-400">/ {total}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="card !p-5">
          <p className="text-sm text-slate-500">Avg. solve time</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">
            {stats.average_solve_time ? stats.average_solve_time : "—"}
            {stats.average_solve_time ? <span className="ml-1 text-base font-medium text-slate-400">min</span> : null}
          </p>
        </div>
        <div className="card !p-5">
          <p className="text-sm text-slate-500">Most practised topic</p>
          <p className="mt-1 truncate text-2xl font-bold text-slate-900">{topTopic ? topTopic[0] : "—"}</p>
          {topTopic && <p className="text-xs text-slate-400">{topTopic[1]} solved</p>}
        </div>
      </div>

      {stats.sheet_url ? (
        <p className="text-xs text-slate-500">
          Data source:{" "}
          <a href={stats.sheet_url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline">
            {stats.sheet_name || "Google Sheet"}
          </a>
          . Edit it in Google Sheets and hit refresh to see changes.
        </p>
      ) : total > 0 && solved === 0 ? (
        <p className="alert alert-warn">
          Problems loaded but none are marked solved. In your sheet, the <strong>status</strong> column must say{" "}
          <em>Solved</em> or <em>Accepted</em>.
        </p>
      ) : null}
    </div>
  );
}
