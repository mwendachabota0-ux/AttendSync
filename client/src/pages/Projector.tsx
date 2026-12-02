import { useCallback, useEffect, useState } from "react";
import { useParams } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import { AlertCircle, Clock3, RefreshCw } from "lucide-react";
import { useServerAPI } from "@/hooks/use-server-api";
import type { Meeting, SessionSummary } from "@/lib/session-types";

type PublicSession = SessionSummary & { name: string; location?: string };

export default function Projector() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const { get } = useServerAPI();
  const [session, setSession] = useState<PublicSession | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [codeError, setCodeError] = useState("");

  const loadSession = useCallback(async () => {
    setError("");
    try {
      const result = await get(`/api/core/public/sessions/${encodeURIComponent(sessionId)}`);
      if (!result?.session) throw new Error("This session could not be found.");
      setSession(result.session);
      setMeeting(result.activeMeeting || null);
      if (typeof result.roomCode === "string") setCode(result.roomCode);
      else if (result.roomCode?.code) setCode(result.roomCode.code);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Session information could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [get, sessionId]);

  const loadRoomCode = useCallback(async () => {
    if (!session?.rotatingCodeEnabled) return;
    setRefreshing(true);
    setCodeError("");
    try {
      const result = await get(`/api/core/sessions/${encodeURIComponent(sessionId)}/room-code`);
      setCode(result?.code || "");
      setExpiresAt(result?.expiresAt || "");
    } catch (cause) {
      setCodeError(cause instanceof Error ? cause.message : "Room code could not be refreshed.");
    } finally {
      setRefreshing(false);
    }
  }, [get, session?.rotatingCodeEnabled, sessionId]);

  useEffect(() => { void loadSession(); }, [loadSession]);
  useEffect(() => {
    if (!session?.rotatingCodeEnabled) return;
    void loadRoomCode();
    const timer = window.setInterval(() => { void loadRoomCode(); }, Math.max(10, session.codeRefreshSeconds || 30) * 1000);
    return () => window.clearInterval(timer);
  }, [loadRoomCode, session?.rotatingCodeEnabled, session?.codeRefreshSeconds]);

  const joinUrl = `${window.location.origin}/client?session=${encodeURIComponent(sessionId)}`;
  const meetingLabel = meeting?.title || (meeting?.startsAt ? new Date(meeting.startsAt).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) : "No meeting selected");

  if (loading) return <main className="min-h-[100dvh] bg-background p-8" role="status"><div className="mx-auto max-w-6xl animate-pulse"><div className="h-7 w-48 rounded bg-muted" /><div className="mt-8 h-[65vh] rounded-2xl bg-muted" /><span className="sr-only">Loading room display</span></div></main>;
  if (error || !session) return <main className="grid min-h-[100dvh] place-items-center bg-background p-6"><section className="w-full max-w-lg rounded-xl border border-border bg-card p-6"><div className="flex gap-3" role="alert"><AlertCircle className="h-5 w-5 shrink-0 text-destructive" /><div><h1 className="font-display text-lg font-bold">Room display unavailable</h1><p className="mt-1 text-sm text-muted-foreground">{error || "Session not found."}</p></div></div><button onClick={() => { setLoading(true); void loadSession(); }} className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"><RefreshCw className="h-4 w-4" /> Try again</button></section></main>;

  return (
    <main className="page-arrive min-h-[100dvh] overflow-hidden bg-background text-foreground">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[1600px] flex-col px-5 py-5 sm:px-10 sm:py-8 lg:px-14">
        <header className="flex items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary font-display text-sm font-extrabold text-primary-foreground">A</span>
            <div><p className="font-display text-sm font-bold tracking-tight">AttendSync</p><p className="text-xs text-muted-foreground">Room display</p></div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold capitalize">
            <span className={`h-2 w-2 rounded-full ${meeting?.status === "active" ? "bg-primary" : "bg-muted-foreground"}`} />
            {meeting?.status || "No active meeting"}
          </div>
        </header>
        <div className="grid flex-1 content-center gap-8 py-8 lg:grid-cols-[1fr_410px] lg:gap-16">
          <section className="min-w-0 self-center">
            <p className="font-data text-xs uppercase tracking-[.18em] text-primary">Join this session</p>
            <h1 className="mt-4 max-w-4xl break-words font-display text-4xl font-extrabold leading-[1.05] tracking-[-.045em] sm:text-6xl lg:text-7xl">{session.name}</h1>
            <p className="mt-5 text-lg text-muted-foreground sm:text-2xl">{meetingLabel}</p>
            {session.location && <p className="mt-2 text-base text-muted-foreground">{session.location}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-5 text-sm text-muted-foreground">
              <span>Scan to check in</span><span aria-hidden="true" className="text-border">/</span><span>No account needed</span>
            </div>
            <p className="mt-3 break-all font-data text-xs text-muted-foreground">{joinUrl}</p>
          </section>
          <aside className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-1">
            <div className="mx-auto grid w-full max-w-[340px] place-items-center rounded-2xl border border-border bg-card p-5 shadow-[0_20px_50px_-38px_hsl(var(--foreground)/.32)]">
              <div className="rounded-xl bg-[#fbfdfb] p-3">
                <QRCodeSVG value={joinUrl} size={260} level="M" includeMargin={false} fgColor="#123d34" bgColor="#fbfdfb" aria-label={`QR code to join ${session.name}`} />
              </div>
              <p className="mt-3 text-xs font-semibold text-muted-foreground">Scan with your phone camera</p>
            </div>
            <div className="flex min-h-44 flex-col justify-center rounded-2xl border border-border bg-primary px-5 py-5 text-primary-foreground sm:col-span-2 lg:col-span-1 lg:px-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[.15em] opacity-75">Room code</p>
                {session.rotatingCodeEnabled && <span className="inline-flex items-center gap-1.5 text-xs opacity-75"><Clock3 className="h-3.5 w-3.5" /> Refreshes every {session.codeRefreshSeconds || 30}s</span>}
              </div>
              {session.rotatingCodeEnabled ? <div className="mt-3 flex items-center justify-between gap-3">
                <p className="font-data text-4xl font-medium tracking-[.18em] sm:text-5xl">{code || "— — — —"}</p>
                <button type="button" onClick={() => void loadRoomCode()} disabled={refreshing} aria-label="Refresh room code" className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-primary-foreground/25 hover:bg-primary-foreground/10 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></button>
              </div> : <p className="mt-3 font-data text-4xl font-medium tracking-[.18em] sm:text-5xl">{session.joinCode || "—"}</p>}
              {expiresAt && session.rotatingCodeEnabled && <p className="mt-2 text-xs opacity-75">Current code expires {new Date(expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>}
              {codeError && <p role="alert" className="mt-2 text-xs text-primary-foreground">{codeError}</p>}
              {session.rotatingCodeEnabled && <p className="mt-4 border-t border-primary-foreground/20 pt-3 text-xs leading-5 opacity-75">A changing code is a check-in convenience, not proof of physical presence.</p>}
            </div>
          </aside>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground"><span>Attendance stays scoped to this session.</span><span>Keep this display visible to the room.</span></footer>
      </div>
    </main>
  );
}
