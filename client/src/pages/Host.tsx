import { FormEvent, useCallback, useEffect, useState } from "react";
import { useLocation, Link, Redirect } from "wouter";
import { CalendarPlus, ChevronRight, CircleAlert, Plus, RefreshCw } from "lucide-react";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { LoginModal } from "@/components/LoginModal";
import { useServerAPI } from "@/hooks/use-server-api";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { SessionField, SessionSummary } from "@/lib/session-types";

const localDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const newField = (): SessionField => ({
  id: `field-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  label: "",
  type: "text",
  required: false,
  visibility: "private",
  frequency: "registration",
});

export default function HostDashboard() {
  const { isAuthenticated, isLoading: authLoading, logout } = useServerAuth();
  const { get, post } = useServerAPI();
  const [, setLocation] = useLocation();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setSessionLocation] = useState("");
  const [lateThreshold, setLateThreshold] = useState("10");
  const [firstMeetingAt, setFirstMeetingAt] = useState(localDateTime);
  const [rotatingCodeEnabled, setRotatingCodeEnabled] = useState(false);
  const [codeRefreshSeconds, setCodeRefreshSeconds] = useState("30");
  const [formFields, setFormFields] = useState<SessionField[]>([]);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await get("/api/core/sessions");
      setSessions(Array.isArray(result?.sessions) ? result.sessions : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sessions could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [get]);

  useEffect(() => {
    if (isAuthenticated) void loadSessions();
  }, [isAuthenticated, loadSessions]);

  const resetForm = () => {
    setName("");
    setDescription("");
    setSessionLocation("");
    setLateThreshold("10");
    setFirstMeetingAt(localDateTime());
    setRotatingCodeEnabled(false);
    setCodeRefreshSeconds("30");
    setFormFields([]);
    setShowForm(false);
  };

  const createSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await post("/api/core/sessions", {
        name: name.trim(),
        description: description.trim(),
        location: location.trim(),
        lateThreshold: Math.max(0, Number(lateThreshold) || 0),
        formFields: formFields.filter(field => field.label.trim()).map(field => ({ ...field, label: field.label.trim() })),
        rotatingCodeEnabled,
        codeRefreshSeconds: Math.max(10, Number(codeRefreshSeconds) || 30),
        firstMeetingAt: new Date(firstMeetingAt).toISOString(),
      });
      const created = result?.session as SessionSummary | undefined;
      if (!created?.id) throw new Error("The session was saved but no session ID was returned.");
      setSessions(current => [created, ...current.filter(row => row.id !== created.id)]);
      resetForm();
      setLocation(`/host/${encodeURIComponent(created.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The session could not be created.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) return <AttendSyncFrame><main className="mx-auto max-w-5xl px-4 py-8 sm:px-7" role="status"><div className="h-9 w-56 animate-pulse rounded bg-muted" /><div className="mt-6 h-24 animate-pulse rounded-lg bg-muted" /><span className="sr-only">Checking host access</span></main></AttendSyncFrame>;
  if (!isAuthenticated) return <Redirect to="/" />;

  return (
    <AttendSyncFrame>
       <main className="page-arrive mx-auto max-w-5xl px-4 py-7 sm:px-7 sm:py-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">Host</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">Your sessions</h1>
            <p className="mt-2 text-sm text-muted-foreground">Each session is the group. Meeting dates and attendance live inside it.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void loadSessions()} disabled={loading} className="gap-2" data-testid="button-refresh-sessions"><RefreshCw className="h-4 w-4" /> Refresh</Button>
            <Button variant="ghost" onClick={logout} data-testid="button-host-logout">Sign out</Button>
          </div>
        </div>

        {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="status-sessions-error"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span><button className="ml-auto underline" onClick={() => setError("")} data-testid="button-dismiss-sessions-error">Dismiss</button></div>}

        {!showForm && <div className="mb-5 flex justify-end"><Button onClick={() => setShowForm(true)} className="gap-2" data-testid="button-create-session"><Plus className="h-4 w-4" /> Create a session</Button></div>}

        {showForm && <form onSubmit={createSession} className="mb-6 rounded-lg border border-border bg-card p-4 sm:p-6" data-testid="form-create-session">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div><h2 className="font-display text-xl font-bold">New session</h2><p className="mt-1 text-sm text-muted-foreground">Set the group name and first meeting date.</p></div>
            <Button type="button" variant="ghost" onClick={resetForm} data-testid="button-cancel-create-session">Cancel</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="session-name">Session name</Label><Input id="session-name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} placeholder="Weekly study group" data-testid="input-session-name" /></div>
            <div className="space-y-2"><Label htmlFor="session-location">Location <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="session-location" value={location} onChange={event => setSessionLocation(event.target.value)} placeholder="Room or address" data-testid="input-session-location" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="session-description">Description <span className="font-normal text-muted-foreground">Optional</span></Label><Textarea id="session-description" value={description} onChange={event => setDescription(event.target.value)} rows={2} placeholder="A short note about this group" data-testid="input-session-description" /></div>
            <div className="space-y-2"><Label htmlFor="first-meeting-at">First meeting</Label><Input id="first-meeting-at" type="datetime-local" value={firstMeetingAt} onChange={event => setFirstMeetingAt(event.target.value)} required data-testid="input-first-meeting-at" /></div>
            <div className="space-y-2"><Label htmlFor="late-threshold">Mark late after (minutes)</Label><Input id="late-threshold" type="number" min="0" max="240" value={lateThreshold} onChange={event => setLateThreshold(event.target.value)} data-testid="input-late-threshold" /></div>
          </div>

          <section className="mt-6 border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-semibold">Attendee form</h3><p className="mt-1 text-xs text-muted-foreground">Optional questions shown during check-in.</p></div>
              <Button type="button" variant="outline" size="sm" onClick={() => setFormFields(current => [...current, newField()])} className="gap-2" data-testid="button-add-form-field"><Plus className="h-4 w-4" /> Add field</Button>
            </div>
            {formFields.map((field, index) => <div key={field.id} className="mt-3 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[1.2fr_.8fr_1fr_auto] sm:items-end" data-testid={`row-form-field-${index}`}>
              <div className="space-y-1"><Label htmlFor={`field-label-${field.id}`}>Question</Label><Input id={`field-label-${field.id}`} value={field.label} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, label: event.target.value } : item))} placeholder="For example, membership number" data-testid={`input-form-field-label-${index}`} /></div>
              <div className="space-y-1"><Label htmlFor={`field-type-${field.id}`}>Answer type</Label><select id={`field-type-${field.id}`} value={field.type} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, type: event.target.value as SessionField["type"], identity: event.target.value === "text" ? item.identity : false } : item))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" data-testid={`select-form-field-type-${index}`}><option value="text">Text</option><option value="number">Number</option><option value="image">Image file</option><option value="audio">Audio file</option><option value="video">Video file</option></select></div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pb-2 text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={field.required} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, required: event.target.checked } : item))} data-testid={`checkbox-field-required-${index}`} /> Required</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={field.visibility === "attendees"} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, visibility: event.target.checked ? "attendees" : "private" } : item))} data-testid={`checkbox-field-visible-${index}`} /> Share with attendees</label>
                {field.type === "text" && <label className="flex items-center gap-2"><input type="checkbox" checked={!!field.identity} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, identity: event.target.checked } : item))} data-testid={`checkbox-field-identity-${index}`} /> Match returning attendees</label>}
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setFormFields(current => current.filter(item => item.id !== field.id))} data-testid={`button-remove-form-field-${index}`}>Remove</Button>
              <label className="text-xs text-muted-foreground sm:col-span-4">Ask for <select value={field.frequency} onChange={event => setFormFields(current => current.map(item => item.id === field.id ? { ...item, frequency: event.target.value as SessionField["frequency"] } : item))} className="mx-1 h-8 rounded-md border border-input bg-background px-2 text-foreground" data-testid={`select-field-frequency-${index}`}><option value="registration">once at registration</option><option value="each_meeting">at each meeting</option></select></label>
            </div>)}
            {formFields.some(field => field.type === "image" || field.type === "audio" || field.type === "video") && <p className="mt-3 text-xs text-muted-foreground">Selected files upload with check-in. Attendee visibility follows each field’s sharing setting.</p>}
          </section>

          <section className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={rotatingCodeEnabled} onChange={event => setRotatingCodeEnabled(event.target.checked)} className="mt-1" data-testid="checkbox-rotating-code" /><span>Rotate the room code on the projector</span></label>
              <p className="ml-6 mt-1 text-xs leading-5 text-muted-foreground">Optional check-in deterrent. A changing code does not prove someone is in the room.</p>
            </div>
            {rotatingCodeEnabled && <label className="flex items-center gap-2 text-sm">Refresh every <Input type="number" min="10" max="300" value={codeRefreshSeconds} onChange={event => setCodeRefreshSeconds(event.target.value)} className="w-20" aria-label="Code refresh interval in seconds" data-testid="input-code-refresh-seconds" /> seconds</label>}
          </section>
          <div className="mt-5 flex justify-end"><Button type="submit" disabled={saving} className="min-w-32" data-testid="button-save-session">{saving ? "Creating…" : "Create session"}</Button></div>
        </form>}

        {loading ? <div className="space-y-3" role="status" data-testid="loading-sessions">{[0, 1, 2].map(index => <div key={index} className="h-20 animate-pulse rounded-lg bg-muted" />)}<span className="sr-only">Loading sessions</span></div> : sessions.length === 0 ? (
          <section className="rounded-lg border border-dashed border-border bg-card px-5 py-12 text-center" data-testid="empty-sessions">
            <CalendarPlus className="mx-auto h-7 w-7 text-primary" />
            <h2 className="mt-3 font-display text-lg font-bold">No sessions yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Create a session to start a group and add its first meeting.</p>
            {!showForm && <Button onClick={() => setShowForm(true)} className="mt-4 gap-2" data-testid="button-create-first-session"><Plus className="h-4 w-4" /> Create a session</Button>}
          </section>
        ) : <section className="overflow-hidden rounded-lg border border-border bg-card" aria-label="Sessions" data-testid="list-sessions">
          <div className="grid grid-cols-[1fr_auto] border-b border-border px-4 py-3 text-xs font-semibold text-muted-foreground sm:grid-cols-[1fr_120px_120px_24px]"><span>Session</span><span className="hidden sm:block">Attendees</span><span className="hidden sm:block">Meeting dates</span><span /></div>
          <div className="divide-y divide-border">
            {sessions.map(session => <Link href={`/host/${encodeURIComponent(session.id)}`} key={session.id} className="grid min-h-16 grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 hover:bg-muted/50 sm:grid-cols-[1fr_120px_120px_24px]" data-testid={`link-session-${session.id}`}>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{session.name}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{session.location || session.description || "No location or description"}</span><span className="mt-1 text-xs text-muted-foreground sm:hidden">{session.attendeeCount} attendees · {session.meetingCount} meetings</span></span>
              <span className="hidden text-sm tabular-nums text-muted-foreground sm:block">{session.attendeeCount}</span><span className="hidden text-sm tabular-nums text-muted-foreground sm:block">{session.meetingCount}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>)}
          </div>
        </section>}
      </main>
    </AttendSyncFrame>
  );
}
