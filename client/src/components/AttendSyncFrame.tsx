import type { ReactNode } from "react";
import { BookOpenCheck, CalendarDays, ClipboardCheck, History, House } from "lucide-react";
import { Link, useLocation } from "wouter";

const links = [
  { href: "/", label: "Overview", icon: House },
  { href: "/host", label: "Host", icon: ClipboardCheck },
  { href: "/classes", label: "Classes", icon: CalendarDays },
  { href: "/sessions", label: "History", icon: History },
];

export function AttendSyncFrame({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex min-h-[68px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-7">
          <Link href="/" aria-label="AttendSync overview" className="flex shrink-0 items-center gap-2.5" data-testid="link-brand">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground"><BookOpenCheck className="h-[18px] w-[18px]" /></span>
            <span className="font-display text-[17px] font-extrabold tracking-[-.045em]">Attend<span className="text-primary">Sync</span></span>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-1 overflow-x-auto">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} data-testid={`nav-${label.toLowerCase()}`} aria-current={location === href ? "page" : undefined}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors sm:px-3.5 sm:text-sm ${location === href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <Icon className="h-4 w-4" /><span className="hidden min-[430px]:inline">{label}</span>
              </Link>
            ))}
            <Link href="/client" data-testid="nav-attendee" aria-current={location === "/client" ? "page" : undefined}
              className={`ml-1 inline-flex min-h-10 shrink-0 items-center rounded-lg border border-border px-3 text-xs font-bold transition-colors sm:px-3.5 sm:text-sm ${location === "/client" ? "bg-accent/15 text-foreground" : "bg-card text-foreground hover:border-primary/40 hover:bg-primary/5"}`}>
              Join
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mx-auto flex max-w-[1320px] flex-col gap-1 border-t border-border/70 px-4 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <span>AttendSync <span className="mx-1 text-accent">/</span> A clear register for each session.</span>
        <span>Attendance is a record of check-ins, not proof of physical presence.</span>
      </footer>
    </div>
  );
}
