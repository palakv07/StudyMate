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

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await apiFetch("/health", {}, DEFAULT_TIMEOUT_MS);
    return res.ok;
  } catch {
    return false;
  }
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
