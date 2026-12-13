import type { Recommendation } from "../api/client";
import CalendarControls from "./CalendarControls";

export default function Recommendations({
  recommendations,
  aiAdvice,
  loading,
}: {
  recommendations: Recommendation[];
  aiAdvice: string;
  loading?: boolean;
}) {
  return (
    <section className="card">
      <h2 className="card-title">AI recommendations</h2>

      <p className="rounded-lg border border-brand-200 bg-brand-50 p-4 text-sm leading-relaxed text-brand-900">
        {aiAdvice || (loading ? "Thinking about what you should practise next…" : "No advice yet. Solve a problem or two and check back.")}
      </p>

      <CalendarControls recommendations={recommendations} />

      {recommendations.length === 0 ? (
        <p className="text-sm text-slate-500">{loading ? "Loading…" : "No unsolved problems to recommend."}</p>
      ) : (
        <ol className="divide-y divide-slate-100 text-sm">
          {recommendations.map((r, i) => (
            <li key={`${r.problem}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{i + 1}. {r.problem}</p>
                <p className="text-xs text-slate-500">{r.topic} · {r.difficulty}</p>
              </div>
              <span className="badge shrink-0 border-slate-200 bg-slate-50 text-slate-600" title="Priority score">
                priority {r.weakness_score}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
