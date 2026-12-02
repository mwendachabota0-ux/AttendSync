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
import { ClassSeries, LocalException, Participant, SessionRecord } from "@/lib/attendsync-local";
import { checkinMatchesParticipant, getCheckinName, getCheckinStatus, getCheckinTimestamp } from "@/lib/attendance";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type CheckinRecord = {
  id: string;
  clientId?: string;
  participantId?: string;
  clientName?: string;
  timestamp?: number | string;
  status?: string;
  manualOverride?: boolean;
  correction?: { reason?: string };
  data?: Record<string, unknown>;
};

type SessionSummary = SessionRecord & {
  checkins?: CheckinRecord[];
  exceptions?: LocalException[];
  expectedParticipants?: Array<Pick<Participant, "id" | "name" | "identifier">>;
};

function checkinTime(value: number | string | undefined) {
  return getCheckinTimestamp(value) ?? Number.POSITIVE_INFINITY;
}

function formattedCheckinTime(value: number | string | undefined, pattern: string) {
  const timestamp = getCheckinTimestamp(value);
  return timestamp === null ? "Not returned" : format(new Date(timestamp), pattern);
}

function sessionTimestamp(session: SessionRecord) {
  const value = session.startTime || session.createdAt || Date.now();
  if (typeof value === "number") return value;
  return /^\d{10,}$/.test(value) ? Number(value) : new Date(value).getTime();
}

function firstCheckinForParticipant(session: SessionSummary, participant: Participant) {
  return (session.checkins || [])
    .filter(record => checkinMatchesParticipant(record, participant))
    .sort((left, right) => checkinTime(left.timestamp) - checkinTime(right.timestamp))[0];
}

