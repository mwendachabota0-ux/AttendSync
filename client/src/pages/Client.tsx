import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CalendarDays, Check, CheckCircle2, Clock3, LoaderCircle, QrCode, RefreshCw, Send } from "lucide-react";
import { Link } from "wouter";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { useServerAPI } from "@/hooks/use-server-api";
import { SessionRecord, makeId, readAttendeeRegistration, saveAttendeeRegistration } from "@/lib/attendsync-local";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getCheckinStatus, getCheckinTimestamp } from "@/lib/attendance";

type CheckinRecord = {
  id: string;
  clientName?: string;
  timestamp?: number | string;
  status?: string;
  participantId?: string;
};

export default function ClientView() {
  const { get: apiGet, post: apiPost } = useServerAPI();
  const requestedSessionId = new URLSearchParams(window.location.search).get("session") || "";
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [code, setCode] = useState(requestedSessionId);
  const [selected, setSelected] = useState(false);
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [savedForSeries, setSavedForSeries] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [localProfileMessage, setLocalProfileMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkin, setCheckin] = useState<CheckinRecord | null>(null);
  const [checkinTime, setCheckinTime] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionSaved, setCorrectionSaved] = useState(false);
  const [showAbsenceForm, setShowAbsenceForm] = useState(false);
  const [absenceParticipantName, setAbsenceParticipantName] = useState("");
  const [absenceIdentifier, setAbsenceIdentifier] = useState("");
  const [absenceReporterName, setAbsenceReporterName] = useState("");
  const [absenceReason, setAbsenceReason] = useState("");
  const [absenceSaved, setAbsenceSaved] = useState(false);
  const [absenceSubmitting, setAbsenceSubmitting] = useState(false);
  const [clientId] = useState(() => makeId());

  const loadActiveSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (!requestedSessionId) {
        setActiveSession(null);
        return;
      }
      const response = await apiGet(`/api/sessions/public/${encodeURIComponent(requestedSessionId)}`);
      const session = response?.session as SessionRecord | null;
      setActiveSession(session || null);
      if (requestedSessionId && !session) {
        setError("This session link is no longer active. Ask the host for the current link.");
      } else if (session?.status === "completed") {
        setSelected(true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not check for an active session.");
      setActiveSession(null);
    } finally {
      setLoading(false);
    }
  }, [apiGet, requestedSessionId]);

  useEffect(() => { void loadActiveSession(); }, [loadActiveSession]);

  useEffect(() => {
    if (!selected || !activeSession?.classId) return;
    const saved = readAttendeeRegistration(activeSession.classId);
    setName(saved?.name || "");
    setIdentifier(saved?.identifier || "");
    setSavedForSeries(!!saved);
    setEditingDetails(false);
    setLocalProfileMessage("");
  }, [selected, activeSession?.classId]);

  const isRequestedMatch = !requestedSessionId || activeSession?.id === requestedSessionId;
  const hasClearSessionIdentity = Boolean(activeSession?.title?.trim() && activeSession?.className?.trim());
  const sessionTitle = activeSession?.title?.trim() || "Session details unavailable";
  const sessionClassName = activeSession?.className?.trim() || "Class or event not specified";
  const canJoin = !!activeSession && hasClearSessionIdentity && isRequestedMatch && ["active", "paused"].includes(activeSession.status);
  const recordedStatus = checkin && activeSession ? getCheckinStatus(checkin, activeSession) : null;
  const verifyCode = async () => {
    const value = code.trim().toLowerCase();
    if (!value) return;
    setVerifying(true);
    try {
      let session = activeSession;
      if (requestedSessionId) {
        const valid = session && session.id === requestedSessionId && session.id.toLowerCase() === value;
        if (!valid) throw new Error("That session link does not match. Open the link the host shared.");
      } else {
        const result = await apiPost("/api/sessions/join", { code: value });
        session = result?.session as SessionRecord || null;
        setActiveSession(session);
      }
      if (!session || !session.title?.trim() || !session.className?.trim()) {
        throw new Error("The host has not provided both a class and meeting name. Do not enter your details until the session is clearly identified.");
      }
      setError("");
      setSelected(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That code could not be verified. Check it with the host.");
    } finally {
      setVerifying(false);
    }
  };

  const submitCheckin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSession || !name.trim()) return;
    setSubmitting(true);
    setError("");
    const submittedAt = Date.now();
    const previousRegistration = activeSession.classId ? readAttendeeRegistration(activeSession.classId) : undefined;
    try {
      const result = await apiPost("/api/checkins", {
        sessionId: activeSession.id,
        clientId,
        participantId: previousRegistration?.id,
        clientName: name.trim(),
        timestamp: submittedAt,
        data: { Name: name.trim(), Identifier: identifier.trim() },
        status: "present",
      }) as CheckinRecord;
      const time = result?.timestamp || submittedAt;
      setCheckin(result || { id: clientId, clientName: name.trim(), timestamp: time, status: "present" });
      setCheckinTime(new Date(getCheckinTimestamp(time) ?? submittedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      if (activeSession.classId) {
        try {
          saveAttendeeRegistration({ id: result?.participantId || previousRegistration?.id || "", classId: activeSession.classId, name: name.trim(), identifier: identifier.trim(), registeredAt: previousRegistration?.registeredAt || new Date().toISOString() });
          setSavedForSeries(true);
          setEditingDetails(false);
        } catch {
          setLocalProfileMessage("Check-in recorded. This browser could not save your details for the next session.");
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your check-in was not recorded. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const sendCorrectionRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSession || !correctionReason.trim() || !checkin) return;
    try {
      await apiPost("/api/correction-requests", {
        sessionId: activeSession.id,
        checkinId: checkin.id,
        submittedByName: name.trim(),
        reason: correctionReason.trim(),
      });
      setCorrectionSaved(true);
      setCorrectionReason("");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The correction request could not be sent.");
    }
  };

  const sendAbsenceRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSession || !absenceParticipantName.trim() || !absenceReason.trim()) return;
    setAbsenceSubmitting(true);
    setError("");
    try {
      await apiPost("/api/correction-requests", {
        sessionId: activeSession.id,
        participantName: absenceParticipantName.trim(),
        identifier: absenceIdentifier.trim(),
        submittedByName: absenceReporterName.trim() || absenceParticipantName.trim(),
        reason: absenceReason.trim(),
      });
      setAbsenceSaved(true);
      setAbsenceReason("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The absence note could not be sent.");
    } finally {
      setAbsenceSubmitting(false);
    }
  };

  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-7 sm:py-10">
        <Link href="/" className="mb-5 inline-flex min-h-9 items-center gap-2 text-xs font-bold text-muted-foreground transition hover:text-foreground" data-testid="link-attendee-back"><ArrowLeft className="h-4 w-4" /> Overview</Link>
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-data text-[9px] uppercase tracking-[.18em] text-primary">Attendee register / account-free</p>
            <h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.065em] sm:text-5xl">Join the right session.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Check the class and meeting first. Then add the details your host uses on the register.</p>
          </div>
          <div className="flex items-center gap-2 self-start rounded-xl border border-border bg-card px-3 py-2 text-[11px] font-semibold text-muted-foreground sm:self-auto">
            <QrCode className="h-4 w-4 text-primary" /> Short code or session link
          </div>
        </div>

        <div className="overflow-hidden rounded-[1.6rem] border border-border bg-card shadow-[0_22px_70px_hsl(var(--foreground)/.06)]">
          <div className="flex items-center gap-2 border-b border-border bg-secondary/35 px-5 py-4 sm:px-7">
            {[["01", "Find"], ["02", "Confirm"], ["03", "Recorded"]].map(([number, label], index) => {
              const currentStep = checkin ? 2 : selected ? 1 : 0;
              const complete = index < currentStep;
              const current = index === currentStep;
              return <div key={number} className="flex flex-1 items-center gap-2" data-testid={`step-attendee-${number}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-data text-[9px] ${current ? "bg-primary text-primary-foreground" : complete ? "bg-primary/15 text-primary" : "bg-background text-muted-foreground"}`}>{complete ? <Check className="h-3.5 w-3.5" /> : number}</span>
                <span className={`text-[10px] font-bold sm:text-xs ${current ? "text-foreground" : "text-muted-foreground"}`}>{label}</span>
                {index < 2 && <span className="ml-auto h-px flex-1 bg-border" aria-hidden="true" />}
              </div>;
            })}
          </div>

          {error && <div role="alert" data-testid="status-client-error" className="mx-5 mt-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:mx-7"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}

          <div className="p-5 sm:p-7">
            {loading ? (
              <div className="space-y-4" aria-label="Loading active session" data-testid="loading-active-session">
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                <div className="h-24 animate-pulse rounded-xl bg-muted" />
                <div className="h-11 animate-pulse rounded-lg bg-muted" />
                <p className="sr-only">Checking for the current session…</p>
              </div>
            ) : checkin && activeSession ? (
              <section data-testid="checkin-confirmation" aria-live="polite">
                <div className="mx-auto max-w-xl text-center">
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/10 text-primary"><CheckCircle2 className="h-8 w-8" /></span>
                  <p className="mt-5 font-data text-[9px] uppercase tracking-[.17em] text-primary">Check-in recorded</p>
                  <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-.045em]">You’re on the register{name.split(" ")[0] ? `, ${name.split(" ")[0]}` : ""}.</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Your check-in was submitted for this meeting.</p>
                </div>
                <div className="mx-auto mt-6 max-w-xl overflow-hidden rounded-2xl border border-border bg-background text-left">
                  <div className="border-b border-border px-4 py-4 sm:px-5">
                    <p className="font-data text-[9px] uppercase tracking-[.15em] text-muted-foreground">Class / session</p>
                    <p className="mt-1 font-display text-lg font-extrabold">{sessionTitle}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{sessionClassName} <span className="mx-1 text-accent">/</span>{new Date(activeSession.startTime).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 px-4 py-3 text-xs sm:px-5">
                    <Clock3 className="h-4 w-4 text-primary" /><span>Recorded at</span><span className="font-data font-medium" data-testid="text-checkin-time">{checkinTime}</span>
                    <span className={`ml-auto rounded-full px-2.5 py-1 text-[10px] font-bold ${recordedStatus === "late" ? "bg-accent/20 text-accent-foreground" : "bg-primary/10 text-primary"}`} data-testid="status-checkin-result">{recordedStatus === "late" ? "Late" : "Present"}</span>
                  </div>
                </div>
                {activeSession.announcement && <aside className="mx-auto mt-4 max-w-xl rounded-xl border border-accent/30 bg-accent/10 p-4 text-left" data-testid="session-announcement"><p className="font-data text-[9px] uppercase tracking-[.14em] text-muted-foreground">One-way note from the host</p><p className="mt-1 text-sm font-semibold leading-6">{activeSession.announcement}</p></aside>}

                <div className="mx-auto mt-7 max-w-xl border-t border-border pt-6 text-left">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Send className="h-4 w-4" /></span>
                     <div><h3 className="font-display text-lg font-extrabold">Request a correction</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Send the host a note about this check-in. Your request will be attached to the session for review.</p></div>
                  </div>
                  {correctionSaved ? <p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-3 text-sm font-semibold text-primary" data-testid="status-correction-saved"><Check className="h-4 w-4" /> Sent to the host for review.</p> :
                    <form onSubmit={sendCorrectionRequest} className="mt-4 space-y-3" data-testid="form-correction-request">
                      <div className="space-y-2"><Label htmlFor="correction-reason">What should be reviewed?</Label><Textarea id="correction-reason" value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} required rows={3} placeholder="Describe the correction you are requesting." data-testid="input-correction-reason" /></div>
                      <Button type="submit" variant="outline" className="min-h-10 gap-2" data-testid="button-submit-correction"><Send className="h-4 w-4" /> Send to host</Button>
                    </form>}
                </div>
              </section>
            ) : activeSession?.status === "completed" ? (
              <section data-testid="attendee-absence">
                <div className="mx-auto max-w-xl rounded-2xl border border-border bg-background p-5 sm:p-6">
                  <p className="font-data text-[9px] uppercase tracking-[.16em] text-primary">Session closed</p>
                  <h2 className="mt-2 font-display text-2xl font-extrabold">{sessionTitle}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{sessionClassName} · {new Date(activeSession.startTime).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</p>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">Check-in has ended. You can send the host an absence explanation for review. The host decides whether to mark it excused.</p>
                  {absenceSaved ? (
                    <p role="status" className="mt-5 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-3 text-sm font-semibold text-primary" data-testid="status-absence-saved"><CheckCircle2 className="h-4 w-4" />Your note was sent to the host for review.</p>
                  ) : (
                    <form onSubmit={sendAbsenceRequest} className="mt-5 space-y-4" data-testid="form-absence-request">
                      <div className="space-y-2"><Label htmlFor="absence-participant-name">Participant’s name</Label><Input id="absence-participant-name" autoComplete="name" value={absenceParticipantName} onChange={event => setAbsenceParticipantName(event.target.value)} required placeholder="Name on the class roster" data-testid="input-absence-participant-name" /></div>
                      <div className="space-y-2"><Label htmlFor="absence-identifier">Roster ID <span className="font-normal text-muted-foreground">If the host assigned one</span></Label><Input id="absence-identifier" value={absenceIdentifier} onChange={event => setAbsenceIdentifier(event.target.value)} placeholder="Roster identifier" data-testid="input-absence-identifier" /></div>
                      <div className="space-y-2"><Label htmlFor="absence-reporter-name">Your name <span className="font-normal text-muted-foreground">If you are reporting for someone else</span></Label><Input id="absence-reporter-name" value={absenceReporterName} onChange={event => setAbsenceReporterName(event.target.value)} placeholder="Leave blank if reporting for yourself" data-testid="input-absence-reporter-name" /></div>
                      <div className="space-y-2"><Label htmlFor="absence-reason">Reason for the absence</Label><Textarea id="absence-reason" value={absenceReason} onChange={event => setAbsenceReason(event.target.value)} required maxLength={1000} rows={4} placeholder="Explain what the host should review." data-testid="input-absence-reason" /></div>
                      <p className="text-xs leading-5 text-muted-foreground">The host will see who the note concerns, who submitted it, and the explanation. An approved excuse is recorded separately from attendance.</p>
                      <Button type="submit" disabled={absenceSubmitting} className="min-h-11 gap-2" data-testid="button-submit-absence">{absenceSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send to host</Button>
                    </form>
                  )}
                </div>
              </section>
            ) : selected && activeSession ? (
              <section data-testid="attendee-identify">
                <div className="mb-6 rounded-2xl border border-primary/25 bg-primary/[.045] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="font-data text-[9px] uppercase tracking-[.16em] text-primary">Confirm this session</p><h2 className="mt-1 font-display text-xl font-extrabold">{sessionTitle}</h2><p className="mt-1 text-sm text-muted-foreground">{sessionClassName} <span className="mx-1 text-accent">/</span>{new Date(activeSession.startTime).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${activeSession.status === "paused" ? "bg-accent/20 text-accent-foreground" : "bg-primary/10 text-primary"}`} data-testid="status-session-state">{activeSession.status}</span>
                  </div>
                  {activeSession.status === "paused" && <p className="mt-3 rounded-lg bg-accent/15 px-3 py-2 text-xs font-semibold" role="status">Check-in is paused by the host. You can confirm the session, then check in when it resumes.</p>}
                </div>
                {showAbsenceForm ? (
                  <form onSubmit={sendAbsenceRequest} className="space-y-4" data-testid="form-absence-request">
                    <div><h3 className="font-display text-lg font-extrabold">Report an absence</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Send a note now. The host can review it after the session closes.</p></div>
                    <div className="space-y-2"><Label htmlFor="absence-participant-name">Participant’s name</Label><Input id="absence-participant-name" value={absenceParticipantName} onChange={event => setAbsenceParticipantName(event.target.value)} required placeholder="Name on the class roster" data-testid="input-absence-participant-name" /></div>
                    <div className="space-y-2"><Label htmlFor="absence-identifier">Roster ID <span className="font-normal text-muted-foreground">If the host assigned one</span></Label><Input id="absence-identifier" value={absenceIdentifier} onChange={event => setAbsenceIdentifier(event.target.value)} placeholder="Roster identifier" data-testid="input-absence-identifier" /></div>
                    <div className="space-y-2"><Label htmlFor="absence-reporter-name">Your name <span className="font-normal text-muted-foreground">If you are reporting for someone else</span></Label><Input id="absence-reporter-name" value={absenceReporterName} onChange={event => setAbsenceReporterName(event.target.value)} placeholder="Leave blank if reporting for yourself" data-testid="input-absence-reporter-name" /></div>
                    <div className="space-y-2"><Label htmlFor="absence-reason">Reason for the absence</Label><Textarea id="absence-reason" value={absenceReason} onChange={event => setAbsenceReason(event.target.value)} required maxLength={1000} rows={4} placeholder="Explain what the host should review." data-testid="input-absence-reason" /></div>
                    {absenceSaved && <p role="status" className="rounded-lg bg-primary/10 px-3 py-3 text-sm font-semibold text-primary" data-testid="status-absence-saved">Your note was sent to the host for review.</p>}
                    <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"><Button type="button" variant="ghost" onClick={() => setShowAbsenceForm(false)} data-testid="button-back-to-checkin">Back to check-in</Button><Button type="submit" disabled={absenceSubmitting || absenceSaved} className="min-h-11 gap-2" data-testid="button-submit-absence">{absenceSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send absence note</Button></div>
                  </form>
                ) : <form onSubmit={submitCheckin} className="space-y-4" data-testid="form-attendee-checkin">
                  {savedForSeries && !editingDetails ? (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center" data-testid="saved-attendee-registration">
                      <div><p className="font-data text-[9px] uppercase tracking-[.14em] text-primary">Saved for this class on this device</p><p className="mt-1 text-sm font-bold">{name}</p>{identifier && <p className="mt-0.5 text-xs text-muted-foreground">Roster ID · {identifier}</p>}</div>
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingDetails(true)} data-testid="button-edit-attendee-details">Change details</Button>
                    </div>
                  ) : <>
                    <div className="space-y-2"><Label htmlFor="attendee-name">Your name</Label><Input id="attendee-name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} placeholder="Name used on the class roster" data-testid="input-attendee-name" /></div>
                  <div className="space-y-2"><Label htmlFor="attendee-identifier">Roster ID <span className="font-normal text-muted-foreground">If the host assigned one</span></Label><Input id="attendee-identifier" value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="If your host provided one" data-testid="input-attendee-identifier" /></div>
                    <p className="text-xs leading-5 text-muted-foreground">This browser can remember your details for later sessions in this class. The host-managed roster remains unchanged.</p>
                  </>}
                  <p className="rounded-lg border border-border bg-background px-3 py-2.5 text-[11px] leading-5 text-muted-foreground">Your name and any roster identifier are checked against this class roster. Saved profile details stay on this device; another class uses a separate profile.</p>
                  {localProfileMessage && <p className="rounded-lg bg-accent/15 px-3 py-2 text-xs" data-testid="status-local-profile">{localProfileMessage}</p>}
                  <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="ghost" onClick={() => setSelected(false)} data-testid="button-back-to-session">Back to session</Button>
                    <Button type="submit" disabled={submitting || activeSession.status === "paused"} className="min-h-11 gap-2" data-testid="button-submit-checkin">{submitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Recording…</> : <><Check className="h-4 w-4" /> Check in</>}</Button>
                  </div>
                </form>}
                {!showAbsenceForm && <div className="mt-5 border-t border-border pt-4"><Button type="button" variant="ghost" size="sm" onClick={() => { setAbsenceSaved(false); setShowAbsenceForm(true); }} data-testid="button-report-absence">I need to report an absence</Button></div>}
              </section>
            ) : (
              <section data-testid="attendee-join">
                <div className="mb-5 rounded-2xl border border-border bg-background p-4 sm:p-5">
                  <p className="font-data text-[9px] uppercase tracking-[.16em] text-muted-foreground">Step 1 / Find the session</p>
                  {activeSession && isRequestedMatch && canJoin ? (
                    <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div><p className="font-display text-lg font-extrabold">{sessionTitle}</p><p className="mt-1 text-xs text-muted-foreground">{sessionClassName} <span className="mx-1 text-accent">/</span>{new Date(activeSession.startTime).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div>
                      <span className={`self-start rounded-full px-2.5 py-1 text-[10px] font-bold capitalize sm:self-auto ${activeSession.status === "paused" ? "bg-accent/20 text-accent-foreground" : "bg-primary/10 text-primary"}`} data-testid="status-session-state">{activeSession.status}</span>
                    </div>
                  ) : activeSession && !hasClearSessionIdentity ? (
                    <div role="alert" className="mt-3 rounded-xl border border-accent/30 bg-accent/10 px-4 py-4" data-testid="status-session-identity-incomplete">
                      <p className="font-display font-extrabold">This session is not clearly identified.</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">The host needs to provide both the class or event name and the meeting name. Do not enter personal details until those appear here.</p>
                    </div>
                  ) : <p className="mt-2 text-sm leading-6 text-muted-foreground">Enter the short code shared by the host. We’ll show the matching class and meeting before asking for your details.</p>}
                </div>
                {!activeSession && !loading && <div className="mb-5 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center" data-testid="empty-active-session"><span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-secondary text-primary"><CalendarDays className="h-5 w-5" /></span><p className="mt-3 font-display font-extrabold">Enter the host’s session code</p><p className="mt-1 text-xs text-muted-foreground">The matching class and session will be checked before you enter your details.</p></div>}
                  {activeSession && !hasClearSessionIdentity ? null : <div className="space-y-2"><Label htmlFor="join-code">Session code</Label><div className="flex flex-col gap-2 min-[420px]:flex-row"><Input id="join-code" autoCapitalize="characters" value={code} onChange={e => setCode(e.target.value)} placeholder="Short code from the host" data-testid="input-join-code" /><Button type="button" onClick={() => void verifyCode()} disabled={verifying || !code.trim()} className="min-h-11 shrink-0 gap-2" data-testid="button-verify-session">{verifying ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Verify session</Button></div></div>}
                <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="max-w-md text-xs leading-5 text-muted-foreground">A session link can fill in this code for you. No attendee account is needed.</p><Button variant="ghost" size="sm" onClick={() => void loadActiveSession()} disabled={loading} className="gap-2 self-start" data-testid="button-refresh-session"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Check again</Button></div>
              </section>
            )}
          </div>
        </div>
      </main>
    </AttendSyncFrame>
  );
}
