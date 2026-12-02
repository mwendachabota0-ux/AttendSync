import type { ReactNode } from "react";
import { BookOpenCheck, CalendarDays, ClipboardCheck, History, House, MoveUpRight } from "lucide-react";
import { Link, useLocation } from "wouter";

const links = [
  { href: "/", label: "Overview", icon: House },
  { href: "/host", label: "Host", icon: ClipboardCheck },
  { href: "/classes", label: "Classes", icon: CalendarDays },
  { href: "/sessions", label: "History", icon: History },
];

function Brand() {
  return (
    <Link href="/" aria-label="AttendSync overview" className="group flex items-center gap-3" data-testid="link-brand">
      <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-primary text-primary-foreground shadow-sm transition-transform group-hover:-rotate-3">
        <BookOpenCheck className="h-[19px] w-[19px]" />
      </span>
      <span className="font-display text-[18px] font-extrabold tracking-[-.055em]">Attend<span className="text-primary">Sync</span></span>
    </Link>
  );
}

export function AttendSyncFrame({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Brand />
          <Link href="/client" data-testid="nav-attendee-mobile" aria-current={location === "/client" ? "page" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition-colors ${location === "/client" ? "bg-accent/20 text-foreground" : "border border-border bg-card hover:border-primary/40"}`}>
            Join <MoveUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <nav aria-label="Main navigation" className="mx-auto mt-3 flex max-w-3xl gap-1 overflow-x-auto pb-0.5">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} data-testid={`nav-${label.toLowerCase()}`} aria-current={location === href ? "page" : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors ${location === href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
              <Icon className="h-3.5 w-3.5" /><span>{label}</span>
            </Link>
          ))}
        </nav>
      </header>

      <div className="mx-auto flex min-h-[100dvh] max-w-[1600px]">
        <aside className="sticky top-0 hidden h-[100dvh] w-[250px] shrink-0 flex-col border-r border-border/80 bg-sidebar px-5 py-6 md:flex" aria-label="Workspace">
          <Brand />
          <div className="mb-3 mt-11 px-3 font-data text-[9px] font-medium uppercase tracking-[.18em] text-muted-foreground">Your register</div>
          <nav aria-label="Main navigation" className="space-y-1">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} data-testid={`nav-${label.toLowerCase()}`} aria-current={location === href ? "page" : undefined}
                className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${location === href ? "bg-sidebar-primary/10 text-sidebar-primary" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"}`}>
                <Icon className="h-[17px] w-[17px]" /><span>{label}</span>
                {location === href && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
              </Link>
            ))}
          </nav>

          <div className="mt-7 rounded-2xl border border-sidebar-border bg-background/65 p-4">
            <p className="font-data text-[9px] uppercase tracking-[.16em] text-primary">For attendees</p>
            <p className="mt-2 font-display text-base font-extrabold leading-5">A short route in.</p>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">Join the right meeting with its code or link. No account needed.</p>
            <Link href="/client" data-testid="nav-attendee" aria-current={location === "/client" ? "page" : undefined}
              className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:bg-primary/90">
              Join a session <MoveUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-auto border-t border-sidebar-border pt-4">
            <p className="font-data text-[9px] uppercase tracking-[.16em] text-muted-foreground">AttendSync / Register</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">One meeting at a time. A clear record of every check-in.</p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="hidden h-[62px] items-center justify-between border-b border-border/70 px-7 lg:flex">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-data uppercase tracking-[.13em]">AttendSync</span>
              <span className="text-accent">/</span>
              <span className="font-semibold text-foreground">{links.find(item => item.href === location)?.label || (location === "/client" ? "Join a session" : "Workspace")}</span>
            </div>
            <p className="font-data text-[9px] uppercase tracking-[.14em] text-muted-foreground">Session by session</p>
          </div>
          <div className="flex-1">{children}</div>
          <footer className="mx-auto flex w-full max-w-[1320px] flex-col gap-1 border-t border-border/70 px-4 py-5 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <span>AttendSync <span className="mx-1 text-accent">/</span> A clear register for each session.</span>
            <span>Check-ins are recorded with the session’s timing rules.</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
