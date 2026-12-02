import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Bell, CalendarDays, Check, CheckCircle2, CircleHelp, Clock3, Copy, DoorOpen, History, LoaderCircle, Pause, Play, QrCode, RefreshCw, Send, Square, UsersRound } from "lucide-react";
import { Link } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { LoginModal } from "@/components/LoginModal";
import { useServerAPI } from "@/hooks/use-server-api";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ClassSeries, CorrectionAudit, CorrectionRequest, LocalException, Participant, SessionRecord } from "@/lib/attendsync-local";
import { checkinMatchesParticipant, getCheckinStatus } from "@/lib/attendance";

type CheckinRecord = {
  id: string;
  clientId?: string;
  participantId?: string;
  clientName?: string;
  timestamp?: number | string;
  status?: string;
  data?: Record<string, unknown>;
  correction?: { reason?: string; changedAt?: string; changedBy?: string; previousStatus?: string };
  manualOverride?: boolean;
};

const localDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const textName = (row: CheckinRecord) => row.clientName || String(row.data?.Name || row.data?.["Full Name"] || "Attendee");

export default function HostDashboard() {
  const { isAuthenticated, logout } = useServerAuth();
  const { get: apiGet, post: apiPost, patch: apiPatch } = useServerAPI();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [series, setSeries] = useState<ClassSeries[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [seriesId, setSeriesId] = useState("");
  const [title, setTitle] = useState("");
  const [newSeriesName, setNewSeriesName] = useState("");
  const [startTime, setStartTime] = useState(localDateTime);
  const [lateThreshold, setLateThreshold] = useState("10");
  const [announcement, setAnnouncement] = useState("");
  const [announcementDraft, setAnnouncementDraft] = useState("");
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [auditEntries, setAuditEntries] = useState<CorrectionAudit[]>([]);
  const [exceptions, setExceptions] = useState<LocalException[]>([]);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [copied, setCopied] = useState(false);
  const [registerSearch, setRegisterSearch] = useState("");

  const activeSeries = useMemo(() => series.find(item => item.id === (session?.classId || seriesId)), [series, session?.classId, seriesId]);
  const sessionIdentityIncomplete = Boolean(session && (!session.title?.trim() || !session.className?.trim()));

  const loadCheckins = useCallback(async (sessionRecord: SessionRecord) => {
    try {
      const details = await apiGet(`/api/sessions/${encodeURIComponent(sessionRecord.id)}/details`);
      const rows = Array.isArray(details?.checkins) ? details.checkins : [];
      const audits: CorrectionAudit[] = Array.isArray(details?.correctionAudits) ? details.correctionAudits as CorrectionAudit[] : [];
      setAuditEntries(audits);
      setExceptions(Array.isArray(details?.exceptions) ? details.exceptions as LocalException[] : []);
      setCorrections(Array.isArray(details?.correctionRequests) ? details.correctionRequests as CorrectionRequest[] : []);
      setCheckins(rows.map((row: CheckinRecord) => {
        const audit = audits.find(item => item.checkinId === row.id);
        const merged = audit ? { ...row, status: audit.status, correction: audit } : row;
        return { ...merged, status: getCheckinStatus(merged, sessionRecord) };
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check-ins could not be refreshed.");
    }
  }, [apiGet]);

  const restoreSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [classes, result] = await Promise.all([
        apiGet("/api/classes"),
        apiGet("/api/host/session/active"),
      ]);
      const availableClasses = Array.isArray(classes) ? classes as ClassSeries[] : [];
      setSeries(availableClasses);
      const record = result?.session as SessionRecord | null;
      if (record && record.status !== "completed") {
        setSession(record);
        const roster = await apiGet(`/api/classes/${encodeURIComponent(record.classId)}/participants?includeInactive=true`);
        setParticipants(Array.isArray(roster) ? roster as Participant[] : []);
        setSeriesId(record.classId);
        setAnnouncement(record.announcement || "");
        setAnnouncementDraft(record.announcement || "");
        await loadCheckins(record);
      } else {
        setSession(null);
        setCheckins([]);
        setAuditEntries([]);
        setExceptions([]);
        setCorrections([]);
        setParticipants([]);
        setSeriesId(current => availableClasses.some(item => item.id === current) ? current : availableClasses[0]?.id || "");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not restore the active session.");
    } finally {
      setLoading(false);
    }
  }, [apiGet, loadCheckins]);

  useEffect(() => {
    if (isAuthenticated) void restoreSession();
  }, [isAuthenticated, restoreSession]);

  useEffect(() => {
    if (!session?.id || session.status === "completed") return;
    const timer = window.setInterval(() => { void loadCheckins(session); }, 9000);
    return () => window.clearInterval(timer);
  }, [session?.id, session?.status, loadCheckins]);

  const beginSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = series.find(item => item.id === seriesId);
    const className = chosen?.name || newSeriesName.trim();
    if (!className || !title.trim()) {
      setError("Add a class or event name and a separate session title before starting.");
      return;
    }
    setStarting(true);
    setError("");
    const createdAt = Date.now();
    const time = new Date(startTime).getTime();
    try {
      let classId = chosen?.id;
      if (!chosen) {
        const createdClass = await apiPost("/api/classes", {
          name: className,
          description: "Created while setting up a one-off session.",
          location: "",
        }) as ClassSeries;
        setSeries(current => [createdClass, ...current]);
        setSeriesId(createdClass.id);
        setNewSeriesName("");
        setError("");
        setFeedback("Class created. Add its participants in Classes, then return here to start check-in.");
        return;
      }
      const roster = await apiGet(`/api/classes/${encodeURIComponent(classId || "")}/participants`) as Participant[];
      if (!Array.isArray(roster) || roster.length === 0) {
        setError("Add at least one participant to this class roster before opening check-in.");
        return;
      }
      const payload = {
        classId: classId || "",
        title: title.trim(),
        startTime: Number.isFinite(time) ? time : createdAt,
        lateThreshold: Math.max(0, Number(lateThreshold) || 0),
      };
      const created = await apiPost("/api/sessions", payload) as SessionRecord;
      setSession(created);
      setParticipants(roster);
      setCheckins([]);
      setAnnouncement("");
      setAnnouncementDraft("");
      setTitle("");
      setFeedback("Check-in is open. Share the code or link with the room.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start this session. Check the connection and try again.");
    } finally {
      setStarting(false);
    }
  };

  const updateSessionStatus = async (status: "active" | "paused" | "completed") => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const saved = await apiPatch(`/api/sessions/${encodeURIComponent(session.id)}`, { status }) as SessionRecord;
      setSession({ ...session, ...saved });
      if (status === "completed") setFeedback("Session closed. Check-in records remain in session history.");
      else setFeedback(status === "paused" ? "Check-in paused." : "Check-in resumed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Session status could not be updated.");
    } finally {
      setLoading(false);
    }
  };

  const saveAnnouncement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session) return;
    setSavingAnnouncement(true);
    setError("");
    try {
      const saved = await apiPatch(`/api/sessions/${encodeURIComponent(session.id)}`, { announcement: announcementDraft.trim() }) as SessionRecord;
      const merged = { ...session, ...saved };
      setSession(merged);
      setAnnouncement(merged.announcement || "");
      setFeedback("Announcement saved to this session.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Announcement could not be saved.");
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const correctCheckin = async (row: CheckinRecord) => {
    const nextStatus = row.status === "late" ? "present" : "late";
    const reason = window.prompt(`Change ${textName(row)} from ${row.status || "present"} to ${nextStatus}. Add a reason for the register:`);
    if (!reason?.trim()) return;
    try {
      const updated = await apiPatch(`/api/checkins/${encodeURIComponent(row.id)}`, { status: nextStatus, reason: reason.trim() }) as CheckinRecord;
      setCheckins(current => current.map(item => item.id === row.id ? { ...item, ...updated, status: nextStatus, manualOverride: true } : item));
      setFeedback(`${textName(row)} updated to ${nextStatus}. The change and reason are saved to the session audit.`);
      if (session) await loadCheckins(session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The check-in could not be corrected.");
    }
  };

  const setAbsenceStatus = async (person: Participant, status: "absent" | "excused") => {
    const previous = exceptions.find(row => row.sessionId === session?.id && row.participantId === person.id);
    const reason = window.prompt(`${previous ? `Change ${person.name} from ${previous.status} to ${status}` : `${status === "excused" ? "Excuse" : "Mark absent"} for ${person.name}`}. A reason is required:`);
    if (!reason?.trim()) {
      setError("A reason is required for every attendance correction.");
      return;
    }
    if (!session) return;
    try {
      const saved = await apiPost(`/api/sessions/${encodeURIComponent(session.id)}/exceptions`, {
        participantId: person.id,
        status,
        reason: reason.trim(),
      }) as LocalException;
      setExceptions(current => [saved, ...current.filter(row => !(row.sessionId === saved.sessionId && row.participantId === saved.participantId))]);
      setFeedback(`${person.name} marked ${status}. The reason is saved in the session audit.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The attendance exception could not be saved.");
    }
  };

  const reviewCorrection = async (request: CorrectionRequest, status: "approved" | "rejected" | "dismissed") => {
    const reviewNote = window.prompt(`Add a review note for ${request.participantName} (optional):`) || "";
    try {
      const saved = await apiPatch(`/api/correction-requests/${encodeURIComponent(request.id)}`, { status, reviewNote }) as CorrectionRequest;
      setCorrections(current => current.map(item => item.id === saved.id ? saved : item));
      setFeedback(request.checkinId
        ? `Request ${status}. The review decision is saved to the session record.`
        : status === "approved"
          ? `Absence excused for ${request.participantName}. The reason and decision are saved to the attendance history.`
          : `Absence request ${status}. The decision is saved to the session record.`);
      if (!request.checkinId && status === "approved" && session) await loadCheckins(session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The correction request could not be reviewed.");
    }
  };

  const shareUrl = session ? `${window.location.origin}/client?session=${encodeURIComponent(session.id)}` : "";
  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this session link:", shareUrl);
    }
  };

  if (!isAuthenticated) return <LoginModal />;

  const snapshot = Array.isArray(session?.expectedParticipants) ? session.expectedParticipants as Participant[] : null;
  const sessionParticipants = snapshot || (activeSeries ? participants.filter(person => person.classId === activeSeries.id) : []);
  const activeExceptions = exceptions.filter(row => row.sessionId === session?.id);
  const presentCount = checkins.filter(row => row.status !== "late").length;
  const lateCount = checkins.filter(row => row.status === "late").length;
  const searchValue = registerSearch.trim().toLocaleLowerCase();
  const visibleCheckins = checkins.filter(row => !searchValue || `${textName(row)} ${row.data?.Identifier || ""}`.toLocaleLowerCase().includes(searchValue));
  const pendingCorrections = corrections.filter(row => row.sessionId === session?.id && row.status === "pending");
  const reviewedCorrections = corrections.filter(row => row.sessionId === session?.id && row.status !== "pending").slice(0, 4);
  const rosterRows = sessionParticipants.filter(person => !checkins.some(row => checkinMatchesParticipant(row, person))).map(person => {
    const exception = activeExceptions.find(row => row.participantId === person.id);
    return { person, exception };
  });
  const visibleRosterRows = rosterRows.filter(({ person }) => !searchValue || `${person.name} ${person.identifier}`.toLocaleLowerCase().includes(searchValue));

  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-7 sm:px-7 sm:py-10">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="font-data text-[10px] uppercase tracking-[.17em] text-primary">Organizer / session control</p><h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.06em] sm:text-5xl">{session ? "Live register" : "Host a session"}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Choose a continuing class, then start one meeting with its own time and late threshold. Check-ins are sent to the existing AttendSync service.</p></div>
          <div className="flex gap-2"><Link href="/sessions" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-xs font-bold" data-testid="link-host-history"><History className="h-4 w-4 text-primary" /> History</Link><Button variant="ghost" size="sm" onClick={logout} data-testid="button-host-logout">Sign out</Button></div>
        </div>
        {error && <div role="alert" data-testid="status-host-error" className="mb-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button className="ml-auto underline" onClick={() => setError("")} data-testid="button-dismiss-host-error">Dismiss</button></div>}
        {feedback && <div role="status" data-testid="status-host-feedback" className="mb-5 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-primary"><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{feedback}</span><button className="ml-auto underline" onClick={() => setFeedback("")} data-testid="button-dismiss-host-feedback">Dismiss</button></div>}

        {!session ? <section className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
          <form onSubmit={beginSession} className="rounded-2xl border border-border bg-card p-5 sm:p-7" data-testid="form-session-setup">
            <div className="mb-6 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span><div><h2 className="font-display text-xl font-extrabold">Set up this meeting</h2><p className="mt-1 text-xs text-muted-foreground">A class is the continuing group; this is one session.</p></div></div>
            <div className="space-y-4">
              <div className="space-y-2"><Label htmlFor="host-series">Class or event series</Label><select id="host-series" value={seriesId} onChange={e => setSeriesId(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" data-testid="select-session-class">
                <option value="">Create a one-off event</option>{series.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></div>
              {!seriesId && <div className="space-y-2"><Label htmlFor="host-new-series">One-off event name</Label><Input id="host-new-series" required value={newSeriesName} onChange={e => setNewSeriesName(e.target.value)} placeholder="e.g. Spring open studio" data-testid="input-session-series-name" /></div>}
              <div className="space-y-2"><Label htmlFor="host-session-title">Session title</Label><Input id="host-session-title" required value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Week 4 — printmaking" data-testid="input-session-title" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="host-start-time">Session date & start time</Label><Input id="host-start-time" type="datetime-local" value={startTime} onChange={e => setStartTime(e.target.value)} required data-testid="input-session-start-time" /></div>
                <div className="space-y-2"><Label htmlFor="host-late-threshold">Late after (minutes)</Label><Input id="host-late-threshold" type="number" min="0" max="180" value={lateThreshold} onChange={e => setLateThreshold(e.target.value)} required data-testid="input-late-threshold" /><p className="text-[11px] text-muted-foreground">Grace period after the start time.</p></div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p className="text-xs leading-5 text-muted-foreground">Attendees see the class and meeting before entering their name. Check-in uses a short code or link; it is not a real LAN presence check.</p></div>
              <Button type="submit" disabled={starting} className="min-h-12 w-full gap-2" data-testid="button-start-session">{starting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Starting session…</> : <><Play className="h-4 w-4" /> Start check-in</>}</Button>
            </div>
          </form>
          <aside className="space-y-4">
            <section className="rounded-2xl border border-border bg-secondary/45 p-5 sm:p-6"><p className="font-data text-[10px] uppercase tracking-[.16em] text-muted-foreground">Before you open the door</p><h2 className="mt-2 font-display text-xl font-extrabold">What attendees will see</h2><div className="mt-4 space-y-3">
              {["Confirm the correct class and session", "Enter their name without an account", "Receive a timestamped confirmation"].map((text, index) => <div key={text} className="flex gap-3"><span className="font-data text-xs text-primary">0{index + 1}</span><p className="text-sm">{text}</p></div>)}
            </div></section>
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6"><div className="flex items-center gap-2"><UsersRound className="h-4 w-4 text-primary" /><h2 className="font-display font-extrabold">Roster status</h2></div><p className="mt-2 text-sm leading-6 text-muted-foreground">{series.length ? `${series.length} class ${series.length === 1 ? "series" : "series"} available.` : "No class or event series yet."} Session rosters are saved as snapshots for accurate history.</p><Link href="/classes" className="mt-4 inline-flex text-xs font-bold text-primary underline-offset-4 hover:underline" data-testid="link-host-classes">Manage classes <span aria-hidden="true">→</span></Link></section>
          </aside>
        </section> : (
          <>
            <section className="overflow-hidden rounded-2xl border border-border bg-card" data-testid="panel-active-session">
              <div className="flex flex-col gap-5 border-b border-border bg-secondary/35 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-7">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge className={session.status === "paused" ? "bg-accent/25 text-foreground hover:bg-accent/25" : "bg-primary text-primary-foreground"}>{session.status === "paused" ? "Paused" : session.status === "completed" ? "Completed" : "Check-in open"}</Badge><span className="font-data text-[10px] text-muted-foreground">SESSION / {session.id.slice(0, 8).toUpperCase()}</span></div><h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-.045em]">{session.title?.trim() || "Session title missing"}</h2><p className="mt-1 text-sm text-muted-foreground">{session.className?.trim() || activeSeries?.name || "Class or event not set"} <span className="mx-1 text-accent">/</span>{new Date(session.startTime).toLocaleString([], { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p><p className="mt-2 font-data text-[10px] text-muted-foreground">Late after {session.lateThreshold} minutes <span className="mx-1">/</span> online service session</p></div>
                <div className="flex flex-wrap gap-2">
                  {session.status !== "completed" && <><Button variant="outline" onClick={() => void updateSessionStatus(session.status === "paused" ? "active" : "paused")} disabled={loading} className="gap-2" data-testid="button-toggle-session"><span>{session.status === "paused" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</span>{session.status === "paused" ? "Resume" : "Pause"}</Button><Button variant="destructive" onClick={() => { if (window.confirm("Close check-in for this session?")) void updateSessionStatus("completed"); }} disabled={loading} className="gap-2" data-testid="button-close-session"><Square className="h-3.5 w-3.5" /> Close session</Button></>}
                  {session.status === "completed" && <><Button onClick={() => { setSession(null); setCheckins([]); setFeedback(""); }} className="gap-2" data-testid="button-new-session-after-close"><Play className="h-4 w-4" /> Set up next session</Button><Link href="/sessions" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-4 text-xs font-bold" data-testid="link-open-session-history"><History className="h-4 w-4" /> View history</Link></>}
                  <Button variant="ghost" size="icon" onClick={() => void loadCheckins(session)} aria-label="Refresh check-ins" disabled={loading} data-testid="button-refresh-checkins"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button>
                </div>
              </div>
              <div className="grid gap-px bg-border sm:grid-cols-3">
                {[{ label: "Present", value: presentCount, tone: "bg-primary/10 text-primary" }, { label: "Late", value: lateCount, tone: "bg-accent/20 text-accent-foreground" }, { label: "Not checked in", value: rosterRows.filter(row => !row.exception).length, tone: "bg-muted text-muted-foreground" }].map(item => <div key={item.label} className="flex items-center justify-between bg-card px-5 py-4 sm:px-7" data-testid={`stat-${item.label.toLowerCase().replaceAll(" ", "-")}`}><span className="text-xs font-semibold text-muted-foreground">{item.label}</span><span className={`grid min-w-10 place-items-center rounded-lg px-2.5 py-1.5 font-data text-lg font-medium ${item.tone}`}>{item.value}</span></div>)}
              </div>
              {session.status === "completed" && <p className="border-t border-border bg-muted/30 px-5 py-3 text-xs text-muted-foreground">Session closed. The session roster, check-ins, exceptions, and correction reasons are retained with this session record.</p>}
            </section>
            {sessionIdentityIncomplete && <div role="alert" className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm" data-testid="status-session-identity-incomplete"><p className="font-bold">This session needs clear names before attendees join.</p><p className="mt-1 text-xs leading-5 text-muted-foreground">The active record is missing the class or meeting name. Close it, then start a new session with both names so attendees know what they are checking into.</p></div>}

            <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
              <section className="overflow-hidden rounded-2xl border border-border bg-card" data-testid="panel-attendance-register">
                <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><h2 className="font-display text-xl font-extrabold">Attendance register</h2><p className="mt-1 text-xs text-muted-foreground">{checkins.length} recorded check-ins</p></div><div className="flex items-center gap-3"><input type="search" aria-label="Search attendance register" value={registerSearch} onChange={event => setRegisterSearch(event.target.value)} placeholder="Find a participant" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs sm:w-56" data-testid="input-search-attendance" /><span className="hidden font-data text-[10px] text-muted-foreground sm:inline">LATEST FIRST</span></div></div>
                {loading && !checkins.length ? <div className="space-y-3 p-5" data-testid="loading-host-roster">{[0, 1, 2].map(index => <div key={index} className="flex animate-pulse gap-3"><div className="h-10 w-10 rounded-full bg-muted" /><div className="flex-1 space-y-2 pt-1"><div className="h-3 w-1/3 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div></div>)}</div> : checkins.length === 0 && rosterRows.length === 0 ? <div className="px-5 py-14 text-center" data-testid="empty-session-roster"><span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary"><DoorOpen className="h-5 w-5" /></span><h3 className="mt-3 font-display font-extrabold">Waiting for the first check-in</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Share the session link or short code shown here. Check-ins appear after the service confirms them.</p></div> : visibleCheckins.length === 0 && visibleRosterRows.length === 0 ? <div className="px-5 py-10 text-center" data-testid="empty-register-search"><p className="font-display font-extrabold">No matching participants</p><p className="mt-1 text-xs text-muted-foreground">Try another name or clear the search.</p><Button variant="ghost" size="sm" onClick={() => setRegisterSearch("")} className="mt-2" data-testid="button-clear-attendance-search">Clear search</Button></div> : <div className="divide-y divide-border/70">
                  {visibleCheckins.map(row => <article key={row.id} className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6" data-testid={`row-checkin-${row.id}`}>
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-data text-[10px] ${row.status === "late" ? "bg-accent/20 text-foreground" : "bg-primary/10 text-primary"}`}>{textName(row).split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("")}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{textName(row)}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{row.timestamp ? new Date(row.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Time not returned"}</p>
                      {row.correction && <p className="mt-1 text-[10px] font-semibold text-accent-foreground" data-testid={`text-correction-${row.id}`}>Correction record: from {row.correction.previousStatus || "previous status"} by {row.correction.changedBy || "host"} — {row.correction.reason || "Reason not returned"}</p>}
                    </div>
                    <Badge variant={row.status === "late" ? "secondary" : "default"} className={row.status === "late" ? "bg-accent/20 text-foreground" : ""}>{row.status === "late" ? "Late" : "Present"}</Badge>
                    {session.status !== "completed" && <Button variant="outline" size="sm" onClick={() => void correctCheckin(row)} className="min-h-9" data-testid={`button-correct-checkin-${row.id}`}>Correct</Button>}
                  </article>)}
                  {visibleRosterRows.map(({ person, exception }) => <article key={person.id} className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6" data-testid={`row-not-checked-in-${person.id}`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted font-data text-[10px] text-muted-foreground">{person.name.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("")}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{person.name}</p><p className="text-[11px] text-muted-foreground">{person.identifier || "Class roster"}</p>{exception?.reason && <p className="mt-1 text-[10px] text-muted-foreground" data-testid={`text-exception-reason-${person.id}`}>{exception.previousStatus ? `Changed from ${exception.previousStatus} by ${exception.changedBy || "host"}: ` : "Reason: "}{exception.reason}</p>}</div>
                    <Badge variant="outline" className={exception?.status === "excused" ? "border-primary/25 text-primary" : exception?.status === "absent" ? "border-destructive/20 text-destructive" : ""}>{exception?.status === "excused" ? "Excused" : exception?.status === "absent" ? "Absent" : "Not checked in"}</Badge>
                    {session.status === "completed" && (!exception ? <div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => setAbsenceStatus(person, "absent")} data-testid={`button-mark-absent-${person.id}`}>Absent</Button><Button variant="ghost" size="sm" onClick={() => setAbsenceStatus(person, "excused")} data-testid={`button-mark-excused-${person.id}`}>Excuse</Button></div> : <Button variant="ghost" size="sm" onClick={() => setAbsenceStatus(person, exception.status === "excused" ? "absent" : "excused")} data-testid={`button-correct-exception-${person.id}`}>Change status</Button>)}
                  </article>)}
                </div>}
                  <details className="border-t border-border" data-testid="panel-attendance-change-history">
                    <summary className="cursor-pointer px-5 py-3 text-xs font-bold transition hover:bg-muted/30 sm:px-6">Attendance change history <span className="ml-1 font-data text-[10px] text-muted-foreground">({auditEntries.length})</span></summary>
                    {auditEntries.length ? <ol className="divide-y divide-border/70 border-t border-border bg-muted/20">
                      {auditEntries.map(entry => {
                        const participant = sessionParticipants.find(person => person.id === entry.participantId);
                        const checkin = checkins.find(row => row.id === entry.checkinId);
                        const previousStatus = String(entry.previousStatus || "unknown").replaceAll("_", " ");
                        const currentStatus = String(entry.status || "unknown").replaceAll("_", " ");
                        return <li key={entry.id} className="px-5 py-3 text-xs sm:px-6" data-testid={`row-attendance-audit-${entry.id}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold">{participant?.name || (checkin ? textName(checkin) : "Roster participant")}</span><time className="font-data text-[10px] text-muted-foreground">{new Date(entry.changedAt).toLocaleString()}</time></div>
                          <p className="mt-1 text-muted-foreground">{previousStatus} → {currentStatus} · {entry.changedBy || "Organizer"}</p>
                          <p className="mt-1 leading-5">{entry.reason || "No reason was recorded."}</p>
                        </li>;
                      })}
                    </ol> : <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground sm:px-6" data-testid="empty-attendance-audit">No attendance changes have been recorded.</p>}
                  </details>
                  <p className="border-t border-border bg-muted/30 px-5 py-3 text-[11px] leading-5 text-muted-foreground sm:px-6" data-testid="note-correction-storage">Every attendance change includes a reason and remains in this history.</p>
                {sessionParticipants.length === 0 && <p className="border-t border-border bg-muted/30 px-5 py-3 text-[11px] leading-5 text-muted-foreground sm:px-6">The class roster is not available from the session service. “Not checked in” totals and absences cannot be calculated without that expected roster.</p>}
              </section>

              <aside className="space-y-5">
                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" data-testid="panel-share-session">
                  <div className="flex items-start justify-between gap-3"><div><p className="font-data text-[10px] uppercase tracking-[.15em] text-primary">Share this session</p><h2 className="mt-1 font-display text-xl font-extrabold">The door code</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Ask attendees to confirm the class and meeting before entering their name.</p></div><QrCode className="h-5 w-5 text-primary" /></div>
                  {sessionIdentityIncomplete
                    ? <p className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-4 text-xs leading-5 text-muted-foreground">Do not share this session yet. Close it and start a new one with a clear class or event name and meeting name.</p>
                    : <div className="mt-4 flex flex-col items-center gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row">
                      <div className="rounded-lg bg-white p-2" aria-label="Session join QR code"><QRCodeSVG value={shareUrl} size={112} bgColor="#ffffff" fgColor="#163c37" /></div>
                      <div className="min-w-0 flex-1 text-center sm:text-left"><p className="font-data text-[10px] uppercase tracking-[.15em] text-muted-foreground">Short code</p><p className="mt-1 font-data text-3xl font-medium tracking-[.16em]" data-testid="text-join-code">{session.joinCode || session.id.slice(0, 6).toUpperCase()}</p><Button variant="outline" size="sm" onClick={() => void copyShareUrl()} className="mt-3 gap-2" data-testid="button-copy-session-link"><Copy className="h-3.5 w-3.5" />{copied ? "Link copied" : "Copy check-in link"}</Button></div>
                    </div>}
                  <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0" />The service checks the active session. This is not a secure local-network or physical-presence verification.</p>
                </section>

                <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" data-testid="panel-announcement">
                  <div className="flex items-center gap-2"><Bell className="h-4 w-4 text-primary" /><h2 className="font-display text-lg font-extrabold">One-way announcement</h2></div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Optional note shown to attendees after their check-in. No replies or chat.</p>
                  <form onSubmit={saveAnnouncement} className="mt-3 space-y-3" data-testid="form-announcement">
                    <Textarea value={announcementDraft} onChange={event => setAnnouncementDraft(event.target.value)} maxLength={300} rows={3} placeholder="A room change or short instruction…" disabled={session.status === "completed"} data-testid="input-announcement" />
                    <div className="flex items-center justify-between"><span className="font-data text-[10px] text-muted-foreground">{announcementDraft.length}/300</span><Button type="submit" size="sm" disabled={savingAnnouncement || session.status === "completed" || announcementDraft.trim() === announcement} className="gap-2" data-testid="button-save-announcement">{savingAnnouncement ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Save note</Button></div>
                  </form>
                </section>

                <section className="rounded-2xl border border-accent/25 bg-accent/[.08] p-5 sm:p-6" data-testid="panel-corrections">
                  <div className="flex items-center justify-between gap-3"><div><p className="font-data text-[10px] uppercase tracking-[.15em] text-muted-foreground">Review queue</p><h2 className="mt-1 font-display text-lg font-extrabold">Correction requests</h2></div><span className="grid h-9 min-w-9 place-items-center rounded-lg bg-accent/20 font-data text-sm">{pendingCorrections.length}</span></div>
                  <p className="mt-2 text-[11px] leading-5 text-muted-foreground">Check-in corrections and absence notes are shared with your organizer account. Approving an absence after the session closes records it as excused and preserves the submitted explanation.</p>
                  {pendingCorrections.length ? <div className="mt-4 space-y-3">{pendingCorrections.map(request => <article key={request.id} className="rounded-xl border border-border bg-card p-3" data-testid={`row-correction-request-${request.id}`}><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-bold">{request.participantName}</p><Badge variant="outline" className="text-[9px]">{request.checkinId ? "Check-in correction" : "Absence note"}</Badge></div>{request.submittedByName && request.submittedByName !== request.participantName && <p className="mt-1 text-[10px] text-muted-foreground">Submitted by {request.submittedByName}</p>}<p className="mt-1 text-xs leading-5 text-muted-foreground">{request.reason}</p><p className="mt-2 font-data text-[10px] text-muted-foreground">Submitted {new Date(request.submittedAt).toLocaleString()}</p>{!request.checkinId && session?.status !== "completed" && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-[10px] leading-4 text-muted-foreground">Close the session before approving this absence.</p>}<div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => void reviewCorrection(request, "approved")} disabled={!request.checkinId && session?.status !== "completed"} data-testid={`button-approve-correction-${request.id}`}><Check className="mr-1 h-3.5 w-3.5" />{request.checkinId ? "Review as approved" : "Approve excuse"}</Button><Button size="sm" variant="outline" onClick={() => void reviewCorrection(request, "rejected")} data-testid={`button-reject-correction-${request.id}`}>Decline</Button><Button size="sm" variant="ghost" onClick={() => void reviewCorrection(request, "dismissed")} data-testid={`button-dismiss-correction-${request.id}`}>Dismiss</Button></div></article>)}</div> : <p className="mt-4 rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground" data-testid="empty-corrections">No pending requests for this session.</p>}
                  {!!reviewedCorrections.length && <div className="mt-4 border-t border-border pt-3" data-testid="reviewed-corrections"><p className="mb-2 font-data text-[10px] uppercase tracking-[.12em] text-muted-foreground">Recently reviewed here</p><div className="space-y-2">{reviewedCorrections.map(request => <div key={request.id} className="rounded-lg border border-border/70 bg-card px-3 py-2" data-testid={`row-reviewed-correction-${request.id}`}><div className="flex items-center justify-between gap-3"><p className="truncate text-xs font-bold">{request.participantName}</p><Badge variant="outline" className="shrink-0 capitalize">{request.status}</Badge></div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{request.reason}</p>{request.reviewedBy && <p className="mt-1 text-[10px] text-muted-foreground">Reviewed by {request.reviewedBy}</p>}{request.reviewNote && <p className="mt-1 text-[10px] leading-4 text-muted-foreground">Review note: {request.reviewNote}</p>}</div>)}</div></div>}
                </section>
              </aside>
            </div>
          </>
        )}
        {loading && !session && <div className="mt-5 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground" data-testid="status-restore-session"><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />Checking for an active session…</div>}
      </main>
    </AttendSyncFrame>
  );
}
