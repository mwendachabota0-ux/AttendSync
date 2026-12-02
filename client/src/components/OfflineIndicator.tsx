import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div role="status" className="fixed left-3 right-3 top-3 z-[100] mx-auto flex max-w-xl items-center justify-center gap-2 rounded-xl border border-accent/40 bg-card px-4 py-3 text-center text-xs font-semibold text-foreground shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0 text-accent" />
      Connection unavailable. Check-in needs a live connection to the session; retry once connected.
    </div>
  );
}
