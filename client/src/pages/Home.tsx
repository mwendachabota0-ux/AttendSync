import { useEffect } from "react";
import { useLocation } from "wouter";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { LoginModal } from "@/components/LoginModal";
import { useServerAuth } from "@/hooks/use-server-auth";

export default function Home() {
  const { isAuthenticated, isLoading } = useServerAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (isAuthenticated) setLocation("/host");
  }, [isAuthenticated, setLocation]);

  if (isLoading) return <AttendSyncFrame><main className="mx-auto max-w-md px-4 py-16"><div className="h-8 w-40 animate-pulse rounded bg-muted" /><div className="mt-5 h-48 animate-pulse rounded-lg bg-muted" /></main></AttendSyncFrame>;
  if (isAuthenticated) return <AttendSyncFrame><main className="mx-auto max-w-md px-4 py-16" role="status">Opening your sessions…</main></AttendSyncFrame>;

  return (
    <AttendSyncFrame>
      <main className="page-arrive mx-auto max-w-md px-4 py-12 sm:py-20" data-testid="page-entry">
        <header className="mb-7">
          <p className="text-sm font-semibold text-primary">Host workspace</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Sign in to AttendSync</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Create and manage recurring sessions. Attendees join from a shared link without an account.</p>
        </header>
        <LoginModal />
        <p className="mt-5 text-center text-xs text-muted-foreground">Joining a session? <a href="/client" className="font-semibold text-primary underline-offset-4 hover:underline" data-testid="link-entry-attendee">Open attendee check-in</a></p>
      </main>
    </AttendSyncFrame>
  );
}
