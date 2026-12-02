import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Redirect, useParams } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import { AlertCircle, CalendarPlus, Check, Copy, Download, ExternalLink, Plus, RefreshCw, UserPlus } from "lucide-react";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { useServerAPI } from "@/hooks/use-server-api";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AbsenceReport, Attendee, Checkin, Meeting, SessionField, SessionSummary } from "@/lib/session-types";

type WorkspaceData = {
  session: SessionSummary & { formFields?: SessionField[] };
  meeting: Meeting;
  attendees: Attendee[];
  checkins: Checkin[];
  absenceReports: AbsenceReport[];
  attendanceExceptions?: AttendanceException[];
  correctionAudits?: CorrectionAudit[];
};

type AttendanceException = {
  id: string;
  meetingId?: string;
  attendeeId: string;
  attendeeName?: string;
  status: "absent" | "excused";
  reason: string;
  createdAt?: string;
  submittedAt?: string;
};
type CorrectionAudit = {
  id: string;
  meetingId: string;
  attendeeName: string;
  previousStatus: Checkin["status"];
  status: Checkin["status"];
  reason: string;
  recordedAt: string;
};

const localDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const dateLabel = (value: string) => new Date(value).toLocaleString([], { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function SessionWorkspace() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const { isAuthenticated, isLoading: authLoading } = useServerAuth();
  const { get, post, patch } = useServerAPI();
  const { getAuthHeader } = useServerAuth();
  const [session, setSession] = useState<WorkspaceData["session"] | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState("");
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const workspaceMeetingId = useRef("");
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editLateThreshold, setEditLateThreshold] = useState("10");
  const [attendeeName, setAttendeeName] = useState("");
  const [attendeeIdentifier, setAttendeeIdentifier] = useState("");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingStartsAt, setMeetingStartsAt] = useState(localDateTime);
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [showAttendeeForm, setShowAttendeeForm] = useState(false);
  const [correctingCheckinId, setCorrectingCheckinId] = useState("");
  const [checkinCorrectionStatus, setCheckinCorrectionStatus] = useState<Checkin["status"]>("present");
  const [checkinCorrectionReason, setCheckinCorrectionReason] = useState("");
  const [exceptionAttendeeId, setExceptionAttendeeId] = useState("");
  const [exceptionStatus, setExceptionStatus] = useState<AttendanceException["status"]>("absent");
  const [exceptionReason, setExceptionReason] = useState("");
  const [attendanceSavingId, setAttendanceSavingId] = useState("");
  const [correctionHistory, setCorrectionHistory] = useState<CorrectionAudit[]>([]);

  const activeAttendees = useMemo(() => attendees.filter(person => person.active), [attendees]);

  const loadDetails = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError("");
    try {
      const result = await get(`/api/core/sessions/${encodeURIComponent(sessionId)}`);
      const nextSession = result?.session as WorkspaceData["session"];
      const nextMeetings = Array.isArray(result?.meetings) ? result.meetings as Meeting[] : [];
      const nextAttendees = Array.isArray(result?.attendees) ? result.attendees as Attendee[] : [];
      if (!nextSession) throw new Error("This session could not be found.");
      setSession(nextSession);
      setMeetings(nextMeetings.sort((left, right) => new Date(right.startsAt).getTime() - new Date(left.startsAt).getTime()));
      setAttendees(nextAttendees);
      setEditName(nextSession.name || "");
      setEditDescription(nextSession.description || "");
      setEditLocation(nextSession.location || "");
      setEditLateThreshold(String(nextSession.lateThreshold ?? 10));
      setSelectedMeetingId(current => nextMeetings.some(item => item.id === current) ? current : (nextSession.activeMeetingId || nextMeetings.find(item => item.status !== "completed")?.id || nextMeetings[0]?.id || ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Session details could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [get, sessionId]);

  const loadWorkspace = useCallback(async () => {
    if (!selectedMeetingId) {
      setWorkspace(null);
      workspaceMeetingId.current = "";
      setWorkspaceLoading(false);
      return;
    }
    if (workspaceMeetingId.current !== selectedMeetingId) {
      setWorkspace(null);
      workspaceMeetingId.current = selectedMeetingId;
    }
    setWorkspaceLoading(true);
    try {
      const result = await get(`/api/core/meetings/${encodeURIComponent(selectedMeetingId)}/workspace`);
      setWorkspace({
        session: result?.session,
        meeting: result?.meeting,
        attendees: Array.isArray(result?.attendees) ? result.attendees : [],
        checkins: Array.isArray(result?.checkins) ? result.checkins : [],
        absenceReports: Array.isArray(result?.absenceReports) ? result.absenceReports : [],
        attendanceExceptions: Array.isArray(result?.attendanceExceptions) ? result.attendanceExceptions as AttendanceException[] : [],
        correctionAudits: Array.isArray(result?.correctionAudits) ? result.correctionAudits as CorrectionAudit[] : [],
      });
      setCorrectionHistory(Array.isArray(result?.correctionAudits) ? result.correctionAudits as CorrectionAudit[] : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Meeting attendance could not be loaded.");
    } finally {
      setWorkspaceLoading(false);
    }
  }, [get, selectedMeetingId]);

  useEffect(() => {
    if (isAuthenticated && sessionId) void loadDetails(true);
  }, [isAuthenticated, sessionId, loadDetails]);
  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);
  useEffect(() => {
    if (!selectedMeetingId || !isAuthenticated) return;
    const timer = window.setInterval(() => { void loadWorkspace(); }, 12000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, selectedMeetingId, loadWorkspace]);

  const saveSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session) return;
    setSaving(true);
    setError("");
    try {
      const result = await patch(`/api/core/sessions/${encodeURIComponent(sessionId)}`, {
        name: editName.trim(),
        description: editDescription.trim(),
        location: editLocation.trim(),
        lateThreshold: Math.max(0, Number(editLateThreshold) || 0),
      });
      setSession(current => current ? { ...current, ...result?.session } : current);
      setEditing(false);
      setNotice("Session details saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Session details could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const addAttendee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await post(`/api/core/sessions/${encodeURIComponent(sessionId)}/attendees`, {
        name: attendeeName.trim(),
        identifier: attendeeIdentifier.trim() || undefined,
      });
      setAttendees(current => [result.attendee as Attendee, ...current]);
      setAttendeeName("");
      setAttendeeIdentifier("");
      setShowAttendeeForm(false);
      setNotice("Attendee added to the roster.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendee could not be added.");
    } finally {
      setSaving(false);
    }
  };

  const setAttendeeActive = async (attendee: Attendee, active: boolean) => {
    try {
      const result = await patch(`/api/core/attendees/${encodeURIComponent(attendee.id)}`, { active });
      setAttendees(current => current.map(person => person.id === attendee.id ? { ...person, ...result.attendee } : person));
      setNotice(active ? `${attendee.name} restored to the roster.` : `${attendee.name} removed from the active roster.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Roster could not be updated.");
    }
  };

  const addMeeting = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await post(`/api/core/sessions/${encodeURIComponent(sessionId)}/meetings`, {
        title: meetingTitle.trim() || undefined,
        startsAt: new Date(meetingStartsAt).toISOString(),
        lateThreshold: Math.max(0, Number(editLateThreshold) || 0),
      });
      const meeting = result?.meeting as Meeting;
      setMeetings(current => [meeting, ...current]);
      setSelectedMeetingId(meeting.id);
      setMeetingTitle("");
      setMeetingStartsAt(localDateTime());
      setShowMeetingForm(false);
      setNotice("Meeting date added.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Meeting date could not be added.");
    } finally {
      setSaving(false);
    }
  };

  const updateMeetingStatus = async (status: Meeting["status"]) => {
    if (!workspace) return;
    try {
      const result = await patch(`/api/core/meetings/${encodeURIComponent(workspace.meeting.id)}`, { status });
      const updated = result?.meeting as Meeting;
      setMeetings(current => current.map(item => item.id === updated.id ? updated : item));
      setWorkspace(current => current ? { ...current, meeting: updated } : current);
      setNotice(status === "active" ? "Check-in is open." : status === "paused" ? "Check-in is paused." : "Meeting completed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Meeting status could not be updated.");
    }
  };

  const reviewAbsence = async (report: AbsenceReport, status: "acknowledged" | "dismissed") => {
    try {
      await patch(`/api/core/absence-reports/${encodeURIComponent(report.id)}`, { status });
      setWorkspace(current => current ? {
        ...current,
        absenceReports: current.absenceReports.map(item => item.id === report.id ? { ...item, status } : item),
      } : current);
      setNotice(status === "acknowledged" ? "Absence report acknowledged." : "Absence report dismissed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The report could not be reviewed.");
    }
  };

  const correctCheckin = async (event: FormEvent<HTMLFormElement>, checkin: Checkin) => {
    event.preventDefault();
    const reason = checkinCorrectionReason.trim();
    if (!reason || !selectedMeetingId || checkin.meetingId !== selectedMeetingId) return;
    setAttendanceSavingId(checkin.id);
    setError("");
    try {
      const result = await patch(`/api/core/checkins/${encodeURIComponent(checkin.id)}`, {
        status: checkinCorrectionStatus,
        reason,
      });
      const updated = result?.checkin as Checkin | undefined;
      if (!updated) throw new Error("The correction response did not include a check-in.");
      if (updated.meetingId !== selectedMeetingId) throw new Error("The returned check-in belongs to a different meeting.");
      setWorkspace(current => current?.meeting.id === selectedMeetingId
        ? { ...current, checkins: current.checkins.map(item => item.id === updated.id ? { ...item, ...updated } : item) }
        : current);
      setCorrectionHistory(current => [{
        id: `${updated.id}-${Date.now()}`,
        meetingId: selectedMeetingId,
        attendeeName: updated.name || checkin.name,
        previousStatus: checkin.status,
        status: updated.status,
        reason,
        recordedAt: new Date().toISOString(),
      }, ...current]);
      setCorrectingCheckinId("");
      setCheckinCorrectionReason("");
      setNotice(`${checkin.name} marked ${updated.status}. Reason recorded.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendance could not be corrected.");
    } finally {
      setAttendanceSavingId("");
    }
  };

  const recordAttendanceException = async (event: FormEvent<HTMLFormElement>, attendee: Attendee) => {
    event.preventDefault();
    const reason = exceptionReason.trim();
    if (!reason || !selectedMeetingId || !attendee.active) return;
    setAttendanceSavingId(attendee.id);
    setError("");
    try {
      const result = await post(`/api/core/meetings/${encodeURIComponent(selectedMeetingId)}/exceptions`, {
        attendeeId: attendee.id,
        status: exceptionStatus,
        reason,
      });
      const returned = result?.exception as Partial<AttendanceException> | undefined;
      if (!returned) throw new Error("The exception response did not include an attendance exception.");
      const exception: AttendanceException = {
        ...returned,
        id: returned.id || `${selectedMeetingId}-${attendee.id}-${Date.now()}`,
        meetingId: returned.meetingId || selectedMeetingId,
        attendeeId: returned.attendeeId || attendee.id,
        attendeeName: returned.attendeeName || attendee.name,
        status: returned.status || exceptionStatus,
        reason: returned.reason || reason,
      };
      if (exception.meetingId !== selectedMeetingId) throw new Error("The returned exception belongs to a different meeting.");
      setWorkspace(current => current?.meeting.id === selectedMeetingId
        ? {
            ...current,
            attendanceExceptions: [
              ...(current.attendanceExceptions || []).filter(item => item.attendeeId !== exception.attendeeId),
              exception,
            ],
          }
        : current);
      setExceptionAttendeeId("");
      setExceptionReason("");
      setNotice(`${attendee.name} marked ${exception.status}. Reason recorded.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The attendance exception could not be recorded.");
    } finally {
      setAttendanceSavingId("");
    }
  };

  const copyJoinLink = async () => {
    const url = `${window.location.origin}/client?session=${encodeURIComponent(sessionId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this attendee link:", url);
    }
  };

  const exportExcel = async () => {
    setError("");
    try {
      const response = await fetch(`/api/core/sessions/${encodeURIComponent(sessionId)}/export.xlsx`, { headers: getAuthHeader() as Record<string, string> });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Export failed (${response.status}).`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `attendsync-${sessionId}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Attendance export downloaded.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The export could not be downloaded.");
    }
  };

  if (authLoading) return <AttendSyncFrame><main className="mx-auto max-w-6xl px-4 py-8 sm:px-7" role="status"><div className="h-9 w-64 animate-pulse rounded bg-muted" /><div className="mt-6 h-52 animate-pulse rounded-lg bg-muted" /><span className="sr-only">Checking host access</span></main></AttendSyncFrame>;
  if (!isAuthenticated) return <Redirect to="/" />;

  const selectedMeeting = meetings.find(item => item.id === selectedMeetingId) || null;
  const hasOpenMeeting = meetings.some(item => item.status === "active" || item.status === "paused");
  const checkins = workspace?.checkins || [];
  const rosterForMeeting = workspace?.attendees || activeAttendees;
  const attendanceExceptions = (workspace?.attendanceExceptions || []).filter(item => !item.meetingId || item.meetingId === selectedMeetingId);
  const checkedIds = new Set(checkins.map(row => row.attendeeId));
  const notCheckedIn = rosterForMeeting.filter(person => person.active && !checkedIds.has(person.id));
  const visibleCorrectionHistory = correctionHistory.filter(item => item.meetingId === selectedMeetingId);

  return (
    <AttendSyncFrame>
       <main className="page-arrive mx-auto max-w-6xl px-4 py-6 sm:px-7 sm:py-9">
        <Link href="/host" className="mb-5 inline-flex min-h-9 items-center text-sm text-primary hover:underline" data-testid="link-back-sessions">← All sessions</Link>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="status-workspace-error"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button className="ml-auto underline" onClick={() => setError("")} data-testid="button-dismiss-workspace-error">Dismiss</button></div>}
        {notice && <div role="status" className="mb-4 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary" data-testid="status-workspace-notice">{notice}</div>}

        {loading ? <div className="space-y-3" role="status" data-testid="loading-session-workspace"><div className="h-9 w-1/2 animate-pulse rounded bg-muted" /><div className="h-40 animate-pulse rounded-lg bg-muted" /><div className="h-64 animate-pulse rounded-lg bg-muted" /></div> : !session ? <section className="rounded-lg border border-border bg-card p-8 text-center" data-testid="empty-session-not-found"><h1 className="font-display text-xl font-bold">Session not found</h1><Link href="/host" className="mt-3 inline-block text-sm text-primary underline">Return to sessions</Link></section> : <>
          <header className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">Session workspace</p>
              <h1 className="mt-1 break-words font-display text-3xl font-bold tracking-tight" data-testid="text-session-name">{session.name}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{session.location || "Location not set"}{session.description ? ` · ${session.description}` : ""}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setEditing(value => !value)} data-testid="button-edit-session">{editing ? "Close edit" : "Edit session"}</Button>
              <Button variant="outline" onClick={() => void exportExcel()} className="gap-2" data-testid="button-export-session"><Download className="h-4 w-4" /> Export XLSX</Button>
              <Button variant="ghost" onClick={() => void loadDetails(false)} disabled={refreshing} aria-label="Refresh session" data-testid="button-refresh-workspace"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></Button>
            </div>
          </header>

          {editing && <form onSubmit={saveSession} className="mb-6 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 sm:p-5" data-testid="form-edit-session">
            <div className="space-y-2"><Label htmlFor="edit-session-name">Session name</Label><Input id="edit-session-name" value={editName} onChange={event => setEditName(event.target.value)} required data-testid="input-edit-session-name" /></div>
            <div className="space-y-2"><Label htmlFor="edit-session-location">Location</Label><Input id="edit-session-location" value={editLocation} onChange={event => setEditLocation(event.target.value)} data-testid="input-edit-session-location" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="edit-session-description">Description</Label><Textarea id="edit-session-description" value={editDescription} onChange={event => setEditDescription(event.target.value)} rows={2} data-testid="input-edit-session-description" /></div>
            <div className="space-y-2"><Label htmlFor="edit-late-threshold">Late after (minutes)</Label><Input id="edit-late-threshold" type="number" min="0" value={editLateThreshold} onChange={event => setEditLateThreshold(event.target.value)} data-testid="input-edit-late-threshold" /></div>
            <div className="flex items-end justify-end"><Button type="submit" disabled={saving} data-testid="button-save-session-details">{saving ? "Saving…" : "Save changes"}</Button></div>
          </form>}

          <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_300px]">
            <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-label="Meetings" data-testid="panel-meetings">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="font-display text-lg font-bold">Meeting dates</h2><p className="mt-1 text-xs text-muted-foreground">Select a date to view attendance and absence notes.</p></div>
                <div className="text-right">
                  <Button onClick={() => setShowMeetingForm(value => !value)} disabled={hasOpenMeeting} variant="outline" size="sm" className="gap-2" data-testid="button-add-meeting"><CalendarPlus className="h-4 w-4" /> Add meeting</Button>
                  {hasOpenMeeting && <p className="mt-2 max-w-56 text-xs leading-5 text-muted-foreground" role="status">Complete the current meeting before adding another date.</p>}
                </div>
              </div>
              {showMeetingForm && <form onSubmit={addMeeting} className="mb-4 grid gap-3 rounded-md border border-border bg-background p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="form-add-meeting">
                <div className="space-y-1"><Label htmlFor="meeting-title">Meeting title <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="meeting-title" value={meetingTitle} onChange={event => setMeetingTitle(event.target.value)} placeholder="Week 2" data-testid="input-meeting-title" /></div>
                <div className="space-y-1"><Label htmlFor="meeting-starts-at">Date and time</Label><Input id="meeting-starts-at" type="datetime-local" required value={meetingStartsAt} onChange={event => setMeetingStartsAt(event.target.value)} data-testid="input-meeting-starts-at" /></div>
                <Button type="submit" disabled={saving} data-testid="button-save-meeting">{saving ? "Adding…" : "Add date"}</Button>
              </form>}
              {meetings.length === 0 ? <p className="rounded-md bg-muted/50 px-4 py-7 text-center text-sm text-muted-foreground" data-testid="empty-meetings">No meeting dates yet. Add the first date to begin check-in.</p> : <div className="space-y-1" data-testid="list-meetings">
                 {meetings.map(meeting => <button key={meeting.id} type="button" onClick={() => { setSelectedMeetingId(meeting.id); setCorrectingCheckinId(""); setExceptionAttendeeId(""); }} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left ${selectedMeetingId === meeting.id ? "border-primary/40 bg-primary/5" : "border-transparent hover:bg-muted/50"}`} data-testid={`button-select-meeting-${meeting.id}`}>
                  <span><span className="block text-sm font-semibold">{meeting.title || dateLabel(meeting.startsAt)}</span><span className="mt-1 block text-xs text-muted-foreground">{meeting.title ? dateLabel(meeting.startsAt) : `Late after ${meeting.lateThreshold} minutes`}</span></span>
                  <span className={`rounded px-2 py-1 text-xs capitalize ${meeting.status === "active" ? "bg-primary/10 text-primary" : meeting.status === "paused" ? "bg-accent/20" : "bg-muted text-muted-foreground"}`}>{meeting.status}</span>
                </button>)}
              </div>}
            </section>

            <aside className="rounded-lg border border-border bg-card p-4 sm:p-5" data-testid="panel-join-info">
              <h2 className="font-display text-lg font-bold">Join this session</h2>
              <p className="mt-1 text-sm text-muted-foreground">Attendees can scan the QR code or open this link. No account is needed.</p>
              <div className="mt-4 flex justify-center rounded-md border border-border bg-white p-3">
                <QRCodeSVG
                  value={`${window.location.origin}/client?session=${encodeURIComponent(session.id)}`}
                  size={148}
                  level="M"
                  fgColor="#123d34"
                  bgColor="#ffffff"
                  aria-label={`QR code to join ${session.name}`}
                />
              </div>
              <p className="mt-2 text-center text-xs text-muted-foreground">Scan to open attendee check-in</p>
              <div className="mt-4 rounded-md border border-border bg-background p-3">
                <p className="text-xs text-muted-foreground">Join code</p>
                <p className="mt-1 font-data text-2xl font-medium tracking-widest" data-testid="text-join-code">{session.joinCode || "—"}</p>
              </div>
              <Button className="mt-3 w-full gap-2" variant="outline" onClick={() => void copyJoinLink()} data-testid="button-copy-join-link">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Link copied" : "Copy attendee link"}</Button>
              <Link href={`/projector/${encodeURIComponent(session.id)}`} className="mt-2 flex min-h-10 items-center justify-center gap-2 rounded-md text-sm font-semibold text-primary hover:bg-primary/5" data-testid="link-open-projector">Open projector <ExternalLink className="h-4 w-4" /></Link>
            </aside>
          </div>

          {selectedMeeting && <section className="overflow-hidden rounded-lg border border-border bg-card" data-testid="panel-meeting-workspace">
            <div className="flex flex-col justify-between gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:p-5">
              <div><p className="text-xs font-semibold text-primary">Selected meeting</p><h2 className="mt-1 font-display text-xl font-bold">{selectedMeeting.title || dateLabel(selectedMeeting.startsAt)}</h2><p className="mt-1 text-sm text-muted-foreground">{dateLabel(selectedMeeting.startsAt)}</p></div>
              <div className="flex flex-wrap gap-2">
                {selectedMeeting.status === "active" && <Button variant="outline" onClick={() => void updateMeetingStatus("paused")} data-testid="button-pause-meeting">Pause check-in</Button>}
                {selectedMeeting.status === "paused" && <Button onClick={() => void updateMeetingStatus("active")} data-testid="button-resume-meeting">Resume check-in</Button>}
                {selectedMeeting.status !== "completed" && <Button variant="outline" onClick={() => { if (window.confirm("Complete check-in for this meeting?")) void updateMeetingStatus("completed"); }} data-testid="button-complete-meeting">Complete meeting</Button>}
              </div>
            </div>
             {workspaceLoading && !workspace ? <div className="space-y-3 p-4" role="status" data-testid="loading-meeting-workspace"><div className="h-16 animate-pulse rounded-md bg-muted" /><div className="grid gap-3 sm:grid-cols-2"><div className="h-48 animate-pulse rounded-md bg-muted" /><div className="h-48 animate-pulse rounded-md bg-muted" /></div><span className="sr-only">Loading meeting attendance</span></div> : <>
             <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
              {[["Present", checkins.filter(item => item.status === "present").length], ["Late", checkins.filter(item => item.status === "late").length], ["Not checked in", notCheckedIn.length]].map(([label, count]) => <div key={label} className="p-3 text-center sm:p-4" data-testid={`stat-attendance-${String(label).toLowerCase().replaceAll(" ", "-")}`}><span className="block text-xl font-semibold tabular-nums">{count}</span><span className="mt-1 block text-xs text-muted-foreground">{label}</span></div>)}
            </div>
            <div className="grid lg:grid-cols-2">
              <section className="border-b border-border lg:border-b-0 lg:border-r" aria-label="Attendance">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><div><h3 className="font-semibold">Attendance</h3><p className="mt-1 text-xs text-muted-foreground">{checkins.length} check-ins</p></div><Button variant="ghost" size="sm" onClick={() => void loadWorkspace()} data-testid="button-refresh-attendance">Refresh</Button></div>
                {checkins.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground" data-testid="empty-checkins">No one has checked in yet.</p> : <div className="divide-y divide-border" data-testid="list-checkins">{checkins.map(row => <article key={row.id} className="px-4 py-3" data-testid={`row-checkin-${row.id}`}><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{row.name}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(row.checkedInAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p></div><div className="flex items-center gap-2"><span className={`rounded px-2 py-1 text-xs capitalize ${row.status === "late" ? "bg-accent/20" : "bg-primary/10 text-primary"}`}>{row.status}</span><Button type="button" size="sm" variant="outline" onClick={() => { setCorrectingCheckinId(row.id); setCheckinCorrectionStatus(row.status); setCheckinCorrectionReason(""); }} data-testid={`button-correct-checkin-${row.id}`}>Correct</Button></div></div>{row.meetingResponses && Object.keys(row.meetingResponses).length > 0 && <details className="mt-2 text-xs"><summary className="cursor-pointer text-muted-foreground">Meeting answers · host view</summary><dl className="mt-2 grid gap-1 sm:grid-cols-2">{Object.entries(row.meetingResponses).map(([key, value]) => <div key={key} className="rounded bg-muted/60 px-2 py-1"><dt className="font-semibold">{key}</dt><dd className="mt-0.5 break-words text-muted-foreground">{typeof value === "string" ? value : JSON.stringify(value)}</dd></div>)}</dl></details>}{correctingCheckinId === row.id && <form onSubmit={event => void correctCheckin(event, row)} className="mt-3 grid gap-3 rounded-md border border-border bg-background p-3 sm:grid-cols-[160px_1fr_auto] sm:items-end" data-testid={`form-correct-checkin-${row.id}`}><div className="space-y-1"><Label htmlFor={`correct-status-${row.id}`}>Correct status</Label><select id={`correct-status-${row.id}`} value={checkinCorrectionStatus} onChange={event => setCheckinCorrectionStatus(event.target.value as Checkin["status"])} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"><option value="present">Present</option><option value="late">Late</option></select></div><div className="space-y-1"><Label htmlFor={`correct-reason-${row.id}`}>Reason for correction</Label><Textarea id={`correct-reason-${row.id}`} value={checkinCorrectionReason} onChange={event => setCheckinCorrectionReason(event.target.value)} required minLength={1} maxLength={1000} rows={2} placeholder="Explain why this check-in is being corrected." data-testid={`input-correct-reason-${row.id}`} /></div><div className="flex gap-2 sm:flex-col"><Button type="submit" disabled={attendanceSavingId === row.id || !checkinCorrectionReason.trim()} data-testid={`button-save-checkin-correction-${row.id}`}>{attendanceSavingId === row.id ? "Saving…" : "Save correction"}</Button><Button type="button" variant="ghost" onClick={() => setCorrectingCheckinId("")} data-testid={`button-cancel-checkin-correction-${row.id}`}>Cancel</Button></div></form>}</article>)}</div>}
                {notCheckedIn.length > 0 && <div className="border-t border-border px-4 py-3"><h4 className="text-xs font-semibold text-muted-foreground">Not checked in</h4><ul className="mt-2 space-y-2">{notCheckedIn.map(person => { const existingException = [...attendanceExceptions].reverse().find(item => item.attendeeId === person.id); return <li key={person.id} className="rounded-md border border-border/70 p-3" data-testid={`row-not-checked-in-${person.id}`}><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium">{person.name}</p>{existingException && <p className="mt-1 text-xs text-muted-foreground">Marked {existingException.status}{existingException.reason ? ` · ${existingException.reason}` : ""}</p>}</div><Button type="button" size="sm" variant="outline" onClick={() => { setExceptionAttendeeId(person.id); setExceptionStatus(existingException?.status || "absent"); setExceptionReason(""); }} data-testid={`button-mark-exception-${person.id}`}>{existingException ? "Update status" : "Record absence"}</Button></div>{exceptionAttendeeId === person.id && <form onSubmit={event => void recordAttendanceException(event, person)} className="mt-3 grid gap-3 rounded-md bg-background sm:grid-cols-[160px_1fr_auto] sm:items-end" data-testid={`form-mark-exception-${person.id}`}><div className="space-y-1"><Label htmlFor={`exception-status-${person.id}`}>Attendance status</Label><select id={`exception-status-${person.id}`} value={exceptionStatus} onChange={event => setExceptionStatus(event.target.value as AttendanceException["status"])} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"><option value="absent">Absent</option><option value="excused">Excused</option></select></div><div className="space-y-1"><Label htmlFor={`exception-reason-${person.id}`}>Required reason</Label><Textarea id={`exception-reason-${person.id}`} value={exceptionReason} onChange={event => setExceptionReason(event.target.value)} required minLength={1} maxLength={1000} rows={2} placeholder="Explain this attendance record." data-testid={`input-exception-reason-${person.id}`} /></div><div className="flex gap-2 sm:flex-col"><Button type="submit" disabled={attendanceSavingId === person.id || !exceptionReason.trim()} data-testid={`button-save-exception-${person.id}`}>{attendanceSavingId === person.id ? "Saving…" : "Save status"}</Button><Button type="button" variant="ghost" onClick={() => setExceptionAttendeeId("")} data-testid={`button-cancel-exception-${person.id}`}>Cancel</Button></div></form>}</li>; })}</ul></div>}
                {(attendanceExceptions.length > 0 || visibleCorrectionHistory.length > 0) && <section className="border-t border-border px-4 py-3" aria-label="Attendance correction history" data-testid="panel-correction-history"><h4 className="text-xs font-semibold text-muted-foreground">Attendance correction history</h4><div className="mt-2 divide-y divide-border">{attendanceExceptions.map((item, index) => <article key={item.id || `${item.attendeeId}-${index}`} className="py-2 text-xs" data-testid={`row-exception-history-${item.id || item.attendeeId}`}><p className="font-semibold">{item.attendeeName || rosterForMeeting.find(person => person.id === item.attendeeId)?.name || "Attendee"} · marked {item.status}</p><p className="mt-1 text-muted-foreground">{item.reason}{(item.createdAt || item.submittedAt) ? ` · ${new Date(item.createdAt || item.submittedAt!).toLocaleString()}` : ""}</p></article>)}{visibleCorrectionHistory.map(item => <article key={item.id} className="py-2 text-xs" data-testid={`row-checkin-correction-history-${item.id}`}><p className="font-semibold">{item.attendeeName} · {item.previousStatus} → {item.status}</p><p className="mt-1 text-muted-foreground">{item.reason} · {new Date(item.recordedAt).toLocaleString()}</p></article>)}</div></section>}
              </section>
              <section aria-label="Absence reports">
                 <div className="border-b border-border px-4 py-3"><h3 className="font-semibold">Absence reports</h3><p className="mt-1 text-xs text-muted-foreground">Notes sent by attendees for this meeting. Reports never change attendance automatically.</p></div>
                {(workspace?.absenceReports || []).length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground" data-testid="empty-absence-reports">No absence reports for this meeting.</p> : <div className="divide-y divide-border" data-testid="list-absence-reports">{workspace?.absenceReports.map(report => <article key={report.id} className="px-4 py-3" data-testid={`row-absence-report-${report.id}`}><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{report.targetName}</p><p className="mt-1 text-xs text-muted-foreground">{report.submittedByName} · {new Date(report.submittedAt).toLocaleString()}</p></div><span className={`rounded px-2 py-1 text-xs capitalize ${report.status === "pending" ? "bg-accent/25 text-foreground" : "bg-muted text-muted-foreground"}`}>{report.status}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-5">{report.reason}</p>{report.status === "pending" && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => void reviewAbsence(report, "acknowledged")} data-testid={`button-acknowledge-report-${report.id}`}>Acknowledge</Button><Button size="sm" variant="outline" onClick={() => void reviewAbsence(report, "dismissed")} data-testid={`button-dismiss-report-${report.id}`}>Dismiss</Button></div>}</article>)}</div>}
              </section>
            </div>
            </>}
          </section>}

          <section className="mt-6 overflow-hidden rounded-lg border border-border bg-card" data-testid="panel-roster">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
              <div><h2 className="font-display text-lg font-bold">Attendee roster</h2><p className="mt-1 text-xs text-muted-foreground">{activeAttendees.length} active attendees</p></div>
              <Button variant="outline" size="sm" onClick={() => setShowAttendeeForm(value => !value)} className="gap-2" data-testid="button-add-attendee"><UserPlus className="h-4 w-4" /> Add attendee</Button>
            </div>
            {showAttendeeForm && <form onSubmit={addAttendee} className="grid gap-3 border-b border-border bg-background p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="form-add-attendee">
              <div className="space-y-1"><Label htmlFor="attendee-name">Name</Label><Input id="attendee-name" value={attendeeName} onChange={event => setAttendeeName(event.target.value)} required data-testid="input-roster-attendee-name" /></div>
              <div className="space-y-1"><Label htmlFor="attendee-identifier">Identifier <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="attendee-identifier" value={attendeeIdentifier} onChange={event => setAttendeeIdentifier(event.target.value)} data-testid="input-roster-attendee-identifier" /></div>
              <Button type="submit" disabled={saving} data-testid="button-save-attendee">{saving ? "Adding…" : "Add attendee"}</Button>
            </form>}
              {attendees.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground" data-testid="empty-attendees">No attendees on the roster. Attendees can also add themselves when they check in.</p> : <div className="divide-y divide-border" data-testid="list-attendees">{attendees.map(person => <article key={person.id} className="px-4 py-3" data-testid={`row-attendee-${person.id}`}><div className="flex items-center gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary/10 font-display text-sm font-bold text-primary">{person.name.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person.name}</p><p className="mt-1 text-xs text-muted-foreground">{person.identifier || "No identifier"}{!person.active ? " · Inactive" : ""}</p></div><Button variant="ghost" size="sm" onClick={() => void setAttendeeActive(person, !person.active)} data-testid={`button-toggle-attendee-${person.id}`}>{person.active ? "Remove" : "Restore"}</Button></div>{person.profileData && Object.keys(person.profileData).length > 0 && <details className="ml-12 mt-2 text-xs"><summary className="cursor-pointer text-muted-foreground">Registration answers · host view</summary><dl className="mt-2 grid gap-1 sm:grid-cols-2">{Object.entries(person.profileData).map(([key, value]) => <div key={key} className="rounded bg-muted/60 px-2 py-1"><dt className="font-semibold">{key}</dt><dd className="mt-0.5 break-words text-muted-foreground">{typeof value === "string" ? value : JSON.stringify(value)}</dd></div>)}</dl></details>}</article>)}</div>}
          </section>
        </>}
      </main>
    </AttendSyncFrame>
  );
}
