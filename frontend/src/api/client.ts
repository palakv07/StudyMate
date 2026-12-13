/**
 * API client for the FastAPI backend.
 *
 * VITE_API_URL may be a full URL ("https://x.onrender.com") or just a hostname
 * (what Render's `fromService: host` provides), so we normalise it.
 */

function normaliseBase(raw: string | undefined): string {
  const value = (raw || "").trim().replace(/\/+$/, "");
  if (!value) return "http://127.0.0.1:8000";
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export const API_BASE = normaliseBase(import.meta.env.VITE_API_URL);

// Render's free tier sleeps after inactivity; a cold start can take ~50s.
const DEFAULT_TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function apiFetch(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${API_BASE}${path}`, { ...init, signal: controller.signal });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "AbortError";
    throw new ApiError(
      timedOut
        ? `The server at ${API_BASE} took too long to respond. If it is hosted on a free plan it may be waking up — try again in a moment.`
        : `Cannot reach the backend at ${API_BASE}. Is it running?`
    );
  } finally {
    clearTimeout(timer);
  }
}

function detailToMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const msgs = detail.map((d) => (d && typeof d === "object" && "msg" in d ? String((d as { msg: unknown }).msg) : "")).filter(Boolean);
    if (msgs.length) return msgs.join(", ");
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit, fallback = "Request failed"): Promise<T> {
  const res = await apiFetch(path, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(detailToMessage(body?.detail, `${fallback} (${res.status})`), res.status);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// ---- Types ---------------------------------------------------------------

export type Problem = {
  problem: string;
  topic: string;
  difficulty: string;
  status: string;
  time_taken: number | string;
  weakness_score: number | string;
  date_solved?: string;
};

export type WeakTopic = { topic: string; avg_weakness: number };

export type Stats = {
  solved_count: number;
  total_problems: number;
  topic_distribution: Record<string, number>;
  weak_topics: WeakTopic[];
  average_solve_time: number;
  sheet_name?: string;
  sheet_url?: string;
};

export type Recommendation = {
  problem: string;
  topic: string;
  difficulty: string;
  weakness_score: number;
  status?: string;
};

export type RecommendResponse = {
  recommendations: Recommendation[];
  ai_advice: string;
  weak_topics: WeakTopic[];
};

export type SolvePayload = {
  problem: string;
  topic: string;
  difficulty: string;
  time_taken: number;
};

export type ScheduleItem = { title: string; duration_mins: number };

// ---- Endpoints -----------------------------------------------------------

export const markSolved = (payload: SolvePayload) =>
  request<{ ok: boolean; message: string; weakness_score: number }>("/solve", json("POST", payload), "Could not save");

export const fetchRecommendations = () =>
  request<RecommendResponse>("/recommend", undefined, "Failed to load recommendations");

export const fetchStats = () => request<Stats>("/stats", undefined, "Failed to load stats");

export async function fetchProblems(): Promise<Problem[]> {
  const data = await request<{ problems?: Problem[] }>("/problems", undefined, "Failed to load problems");
  return data.problems || [];
}

export type HealthResult = {
  ok: boolean;
  /** Human-readable explanation when ok is false. */
  reason?: string;
  /** Retrying will not help (wrong URL, blocked content, ...). */
  fatal?: boolean;
  details?: { sheets_configured?: boolean; voice_transcription?: boolean; version?: string; hints?: string[] };
};

/** One health probe that explains *why* it failed instead of just returning false. */
export async function probeBackend(timeoutMs = 20_000): Promise<HealthResult> {
  const pageIsHttps = typeof location !== "undefined" && location.protocol === "https:";
  const pageIsLocal = typeof location !== "undefined" && ["localhost", "127.0.0.1"].includes(location.hostname);
  const apiIsLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(API_BASE);

  if (pageIsHttps && API_BASE.startsWith("http://") && !apiIsLocal) {
    return { ok: false, fatal: true, reason: `This page is HTTPS but the API URL (${API_BASE}) is HTTP, so the browser blocks it. Use an https:// URL.` };
  }
  if (!pageIsLocal && apiIsLocal) {
    return { ok: false, fatal: true, reason: `VITE_API_URL was not set when this site was built, so it points at ${API_BASE}. Set VITE_API_URL to your backend URL and redeploy the frontend.` };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal, cache: "no-store" });
    if (res.ok) {
      const details = await res.json().catch(() => ({}));
      return { ok: true, details };
    }
    if (res.status === 404) {
      return { ok: false, fatal: true, reason: `The server at ${API_BASE} answered, but it has no /health route. VITE_API_URL may point at the wrong service.` };
    }
    if ([502, 503, 504].includes(res.status)) {
      return { ok: false, reason: `The server is starting up or temporarily unavailable (HTTP ${res.status}).` };
    }
    return { ok: false, reason: `The server responded with HTTP ${res.status}. Check the backend logs.` };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, reason: `No response within ${Math.round(timeoutMs / 1000)}s. The server may still be waking up.` };
    }
    return { ok: false, reason: "The browser could not connect. The server may be down or still starting, the URL may be wrong, or CORS may be blocking the request." };
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long to keep retrying while a sleeping free-tier server wakes up (they can take 1-3 minutes). */
export const WAKE_WINDOW_MS = 180_000;

/**
 * Probe repeatedly until the server answers or `maxWaitMs` has passed.
 *
 * The window is time-based on purpose: while a free-tier host is waking, its proxy answers
 * instantly with a page that has no CORS headers, so every probe fails *fast*. A fixed number of
 * attempts would give up after seconds; waiting on the clock does not.
 */
export async function waitForBackend(
  onAttempt?: (attempt: number, elapsedMs: number, maxMs: number) => void,
  maxWaitMs = WAKE_WINDOW_MS
): Promise<HealthResult> {
  const startedAt = Date.now();
  let last: HealthResult = { ok: false, reason: "Unknown error" };
  for (let attempt = 1; ; attempt++) {
    onAttempt?.(attempt, Date.now() - startedAt, maxWaitMs);
    const probeStart = Date.now();
    last = await probeBackend();
    if (last.ok || last.fatal) return last;
    if (Date.now() - startedAt + 4000 >= maxWaitMs) return last;
    await sleep(Math.max(0, 4000 - (Date.now() - probeStart)));
  }
}

/** Kept for callers that only need a boolean. */
export async function checkBackendHealth(): Promise<boolean> {
  return (await probeBackend()).ok;
}

/** Server-side speech-to-text (needs GEMINI_API_KEY on the backend). `wav` must be audio/wav. */
export async function transcribeAudio(wav: Blob): Promise<string> {
  const res = await apiFetch("/voice/transcribe", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav }, 45_000);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(detailToMessage(body?.detail, `Transcription failed (${res.status})`), res.status);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text || "").trim();
}

export const getCalendarAuthUrl = () =>
  request<{ url: string }>("/calendar/auth_url", undefined, "Failed to start Google sign-in");

export const getCalendarStatus = () =>
  request<{ connected: boolean }>("/calendar/status", undefined, "Failed to get calendar status");

export const disconnectCalendar = () =>
  request<{ connected: boolean }>("/calendar/disconnect", { method: "POST" }, "Failed to disconnect");

export const scheduleCalendar = (items: ScheduleItem[]) =>
  request<{ scheduled: string[]; links?: string[] }>(
    "/calendar/schedule",
    json("POST", {
      items,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    }),
    "Failed to schedule events"
  );
