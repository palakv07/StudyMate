import type { WeakTopic } from "../api/client";

export default function WeakTopics({ topics }: { topics: WeakTopic[] }) {
  const max = Math.max(1, ...topics.map((t) => t.avg_weakness));
  return (
    <section className="card">
      <h2 className="card-title">Weak topics</h2>
      {topics.length === 0 ? (
        <p className="text-sm text-slate-500">Solve a few problems and your weakest areas will show up here.</p>
      ) : (
        <ul className="space-y-3">
          {topics.map((t) => (
            <li key={t.topic}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">{t.topic}</span>
                <span className="text-slate-500">{t.avg_weakness}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${(t.avg_weakness / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-slate-400">Higher score = you took longer or struggled more.</p>
    </section>
  );
}
