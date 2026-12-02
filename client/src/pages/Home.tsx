import { ArrowRight, BookOpenCheck, CalendarClock, Check, ClipboardList, History, QrCode, UsersRound } from "lucide-react";
import { Link } from "wouter";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { useServerAuth } from "@/hooks/use-server-auth";

const registerRows = [
  { title: "Present", detail: "Within the late grace period", mark: "ON TIME", tone: "text-primary bg-primary/10" },
  { title: "Late", detail: "Arrival after the threshold", mark: "LATE", tone: "text-accent-foreground bg-accent/20" },
  { title: "Not checked in", detail: "Still expected on the roster", mark: "OPEN", tone: "text-muted-foreground bg-muted" },
  { title: "Absent", detail: "Session closed, no check-in", mark: "CLOSED", tone: "text-destructive bg-destructive/10" },
  { title: "Excused", detail: "Acknowledged absence", mark: "EXCLUDED", tone: "text-primary bg-primary/10" },
];

export default function Home() {
  const { isAuthenticated, user } = useServerAuth();
  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-[1320px] px-4 pb-12 pt-6 sm:px-7 sm:pt-9">
        <section className="relative isolate overflow-hidden rounded-[1.8rem] border border-border bg-card shadow-[0_22px_60px_hsl(var(--foreground)/.045)]">
          <div className="soft-grid absolute inset-0 -z-10 opacity-50" aria-hidden="true" />
          <div className="grid items-center gap-9 px-5 py-7 sm:px-9 sm:py-10 lg:grid-cols-[1.08fr_.92fr] lg:gap-12 lg:px-12 lg:py-12">
            <div className="page-arrive">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-background/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" /> The session register
              </div>
              <p className="mb-3 font-data text-[10px] uppercase tracking-[.17em] text-muted-foreground">For classes, lectures & hosted events</p>
              <h1 className="max-w-3xl font-display text-[clamp(2.7rem,6vw,5.4rem)] font-extrabold leading-[.97] tracking-[-.075em]">
                One meeting.<br /><span className="text-primary">One clear record.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Keep the class and the session distinct. Share a short code, record who checked in, and see when they arrived.</p>
              <div className="mt-7 flex flex-col gap-3 min-[430px]:flex-row">
                <Link href="/host" data-testid="link-host-session" className="group inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-sm transition hover:-translate-y-0.5 hover:bg-primary/90">
                  <ClipboardList className="h-4 w-4" /> Host a session <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href="/client" data-testid="link-join-session" className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl border border-border bg-background/85 px-5 text-sm font-bold transition hover:border-primary/40 hover:bg-card">
                  <QrCode className="h-4 w-4 text-primary" /> Join a session
                </Link>
              </div>
              <p className="mt-4 text-xs leading-5 text-muted-foreground">Attendees join without an account or camera. Session codes and links identify the meeting.</p>
            </div>

            <div className="page-arrive" style={{ animationDelay: "100ms" }}>
              <div className="rounded-2xl border border-border/80 bg-background p-4 shadow-[0_24px_60px_hsl(var(--foreground)/.08)] sm:p-5">
                <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                  <div><p className="font-data text-[9px] uppercase tracking-[.16em] text-muted-foreground">One class / many sessions</p><h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">A register you can read</h2></div>
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 font-data text-[9px] text-primary">SESSION VIEW</span>
                </div>
                <div className="register-paper space-y-2 py-4">
                  {registerRows.map(row => <div key={row.title} className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/90 px-3 py-3" data-testid={`overview-status-${row.title.toLowerCase().replaceAll(" ", "-")}`}>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${row.tone}`}><Check className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold">{row.title}</p><p className="text-xs text-muted-foreground">{row.detail}</p></div>
                    <span className="font-data text-[9px] text-muted-foreground">{row.mark}</span>
                  </div>)}
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground"><BookOpenCheck className="h-4 w-4 shrink-0" /><p className="text-xs font-semibold leading-5">A class is the continuing group. A session is one meeting in that class.</p></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><UsersRound className="h-3.5 w-3.5" /> Account-free attendee flow</span>
                <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" /> Time and rule shown together</span>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-5 grid gap-4 lg:grid-cols-[1.08fr_.92fr]">
          <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-data text-[9px] uppercase tracking-[.16em] text-primary">Your workspace</p><h2 className="mt-1 font-display text-xl font-extrabold">{isAuthenticated ? `Welcome back${user?.username ? `, ${user.username}` : ""}` : "The register, organized"}</h2></div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><BookOpenCheck className="h-5 w-5" /></span>
            </div>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Start a meeting, manage continuing classes, or review previous sessions. Class details and participant rosters in this version are stored in this browser.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/classes" data-testid="link-manage-classes" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-bold transition hover:border-primary/40"><UsersRound className="h-4 w-4 text-primary" /> Manage classes</Link>
              <Link href="/sessions" data-testid="link-session-history" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-bold transition hover:border-primary/40"><History className="h-4 w-4 text-primary" /> Session history</Link>
            </div>
          </article>
          <aside className="rounded-2xl border border-border/70 bg-secondary/50 p-5 sm:p-6">
            <p className="font-data text-[9px] uppercase tracking-[.16em] text-muted-foreground">The flow</p>
            <h2 className="mt-1 font-display text-lg font-extrabold">Three steps, no detours.</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
              {[["01", "Host opens a session"], ["02", "Attendees enter its code"], ["03", "Check-ins appear with a time"]].map(([number, label]) => <div key={number} className="flex items-center gap-3 border-t border-border/70 pt-3 first:border-0 first:pt-0"><span className="font-data text-[10px] text-primary">{number}</span><p className="text-xs font-semibold">{label}</p></div>)}
            </div>
          </aside>
        </section>

        <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-border bg-background/65 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div><p className="font-data text-[9px] uppercase tracking-[.16em] text-muted-foreground">Useful distinction</p><h2 className="mt-1 font-display text-lg font-extrabold">Attendance rates with a visible denominator.</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">The class report uses closed sessions, the active roster saved in this browser, and approved excused absences. It shows the date range and calculation; past roster changes are not versioned yet.</p></div>
          <Link href="/sessions" data-testid="link-home-history" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3.5 text-xs font-bold transition hover:border-primary/40">Review history <ArrowRight className="h-3.5 w-3.5" /></Link>
        </section>
      </main>
    </AttendSyncFrame>
  );
}
