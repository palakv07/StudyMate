import { useEffect, useState } from "react";
import type { FocusSessionState } from "../../data/studyData";

interface FocusTimerProps {
  session: FocusSessionState;
  onPause: () => void;
  onResume: () => void;
  onFinish: (elapsedMinutes: number) => void;
}

export default function FocusTimer({
  session,
  onPause,
  onResume,
  onFinish,
}: FocusTimerProps) {
  const [secondsLeft, setSecondsLeft] = useState(session.remainingSeconds);

  useEffect(() => {
    setSecondsLeft(session.remainingSeconds);
  }, [session.remainingSeconds]);

  useEffect(() => {
    if (!session.isActive || session.isPaused) return;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          const elapsed = Math.round(session.totalSeconds / 60);
          onFinish(elapsed);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [session.isActive, session.isPaused, session.totalSeconds, onFinish]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(
    seconds
  ).padStart(2, "0")}`;

  const progressPercent = Math.min(
    100,
    Math.max(
      0,
      ((session.totalSeconds - secondsLeft) / (session.totalSeconds || 1)) * 100
    )
  );

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white p-6 shadow-sm">

      <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
        {/* Left info */}
        <div className="flex items-center gap-4 text-center sm:text-left">
          <div className="relative flex h-20 w-20 items-center justify-center">
            {/* SVG Circular Progress */}
            <svg className="h-20 w-20 -rotate-90 transform" viewBox="0 0 36 36">
              <path
                className="text-slate-200"
                strokeWidth="3"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={`${
                  session.isPaused ? "text-amber-400" : "text-indigo-400"
                } transition-all duration-1000 ease-linear`}
                strokeDasharray={`${progressPercent}, 100`}
                strokeWidth="3"
                strokeLinecap="round"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="absolute text-xs font-bold text-slate-600">
              {Math.round(progressPercent)}%
            </span>
          </div>

          <div>
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center rounded-md bg-indigo-500/20 px-2 py-0.5 text-xs font-medium text-indigo-300">
                ACTIVE FOCUS SESSION
              </span>
              {session.isPaused && (
                <span className="inline-flex items-center rounded-md bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-300 animate-pulse">
                  PAUSED
                </span>
              )}
            </div>
            <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              {session.topic}
            </h3>
            <p className="text-xs text-slate-400">
              Target: {session.durationMinutes} min study block
            </p>
          </div>
        </div>

        {/* Center/Right Timer Display & Actions */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-5 py-2.5 text-center">
            <span className="font-mono text-3xl font-black tracking-widest text-slate-900">
              {formattedTime}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {session.isPaused ? (
              <button
                type="button"
                onClick={onResume}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                    clipRule="evenodd"
                  />
                </svg>
                Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={onPause}
                className="flex items-center gap-1.5 rounded-lg bg-amber-600/90 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-amber-600/20 hover:bg-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
                Pause
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const elapsed = Math.max(
                  1,
                  Math.round((session.totalSeconds - secondsLeft) / 60)
                );
                onFinish(elapsed);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              Finish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
