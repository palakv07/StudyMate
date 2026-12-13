import type { FocusSessionState } from "../../data/studyData";

interface FocusTimerProps {
  session: FocusSessionState;
  onPause: () => void;
  onResume: () => void;
  onFinish: (elapsedMinutes: number) => void;
}

/** Presentational only: the countdown lives in VoiceAssistant so voice commands see real elapsed time. */
export default function FocusTimer({ session, onPause, onResume, onFinish }: FocusTimerProps) {
  const left = Math.max(0, session.remainingSeconds);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const elapsedSeconds = session.totalSeconds - left;
  const pct = Math.min(100, Math.max(0, (elapsedSeconds / (session.totalSeconds || 1)) * 100));

  return (
    <div className="card" role="timer" aria-label={`Focus session on ${session.topic}`}>
      <div className="flex flex-col items-center justify-between gap-5 sm:flex-row">
        <div className="flex items-center gap-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 36 36" aria-hidden>
              <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" className="stroke-slate-200" />
              <circle
                cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" strokeLinecap="round"
                strokeDasharray={`${pct}, 100`}
                className={`transition-all duration-1000 ease-linear ${session.isPaused ? "stroke-amber-400" : "stroke-brand-500"}`}
              />
            </svg>
            <span className="absolute text-xs font-bold text-slate-600">{Math.round(pct)}%</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="badge border-brand-200 bg-brand-50 text-brand-700">Focus session</span>
              {session.isPaused && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Paused</span>}
            </div>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{session.topic}</h3>
            <p className="text-xs text-slate-500">{session.durationMinutes} minute block</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-3xl font-bold tracking-widest text-slate-900">
            {mm}:{ss}
          </span>
          {session.isPaused ? (
            <button type="button" onClick={onResume} className="btn btn-primary">Resume</button>
          ) : (
            <button type="button" onClick={onPause} className="btn">Pause</button>
          )}
          <button type="button" onClick={() => onFinish(Math.max(1, Math.round(elapsedSeconds / 60)))} className="btn">
            Finish
          </button>
        </div>
      </div>
    </div>
  );
}
