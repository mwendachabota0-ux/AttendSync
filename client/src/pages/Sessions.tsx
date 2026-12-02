import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight, CalendarDays, CircleAlert, Clock3, Download, History, LoaderCircle, MoreHorizontal, Play, Plus, RefreshCw, Trash2, UsersRound } from "lucide-react";
import { useServerAuth } from "@/hooks/use-server-auth";
import { useServerAPI } from "@/hooks/use-server-api";
import { LoginModal } from "@/components/LoginModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

interface Session {
  id: string;
  hostName: string;
  hostId: string;
  status: "active" | "paused" | "completed";
  createdAt: number | string;
  stoppedAt?: number | string;
  startTime?: number | string;
  lateThreshold?: number | string;
  formSchema: Array<{ id: string; label: string; type: string }>;
}
interface Checkin {
  id: string;
  clientName: string;
  timestamp: number | string;
  status: "present" | "late";
  data?: Record<string, unknown>;
}

export default function SessionsPage() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user } = useServerAuth();
  const { get: apiGet, post: apiPost, delete: apiDelete } = useServerAPI();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [checkinCounts, setCheckinCounts] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [targetDelete, setTargetDelete] = useState<Session | null>(null);
  const [busyId, setBusyId] = useState("");

  const loadSessions = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);
    setError("");
    try {
      const rows = await apiGet(`/api/sessions?hostId=${encodeURIComponent(user.id)}`);
      const valid = (Array.isArray(rows) ? rows : []).filter((s: Session | null): s is Session => !!s?.id)
        .sort((a: Session, b: Session) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setSessions(valid);
      const counts = await Promise.all(valid.map(async (s: Session) => {
        try {
          const data = await apiGet(`/api/checkins/${s.id}`);
          return [s.id, Array.isArray(data) ? data.length : 0] as const;
        } catch {
          return [s.id, 0] as const;
        }
      }));
      setCheckinCounts(Object.fromEntries(counts));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't load your session history.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, apiGet]);

  useEffect(() => { if (isAuthenticated && user) void loadSessions(); }, [isAuthenticated, user, loadSessions]);

  const activeSessions = sessions.filter(s => s.status === "active" || s.status === "paused");
  const completedSessions = sessions.filter(s => s.status === "completed");
  const visibleSessions = useMemo(() => sessions.filter(s => activeTab === "all" || (activeTab === "active" ? s.status !== "completed" : s.status === "completed")), [sessions, activeTab]);

  const removeSession = async () => {
    if (!targetDelete) return;
    setBusyId(targetDelete.id);
    try {
      await apiDelete(`/api/sessions/${targetDelete.id}`);
      setSessions(current => current.filter(s => s.id !== targetDelete.id));
      setTargetDelete(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Session could not be deleted.");
    } finally {
      setBusyId("");
    }
  };

  const restartSession = async (session: Session) => {
    setBusyId(session.id);
    try {
      const payload = {
        ...session, id: undefined, hostId: user?.id, status: "active" as const,
        createdAt: Date.now(), stoppedAt: undefined,
      };
      const created = await apiPost("/api/sessions", { session: payload });
      if (!created?.id) throw new Error("The session was created, but no session ID was returned.");
      setLocation(`/host?session=${encodeURIComponent(created.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create a new session from this one.");
    } finally {
      setBusyId("");
    }
  };

  const exportSession = async (session: Session) => {
    setBusyId(session.id);
    try {
      const data = await apiGet(`/api/checkins/${session.id}`);
      const rows: Checkin[] = Array.isArray(data) ? data : [];
      if (!rows.length) {
        setError("There are no check-ins to export for this session yet.");
        return;
      }
      const columns = ["Name", "Status", "Check-in time", ...(session.formSchema || []).filter(f => f.type !== "face_id").map(f => f.label)];
      const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
      const csv = [columns.map(quote).join(","), ...rows.map(row => [
        row.clientName, row.status, format(new Date(row.timestamp), "yyyy-MM-dd HH:mm:ss"),
        ...(session.formSchema || []).filter(f => f.type !== "face_id").map(f => row.data?.[f.label] ?? ""),
      ].map(quote).join(","))].join("\r\n");
      const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `attendsync-${session.id}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't export this session.");
    } finally {
      setBusyId("");
    }
  };

  if (!isAuthenticated) return <LoginModal />;

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="border-b border-border bg-card/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2 rounded-md text-sm font-bold text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> AttendSync</Link>
          <Link href="/host" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90" data-testid="link-new-session"><Plus className="h-4 w-4" /> New session</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div><p className="font-data text-[11px] uppercase tracking-[.18em] text-primary">Organizer workspace</p><h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.05em] sm:text-5xl">Session history</h1><p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">Your hosted sessions and the check-ins recorded for each. A check-in count is not an expected class roster.</p></div>
          <Button variant="outline" onClick={() => void loadSessions()} disabled={isLoading} className="gap-2 self-start sm:self-auto"><RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} /> Refresh</Button>
        </div>

        <div className="mb-8 grid gap-3 sm:grid-cols-3">
          {[
            { label: "All sessions", count: sessions.length, icon: History, note: "Hosted by your account" },
            { label: "In progress", count: activeSessions.length, icon: Clock3, note: "Active or paused" },
            { label: "Completed", count: completedSessions.length, icon: CalendarDays, note: "Available in history" },
          ].map((stat) => <Card key={stat.label} className="border-border/80 shadow-none"><CardContent className="flex items-center gap-4 p-5"><div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><stat.icon className="h-5 w-5" /></div><div className="flex-1"><p className="text-xs font-semibold text-muted-foreground">{stat.label}</p><p className="font-display text-3xl font-extrabold">{stat.count}</p></div><span className="hidden text-right text-[11px] text-muted-foreground sm:block">{stat.note}</span></CardContent></Card>)}
        </div>

        {error && <div role="alert" className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span className="flex items-center gap-2"><CircleAlert className="h-4 w-4 shrink-0" />{error}</span><Button variant="ghost" size="sm" onClick={() => setError("")}>Dismiss</Button></div>}

        <Card className="overflow-hidden border-border/80 shadow-sm">
          <div className="flex flex-col gap-4 border-b border-border px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div><h2 className="font-display text-xl font-extrabold">Your register</h2><p className="mt-1 text-xs text-muted-foreground">Latest session first</p></div>
            <Tabs value={activeTab} onValueChange={setActiveTab}><TabsList className="h-10 bg-muted/70"><TabsTrigger value="all">All <span className="ml-1 opacity-60">{sessions.length}</span></TabsTrigger><TabsTrigger value="active">In progress <span className="ml-1 opacity-60">{activeSessions.length}</span></TabsTrigger><TabsTrigger value="completed">Completed <span className="ml-1 opacity-60">{completedSessions.length}</span></TabsTrigger></TabsList></Tabs>
          </div>
          <CardContent className="p-0">
            {isLoading ? <div className="space-y-3 p-5 sm:p-7" aria-label="Loading session history">{[0, 1, 2].map(i => <div key={i} className="flex animate-pulse items-center gap-4 rounded-xl border border-border/60 p-5"><div className="h-10 w-10 rounded-xl bg-muted" /><div className="flex-1 space-y-2"><div className="h-4 w-1/3 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div></div>)}</div>
              : visibleSessions.length === 0 ? <div className="px-6 py-16 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary"><CalendarDays className="h-6 w-6" /></div><h3 className="mt-4 font-display text-xl font-extrabold">{sessions.length ? "Nothing in this view" : "Your register starts here"}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{sessions.length ? "Choose another filter to see a different set of sessions." : "Create a session when you're ready to take attendance. Session history appears here after it is saved."}</p><Link href={sessions.length ? "/sessions" : "/host"} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground">{sessions.length ? "View all sessions" : "Set up a session"} <ArrowRight className="h-4 w-4" /></Link></div>
              : <div className="divide-y divide-border/70">
                {visibleSessions.map(session => <article key={session.id} className="flex flex-col gap-4 px-5 py-5 transition hover:bg-muted/30 sm:flex-row sm:items-center sm:px-7" data-testid={`session-row-${session.id}`}>
                  <div className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${session.status === "active" ? "bg-primary" : session.status === "paused" ? "bg-accent" : "bg-muted-foreground/40"}`} />
                  <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-display text-lg font-extrabold">{session.hostName || "Untitled session"}</h3><Badge variant={session.status === "active" ? "default" : session.status === "paused" ? "secondary" : "outline"} className="capitalize">{session.status}</Badge></div><div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{format(new Date(session.createdAt), "MMM d, yyyy · h:mm a")}</span><span className="inline-flex items-center gap-1.5"><UsersRound className="h-3.5 w-3.5" />{checkinCounts[session.id] ?? 0} recorded check-ins</span><span className="font-data text-[10px]">ID {session.id}</span></div></div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <Button variant="outline" size="sm" onClick={() => void exportSession(session)} disabled={busyId === session.id} className="gap-2">{busyId === session.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}<span className="hidden sm:inline">Export CSV</span></Button>
                    {(session.status === "active" || session.status === "paused") ? <Button size="sm" onClick={() => setLocation(`/host?session=${encodeURIComponent(session.id)}`)} className="gap-2"><Play className="h-4 w-4" />Open</Button> : <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${session.hostName}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => void restartSession(session)} disabled={busyId === session.id}><RefreshCw className="mr-2 h-4 w-4" />Start similar session</DropdownMenuItem><DropdownMenuItem onClick={() => setTargetDelete(session)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete session</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
                  </div>
                </article>)}
              </div>}
          </CardContent>
        </Card>
        <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> Attendance and punctuality percentages are not shown here: the current data does not include an expected participant roster for each session.</p>
      </main>
      <AlertDialog open={!!targetDelete} onOpenChange={open => !open && setTargetDelete(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this session?</AlertDialogTitle><AlertDialogDescription>This removes “{targetDelete?.hostName}” from the session history. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep session</AlertDialogCancel><AlertDialogAction onClick={() => void removeSession()} disabled={!!busyId} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete session</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}
