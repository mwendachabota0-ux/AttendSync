import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Check, CheckCircle2, Clock3, LoaderCircle, QrCode, RefreshCw, Send } from "lucide-react";
import { Link } from "wouter";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { useServerAPI } from "@/hooks/use-server-api";
import { CorrectionRequest, SessionRecord, makeId, readAttendeeRegistration, readCorrections, saveAttendeeRegistration, saveCorrections } from "@/lib/attendsync-local";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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
  const [checkin, setCheckin] = useState<CheckinRecord | null>(null);
  const [checkinTime, setCheckinTime] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionSaved, setCorrectionSaved] = useState(false);
  const [clientId] = useState(() => makeId());

  const loadActiveSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiGet("/api/session/active");
      const session = response?.session as SessionRecord | null;
      setActiveSession(session || null);
      if (requestedSessionId && session?.id !== requestedSessionId) {
        setError("This link does not match the current active session. Ask the host for the latest session link.");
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
  const canJoin = !!activeSession && isRequestedMatch && ["active", "paused"].includes(activeSession.status);
  const verifyCode = () => {
    if (!activeSession) {
      setError("There is no active session to join right now. Ask the host to start check-in.");
      return;
    }
    const value = code.trim().toLowerCase();
    const valid = [activeSession.id, activeSession.joinCode].some(candidate => String(candidate || "").toLowerCase() === value);
    if (!valid || !isRequestedMatch) {
      setError("That code does not match the active session shown here. Check the code with the host.");
      return;
    }
    setError("");
    setSelected(true);
  };

  const submitCheckin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSession || !name.trim()) return;
    setSubmitting(true);
    setError("");
    const submittedAt = Date.now();
    const previousRegistration = activeSession.classId ? readAttendeeRegistration(activeSession.classId) : undefined;
    const participantId = previousRegistration?.id || makeId();
    try {
      const result = await apiPost("/api/checkins", {
        sessionId: activeSession.id,
        clientId,
        participantId,
        clientName: name.trim(),
        timestamp: submittedAt,
        data: { Name: name.trim(), Identifier: identifier.trim() },
        status: "present",
      }) as CheckinRecord;
      const time = result?.timestamp || submittedAt;
      setCheckin(result || { id: clientId, clientName: name.trim(), timestamp: time, status: "present" });
      setCheckinTime(new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      if (activeSession.classId) {
        try {
          saveAttendeeRegistration({ id: participantId, classId: activeSession.classId, name: name.trim(), identifier: identifier.trim(), registeredAt: previousRegistration?.registeredAt || new Date().toISOString() });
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

  const sendCorrectionRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSession || !correctionReason.trim() || !checkin) return;
    const item: CorrectionRequest = {
      id: makeId(), sessionId: activeSession.id, participantId: checkin.participantId || clientId,
      participantName: name.trim(), reason: correctionReason.trim(), status: "pending", submittedAt: new Date().toISOString(),
    };
    try {
      saveCorrections([item, ...readCorrections()]);
      setCorrectionSaved(true);
      setCorrectionReason("");
    } catch {
      setError("This browser could not save the correction request.");
    }
  };

  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-3xl px-4 py-7 sm:px-7 sm:py-11">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground" data-testid="link-attendee-back"><ArrowLeft className="h-4 w-4" /> AttendSync</Link>
        <div className="overflow-hidden rounded-[1.6rem] border border-border bg-card shadow-[0_22px_70px_hsl(var(--foreground)/.06)]">
          <div className="border-b border-border bg-secondary/35 px-5 py-5 sm:px-8 sm:py-7">
            <div className="flex items-start justify-between gap-4">
              <div><p className="font-data text-[10px] uppercase tracking-[.17em] text-primary">Attendee check-in / no account needed</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-.05em] sm:text-4xl">Check in, clearly.</h1><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Confirm the session before sharing your name. No camera or face matching is required.</p></div>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><QrCode className="h-5 w-5" /></span>
            </div>
          </div>
          {error && <div role="alert" data-testid="status-client-error" className="mx-5 mt-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:mx-8"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
          <div className="p-5 sm:p-8">
            {loading ? <div className="space-y-4" aria-label="Loading active session" data-testid="loading-active-session"><div className="h-5 w-36 animate-pulse rounded bg-muted" /><div className="h-24 animate-pulse rounded-xl bg-muted" /><div className="h-11 animate-pulse rounded-lg bg-muted" /></div> :
              checkin && activeSession ? (
                <section className="text-center" data-testid="checkin-confirmation">
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/10 text-primary"><CheckCircle2 className="h-8 w-8" /></span>
                  <p className="mt-5 font-data text-[10px] uppercase tracking-[.16em] text-primary">Check-in recorded</p>
                  <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight">You’re on the register, {name.split(" ")[0]}.</h2>
                  <div className="mx-auto mt-4 max-w-md rounded-xl border border-border bg-background p-4 text-left">
                    <p className="text-sm font-bold">{activeSession.title || activeSession.hostName || "Session"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{activeSession.className || "Class session"} <span className="mx-1">/</span>{new Date(activeSession.startTime).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</p>
                    <p className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs"><Clock3 className="h-3.5 w-3.5 text-primary" /> Recorded at <span className="font-data font-medium">{checkinTime}</span><span className="ml-auto rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{checkin.status === "late" ? "Late" : "Present"}</span></p>
                  </div>
                  {activeSession.announcement && <aside className="mx-auto mt-4 max-w-md rounded-xl border border-accent/30 bg-accent/10 p-4 text-left" data-testid="session-announcement"><p className="font-data text-[10px] uppercase tracking-[.14em] text-muted-foreground">Note from the host</p><p className="mt-1 text-sm font-semibold leading-6">{activeSession.announcement}</p></aside>}
                  <div className="mx-auto mt-8 max-w-md border-t border-border pt-6 text-left">
                    <h3 className="font-display text-lg font-extrabold">Something look wrong?</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">You can write a correction request. In this MVP it is saved only on this device and is not delivered to the host.</p>
                    {correctionSaved ? <p className="mt-4 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-3 text-sm font-semibold text-primary" data-testid="status-correction-saved"><Check className="h-4 w-4" /> Request saved on this device only.</p> :
                      <form onSubmit={sendCorrectionRequest} className="mt-3 space-y-3" data-testid="form-correction-request">
                        <Label htmlFor="correction-reason">What should the host review?</Label>
                        <Textarea id="correction-reason" value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} required rows={3} placeholder="Tell us what seems incorrect." data-testid="input-correction-reason" />
                        <Button type="submit" variant="outline" className="gap-2" data-testid="button-submit-correction"><Send className="h-4 w-4" /> Save correction request</Button>
                      </form>}
                  </div>
                </section>
              ) : selected && activeSession ? (
                <section data-testid="attendee-identify">
                  <div className="mb-6 rounded-xl border border-primary/25 bg-primary/[.045] p-4">
                    <p className="font-data text-[10px] uppercase tracking-[.16em] text-primary">Confirm this session</p>
                    <h2 className="mt-1 font-display text-xl font-extrabold">{activeSession.title || activeSession.hostName || "Session"}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{activeSession.className || "Class or event"} <span className="mx-1">/</span>{new Date(activeSession.startTime).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                    {activeSession.status === "paused" && <p className="mt-3 rounded-lg bg-accent/15 px-3 py-2 text-xs font-semibold">Check-in is paused by the host. Try again when they resume it.</p>}
                  </div>
                  <form onSubmit={submitCheckin} className="space-y-4" data-testid="form-attendee-checkin">
                    {savedForSeries && !editingDetails ? <div className="flex items-center justify-between gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4" data-testid="saved-attendee-registration"><div><p className="font-data text-[10px] uppercase tracking-[.14em] text-primary">Saved for this class on this device</p><p className="mt-1 text-sm font-bold">{name}</p>{identifier && <p className="mt-0.5 text-xs text-muted-foreground">Roster ID · {identifier}</p>}</div><Button type="button" size="sm" variant="outline" onClick={() => setEditingDetails(true)} data-testid="button-edit-attendee-details">Change details</Button></div> : <>
                      <div className="space-y-2"><Label htmlFor="attendee-name">Your name</Label><Input id="attendee-name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} placeholder="Name used on the class roster" data-testid="input-attendee-name" /></div>
                      <div className="space-y-2"><Label htmlFor="attendee-identifier">Roster ID <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="attendee-identifier" value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="If your host provided one" data-testid="input-attendee-identifier" /></div>
                      <p className="text-xs leading-5 text-muted-foreground">First check-in for this class? Add the details your host uses for this roster. This browser can reuse them for later sessions in this same class.</p>
                    </>}
                    <p className="text-[11px] leading-5 text-muted-foreground">Your name and optional identifier are sent with each check-in. Details are remembered on this device only; they are not added to or synced with the host’s roster. A different class or event uses a separate profile.</p>
                    {localProfileMessage && <p className="rounded-lg bg-accent/15 px-3 py-2 text-xs" data-testid="status-local-profile">{localProfileMessage}</p>}
                    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between"><Button type="button" variant="ghost" onClick={() => setSelected(false)} data-testid="button-back-to-session">Back</Button><Button type="submit" disabled={submitting || activeSession.status === "paused"} className="min-h-11 gap-2" data-testid="button-submit-checkin">{submitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Recording…</> : <><Check className="h-4 w-4" /> Check in</>}</Button></div>
                  </form>
                </section>
              ) : (
                <section data-testid="attendee-join">
                  <div className="mb-5 rounded-xl border border-border bg-background p-4">
                    <p className="font-data text-[10px] uppercase tracking-[.16em] text-muted-foreground">Step 1 / Find the session</p>
                    {activeSession && isRequestedMatch && canJoin ? <div className="mt-3 flex items-center justify-between gap-4"><div><p className="font-display text-lg font-extrabold">{activeSession.title || activeSession.hostName || "Active session"}</p><p className="mt-1 text-xs text-muted-foreground">{activeSession.className || "Class or event"} <span className="mx-1">/</span>{new Date(activeSession.startTime).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div><span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">{activeSession.status}</span></div> : <p className="mt-2 text-sm leading-6 text-muted-foreground">Enter the short code shown by the host. This page checks it against the current active session only.</p>}
                  </div>
                  {!activeSession && !loading && <div className="mb-5 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-5 text-center" data-testid="empty-active-session"><p className="font-display font-extrabold">No session is open right now</p><p className="mt-1 text-xs text-muted-foreground">Ask the host to start check-in, then refresh this page.</p></div>}
                  <div className="space-y-2"><Label htmlFor="join-code">Session code</Label><div className="flex flex-col gap-2 min-[420px]:flex-row"><Input id="join-code" autoCapitalize="characters" value={code} onChange={e => setCode(e.target.value)} placeholder="Short code from the host" data-testid="input-join-code" /><Button onClick={verifyCode} disabled={!canJoin || !code.trim()} className="min-h-10 gap-2" data-testid="button-verify-session"><Check className="h-4 w-4" /> Verify session</Button></div></div>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="max-w-md text-xs leading-5 text-muted-foreground">A short code identifies the current session. It is not a physical-presence check.</p><Button variant="ghost" size="sm" onClick={() => void loadActiveSession()} disabled={loading} className="gap-2" data-testid="button-refresh-session"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</Button></div>
                </section>
              )}
          </div>
        </div>
      </main>
    </AttendSyncFrame>
  );
}