export default function SessionsPage() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user } = useServerAuth();
  const { get: apiGet, post: apiPost } = useServerAPI();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [filter, setFilter] = useState<"all" | "in-progress" | "completed">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [classSeries, setClassSeries] = useState<ClassSeries[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [exceptions, setExceptions] = useState<LocalException[]>([]);
  const [reportClassId, setReportClassId] = useState("");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");

  const loadSessions = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [rows, classes] = await Promise.all([
        apiGet("/api/sessions"),
        apiGet("/api/classes?includeArchived=true"),
      ]);
      const availableClasses = Array.isArray(classes) ? classes as ClassSeries[] : [];
      setClassSeries(availableClasses);
      setReportClassId(current => availableClasses.some(item => item.id === current) ? current : availableClasses[0]?.id || "");
      const valid: SessionSummary[] = (Array.isArray(rows) ? rows : []).filter((item: SessionRecord | null): item is SessionRecord => !!item?.id)
        .sort((left: SessionRecord, right: SessionRecord) => new Date(right.createdAt || right.startTime).getTime() - new Date(left.createdAt || left.startTime).getTime());
      const [rosters, enriched] = await Promise.all([
        Promise.all(availableClasses.map(item =>
          apiGet(`/api/classes/${encodeURIComponent(item.id)}/participants?includeInactive=true`),
        )),
        Promise.all(valid.map(async item => {
          const details = await apiGet(`/api/sessions/${encodeURIComponent(item.id)}/details`);
          return {
            ...(details?.session || item),
            checkins: Array.isArray(details?.checkins) ? details.checkins as CheckinRecord[] : [],
            exceptions: Array.isArray(details?.exceptions) ? details.exceptions as LocalException[] : [],
          } as SessionSummary;
        })),
      ]);
      const serverParticipants = rosters.flatMap(rows => Array.isArray(rows) ? rows as Participant[] : []);
      const snapshotParticipants = enriched.flatMap(session => (session.expectedParticipants || []).map(person => ({
        ...person,
        classId: session.classId,
        active: true,
      } as Participant)));
      const byId = new Map<string, Participant>();
      for (const person of [...serverParticipants, ...snapshotParticipants]) {
        if (!byId.has(person.id)) byId.set(person.id, person);
      }
      setParticipants(Array.from(byId.values()));
      setExceptions(enriched.flatMap(session => session.exceptions || []));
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
  const reportClass = classSeries.find(item => item.id === reportClassId);
  const reportSessions = sessions.filter(session => {
    if (session.classId !== reportClassId || session.status !== "completed") return false;
    const date = new Date(sessionTimestamp(session));
    if (rangeStart && date < new Date(`${rangeStart}T00:00:00`)) return false;
    if (rangeEnd && date >= new Date(new Date(`${rangeEnd}T00:00:00`).getTime() + 86_400_000)) return false;
    return true;
  }).sort((left, right) => sessionTimestamp(right) - sessionTimestamp(left));
  const currentRoster = participants.filter(person => person.classId === reportClassId && person.active);
  const historicRoster = reportSessions.flatMap(session => (session.expectedParticipants || []).map(person => ({
    ...person,
    classId: session.classId,
    active: true,
  } as Participant)));
  const rosterById = new Map<string, Participant>();
  for (const person of [...currentRoster, ...historicRoster]) {
    if (!rosterById.has(person.id)) rosterById.set(person.id, person);
  }
  const reportRoster = Array.from(rosterById.values());
  const participantReports = reportRoster.map(participant => {
    let eligible = 0;
    let attended = 0;
    let late = 0;
    let excused = 0;
    for (const session of reportSessions) {
      const snapshot = session.expectedParticipants;
      if (snapshot?.length
        ? !snapshot.some(item => item.id === participant.id)
        : !currentRoster.some(item => item.id === participant.id)) continue;
      const exception = exceptions.find(item => item.sessionId === session.id && item.participantId === participant.id);
      if (exception?.status === "excused") {
        excused += 1;
        continue;
      }
      eligible += 1;
      const firstCheckin = firstCheckinForParticipant(session, participant);
      if (firstCheckin) {
        attended += 1;
        if (getCheckinStatus(firstCheckin, session) === "late") late += 1;
      }
    }
    return { ...participant, eligible, attended, late, absent: eligible - attended, excused };
  });
  const reportTotals = participantReports.reduce((totals, person) => ({
    eligible: totals.eligible + person.eligible,
    attended: totals.attended + person.attended,
    late: totals.late + person.late,
    absent: totals.absent + person.absent,
    excused: totals.excused + person.excused,
  }), { eligible: 0, attended: 0, late: 0, absent: 0, excused: 0 });
  const sessionReports = reportSessions.map(session => {
    const sessionRoster = session.expectedParticipants?.length
      ? session.expectedParticipants.map(person => ({ ...person, classId: session.classId, active: true } as Participant))
      : currentRoster;
    const eligiblePeople = sessionRoster.filter(person => !exceptions.some(
      exception => exception.sessionId === session.id
        && exception.participantId === person.id
        && exception.status === "excused",
    ));
    const checkedIn = eligiblePeople.map(person => ({
      person,
      checkin: firstCheckinForParticipant(session, person),
    })).filter(item => item.checkin);
    const late = checkedIn.filter(item => getCheckinStatus(item.checkin!, session) === "late").length;
    const excused = sessionRoster.length - eligiblePeople.length;
    return {
      session,
      eligible: eligiblePeople.length,
      attended: checkedIn.length,
      late,
      absent: eligiblePeople.length - checkedIn.length,
      excused,
      attendanceRate: eligiblePeople.length ? Math.round(checkedIn.length / eligiblePeople.length * 100) : null,
      onTimeRate: checkedIn.length ? Math.round((checkedIn.length - late) / checkedIn.length * 100) : null,
    };
  });
  const participantSessionDetails = reportRoster.flatMap(person => reportSessions.filter(session =>
    session.expectedParticipants?.length
      ? session.expectedParticipants.some(item => item.id === person.id)
      : currentRoster.some(item => item.id === person.id),
  ).map(session => {
    const excused = exceptions.some(item => item.sessionId === session.id && item.participantId === person.id && item.status === "excused");
    const checkin = firstCheckinForParticipant(session, person);
    const status = excused ? "Excused" : checkin ? getCheckinStatus(checkin, session) === "late" ? "Late" : "Present" : "Absent";
    return { person, session, checkin, status };
  }));
  const reportAttendanceRate = reportTotals.eligible ? Math.round(reportTotals.attended / reportTotals.eligible * 100) : null;
  const reportOnTimeRate = reportTotals.attended ? Math.round((reportTotals.attended - reportTotals.late) / reportTotals.attended * 100) : null;
  const reportPeriod = rangeStart || rangeEnd
    ? `${rangeStart || "All dates"} to ${rangeEnd || "All dates"}`
    : "All recorded dates";
  const latestTrend = sessionReports.length > 1
    && sessionReports[0].attendanceRate !== null
    && sessionReports[1].attendanceRate !== null
    ? sessionReports[0].attendanceRate! - sessionReports[1].attendanceRate!
    : null;
  const reportStatus = (session: SessionSummary, row: CheckinRecord) => getCheckinStatus(row, session);
  const downloadCsv = (filename: string, rows: unknown[][]) => {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = rows.map(row => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportClassCsv = () => {
    if (!reportClass) return;
    downloadCsv(`attendsync-${reportClass.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.csv`, [
      ["Record type", "Class / event", "Participant or session", "Date range", "Attendance", "Attended", "Eligible", "On-time rate", "Late", "Unexcused absence", "Excused absence", "Check-in status", "Check-in time"],
      ["Class summary", reportClass.name, "", reportPeriod, reportAttendanceRate === null ? "Not available" : `${reportAttendanceRate}%`, reportTotals.attended, reportTotals.eligible, reportOnTimeRate === null ? "Not available" : `${reportOnTimeRate}%`, reportTotals.late, reportTotals.absent, reportTotals.excused, "", ""],
      ...participantReports.map(person => [
        "Participant", reportClass.name, person.name, reportPeriod,
        person.eligible ? `${Math.round(person.attended / person.eligible * 100)}%` : "Not available",
        person.attended, person.eligible,
        person.attended ? `${Math.round((person.attended - person.late) / person.attended * 100)}%` : "Not available",
        person.late, person.absent, person.excused, "", "",
      ]),
      ...sessionReports.map(item => [
        "Session", reportClass.name, item.session.title || item.session.className || "Session",
        format(new Date(item.session.startTime || item.session.createdAt || Date.now()), "yyyy-MM-dd"),
        item.attendanceRate === null ? "Not available" : `${item.attendanceRate}%`,
        item.attended, item.eligible,
        item.onTimeRate === null ? "Not available" : `${item.onTimeRate}%`,
        item.late, item.absent, item.excused, "", "",
      ]),
      ...participantSessionDetails.map(item => [
        "Participant-session detail", reportClass.name, `${item.person.name} / ${item.session.title || item.session.className || "Session"}`,
        format(new Date(item.session.startTime || item.session.createdAt || Date.now()), "yyyy-MM-dd"),
        "", "", "", "", "", "", "", item.status,
        formattedCheckinTime(item.checkin?.timestamp, "yyyy-MM-dd HH:mm"),
      ]),
    ]);
  };
  const exportClassWord = async () => {
    if (!reportClass) return;
    setBusyId("class-report");
    setError("");
    try {
      const report = new Document({
        sections: [{
          children: [
            new Paragraph({ text: `Attendance report: ${reportClass.name}`, heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ text: `Date range: ${reportPeriod}` }),
            new Paragraph({ text: `Closed sessions: ${reportSessions.length} · Participants in recorded rosters: ${reportRoster.length}` }),
            new Paragraph({ text: `Attendance rate: ${reportAttendanceRate === null ? "Not available" : `${reportAttendanceRate}%`} (${reportTotals.attended} attended / ${reportTotals.eligible} eligible participant-sessions).` }),
            new Paragraph({ text: `On-time rate: ${reportOnTimeRate === null ? "Not available" : `${reportOnTimeRate}%`} (${reportTotals.attended - reportTotals.late} on time / ${reportTotals.attended} attended).` }),
            new Paragraph({ text: `Late arrivals: ${reportTotals.late} · Unexcused absences: ${reportTotals.absent} · Excused absences: ${reportTotals.excused}.` }),
            new Paragraph({ text: "Attendance rate = attended eligible sessions ÷ eligible sessions. Approved excused sessions are excluded from the denominator. On-time rate = on-time check-ins ÷ attended sessions. Late status uses each session's start time and grace period unless a recorded host correction overrides it." }),
            new Paragraph({ text: "Participant summary", heading: HeadingLevel.HEADING_2 }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: ["Participant", "Attendance", "On time", "Late", "Absent", "Excused"].map(value => new TableCell({ children: [new Paragraph({ text: value })] })) }),
                ...participantReports.map(person => new TableRow({ children: [
                  new TableCell({ children: [new Paragraph({ text: person.name })] }),
                  new TableCell({ children: [new Paragraph({ text: person.eligible ? `${Math.round(person.attended / person.eligible * 100)}% (${person.attended}/${person.eligible})` : "Not available" })] }),
                  new TableCell({ children: [new Paragraph({ text: person.attended ? `${Math.round((person.attended - person.late) / person.attended * 100)}%` : "Not available" })] }),
                  new TableCell({ children: [new Paragraph({ text: String(person.late) })] }),
                  new TableCell({ children: [new Paragraph({ text: String(person.absent) })] }),
                  new TableCell({ children: [new Paragraph({ text: String(person.excused) })] }),
                ] })),
              ],
            }),
            new Paragraph({ text: "Session-by-session trend", heading: HeadingLevel.HEADING_2 }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: ["Session", "Date", "Attendance", "On time", "Late", "Absent", "Excused"].map(value => new TableCell({ children: [new Paragraph({ text: value })] })) }),
                ...sessionReports.map(item => new TableRow({ children: [
                  new TableCell({ children: [new Paragraph({ text: item.session.title || item.session.className || "Session" })] }),
                  new TableCell({ children: [new Paragraph({ text: format(new Date(item.session.startTime || item.session.createdAt || Date.now()), "yyyy-MM-dd") })] }),
                  new TableCell({ children: [new Paragraph({ text: item.attendanceRate === null ? "Not available" : `${item.attendanceRate}% (${item.attended}/${item.eligible})` })] }),
                  new TableCell({ children: [new Paragraph({ text: item.onTimeRate === null ? "Not available" : `${item.onTimeRate}%` })] }),
                  new TableCell({ children: [new Paragraph({ text: String(item.late) })] }),
                  new TableCell({ children: [new Paragraph({ text: String(item.absent) })] }),
                  new TableCell({ children: [new Paragraph({ text: String(item.excused) })] }),
                ] })),
              ],
            }),
            new Paragraph({ text: "Participant session details", heading: HeadingLevel.HEADING_2 }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: ["Participant", "Session", "Date", "Status", "Check-in time"].map(value => new TableCell({ children: [new Paragraph({ text: value })] })) }),
                ...participantSessionDetails.map(item => new TableRow({ children: [
                  new TableCell({ children: [new Paragraph({ text: item.person.name })] }),
                  new TableCell({ children: [new Paragraph({ text: item.session.title || item.session.className || "Session" })] }),
                  new TableCell({ children: [new Paragraph({ text: format(new Date(item.session.startTime || item.session.createdAt || Date.now()), "yyyy-MM-dd") })] }),
                  new TableCell({ children: [new Paragraph({ text: item.status })] }),
                  new TableCell({ children: [new Paragraph({ text: formattedCheckinTime(item.checkin?.timestamp, "yyyy-MM-dd HH:mm") })] }),
                ] })),
              ],
            }),
            new Paragraph({ text: "Data note: each closed session uses its saved roster snapshot. Approved excused absences are excluded from that participant-session denominator. Older sessions without a saved roster snapshot use the current active class roster." }),
          ],
        }],
      });
      const blob = await Packer.toBlob(report);
      saveAs(blob, `attendsync-${reportClass.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.docx`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The class report could not be created.");
    } finally {
      setBusyId("");
    }
  };
  const exportCsv = (session: SessionSummary) => {
    const rows = session.checkins || [];
    const q = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [["Name", "Status", "Check-in time", "Session", "Late threshold (minutes)"].map(q).join(","), ...rows.map(row => [
      getCheckinName(row),
      reportStatus(session, row),
      formattedCheckinTime(row.timestamp, "yyyy-MM-dd HH:mm:ss"),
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
            new Paragraph({ text: `Recorded check-ins: ${rows.length} · Late arrivals: ${rows.filter(row => reportStatus(session, row) === "late").length}` }),
            new Paragraph({ text: "Attendance-rate denominator: unavailable. No expected class roster is synced, so this report does not calculate an attendance percentage. On-time rate is on-time check-ins divided by all recorded check-ins for this session." }),
            new Paragraph({ text: "" }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: ["Name", "Status", "Check-in time"].map(value => new TableCell({ children: [new Paragraph({ text: value })] })) }),
                ...rows.map(row => new TableRow({ children: [
                  new TableCell({ children: [new Paragraph({ text: getCheckinName(row) })] }),
                  new TableCell({ children: [new Paragraph({ text: reportStatus(session, row) })] }),
                  new TableCell({ children: [new Paragraph({ text: formattedCheckinTime(row.timestamp, "yyyy-MM-dd HH:mm") })] }),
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
          <div><p className="font-data text-[10px] uppercase tracking-[.17em] text-primary">Organizer / reporting</p><h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.06em] sm:text-5xl">Session history</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Review attendance and punctuality by class, then open any meeting to export its check-in register.</p></div>
          <div className="flex gap-2"><Button variant="outline" onClick={() => void loadSessions()} disabled={loading} className="gap-2" data-testid="button-refresh-history"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</Button><Link href="/host" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground" data-testid="link-new-session"><span>Host a session</span><ArrowRight className="h-4 w-4" /></Link></div>
        </div>
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {[{ label: "Sessions", value: sessions.length, note: "Meetings in your history", icon: History }, { label: "In progress", value: activeCount, note: "Active or paused", icon: Clock3 }, { label: "Completed", value: completedCount, note: "Closed meetings", icon: CalendarDays }].map(stat => <article key={stat.label} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4" data-testid={`stat-history-${stat.label.toLowerCase().replaceAll(" ", "-")}`}><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><stat.icon className="h-5 w-5" /></span><div className="flex-1"><p className="text-xs font-semibold text-muted-foreground">{stat.label}</p><p className="font-display text-2xl font-extrabold">{stat.value}</p></div><span className="hidden text-right text-[10px] text-muted-foreground sm:block">{stat.note}</span></article>)}
        </div>
        {error && <div role="alert" data-testid="status-history-error" className="mb-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button onClick={() => setError("")} className="ml-auto underline" data-testid="button-dismiss-history-error">Dismiss</button></div>}
        <section className="mb-6 overflow-hidden rounded-2xl border border-border bg-card" data-testid="panel-attendance-report">
          <div className="flex flex-col gap-4 border-b border-border px-5 py-5 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-data text-[10px] uppercase tracking-[.16em] text-primary">Class report</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">Attendance & punctuality</h2>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Closed sessions only · {reportPeriod}. Attendance = attended eligible meetings ÷ eligible meetings. Excused sessions are excluded; on-time rate = on-time check-ins ÷ attended sessions.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:min-w-[560px]">
              <label className="space-y-1 text-[11px] font-semibold text-muted-foreground">
                Class or event
                <select value={reportClassId} onChange={event => setReportClassId(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground" data-testid="select-report-class">
                  <option value="">Select a class</option>
                  {classSeries.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-muted-foreground">
                From
                <input aria-label="Report start date" type="date" value={rangeStart} onChange={event => setRangeStart(event.target.value)} max={rangeEnd || undefined} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground" data-testid="input-report-start-date" />
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-muted-foreground">
                Through
                <input aria-label="Report end date" type="date" value={rangeEnd} onChange={event => setRangeEnd(event.target.value)} min={rangeStart || undefined} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground" data-testid="input-report-end-date" />
              </label>
              <div className="flex gap-2 sm:col-span-3 sm:justify-end">
                <Button variant="outline" size="sm" onClick={exportClassCsv} disabled={!reportClass || !reportSessions.length || !!(rangeStart && rangeEnd && rangeStart > rangeEnd)} className="gap-2" data-testid="button-export-class-csv"><Download className="h-4 w-4" /> Report CSV</Button>
                <Button variant="outline" size="sm" onClick={() => void exportClassWord()} disabled={!reportClass || !reportSessions.length || busyId === "class-report" || !!(rangeStart && rangeEnd && rangeStart > rangeEnd)} className="gap-2" data-testid="button-export-class-word">{busyId === "class-report" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Report DOCX</Button>
              </div>
            </div>
          </div>
          <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Attendance rate", value: reportAttendanceRate === null ? "—" : `${reportAttendanceRate}%`, detail: `${reportTotals.attended} attended / ${reportTotals.eligible} eligible`, tone: "text-primary" },
              { label: "On-time rate", value: reportOnTimeRate === null ? "—" : `${reportOnTimeRate}%`, detail: `${reportTotals.attended - reportTotals.late} on time / ${reportTotals.attended} attended`, tone: "text-primary" },
              { label: "Late arrivals", value: reportTotals.late, detail: "Counted from each session’s late rule", tone: "text-accent-foreground" },
              { label: "Absences", value: reportTotals.absent, detail: `${reportTotals.excused} excused · ${reportTotals.absent} unexcused`, tone: "text-foreground" },
            ].map(item => <article key={item.label} className="bg-card px-5 py-4" data-testid={`report-stat-${item.label.toLowerCase().replaceAll(" ", "-")}`}>
              <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
              <p className={`mt-1 font-display text-2xl font-extrabold ${item.tone}`}>{item.value}</p>
              <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{item.detail}</p>
            </article>)}
          </div>
          {!!(rangeStart && rangeEnd && rangeStart > rangeEnd) && <p role="alert" className="border-b border-destructive/25 bg-destructive/5 px-5 py-3 text-xs text-destructive" data-testid="status-invalid-report-range">The start date must be on or before the end date.</p>}
          {!reportClass ? (
            <div className="px-6 py-10 text-center" data-testid="empty-report-class"><p className="font-display font-extrabold">Choose a class to see its report</p><p className="mt-1 text-xs text-muted-foreground">Reports use records saved to your organizer account.</p></div>
          ) : !reportRoster.length ? (
            <div className="px-6 py-10 text-center" data-testid="empty-report-roster"><p className="font-display font-extrabold">No active roster is available</p><p className="mt-1 text-xs text-muted-foreground">Add expected participants to this class before calculating attendance.</p><Link href="/classes" className="mt-3 inline-flex text-xs font-bold text-primary underline-offset-4 hover:underline" data-testid="link-report-manage-roster">Manage class roster</Link></div>
          ) : !reportSessions.length ? (
            <div className="px-6 py-10 text-center" data-testid="empty-report-sessions"><p className="font-display font-extrabold">No closed sessions in this period</p><p className="mt-1 text-xs text-muted-foreground">Choose a wider date range or close a session before reviewing its attendance.</p></div>
          ) : (
            <>
              <div className="border-b border-border px-5 py-4 sm:px-6">
                <h3 className="font-display text-lg font-extrabold">Participant records</h3>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{reportClass.name} · {reportSessions.length} closed session{reportSessions.length === 1 ? "" : "s"} · {reportRoster.length} participants in the recorded rosters · Click a participant to see supporting sessions.</p>
              </div>
              <div className="divide-y divide-border/70">
                {participantReports.map(person => (
                  <details key={person.id} className="group" data-testid={`report-participant-${person.id}`}>
                    <summary className="grid cursor-pointer list-none items-center gap-3 px-5 py-4 transition hover:bg-muted/35 sm:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(90px,.55fr))] sm:px-6">
                      <span className="min-w-0"><span className="block truncate text-sm font-bold">{person.name}</span><span className="mt-0.5 block text-[10px] text-muted-foreground">{person.identifier || "Roster participant"}</span></span>
                      <span><span className="block font-data text-sm font-medium">{person.eligible ? `${Math.round(person.attended / person.eligible * 100)}%` : "—"}</span><span className="text-[10px] text-muted-foreground">attendance</span></span>
                      <span><span className="block font-data text-sm font-medium">{person.attended ? `${Math.round((person.attended - person.late) / person.attended * 100)}%` : "—"}</span><span className="text-[10px] text-muted-foreground">on time</span></span>
                      <span><span className="block font-data text-sm font-medium">{person.late}</span><span className="text-[10px] text-muted-foreground">late</span></span>
                      <span><span className="block font-data text-sm font-medium">{person.absent} / {person.excused}</span><span className="text-[10px] text-muted-foreground">absent / excused</span></span>
                    </summary>
                    <div className="space-y-2 border-t border-border bg-muted/20 px-5 py-4 sm:px-6">
                      {reportSessions.map(session => {
                        const excused = exceptions.some(item => item.sessionId === session.id && item.participantId === person.id && item.status === "excused");
                        const checkin = firstCheckinForParticipant(session, person);
                        const status = excused ? "Excused" : checkin ? getCheckinStatus(checkin, session) === "late" ? "Late" : "Present" : "Absent";
                        return <div key={session.id} className="flex flex-col gap-1 rounded-lg border border-border/70 bg-card px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between" data-testid={`report-session-${session.id}-${person.id}`}>
                          <span className="font-semibold">{session.title || session.className || "Session"} <span className="font-normal text-muted-foreground">· {format(new Date(session.startTime || session.createdAt || Date.now()), "EEE, MMM d yyyy")}</span></span>
                          <span className="flex items-center gap-3 text-muted-foreground"><span className={status === "Late" ? "font-semibold text-accent-foreground" : status === "Present" ? "font-semibold text-primary" : ""}>{status}</span>{checkin?.timestamp !== undefined && <span>{formattedCheckinTime(checkin.timestamp, "h:mm a")}</span>}</span>
                        </div>;
                      })}
                    </div>
                  </details>
                ))}
              </div>
              <div className="border-t border-border bg-muted/30 px-5 py-3 text-[10px] leading-5 text-muted-foreground sm:px-6" data-testid="report-method-note">
                Method for {reportPeriod}: each session’s saved roster snapshot defines who was expected; approved excused sessions are removed from that person’s denominator. Older sessions without a snapshot use the current active roster. On-time or late is derived from the session start, check-in time, and grace period unless a host correction overrides it.
              </div>
              <div className="border-t border-border px-5 py-4 sm:px-6">
                <h3 className="font-display text-base font-extrabold">Session-by-session trend</h3>
                <p className={`mt-1 text-[11px] ${latestTrend === null ? "text-muted-foreground" : latestTrend > 0 ? "font-semibold text-primary" : "text-muted-foreground"}`} data-testid="text-attendance-trend">
                  {latestTrend === null ? "Compare attendance across the listed closed sessions." : latestTrend > 0 ? `Attendance rose ${latestTrend} percentage point${latestTrend === 1 ? "" : "s"} in the latest session compared with the prior one.` : latestTrend < 0 ? `Attendance fell ${Math.abs(latestTrend)} percentage point${latestTrend === -1 ? "" : "s"} in the latest session compared with the prior one.` : "Attendance was unchanged from the prior closed session."}
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead><tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-2 pr-4 font-semibold">Session</th><th className="py-2 pr-4 font-semibold">Attendance</th><th className="py-2 pr-4 font-semibold">On time</th><th className="py-2 pr-4 font-semibold">Late</th><th className="py-2 font-semibold">Absent / excused</th></tr></thead>
                    <tbody>{sessionReports.map(item => <tr key={item.session.id} className="border-b border-border/60 last:border-0" data-testid={`report-trend-${item.session.id}`}>
                      <td className="py-2.5 pr-4"><span className="block font-semibold">{item.session.title || item.session.className || "Session"}</span><span className="text-[10px] text-muted-foreground">{format(new Date(item.session.startTime || item.session.createdAt || Date.now()), "MMM d, yyyy")}</span></td>
                      <td className="py-2.5 pr-4 font-data">{item.attendanceRate === null ? "—" : `${item.attendanceRate}%`} <span className="font-sans text-[10px] text-muted-foreground">({item.attended}/{item.eligible})</span></td>
                      <td className="py-2.5 pr-4 font-data">{item.onTimeRate === null ? "—" : `${item.onTimeRate}%`}</td>
                      <td className="py-2.5 pr-4 font-data">{item.late}</td>
                      <td className="py-2.5 font-data">{item.absent} / {item.excused}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
        <section className="overflow-hidden rounded-2xl border border-border bg-card" data-testid="panel-session-history">
          <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><h2 className="font-display text-xl font-extrabold">Your register</h2><p className="mt-1 text-xs text-muted-foreground">Latest meeting first</p></div><div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Filter sessions">{[["all", "All"], ["in-progress", "In progress"], ["completed", "Completed"]].map(([value, label]) => <button key={value} role="tab" aria-selected={filter === value} onClick={() => setFilter(value as typeof filter)} className={`rounded-md px-3 py-2 text-xs font-bold ${filter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} data-testid={`tab-history-${value}`}>{label}</button>)}</div></div>
          {loading ? <div className="space-y-3 p-5" aria-label="Loading session history" data-testid="loading-history">{[0, 1, 2].map(index => <div key={index} className="flex animate-pulse items-center gap-4 rounded-xl border border-border/60 p-4"><div className="h-10 w-10 rounded-xl bg-muted" /><div className="flex-1 space-y-2"><div className="h-4 w-1/3 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div></div>)}</div>
            : visible.length === 0 ? <div className="px-6 py-16 text-center" data-testid="empty-session-history"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary"><History className="h-6 w-6" /></span><h3 className="mt-4 font-display text-xl font-extrabold">{sessions.length ? "Nothing in this view" : "Your register starts here"}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{sessions.length ? "Choose a different filter to see another set of sessions." : "When you host a session, its meeting details and confirmed check-ins will be listed here."}</p>{!sessions.length && <Link href="/host" className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground" data-testid="link-first-session">Set up a session <ArrowRight className="h-4 w-4" /></Link>}</div>
            : <div className="divide-y divide-border/70">{visible.map(session => {
              const records = session.checkins || [];
              const late = records.filter(row => reportStatus(session, row) === "late").length;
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
                {records.length > 0 && <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3" data-testid={`session-checkins-${session.id}`}>{records.slice(0, 6).map(row => <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg bg-background px-3 py-2 text-xs"><span className="truncate font-semibold">{getCheckinName(row)}</span><span className="shrink-0 text-muted-foreground">{reportStatus(session, row) === "late" ? "Late" : "Present"}{row.timestamp !== undefined ? ` · ${formattedCheckinTime(row.timestamp, "h:mm a")}` : ""}</span></div>)}</div>}
              </article>;
            })}</div>}
        </section>
        <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />Session roster snapshots preserve the expected participants for new sessions. Legacy sessions without a snapshot use the current active roster. Exports include the same date range, denominator, status rules, and recorded check-in times shown here.</p>
      </main>
    </AttendSyncFrame>
  );
}
