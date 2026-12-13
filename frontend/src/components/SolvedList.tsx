import type { Problem } from "../api/client";
import { isProblemSolved } from "../utils/problemStatus";

const DIFF_STYLE: Record<string, string> = {
  easy: "border-emerald-200 bg-emerald-50 text-emerald-700",
  medium: "border-amber-200 bg-amber-50 text-amber-700",
  hard: "border-red-200 bg-red-50 text-red-700",
};

export default function SolvedList({ problems }: { problems: Problem[] }) {
  const solved = problems
    .filter(isProblemSolved)
    .sort((a, b) => String(b.date_solved || "").localeCompare(String(a.date_solved || "")));

  return (
    <section className="card">
      <h2 className="card-title">Solved problems ({solved.length})</h2>
      {solved.length === 0 ? (
        <p className="text-sm text-slate-500">
          Nothing solved yet. Use <strong>Mark solved</strong> above, or set a problem's status to &quot;Solved&quot; in Google Sheets.
        </p>
      ) : (
        <div className="max-h-80 overflow-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="pb-2 pr-3 font-medium">Problem</th>
                <th className="pb-2 pr-3 font-medium">Topic</th>
                <th className="pb-2 pr-3 font-medium">Difficulty</th>
                <th className="pb-2 pr-3 font-medium">Time</th>
                <th className="pb-2 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {solved.map((p, i) => (
                <tr key={`${p.problem}-${i}`} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-medium text-slate-900">{p.problem}</td>
                  <td className="py-2 pr-3 text-slate-600">{p.topic}</td>
                  <td className="py-2 pr-3">
                    <span className={`badge ${DIFF_STYLE[String(p.difficulty).toLowerCase()] ?? "border-slate-200 bg-slate-50 text-slate-600"}`}>
                      {p.difficulty || "—"}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{Number(p.time_taken) ? `${p.time_taken}m` : "—"}</td>
                  <td className="py-2 text-slate-500">{p.date_solved || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
