import type { Problem } from "../api/client";

const SOLVED = new Set(["solved", "accepted", "done", "complete", "completed", "yes", "ac"]);

/** Mirrors backend/app/services/status_utils.py::is_solved */
export function isProblemSolved(p: Problem): boolean {
  const status = String(p.status || "").trim().toLowerCase();
  if (SOLVED.has(status)) return true;
  return !status && String(p.date_solved || "").trim() !== "";
}

export function countSolved(problems: Problem[]): number {
  return problems.filter(isProblemSolved).length;
}
