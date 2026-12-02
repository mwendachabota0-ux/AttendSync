import { useEffect, useState, useCallback } from "react";

export interface DiscoveredSession {
  id: string;
  hostName: string;
  status: "active" | "paused";
  startTime?: number;
  createdAt?: number;
  useBiometrics?: boolean;
  requireProfilePicture?: boolean;
}

export function useSessionDiscovery(enabled: boolean = true, scanInterval: number = 2000) {
  const [sessions, setSessions] = useState<DiscoveredSession[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scanForSessions = useCallback(async () => {
    if (!enabled) return;

    try {
      setIsScanning(true);
      const res = await fetch("/api/sessions/available");
      const data = await res.json();
      
      if (data.sessions && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
        setError(null);
      } else {
        setSessions([]);
      }
    } catch (err) {
      console.error("Failed to scan for sessions:", err);
      setError(err instanceof Error ? err.message : "Failed to scan network");
      setSessions([]);
    } finally {
      setIsScanning(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    // Scan immediately on mount
    scanForSessions();

    // Set up interval for continuous scanning
    const interval = setInterval(() => {
      scanForSessions();
    }, scanInterval);

    return () => clearInterval(interval);
  }, [enabled, scanInterval, scanForSessions]);

  return {
    sessions,
    isScanning,
    error,
    rescan: scanForSessions
  };
}
