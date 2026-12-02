import type { ReactNode } from "react";
import { CalendarCheck2 } from "lucide-react";
import { Link, useLocation } from "wouter";

function Brand({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="AttendSync" className="flex items-center gap-2.5" data-testid="link-brand">
      <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">
        <CalendarCheck2 className="h-4 w-4" />
      </span>
      <span className="font-display text-base font-extrabold tracking-[-.04em]">AttendSync</span>
    </Link>
  );
}

export function AttendSyncFrame({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const publicRoute = location.startsWith("/client");
  const brandHref = publicRoute ? `/client${window.location.search}` : "/host";
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/90 bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Brand href={brandHref} />
          {!publicRoute && location.startsWith("/host") && <Link href="/host" aria-current={location === "/host" ? "page" : undefined} className={`min-h-9 rounded-md px-3 py-2 text-sm ${location === "/host" ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted"}`} data-testid="nav-sessions">Sessions</Link>}
          {publicRoute && <span className="text-xs font-medium tracking-wide text-muted-foreground">NO ATTENDEE ACCOUNT</span>}
        </div>
      </header>
      <div className="min-h-[calc(100dvh-57px)]">
        {children}
      </div>
      {!location.startsWith("/projector") && <footer className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground">AttendSync <span className="mx-1 text-border">/</span> private by session</footer>}
    </div>
  );
}
