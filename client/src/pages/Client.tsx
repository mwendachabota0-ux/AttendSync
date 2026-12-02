import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { useServerAPI } from "@/hooks/use-server-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Check, CircleAlert, Loader2, RefreshCw, Send } from "lucide-react";
import type { SessionField } from "@/lib/session-types";

type PublicSession = {
  id: string;
  name: string;
  description?: string;
  location?: string;
  formFields: SessionField[];
  joinCode?: string;
  rotatingCodeEnabled?: boolean;
};
type PublicMeeting = { id: string; title?: string; startsAt: string; status?: "active" | "paused" | "completed" };
type PublicRosterAttendee = { id: string; name: string; status: string; visibleFields?: Record<string, unknown> };
type FileAnswer = { name: string; size: number; type: string; lastModified: number; preview?: string; file?: File };

function attendeeKeyFor(sessionId: string) {
  const storageKey = `attendsync:attendee-key:${sessionId}`;
  let key = window.localStorage.getItem(storageKey);
  if (!key) {
    key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(storageKey, key);
  }
  return key;
}

export default function ClientView() {
  const { get, post, request } = useServerAPI();
  const initialSessionId = new URLSearchParams(window.location.search).get("session")?.trim() || "";
  const [session, setSession] = useState<PublicSession | null>(null);
  const [meeting, setMeeting] = useState<PublicMeeting | null>(null);
  const [sessionCode, setSessionCode] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [name, setName] = useState("");
  const [responses, setResponses] = useState<Record<string, unknown>>({});
  const [meetingResponses, setMeetingResponses] = useState<Record<string, unknown>>({});
  const [fileAnswers, setFileAnswers] = useState<Record<string, FileAnswer>>({});
  const [attendee, setAttendee] = useState<{ id?: string; name: string } | null>(null);
  const [returningAttendee, setReturningAttendee] = useState(false);
  const [checkin, setCheckin] = useState<{ status?: string; checkedInAt?: string } | null>(null);
  const [roster, setRoster] = useState<PublicRosterAttendee[]>([]);
  const [absenceTarget, setAbsenceTarget] = useState("");
  const [absenceReason, setAbsenceReason] = useState("");
  const [absenceSent, setAbsenceSent] = useState(false);
  const [loading, setLoading] = useState(Boolean(initialSessionId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fields = useMemo(() => session?.formFields || [], [session?.formFields]);
  const registrationFields = fields.filter(field => field.frequency === "registration");
  const meetingFields = fields.filter(field => field.frequency === "each_meeting");

  const loadPublicSession = useCallback(async (id: string, silent = false) => {
    if (!id.trim()) return;
    if (!silent) setLoading(true);
    setError("");
    try {
      const result = await get(`/api/core/public/sessions/${encodeURIComponent(id.trim())}`);
      if (!result?.session) throw new Error("Session not found. Check the link or code with the host.");
      const loadedSession = result.session as PublicSession;
      const key = attendeeKeyFor(loadedSession.id);
      const identity = await request(`/api/core/public/sessions/${encodeURIComponent(loadedSession.id)}`, {
        method: "GET",
        headers: { "X-Attendee-Key": key },
      });
      const knownAttendee = identity?.attendee as { id: string; name: string } | null;
      setSession(loadedSession);
      setMeeting(result.activeMeeting as PublicMeeting | null);
      const providedRoomCode = result?.roomCode;
      setRoomCode(typeof providedRoomCode === "string" ? providedRoomCode : providedRoomCode?.code || "");
      setSessionCode(id.trim());
      setAttendee(knownAttendee ? { id: knownAttendee.id, name: knownAttendee.name } : null);
      setReturningAttendee(Boolean(knownAttendee));
      if (knownAttendee) setName(knownAttendee.name);
      else if (!silent) setName("");
      if (!silent) setCheckin(null);
      setRoster([]);
    } catch (cause) {
      setSession(null);
      setMeeting(null);
      setAttendee(null);
      setReturningAttendee(false);
      setCheckin(null);
      setError(cause instanceof Error ? cause.message : "This session could not be opened.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [get, request]);

  useEffect(() => {
    if (initialSessionId) void loadPublicSession(initialSessionId);
  }, [initialSessionId, loadPublicSession]);

  const loadRoster = useCallback(async () => {
    if (!session || !meeting) return;
    try {
      const key = attendeeKeyFor(session.id);
      const result = await request(`/api/core/public/meetings/${encodeURIComponent(meeting.id)}/roster`, {
        method: "GET",
        headers: { "X-Attendee-Key": key },
      });
      setRoster(Array.isArray(result?.attendees) ? result.attendees : []);
    } catch {
      // Roster visibility is optional until the attendee has a recorded check-in.
    }
  }, [meeting, request, session]);

  useEffect(() => {
    if (checkin) void loadRoster();
  }, [checkin, loadRoster]);

  useEffect(() => {
    if (!checkin || !meeting || !session) return;
    const timer = window.setInterval(() => { void loadRoster(); }, 15000);
    return () => window.clearInterval(timer);
  }, [checkin, loadRoster, meeting, session]);

  const updateAnswer = (field: SessionField, value: unknown) => {
    const update = field.frequency === "registration" ? setResponses : setMeetingResponses;
    update(current => ({ ...current, [field.id]: value }));
  };

  const renderField = (field: SessionField, index: number) => {
    const answers = field.frequency === "registration" ? responses : meetingResponses;
    const value = answers[field.id];
    const id = `answer-${field.id}`;
    if (field.type === "text") return <div key={field.id} className="space-y-2">
      <Label htmlFor={id}>{field.label}{field.required ? " *" : ""}</Label>
      <Input id={id} value={typeof value === "string" ? value : ""} onChange={event => updateAnswer(field, event.target.value)} required={field.required} data-testid={`input-answer-${index}`} />
      {field.identity && <p className="text-xs text-muted-foreground">This text can help find your registration on another device. It is not biometric identification.</p>}
    </div>;
    if (field.type === "number") return <div key={field.id} className="space-y-2">
      <Label htmlFor={id}>{field.label}{field.required ? " *" : ""}</Label>
      <Input id={id} type="number" step="any" value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={event => updateAnswer(field, event.target.value)} required={field.required} data-testid={`input-answer-number-${index}`} />
    </div>;
    const answer = fileAnswers[field.id];
    return <div key={field.id} className="space-y-2">
      <Label htmlFor={id}>{field.label}{field.required ? " *" : ""}</Label>
      <Input id={id} type="file" accept={field.type === "image" ? "image/*" : field.type === "audio" ? "audio/*" : "video/*"} required={field.required} onChange={event => {
        const file = event.target.files?.[0];
        if (!file) {
          setFileAnswers(current => { const next = { ...current }; delete next[field.id]; return next; });
          updateAnswer(field, "");
          return;
        }
        const preview = field.type === "image" ? URL.createObjectURL(file) : undefined;
        const metadata: FileAnswer = { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified, preview, file };
        setFileAnswers(current => ({ ...current, [field.id]: metadata }));
        updateAnswer(field, { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified });
      }} data-testid={`input-answer-file-${index}`} />
      {answer && <p className="text-xs text-muted-foreground" data-testid={`text-file-answer-${index}`}>Ready to upload: {answer.name} · {Math.ceil(answer.size / 1024)} KB.</p>}
      {answer?.preview && <img src={answer.preview} alt={`Local preview for ${field.label}`} className="max-h-40 rounded-md border border-border object-contain" />}
      <p className="text-xs text-muted-foreground">Uploaded securely with your check-in. Answers are visible to attendees only when the host allows it.</p>
    </div>;
  };

  const submitCheckin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session || !meeting) return;
    setSubmitting(true);
    setError("");
    try {
      const key = attendeeKeyFor(session.id);
      const identityField = fields.find(field => field.identity && field.type === "text");
      const identityValue = identityField ? responses[identityField.id] : undefined;
      const numberFieldIds = new Set(fields.filter(item => item.type === "number").map(item => item.id));
      const normalizeNumberAnswers = (answers: Record<string, unknown>) => Object.fromEntries(
        Object.entries(answers).map(([fieldId, value]) => [
          fieldId,
          numberFieldIds.has(fieldId) && value !== "" ? Number(value) : value,
        ]),
      );
      const submittedResponses = normalizeNumberAnswers(responses);
      const submittedMeetingResponses = normalizeNumberAnswers(meetingResponses);
      for (const field of fields.filter(item => item.type === "image" || item.type === "audio" || item.type === "video")) {
        const selectedFile = fileAnswers[field.id]?.file;
        if (!selectedFile) continue;
        const uploaded = await request(
          `/api/core/public/sessions/${encodeURIComponent(session.id)}/uploads/${encodeURIComponent(field.id)}`,
          {
            method: "POST",
            body: selectedFile,
            headers: {
              "X-Attendee-Key": key,
              "X-File-Name": encodeURIComponent(selectedFile.name),
            },
          },
        );
        const answer = uploaded?.upload ?? uploaded;
        if (field.frequency === "registration") submittedResponses[field.id] = answer;
        else submittedMeetingResponses[field.id] = answer;
      }
      const result = await post(`/api/core/public/sessions/${encodeURIComponent(session.id)}/checkin`, {
        meetingId: meeting.id,
        attendeeKey: key,
        name: name.trim(),
        identifier: typeof identityValue === "string" ? identityValue : undefined,
        responses: submittedResponses,
        meetingResponses: submittedMeetingResponses,
        roomCode: roomCode.trim() || undefined,
      });
      setAttendee({ id: result?.attendee?.id, name: result?.attendee?.name || name.trim() });
      setCheckin(result?.checkin || {});
      setNotice("Check-in recorded.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check-in could not be recorded. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const reportAbsence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session || !meeting || !absenceTarget) return;
    setSubmitting(true);
    setError("");
    try {
      await post(`/api/core/public/meetings/${encodeURIComponent(meeting.id)}/absence-reports`, {
        attendeeKey: attendeeKeyFor(session.id),
        targetAttendeeId: absenceTarget,
        reason: absenceReason.trim(),
      });
      setAbsenceSent(true);
      setAbsenceReason("");
      setNotice("Absence report sent to the host.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Absence report could not be sent.");
    } finally {
      setSubmitting(false);
    }
  };

  const loadByCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await loadPublicSession(sessionCode);
  };

  return (
    <AttendSyncFrame>
       <main className="page-arrive mx-auto max-w-xl px-4 py-7 sm:px-7 sm:py-10">
        <header className="mb-6">
          <p className="text-sm font-semibold text-primary">Attendee check-in</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">Join a session</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">No account needed. Check the session, then enter your name.</p>
        </header>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="status-client-error"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button onClick={() => setError("")} className="ml-auto underline" data-testid="button-dismiss-client-error">Dismiss</button></div>}
        {notice && <p role="status" className="mb-4 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary" data-testid="status-client-notice">{notice}</p>}

        {loading ? <section className="space-y-3 rounded-lg border border-border bg-card p-5" role="status" data-testid="loading-public-session"><div className="h-4 w-1/3 animate-pulse rounded bg-muted" /><div className="h-8 w-2/3 animate-pulse rounded bg-muted" /><div className="h-24 animate-pulse rounded bg-muted" /><span className="sr-only">Loading session</span></section> : !session ? (
          <section className="rounded-lg border border-border bg-card p-5 sm:p-6" data-testid="attendee-session-lookup">
            <h2 className="font-display text-lg font-bold">Enter a session code</h2>
            <p className="mt-1 text-sm text-muted-foreground">If you received a link, open it to skip this step.</p>
            <form onSubmit={loadByCode} className="mt-4 space-y-3">
              <div className="space-y-2"><Label htmlFor="attendee-session-code">Session code</Label><Input id="attendee-session-code" value={sessionCode} onChange={event => setSessionCode(event.target.value)} required autoCapitalize="characters" data-testid="input-attendee-session-code" /></div>
              <Button type="submit" disabled={loading} data-testid="button-open-session-code">Continue</Button>
            </form>
          </section>
        ) : <>
          <section className="rounded-lg border border-border bg-card p-4 sm:p-5" data-testid="panel-public-session">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-semibold text-primary">Confirm this session</p><h2 className="mt-1 font-display text-xl font-bold" data-testid="text-public-session-name">{session.name}</h2><p className="mt-1 text-sm text-muted-foreground">{meeting ? `${meeting.title ? `${meeting.title} · ` : ""}${new Date(meeting.startsAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "No current meeting"}</p>{session.location && <p className="mt-1 text-xs text-muted-foreground">{session.location}</p>}</div>
              <Button type="button" variant="ghost" size="icon" onClick={() => void loadPublicSession(session.id, true)} aria-label="Refresh session" data-testid="button-refresh-public-session"><RefreshCw className="h-4 w-4" /></Button>
            </div>
            {session.description && <p className="mt-3 border-t border-border pt-3 text-sm leading-5 text-muted-foreground">{session.description}</p>}
            {!meeting && <p role="status" className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground" data-testid="status-no-active-meeting">There is no meeting open for check-in right now.</p>}
            {meeting?.status === "paused" && <p role="status" className="mt-4 rounded-md bg-accent/20 px-3 py-2 text-sm" data-testid="status-meeting-paused">Check-in is paused by the host.</p>}
            {meeting?.status === "completed" && <p role="status" className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground" data-testid="status-meeting-completed">This meeting is complete.</p>}
          </section>

          {checkin ? <section className="mt-4 rounded-lg border border-primary/25 bg-card p-5" data-testid="panel-checkin-confirmation" aria-live="polite">
            <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Check className="h-5 w-5" /></span><div><h2 className="font-display text-lg font-bold">Check-in recorded</h2><p className="mt-1 text-sm text-muted-foreground">{attendee?.name}{checkin.checkedInAt ? ` · ${new Date(checkin.checkedInAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}{checkin.status ? ` · ${checkin.status}` : ""}</p></div></div>
            <section className="mt-5 border-t border-border pt-4" data-testid="panel-current-presence">
              <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Current meeting presence</h3><p className="mt-1 text-xs text-muted-foreground">Only details the host chose to share are shown.</p></div><Button variant="ghost" size="sm" onClick={() => void loadRoster()} data-testid="button-refresh-presence">Refresh</Button></div>
              {roster.length === 0 ? <p className="mt-4 text-sm text-muted-foreground" data-testid="empty-current-presence">No shared presence details are available yet.</p> : <ul className="mt-3 divide-y divide-border" data-testid="list-current-presence">{roster.map(person => <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 py-3" data-testid={`row-presence-${person.id}`}><div><p className="text-sm font-semibold">{person.name}</p><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{Object.entries(person.visibleFields || {}).map(([key, value]) => <span key={key}>{key}: {String(value)}</span>)}</div></div><div className="flex items-center gap-2"><span className="text-xs capitalize text-muted-foreground">{person.status}</span>{person.id !== attendee?.id && <Button size="sm" variant="ghost" onClick={() => { setAbsenceTarget(person.id); setAbsenceSent(false); }} data-testid={`button-report-absence-${person.id}`}>Report absence</Button>}</div></li>)}</ul>}
              {absenceTarget && <form onSubmit={reportAbsence} className="mt-4 space-y-3 rounded-md border border-border p-3" data-testid="form-absence-report">
                <div><h4 className="text-sm font-semibold">Report absence</h4><p className="mt-1 text-xs text-muted-foreground">{roster.find(person => person.id === absenceTarget)?.name || "Selected attendee"}</p></div>
                {absenceSent ? <p role="status" className="text-sm text-primary" data-testid="status-absence-sent">Report sent.</p> : <><div className="space-y-2"><Label htmlFor="absence-reason">Reason</Label><Textarea id="absence-reason" value={absenceReason} onChange={event => setAbsenceReason(event.target.value)} required maxLength={1000} rows={3} data-testid="input-absence-reason" /></div><div className="flex gap-2"><Button type="submit" disabled={submitting} className="gap-2" data-testid="button-submit-absence-report"><Send className="h-4 w-4" /> Send report</Button><Button type="button" variant="outline" onClick={() => setAbsenceTarget("")} data-testid="button-cancel-absence-report">Cancel</Button></div></>}
              </form>}
            </section>
          </section> : <section className="mt-4 rounded-lg border border-border bg-card p-4 sm:p-5" data-testid="panel-checkin-form">
            <form onSubmit={submitCheckin} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="attendee-name">Your name *</Label><Input id="attendee-name" value={name} onChange={event => setName(event.target.value)} required autoComplete="name" readOnly={returningAttendee} data-testid="input-attendee-name" /></div>
              {returningAttendee && <p className="text-xs text-muted-foreground" role="status">You’re registered for this session. Your registration details stay saved here.</p>}
              {session.rotatingCodeEnabled && <div className="space-y-2"><Label htmlFor="attendee-room-code">Room code <span className="font-normal text-muted-foreground">If shown by the host</span></Label><Input id="attendee-room-code" value={roomCode} onChange={event => setRoomCode(event.target.value.toUpperCase())} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} maxLength={12} data-testid="input-attendee-room-code" /><p className="text-xs text-muted-foreground">Room codes help limit casual sharing; they do not verify physical presence.</p></div>}
              {registrationFields.length > 0 && !returningAttendee && <fieldset className="space-y-4 border-t border-border pt-4"><legend className="px-1 text-sm font-semibold">Registration details</legend>{registrationFields.map((field, index) => renderField(field, index))}</fieldset>}
              {meetingFields.length > 0 && <fieldset className="space-y-4 border-t border-border pt-4"><legend className="px-1 text-sm font-semibold">For this meeting</legend>{meetingFields.map((field, index) => renderField(field, registrationFields.length + index))}</fieldset>}
              {fields.some(field => field.type === "image" || field.type === "audio" || field.type === "video") && <p className="rounded-md bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground">Any selected files are uploaded with your check-in. The host controls whether each answer is shared with attendees.</p>}
              <Button type="submit" disabled={submitting || !meeting || meeting.status !== "active"} className="w-full gap-2" data-testid="button-submit-checkin">{submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Recording…</> : "Check in"}</Button>
            </form>
          </section>}
          {!initialSessionId && <Button variant="ghost" className="mt-3" onClick={() => { setSession(null); setMeeting(null); setCheckin(null); setAttendee(null); setReturningAttendee(false); setName(""); setSessionCode(""); }} data-testid="button-enter-another-code">Enter another code</Button>}
        </>}
      </main>
    </AttendSyncFrame>
  );
}
