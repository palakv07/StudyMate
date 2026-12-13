import type { StudyStats, StudyTask } from "../../data/studyData";

const DIFF_BADGE: Record<string, string> = {
  easy: "border-emerald-200 bg-emerald-50 text-emerald-700",
  medium: "border-amber-200 bg-amber-50 text-amber-700",
  hard: "border-red-200 bg-red-50 text-red-700",
};

// 1. Study plan card
export function StudyPlanCard({
  topic = "Dynamic Programming",
  durationMinutes = 45,
  problemsCount = 3,
  onStartSession,
}: {
  topic?: string;
  durationMinutes?: number;
  problemsCount?: number;
  onStartSession: (topic: string, minutes: number) => void;
}) {
  return (
    <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50 p-4 text-slate-900">
      <span className="badge border-brand-200 bg-white text-brand-700">Recommended plan</span>
      <h4 className="mt-2 text-base font-bold">{topic} session</h4>
      <p className="mt-0.5 text-xs text-slate-600">
        {durationMinutes} minute focus block · aim for {problemsCount} problems
      </p>
      <button type="button" onClick={() => onStartSession(topic, durationMinutes)} className="btn btn-primary mt-3 !py-1.5 !text-xs">
        Start {durationMinutes} min session
      </button>
    </div>
  );
}

// 2. Progress summary card
export function ProgressCard({ stats }: { stats: StudyStats }) {
  const tile = (label: string, value: React.ReactNode) => (
    <div className="rounded-lg bg-slate-50 p-2.5 text-center">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
  const chips = (items: string[], cls: string) =>
    items.length ? (
      <div className="mt-1 flex flex-wrap gap-1">
        {items.map((t) => <span key={t} className={`badge ${cls}`}>{t}</span>)}
      </div>
    ) : (
      <p className="mt-1 text-slate-400">Not enough data yet</p>
    );

  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-900">
      {stats.isDemo && (
        <p className="mb-3 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">Sample data: the backend is offline.</p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile("Solved", <>{stats.solved}<span className="text-xs font-normal text-slate-400"> / {stats.total}</span></>)}
        {tile("Streak", <>🔥 {stats.streak}d</>)}
        {tile("Solved today", `+${stats.todaySolved}`)}
        {tile("Focus today", `${stats.focusMinutes}m`)}
      </div>
      <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
        <div>
          <span className="font-semibold text-red-700">Weak topics</span>
          {chips(stats.weakTopics, "border-red-200 bg-red-50 text-red-700")}
        </div>
        <div>
          <span className="font-semibold text-emerald-700">Strong topics</span>
          {chips(stats.strongTopics, "border-emerald-200 bg-emerald-50 text-emerald-700")}
        </div>
      </div>
    </div>
  );
}

// 3. Recommendation card
export function RecommendationCard({
  problems,
}: {
  problems: Array<{ problem: string; topic: string; difficulty: string; weaknessScore: number; reason?: string }>;
}) {
  return (
    <div className="mt-3 space-y-2 text-slate-900">
      {problems.slice(0, 3).map((item, idx) => (
        <div key={`${item.problem}-${idx}`} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold">{item.problem}</span>
              <span className={`badge ${DIFF_BADGE[item.difficulty.toLowerCase()] ?? DIFF_BADGE.medium}`}>{item.difficulty}</span>
            </div>
            <span className="shrink-0 font-mono text-xs text-slate-500">score {item.weaknessScore}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {item.topic}
            {item.reason ? ` · ${item.reason}` : ""}
          </p>
        </div>
      ))}
    </div>
  );
}

// 4. Task list card
export function TaskListCard({
  tasks,
  onToggleTask,
  onDeleteTask,
}: {
  tasks: StudyTask[];
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}) {
  const pending = tasks.filter((t) => !t.completed).length;
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-900">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Study tasks ({pending} pending)</p>
      {tasks.length === 0 ? (
        <p className="py-2 text-xs text-slate-500">No tasks yet. Say &quot;Add Java practice tomorrow&quot; to create one.</p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => (
            <li key={task.id} className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs ${task.completed ? "border-slate-100 bg-slate-50" : "border-slate-200 bg-white"}`}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => onToggleTask(task.id)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-medium ${task.completed ? "text-slate-400 line-through" : "text-slate-900"}`}>{task.text}</span>
                  <span className="text-[11px] text-slate-500">
                    {task.topic}
                    {task.dueDate ? ` · ${task.dueDate}` : ""}
                  </span>
                </span>
              </label>
              <button type="button" onClick={() => onDeleteTask(task.id)} aria-label={`Delete task: ${task.text}`} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
