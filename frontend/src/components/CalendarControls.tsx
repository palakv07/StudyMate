import { useCallback, useEffect, useRef, useState } from "react";
import { disconnectCalendar, getCalendarAuthUrl, getCalendarStatus, scheduleCalendar, type Recommendation } from "../api/client";

type Notice = { kind: "ok" | "error" | "info"; text: string } | null;

export default function CalendarControls({ recommendations }: { recommendations: Recommendation[] }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = null;
  };

  const checkStatus = useCallback(async () => {
    try {
      const s = await getCalendarStatus();
      setConnected(s.connected);
      return s.connected;
    } catch {
      setConnected(false);
      return false;
    }
  }, []);

  useEffect(() => {
    checkStatus();
    return stopPolling;
  }, [checkStatus]);

  const connect = async () => {
    setNotice(null);
    try {
      const { url } = await getCalendarAuthUrl();
      window.open(url, "_blank", "noopener");
      setNotice({ kind: "info", text: "Finish signing in with Google in the new tab. This page will update automatically." });
      stopPolling();
      let tries = 0;
      pollRef.current = window.setInterval(async () => {
        tries += 1;
        if (await checkStatus()) {
          stopPolling();
          setNotice({ kind: "ok", text: "Google Calendar connected." });
        } else if (tries > 60) {
          stopPolling();
          setNotice({ kind: "error", text: "Timed out waiting for Google. Click connect to try again." });
        }
      }, 2000);
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "Failed to start sign-in" });
    }
  };

  const schedule = async () => {
    if (recommendations.length === 0) {
      setNotice({ kind: "error", text: "No recommendations to schedule yet." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await scheduleCalendar(recommendations.map((r) => ({ title: r.problem, duration_mins: 60 })));
      setNotice({ kind: "ok", text: `Added ${res.scheduled.length} study session(s) to your calendar, starting in about an hour.` });
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "Failed to schedule" });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await disconnectCalendar();
      setConnected(false);
      setNotice({ kind: "info", text: "Calendar disconnected." });
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "Failed to disconnect" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="my-4">
      <div className="flex flex-wrap items-center gap-2">
        {connected === null ? (
          <span className="text-sm text-slate-400">Checking calendar…</span>
        ) : connected ? (
          <>
            <button onClick={schedule} className="btn btn-primary" disabled={busy || recommendations.length === 0}>
              {busy ? "Scheduling…" : "Schedule these on my calendar"}
            </button>
            <button onClick={disconnect} className="btn" disabled={busy}>Disconnect</button>
          </>
        ) : (
          <button onClick={connect} className="btn">Connect Google Calendar</button>
        )}
      </div>
      {notice && (
        <p className={`alert mt-3 ${notice.kind === "ok" ? "alert-ok" : notice.kind === "error" ? "alert-error" : "alert-info"}`} role="status">
          {notice.text}
        </p>
      )}
    </div>
  );
}
