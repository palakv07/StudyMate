import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_BASE,
  fetchProblems,
  fetchRecommendations,
  fetchStats,
  waitForBackend,
  type HealthResult,
  type Problem,
  type RecommendResponse,
  type Stats,
} from "./api/client";
import SolveForm from "./components/SolveForm";
import StatsCards from "./components/StatsCards";
import WeakTopics from "./components/WeakTopics";
import Recommendations from "./components/Recommendations";
import SolvedList from "./components/SolvedList";
import VoiceAssistant from "./components/voice/VoiceAssistant";

type AppView = "voice" | "dashboard";

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [stats, setStats] = useState<Stats | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [recs, setRecs] = useState<RecommendResponse | null>(null);
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const [backendReason, setBackendReason] = useState<string | null>(null);
  const [wakeProgress, setWakeProgress] = useState<{ elapsedMs: number; maxMs: number } | null>(null);
  const [backendInfo, setBackendInfo] = useState<HealthResult["details"] & { hints?: string[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recError, setRecError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [recsLoading, setRecsLoading] = useState(false);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current; // ignore results from superseded refreshes
    const isCurrent = () => id === requestId.current;

    setLoading(true);
    setLoadError(null);
    setRecError(null);

    setBackendReason(null);
    const health = await waitForBackend((_n, elapsedMs, maxMs) => {
      if (isCurrent()) setWakeProgress({ elapsedMs, maxMs });
    });
    if (!isCurrent()) return;
    setWakeProgress(null);
    setBackendInfo((health.details as typeof backendInfo) ?? null);
    setBackendUp(health.ok);
    if (!health.ok) {
      setBackendReason(health.reason ?? null);
      setLoading(false);
      return;
    }

    try {
      const [s, p] = await Promise.all([fetchStats(), fetchProblems()]);
      if (!isCurrent()) return;
      setStats(s);
      setProblems(p);
    } catch (e) {
      if (!isCurrent()) return;
      setLoadError(e instanceof Error ? e.message : "Failed to load your data");
      setLoading(false);
      return;
    }
    setLoading(false);

    // Recommendations can take several seconds (Gemini), so don't block the dashboard on them.
    setRecsLoading(true);
    try {
      const r = await fetchRecommendations();
      if (isCurrent()) setRecs(r);
    } catch (e) {
      if (isCurrent()) setRecError(e instanceof Error ? e.message : "Failed to load recommendations");
    } finally {
      if (isCurrent()) setRecsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // If the backend was unreachable (e.g. still waking), re-check automatically when the user returns to the tab.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && backendUp === false && !loading) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [backendUp, loading, refresh]);

  const tab = (view: AppView, icon: string, label: string) => (
    <button
      type="button"
      onClick={() => setActiveView(view)}
      aria-pressed={activeView === view}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
        activeView === view ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-900"
      }`}
    >
      <span aria-hidden>{icon}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-lg text-white shadow-sm" aria-hidden>
              🎓
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight tracking-tight">StudyMate</h1>
              <p className="hidden text-xs text-slate-500 sm:block">Your AI-powered LeetCode study workspace</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav className="flex rounded-lg border border-slate-200 bg-slate-100 p-1" aria-label="Views">
              {tab("dashboard", "📊", "Dashboard")}
              {tab("voice", "🎙️", "Voice assistant")}
            </nav>
            <button type="button" onClick={refresh} disabled={loading} title="Refresh data" aria-label="Refresh data" className="btn !p-2">
              <svg className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {loading && backendUp === null && (
          <div className="alert alert-info" role="status">
            {wakeProgress && wakeProgress.elapsedMs > 8000
              ? `Waking up the server… ${Math.round(wakeProgress.elapsedMs / 1000)}s so far. Free hosting puts servers to sleep after ~15 idle minutes, and waking one can take 1 to 3 minutes. This page keeps trying automatically.`
              : "Connecting to the server…"}
          </div>
        )}

        {backendUp === false && (
          <div className="alert alert-warn items-center justify-between" role="alert">
            <span>
              <strong>Can't reach the backend</strong> at <code className="rounded bg-amber-100 px-1">{API_BASE}</code>.
              {backendReason ? ` ${backendReason}` : ""} Showing sample data in the voice assistant; the dashboard needs the server.
            </span>
            <button type="button" onClick={refresh} className="btn shrink-0 !py-1">Retry</button>
          </div>
        )}

        {backendUp && backendInfo?.sheets_configured === false && (
          <div className="alert alert-warn" role="alert">
            <span>
              <strong>The backend is online, but Google Sheets isn't set up on it yet.</strong>{" "}
              {backendInfo.hints?.[0] ?? "Set GOOGLE_CREDENTIALS_JSON on the server and redeploy."}
            </span>
          </div>
        )}

        {loadError && (
          <div className="alert alert-error" role="alert">
            <span>
              <strong>Couldn't load your data.</strong> {loadError}
            </span>
          </div>
        )}

        {activeView === "voice" ? (
          <VoiceAssistant
            serverStats={backendUp ? stats : null}
            serverProblems={backendUp ? problems : []}
            serverRecs={backendUp ? recs : null}
            onOpenDashboard={() => setActiveView("dashboard")}
          />
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold">Progress overview</h2>
              <p className="text-sm text-slate-500">Your practice history, weak spots and what to do next.</p>
            </div>

            <StatsCards stats={stats} totalFromList={problems.length} loading={loading} />

            <div className="grid gap-6 lg:grid-cols-2">
              <SolveForm onSuccess={refresh} />
              <WeakTopics topics={recs?.weak_topics || stats?.weak_topics || []} />
            </div>

            {recError && (
              <div className="alert alert-warn" role="alert">
                <span><strong>Recommendations unavailable.</strong> {recError}</span>
              </div>
            )}
            <Recommendations recommendations={recs?.recommendations || []} aiAdvice={recs?.ai_advice || ""} loading={recsLoading} />

            <SolvedList problems={problems} />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">StudyMate · Track. Analyse. Improve.</footer>
    </div>
  );
}
