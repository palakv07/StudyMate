import { useState } from "react";
import { markSolved, type SolvePayload } from "../api/client";

const TOPICS = ["Arrays", "DP", "Graph", "Trees", "Stack", "Two Pointers", "Intervals", "Binary Search", "Heap", "Linked List", "Strings", "Backtracking", "Other"];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];

export default function SolveForm({ onSuccess }: { onSuccess: () => void }) {
  const [form, setForm] = useState<SolvePayload>({ problem: "", topic: "DP", difficulty: "Medium", time_taken: 30 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const result = await markSolved({ ...form, problem: form.problem.trim() });
      setMessage(result.message || "Marked as solved!");
      setForm((f) => ({ ...f, problem: "", time_taken: 30 }));
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Mark a problem solved</h2>
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="problem" className="label">Problem name</label>
          <input id="problem" required maxLength={200} className="input" placeholder="Coin Change" value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} />
        </div>
        <div>
          <label htmlFor="topic" className="label">Topic</label>
          <select id="topic" className="input" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
            {TOPICS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="difficulty" className="label">Difficulty</label>
          <select id="difficulty" className="input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
            {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="time" className="label">Time taken (minutes)</label>
          <input
            id="time"
            type="number"
            min={1}
            max={1440}
            required
            className="input"
            value={form.time_taken}
            onChange={(e) => setForm({ ...form, time_taken: Math.min(1440, Math.max(1, parseInt(e.target.value, 10) || 1)) })}
          />
        </div>
        <button type="submit" disabled={loading || !form.problem.trim()} className="btn btn-primary sm:col-span-2 !py-2.5">
          {loading ? "Saving…" : "Mark solved"}
        </button>
      </form>
      <div className="mt-3 space-y-2" aria-live="polite">
        {error && <p className="alert alert-error">{error}</p>}
        {message && <p className="alert alert-ok">{message}</p>}
      </div>
      <p className="mt-3 text-xs text-slate-400">Saves to Google Sheets, then Notion (if configured).</p>
    </section>
  );
}
