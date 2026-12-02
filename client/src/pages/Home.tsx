import { Link } from "wouter";
import { ArrowDownRight, ArrowRight, BookOpenCheck, CalendarDays, Check, ClipboardList, Clock3, History, QrCode, UsersRound } from "lucide-react";
import { useServerAuth } from "@/hooks/use-server-auth";

export default function Home() {
  const { isAuthenticated, user } = useServerAuth();

  return (
    <div className="min-h-[100dvh] overflow-hidden bg-background">
      <header className="relative z-10 mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-9">
        <Link href="/" className="flex items-center gap-3 rounded-lg" aria-label="AttendSync home">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground"><BookOpenCheck className="h-5 w-5" /></div>
          <span className="font-display text-lg font-extrabold tracking-tight">Attend<span className="text-primary">Sync</span></span>
        </Link>
        <nav aria-label="Primary navigation" className="flex items-center gap-2">
          {isAuthenticated && <Link href="/sessions" className="rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"><History className="mr-2 inline h-4 w-4" />History</Link>}
          <Link href="/client" className="rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">Attendee check-in <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 sm:px-9">
        <section className="relative grid min-h-[650px] items-center gap-12 pb-16 pt-10 lg:grid-cols-[1.02fr_.98fr] lg:pb-24 lg:pt-12">
          <div className="app-grid absolute inset-x-0 top-0 -z-0 h-[88%] rounded-[2.5rem] opacity-60" aria-hidden="true" />
          <div className="relative z-10 max-w-2xl page-arrive">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/80 px-3.5 py-2 text-xs font-bold uppercase tracking-[.13em] text-primary shadow-sm">
              <span className="h-2 w-2 rounded-full bg-accent" /> Attendance, without the paper trail
            </div>
            <h1 className="font-display text-[clamp(3.4rem,8.5vw,7.4rem)] font-extrabold leading-[.96] tracking-[-.075em]">
              Every session.<br /><span className="text-primary">Clearly</span> accounted for.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground sm:text-xl">
              Set up a class or event, share a check-in link, and keep a live record of who arrived—and when.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/host" className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-[0_12px_32px_hsl(var(--primary)/.18)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_hsl(var(--primary)/.25)]" data-testid="link-host-session">
                <ClipboardList className="h-5 w-5" /> Host a session <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/client" className="inline-flex min-h-14 items-center justify-center gap-3 rounded-xl border border-border bg-card/80 px-6 text-base font-bold text-foreground transition hover:border-primary/40 hover:bg-card" data-testid="link-join-session">
                <QrCode className="h-5 w-5 text-primary" /> Join a session
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Face matching is optional. A standard name-and-details check-in is always available.</p>
          </div>

          <div className="relative z-10 mx-auto w-full max-w-[540px] page-arrive" style={{ animationDelay: "100ms" }}>
            <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full border border-accent/30" aria-hidden="true" />
            <div className="absolute -bottom-10 -left-8 h-40 w-40 rounded-full bg-accent/10" aria-hidden="true" />
            <div className="relative rotate-[1deg] rounded-[1.75rem] border border-border/80 bg-card p-4 shadow-[0_32px_80px_hsl(210_27%_17%/.12)] sm:p-6">
              <div className="flex items-start justify-between border-b border-border pb-5">
                <div>
                  <p className="font-data text-[10px] uppercase tracking-[.2em] text-muted-foreground">Live register / 01</p>
                  <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight">Human Geography</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Room 204 <span className="px-1 text-accent">/</span> Today, 10:00</p>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> LIVE</span>
              </div>
              <div className="grid grid-cols-[1fr_auto] items-end gap-4 py-5">
                <div><p className="font-data text-xs text-muted-foreground">CHECKED IN SO FAR</p><p className="mt-1 font-display text-5xl font-extrabold tracking-[-.06em]">18<span className="text-muted-foreground/40">/</span><span className="text-muted-foreground/70">—</span></p></div>
                <div className="rounded-xl bg-accent/15 px-3 py-2 text-right"><p className="font-data text-[10px] uppercase text-muted-foreground">Late</p><p className="font-display text-xl font-extrabold text-foreground">02</p></div>
              </div>
              <div className="space-y-2">
                {[
                  { name: "Maya Patel", meta: "Student no. 0428", time: "09:52", status: "On time", tint: "bg-primary/10 text-primary", initials: "MP" },
                  { name: "Jonah Reed", meta: "Student no. 0316", time: "10:08", status: "Late", tint: "bg-accent/20 text-foreground", initials: "JR" },
                  { name: "Inez Okafor", meta: "Student no. 0194", time: "09:57", status: "On time", tint: "bg-primary/10 text-primary", initials: "IO" },
                ].map((person, i) => (
                  <div key={person.name} className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 px-3 py-3" style={{ animationDelay: `${i * 80}ms` }}>
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary font-data text-xs font-medium text-foreground">{person.initials}</div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{person.name}</p><p className="truncate text-xs text-muted-foreground">{person.meta}</p></div>
                    <div className="text-right"><p className="font-data text-xs">{person.time}</p><p className={`mt-1 text-[10px] font-bold ${person.status === "Late" ? "text-accent" : "text-primary"}`}>{person.status}</p></div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-primary-foreground">
                <span className="flex items-center gap-2 text-sm font-bold"><UsersRound className="h-4 w-4" /> Roster updates as check-ins arrive</span><ArrowDownRight className="h-4 w-4" />
              </div>
            </div>
            <div className="absolute -bottom-6 right-5 flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-accent/20 text-foreground"><Check className="h-4 w-4" /></div>
              <div><p className="text-xs font-bold">Simple check-in</p><p className="text-[10px] text-muted-foreground">No camera required</p></div>
            </div>
          </div>
        </section>

        <section className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3">
          <div className="bg-card px-6 py-7 sm:px-8"><div className="mb-6 flex items-center justify-between"><span className="font-data text-xs text-muted-foreground">01 / SET THE SESSION</span><CalendarDays className="h-5 w-5 text-primary" /></div><h2 className="font-display text-xl font-extrabold">A clear starting point.</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Name the meeting, set the start time and choose the grace period for late arrivals.</p></div>
          <div className="bg-card px-6 py-7 sm:px-8"><div className="mb-6 flex items-center justify-between"><span className="font-data text-xs text-muted-foreground">02 / SHARE THE DOOR</span><QrCode className="h-5 w-5 text-primary" /></div><h2 className="font-display text-xl font-extrabold">One link to the right room.</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Share a session-specific link or QR. Attendees see the session name before they check in.</p></div>
          <div className="bg-card px-6 py-7 sm:px-8"><div className="mb-6 flex items-center justify-between"><span className="font-data text-xs text-muted-foreground">03 / KEEP THE RECORD</span><Clock3 className="h-5 w-5 text-primary" /></div><h2 className="font-display text-xl font-extrabold">Time and status, together.</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Follow arrivals live, review completed sessions, and export the records the system actually has.</p></div>
        </section>

        {isAuthenticated && <section className="my-8 flex flex-col justify-between gap-5 rounded-2xl bg-primary px-6 py-6 text-primary-foreground sm:flex-row sm:items-center sm:px-8">
          <div><p className="font-data text-[10px] uppercase tracking-[.18em] opacity-70">Welcome back{user?.username ? `, ${user.username}` : ""}</p><h2 className="mt-1 font-display text-2xl font-extrabold">Pick up where you left off.</h2><p className="mt-1 text-sm opacity-75">Review the sessions you've hosted.</p></div>
          <Link href="/sessions" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-background px-5 text-sm font-bold text-foreground transition hover:bg-background/90" data-testid="link-session-history">Open session history <ArrowRight className="h-4 w-4" /></Link>
        </section>}
      </main>
      <footer className="mx-auto mt-14 flex max-w-[1440px] items-center justify-between border-t border-border px-5 py-6 text-xs text-muted-foreground sm:px-9">
        <span>AttendSync <span className="mx-2 text-accent">/</span> The attendance register, rethought.</span><Link href="/client" className="font-semibold text-foreground hover:text-primary">Attendee check-in</Link>
      </footer>
    </div>
  );
}
