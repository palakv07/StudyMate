import { useCallback, useEffect, useState } from "react";
import {
  checkBackendHealth,
  fetchProblems,
  fetchRecommendations,
  fetchStats,
  type Problem,
} from "./api/client";
import SolveForm from "./components/SolveForm";
import StatsCards from "./components/StatsCards";
import WeakTopics from "./components/WeakTopics";
import Recommendations from "./components/Recommendations";
import SolvedList from "./components/SolvedList";
import VoiceAssistant from "./components/voice/VoiceAssistant";
import { countSolved } from "./utils/problemStatus";

type AppView = "voice" | "dashboard";

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("voice");
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchStats>> | null>(
    null
  );
  const [problems, setProblems] = useState<Problem[]>([]);
  const [recs, setRecs] = useState<{
    recommendations: any[];
    ai_advice: string;
    weak_topics: { topic: string; avg_weakness: number }[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recError, setRecError] = useState<string | null>(null);
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setLoadError(null);
      setRecError(null);
      setLoading(true);
      const healthy = await checkBackendHealth();
      setBackendUp(healthy);
      if (!healthy) {
        setLoadError(
          "Backend service is offline. Running in standalone local simulation mode."
        );
        return;
      }
      const [s, p] = await Promise.all([fetchStats(), fetchProblems()]);
      const solvedFromList = countSolved(p);
      setStats({
        ...s,
        solved_count:
          (s.solved_count ?? 0) > 0 ? s.solved_count : solvedFromList,
        total_problems: s.total_problems ?? p.length,
      });
      setProblems(p);

      try {
        const r = await fetchRecommendations();
        setRecs(r);
      } catch (e) {
        setRecs({
          recommendations: [],
          ai_advice: "",
          weak_topics: s?.weak_topics || [],
        });
        setRecError(
          e instanceof Error ? e.message : "Failed to load recommendations"
        );
      }
    } catch (e) {
      setLoadError(
        e instanceof Error
          ? e.message
          : "Could not reach backend. Running in standalone local simulation mode."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-indigo-100 selection:text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-3 py-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm sm:h-10 sm:w-10">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 18.5a6.5 6.5 0 006.5-6.5V9m-13 0v3a6.5 6.5 0 006.5 6.5m0 0V22m-4 0h8M9 9V5a3 3 0 016 0v7a3 3 0 01-6 0V9z" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">StudyMate</h1>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">Your AI-powered study workspace</p>
            </div>
          </div>

          {/* Navigation & Controls */}
          <div className="flex items-center gap-2">
            {/* View Switcher Tabs */}
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setActiveView("voice")}
                className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition sm:px-3 ${
                  activeView === "voice"
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span>🎙️</span>
                <span className="hidden sm:inline">Voice Assistant</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView("dashboard")}
                className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition sm:px-3 ${
                  activeView === "dashboard"
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span>📊</span>
                <span className="hidden sm:inline">Dashboard</span>
              </button>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              title="Refresh data from backend"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <svg
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Backend Status Notice */}
        {backendUp === false && (
          <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 p-3.5 text-xs text-indigo-900">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-indigo-500" />
              <span>
                <strong>Standalone Simulation Active:</strong> Running with local study dataset. (Backend offline).
              </span>
            </div>
            <button
              type="button"
              onClick={refresh}
              className="text-xs font-semibold text-indigo-700 underline hover:text-indigo-900"
            >
              Retry Connection
            </button>
          </div>
        )}

        {loadError && backendUp !== false && (
          <div className="rounded-xl border border-red-800 bg-red-950/50 p-4 text-sm text-red-300">
            {loadError}
          </div>
        )}

        {recError && activeView === "dashboard" && (
          <div className="rounded-xl border border-amber-800 bg-amber-950/40 p-4 text-sm text-amber-200">
            Recommendations: {recError}
          </div>
        )}

        {/* VIEW 1: StudyMate Voice Assistant */}
        {activeView === "voice" && (
          <VoiceAssistant
            serverStats={stats}
            serverProblems={problems}
            serverRecs={recs}
            onOpenDashboard={() => setActiveView("dashboard")}
          />
        )}

        {/* VIEW 2: Classic StudyMate Dashboard */}
        {activeView === "dashboard" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Study Progress & Metrics</h2>
                <p className="text-xs text-slate-500">
                  Your practice history, progress, and personalized recommendations
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView("voice")}
                className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                <span>🎙️</span>
                <span>Switch to Voice Assistant</span>
              </button>
            </div>

            {loading && !stats && (
              <p className="text-sm text-slate-500">Loading your data…</p>
            )}

            <StatsCards stats={stats} totalFromList={problems.length} />

            <div className="grid gap-6 lg:grid-cols-2">
              <SolveForm onSuccess={refresh} />
              <WeakTopics topics={recs?.weak_topics || stats?.weak_topics || []} />
            </div>

            <Recommendations
              recommendations={recs?.recommendations || []}
              aiAdvice={recs?.ai_advice || ""}
            />

            <SolvedList problems={problems} />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <p>
          StudyMate · Your personal study workspace.
        </p>
      </footer>
    </div>
  );
}
