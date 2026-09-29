import type { StudyStats, StudyTask } from "../../data/studyData";

// 1. Study Plan Card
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
    <div className="mt-3 overflow-hidden rounded-lg border border-indigo-200 bg-indigo-50 p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <span className="inline-flex items-center gap-1 rounded bg-indigo-500/20 px-2 py-0.5 text-xs font-semibold text-indigo-300">
            RECOMMENDED PLAN
          </span>
          <h4 className="mt-1 text-base font-bold text-slate-900">
            {topic} Intensive Session
          </h4>
          <p className="text-xs text-slate-300 mt-0.5">
            Focus Block: {durationMinutes} mins · Target: {problemsCount} problems
          </p>
        </div>
        <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
        <span className="text-xs text-slate-400">
          Prioritizes highest interview weakness
        </span>
        <button
          type="button"
          onClick={() => onStartSession(topic, durationMinutes)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition"
        >
          <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
              clipRule="evenodd"
            />
          </svg>
          Start {durationMinutes} min session
        </button>
      </div>
    </div>
  );
}

// 2. Progress Summary Card
export function ProgressCard({ stats }: { stats: StudyStats }) {
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg bg-slate-50 p-2.5 text-center">
          <p className="text-xs text-slate-400">Solved</p>
          <p className="mt-0.5 text-xl font-bold text-slate-900">
            {stats.solved}{" "}
            <span className="text-xs font-normal text-slate-500">/ {stats.total}</span>
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-2.5 text-center">
          <p className="text-xs text-slate-400">Streak</p>
          <p className="text-xl font-bold text-amber-400 mt-0.5 flex items-center justify-center gap-1">
            🔥 {stats.streak}d
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-2.5 text-center">
          <p className="text-xs text-slate-400">Today Solved</p>
          <p className="text-xl font-bold text-emerald-400 mt-0.5">
            +{stats.todaySolved}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-2.5 text-center">
          <p className="text-xs text-slate-400">Focus Time</p>
          <p className="text-xl font-bold text-indigo-300 mt-0.5">
            {stats.focusMinutes}m
          </p>
        </div>
      </div>

      <div className="mt-3 grid sm:grid-cols-2 gap-2 text-xs border-t border-slate-800 pt-3">
        <div>
          <span className="font-semibold text-red-400">Weak Topics:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {stats.weakTopics.map((t) => (
              <span
                key={t}
                className="rounded bg-red-500/10 px-1.5 py-0.5 text-red-300 border border-red-500/20"
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        <div>
          <span className="font-semibold text-emerald-400">Strong Topics:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {stats.strongTopics.map((t) => (
              <span
                key={t}
                className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 border border-emerald-500/20"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. Recommendation Card
export function RecommendationCard({
  problems,
  onSelectProblem,
}: {
  problems: Array<{
    problem: string;
    topic: string;
    difficulty: string;
    weaknessScore: number;
    estimatedMinutes?: number;
    reason?: string;
  }>;
  onSelectProblem?: (problemName: string) => void;
}) {
  const getDiffBadge = (diff: string) => {
    switch (diff.toLowerCase()) {
      case "easy":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
      case "hard":
        return "bg-red-500/20 text-red-300 border-red-500/30";
      case "medium":
      default:
        return "bg-amber-500/20 text-amber-300 border-amber-500/30";
    }
  };

  return (
    <div className="mt-3 space-y-2">
      {problems.slice(0, 3).map((item, idx) => (
        <div
          key={item.problem || idx}
          className="rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">
                {item.problem}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${getDiffBadge(
                  item.difficulty
                )}`}
              >
                {item.difficulty}
              </span>
            </div>
            <span className="text-xs text-indigo-400 font-mono">
              Score: {item.weaknessScore}
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
            <span>{item.topic}</span>
            {item.reason && (
              <span className="truncate max-w-[200px] text-slate-500 hidden sm:inline">
                {item.reason}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// 4. Task Card
export function TaskListCard({
  tasks,
  onToggleTask,
  onDeleteTask,
}: {
  tasks: StudyTask[];
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}) {
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Study Plan Tasks ({tasks.filter((t) => !t.completed).length} pending)
        </span>
      </div>

      <div className="space-y-2">
        {tasks.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">No active tasks. Say &quot;Add Java practice tomorrow&quot; to add one.</p>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs transition ${
                task.completed
                  ? "border-slate-800 bg-slate-950/40 text-slate-500"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <div className="flex items-center gap-2.5 overflow-hidden">
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => onToggleTask(task.id)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="overflow-hidden">
                  <p
                    className={`truncate font-medium ${
                      task.completed ? "line-through text-slate-500" : "text-slate-900"
                    }`}
                  >
                    {task.text}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                    {task.topic && <span>{task.topic}</span>}
                    {task.dueDate && <span>· {task.dueDate}</span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDeleteTask(task.id)}
                className="text-slate-500 hover:text-red-400 transition"
                title="Delete task"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
