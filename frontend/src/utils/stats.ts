import type { Problem } from "../api/client";
import { isProblemSolved } from "./problemStatus";

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's clock). */
export function localISODate(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function solvedDates(problems: Problem[]): Set<string> {
  const dates = new Set<string>();
  for (const p of problems) {
    if (!isProblemSolved(p)) continue;
    const d = String(p.date_solved || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
  }
  return dates;
}

export function countSolvedToday(problems: Problem[]): number {
  const today = localISODate();
  return problems.filter((p) => isProblemSolved(p) && String(p.date_solved || "").slice(0, 10) === today).length;
}

/** Consecutive days with at least one solve, ending today (or yesterday if nothing solved yet today). */
export function computeStreak(problems: Problem[]): number {
  const dates = solvedDates(problems);
  const cursor = new Date();
  if (!dates.has(localISODate(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (dates.has(localISODate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Topics where the user solved problems with the lowest average weakness score. */
export function strongTopics(problems: Problem[], limit = 3): string[] {
  const byTopic = new Map<string, number[]>();
  for (const p of problems) {
    if (!isProblemSolved(p)) continue;
    const t = String(p.topic || "").trim();
    if (!t) continue;
    const score = Number(p.weakness_score) || 0;
    byTopic.set(t, [...(byTopic.get(t) || []), score]);
  }
  return [...byTopic.entries()]
    .map(([t, s]) => [t, s.reduce((a, b) => a + b, 0) / s.length] as const)
    .sort((a, b) => a[1] - b[1])
    .slice(0, limit)
    .map(([t]) => t);
}
