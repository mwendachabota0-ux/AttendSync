import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertCircle, ArrowRight, CalendarDays, Clock3, Download, FileText, History, LoaderCircle, RefreshCw, UsersRound } from "lucide-react";
import { format } from "date-fns";
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, WidthType } from "docx";
import { saveAs } from "file-saver";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { LoginModal } from "@/components/LoginModal";
import { useServerAPI } from "@/hooks/use-server-api";
import { useServerAuth } from "@/hooks/use-server-auth";
import { SessionRecord } from "@/lib/attendsync-local";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type CheckinRecord = {
  id: string;
  clientName?: string;
  timestamp?: number | string;
  status?: string;
  data?: Record<string, unknown>;
};

type SessionSummary = SessionRecord & { checkins?: CheckinRecord[] };

export default function SessionsPage() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user } = useServerAuth();
  const { get: apiGet, post: apiPost } = useServerAPI();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [filter, setFilter] = useState<"all" | "in-progress" | "completed">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const loadSessions = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const rows = await apiGet(`/api/sessions?hostId=${encodeURIComponent(user.id)}`);
      const valid: SessionSummary[] = (Array.isArray(rows) ? rows : []).filter((item: SessionRecord | null): item is SessionRecord => !!item?.id)
        .sort((left: SessionRecord, right: SessionRecord) => new Date(right.createdAt || right.startTime).getTime() - new Date(left.createdAt || left.startTime).getTime());
      const enriched = await Promise.all(valid.map(async item => {
        try {
          const records = await apiGet(`/api/checkins/${encodeURIComponent(item.id)}`);
          return { ...item, checkins: Array.isArray(records) ? records as CheckinRecord[] : [] };
        } catch {
          return { ...item, checkins: [] };
        }
      }));
      setSessions(enriched);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not load your sessions.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, apiGet]);

  useEffect(() => { if (isAuthenticated) void loadSessions(); }, [isAuthenticated, loadSessions]);

  const visible = useMemo(() => sessions.filter(item => filter === "all" || (filter === "completed" ? item.status === "completed" : item.status !== "completed")), [sessions, filter]);
  const activeCount = sessions.filter(item => item.status === "active" || item.status === "paused").length;
  const completedCount = sessions.filter(item => item.status === "completed").length;
  const exportCsv = (session: SessionSummary) => {
    const rows = session.checkins || [];
    const q = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [["Name", "Status", "Check-in time", "Session", "Late threshold (minutes)"].map(q).join(","), ...rows.map(row => [
      row.clientName || row.data?.Name || row.data?.["Full Name"] || "Attendee",
      row.status || "present",
      row.timestamp ? format(new Date(row.timestamp), "yyyy-MM-dd HH:mm:ss") : "",
      session.title || session.hostName || "",
      session.lateThreshold ?? "",
    ].map(q).join(","))].join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `attendsync-${session.id}.csv`; anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportWord = async (session: SessionSummary) => {
    setBusyId(session.id);
    setError("");
    const rows = session.checkins || [];
    try {
      const report = new Document({
        sections: [{
          children: [
            new Paragraph({ text: `Attendance report: ${session.title || session.hostName || "Session"}`, heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ text: `Class / event: ${session.className || "Not supplied"}` }),
            new Paragraph({ text: `Session date: ${format(new Date(session.startTime || session.createdAt || Date.now()), "PPPP 'at' p")}` }),
            new Paragraph({ text: `Late rule: arrivals after ${session.lateThreshold ?? "not set"} minute(s) are recorded as late.` }),
            new Paragraph({ text: `Recorded check-ins: ${rows.length} · Late arrivals: ${rows.filter(row => row.status === "late").length}` }),
            new Paragraph({ text: "Attendance-rate denominator: unavailable. No expected class roster is synced, so this report does not calculate an attendance percentage. On-time rate is on-time check-ins divided by all recorded check-ins for this session." }),
            new Paragraph({ text: "" }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: ["Name", "Status", "Check-in time"].map(value => new TableCell({ children: [new Paragraph({ text: value })] })) }),
                ...rows.map(row => new TableRow({ children: [
                  new TableCell({ children: [new Paragraph({ text: String(row.clientName || row.data?.Name || row.data?.["Full Name"] || "Attendee") })] }),
                  new TableCell({ children: [new Paragraph({ text: String(row.status || "present") })] }),
                  new TableCell({ children: [new Paragraph({ text: row.timestamp ? format(new Date(row.timestamp), "yyyy-MM-dd HH:mm") : "Not returned" })] }),
                ] })),
              ],
            }),
          ],
        }],
      });
      const blob = await Packer.toBlob(report);
      saveAs(blob, `attendsync-${session.id}.docx`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Word report could not be created.");
    } finally {
      setBusyId("");
    }
  };

  const startSimilar = async (session: SessionRecord) => {
    setBusyId(session.id); setError("");
    const payload: SessionRecord = {
      ...session,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      status: "active",
      createdAt: Date.now(),
      startTime: Date.now(),
      joinCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      announcement: "",
    };
    try {
      const created = await apiPost("/api/sessions", payload) as SessionRecord;
      if (!created?.id) throw new Error("Session was created, but the service did not return a session ID.");
      setLocation(`/host?session=${encodeURIComponent(created.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start a similar session.");
    } finally {
      setBusyId("");
    }
  };

  if (!isAuthenticated) return <LoginModal />;
  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-7 sm:px-7 sm:py-10">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="font-data text-[10px] uppercase tracking-[.17em] text-primary">Organizer / reporting</p><h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.06em] sm:text-5xl">Session history</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Each row is one meeting, with its recorded check-ins. Attendance rate needs an expected participant roster for every eligible session; it is not estimated here.</p></div>
          <div className="flex gap-2"><Button variant="outline" onClick={() => void loadSessions()} disabled={loading} className="gap-2" data-testid="button-refresh-history"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</Button><Link href="/host" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground" data-testid="link-new-session"><span>Host a session</span><ArrowRight className="h-4 w-4" /></Link></div>
        </div>
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {[{ label: "Sessions", value: sessions.length, note: "Meetings in your history", icon: History }, { label: "In progress", value: activeCount, note: "Active or paused", icon: Clock3 }, { label: "Completed", value: completedCount, note: "Closed meetings", icon: CalendarDays }].map(stat => <article key={stat.label} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4" data-testid={`stat-history-${stat.label.toLowerCase().replaceAll(" ", "-")}`}><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><stat.icon className="h-5 w-5" /></span><div className="flex-1"><p className="text-xs font-semibold text-muted-foreground">{stat.label}</p><p className="font-display text-2xl font-extrabold">{stat.value}</p></div><span className="hidden text-right text-[10px] text-muted-foreground sm:block">{stat.note}</span></article>)}
        </div>
        {error && <div role="alert" data-testid="status-history-error" className="mb-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button onClick={() => setError("")} className="ml-auto underline" data-testid="button-dismiss-history-error">Dismiss</button></div>}
        <section className="overflow-hidden rounded-2xl border border-border bg-card" data-testid="panel-session-history">
          <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><h2 className="font-display text-xl font-extrabold">Your register</h2><p className="mt-1 text-xs text-muted-foreground">Latest meeting first</p></div><div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Filter sessions">{[["all", "All"], ["in-progress", "In progress"], ["completed", "Completed"]].map(([value, label]) => <button key={value} role="tab" aria-selected={filter === value} onClick={() => setFilter(value as typeof filter)} className={`rounded-md px-3 py-2 text-xs font-bold ${filter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} data-testid={`tab-history-${value}`}>{label}</button>)}</div></div>
          {loading ? <div className="space-y-3 p-5" aria-label="Loading session history" data-testid="loading-history">{[0, 1, 2].map(index => <div key={index} className="flex animate-pulse items-center gap-4 rounded-xl border border-border/60 p-4"><div className="h-10 w-10 rounded-xl bg-muted" /><div className="flex-1 space-y-2"><div className="h-4 w-1/3 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div></div>)}</div>
            : visible.length === 0 ? <div className="px-6 py-16 text-center" data-testid="empty-session-history"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary"><History className="h-6 w-6" /></span><h3 className="mt-4 font-display text-xl font-extrabold">{sessions.length ? "Nothing in this view" : "Your register starts here"}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{sessions.length ? "Choose a different filter to see another set of sessions." : "When you host a session, its meeting details and confirmed check-ins will be listed here."}</p>{!sessions.length && <Link href="/host" className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground" data-testid="link-first-session">Set up a session <ArrowRight className="h-4 w-4" /></Link>}</div>
            : <div className="divide-y divide-border/70">{visible.map(session => {
              const records = session.checkins || [];
              const late = records.filter(row => row.status === "late").length;
              const punctuality = records.length ? Math.round(((records.length - late) / records.length) * 100) : null;
              return <article key={session.id} className="px-5 py-5 sm:px-6" data-testid={`row-session-${session.id}`}>
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className={`h-2 w-2 rounded-full ${session.status === "active" ? "bg-primary" : session.status === "paused" ? "bg-accent" : "bg-muted-foreground/50"}`} /><h3 className="font-display text-lg font-extrabold">{session.title || session.hostName || "Untitled session"}</h3><Badge variant={session.status === "active" ? "default" : session.status === "paused" ? "secondary" : "outline"} className="capitalize">{session.status}</Badge></div>
                    <p className="mt-1 text-xs text-muted-foreground">{session.className || "Class / event"} <span className="mx-1">/</span>{format(new Date(session.startTime || session.createdAt || Date.now()), "EEE, MMM d yyyy · h:mm a")}</p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><UsersRound className="h-3.5 w-3.5" />{records.length} recorded check-ins</span><span>{late} late arrival{late === 1 ? "" : "s"}</span>{punctuality !== null && <span>{punctuality}% on time among recorded check-ins</span>}<span className="font-data text-[10px]">ID {session.id.slice(0, 10)}</span></div>
                    <p className="mt-2 text-[11px] leading-5 text-muted-foreground">On-time rate = on-time recorded check-ins ÷ all recorded check-ins. This is not the attendance rate; no expected synced roster is available.</p>
                  </div>
                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <Button variant="outline" size="sm" onClick={() => exportCsv(session)} disabled={!records.length} title={!records.length ? "No check-ins to export" : "Export this session's check-ins as CSV"} className="gap-2" data-testid={`button-export-session-${session.id}`}><Download className="h-4 w-4" /> CSV</Button>
                    <Button variant="outline" size="sm" onClick={() => void exportWord(session)} disabled={!records.length || busyId === session.id} title={!records.length ? "No check-ins to export" : "Export a readable Word report"} className="gap-2" data-testid={`button-export-word-${session.id}`}>{busyId === session.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} DOCX</Button>
                    {session.status !== "completed" && <Link href="/host" className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground" data-testid={`link-open-session-${session.id}`}>Open session</Link>}
                    {session.status === "completed" && <Button variant="outline" size="sm" onClick={() => void startSimilar(session)} disabled={busyId === session.id} className="gap-2" data-testid={`button-start-similar-${session.id}`}>{busyId === session.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}Start similar</Button>}
                  </div>
                </div>
                {records.length > 0 && <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3" data-testid={`session-checkins-${session.id}`}>{records.slice(0, 6).map(row => <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg bg-background px-3 py-2 text-xs"><span className="truncate font-semibold">{row.clientName || row.data?.Name || "Attendee"}</span><span className="shrink-0 text-muted-foreground">{row.status === "late" ? "Late" : "Present"}{row.timestamp ? ` · ${format(new Date(row.timestamp), "h:mm a")}` : ""}</span></div>)}</div>}
              </article>;
            })}</div>}
        </section>
        <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />Expected roster, excused absence, and cancellation data are not available from the current API. No attendance percentage is presented. Export includes the recorded check-ins and time rule only.</p>
      </main>
    </AttendSyncFrame>
  );
}
