import { useState, useEffect, useCallback } from "react";

// --- Utility Functions ---
// Generate a 32-character random ID for sessions
function generateSessionId(): string {
  return Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
}

// Get session ID from URL query params
function getSessionIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return params.get("session");
}

// --- Storage Keys ---
const SESSION_KEY = "attend_sync_session";
const SUBMISSIONS_KEY = "attend_sync_submissions";
const CHAT_KEY = "attend_sync_chat";
const REGISTERED_FACES_KEY = "attend_sync_faces";
const MASTER_REGISTRY_KEY = "attend_sync_master_registry";

// --- Types ---
interface SessionData {
  id: string;
  hostName: string;
  status: "active" | "paused" | "completed";
  formSchema: FormField[];
  connectedClients: string[];
  startTime?: number;
  lateThreshold?: number;
  requireProfilePicture?: boolean;
  allowAvatars?: boolean;
  createdAt: number;
  stoppedAt?: number;
}

interface Submission {
  id: string;
  clientId: string;
  clientName: string;
  timestamp: number;
  data: Record<string, any>;
  photo?: string;
  faceVerified?: boolean;
  status: "present" | "late";
  manualOverride?: boolean;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  content: string;
  timestamp: number;
}

interface RegisteredFace {
  id?: string;
  clientId?: string;
  clientName?: string;
  credentialId?: string;
  publicKey?: string;
  photo?: string;
  transports?: string[];
  timestamp: number;
}

interface FormField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  optional?: boolean;
  unique?: boolean;
  options?: string[];
}

// --- Storage Helpers ---
function getStorageItem<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function setStorageItem(key: string, value: any): void {
  let stringified = "";
  try {
    stringified = JSON.stringify(value);
    localStorage.setItem(key, stringified);
  } catch (e: any) {
    // Handle quota exceeded - clear old data
    if (e.name === 'QuotaExceededError') {
      if (key === CHAT_KEY) {
        const existing = getStorageItem(CHAT_KEY, []);
        const reasonableTrim = existing.slice(-100);
        try {
          localStorage.setItem(key, JSON.stringify(reasonableTrim));
        } catch (innerError) {
          // If 100 is too many, try 20
          const emergencyTrim = existing.slice(-20);
          try {
            localStorage.setItem(key, JSON.stringify(emergencyTrim));
          } catch (lastResort) {
            localStorage.removeItem(key);
          }
        }
      } else {
        // For other keys, just try to clear space
        localStorage.removeItem(CHAT_KEY);
        localStorage.removeItem(REGISTERED_FACES_KEY); // Clear faces if needed as they are likely large
        try {
          localStorage.setItem(key, stringified);
        } catch (finalError) {
          console.error("Critical: Could not save data even after clearing chat and faces", finalError);
        }
      }
    }
  }

  window.dispatchEvent(new CustomEvent('attend_sync_network_update', { 
    detail: { key, timestamp: Date.now() } 
  }));
}

// --- Hook for Real-time Sync ---
function useNetworkSync(keys: string[], callback: () => void) {
  useEffect(() => {
    const handler = (e: any) => {
      if (e.detail && keys.includes(e.detail.key)) {
        callback();
      }
    };
    window.addEventListener('attend_sync_network_update', handler);
    return () => window.removeEventListener('attend_sync_network_update', handler);
  }, [keys, callback]);
}

// --- Host Hook ---

export function useHostSession() {
  const [session, setSession] = useState<SessionData | null>(() => getStorageItem(SESSION_KEY, null));
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [registeredFaces, setRegisteredFaces] = useState<RegisteredFace[]>([]);

  const syncData = useCallback(() => {
    setSubmissions(getStorageItem(SUBMISSIONS_KEY, []));
    setMessages(getStorageItem(CHAT_KEY, []));
    setRegisteredFaces(getStorageItem(REGISTERED_FACES_KEY, []));
  }, []);

  useNetworkSync([SUBMISSIONS_KEY, CHAT_KEY, REGISTERED_FACES_KEY], syncData);

  // Initialize Session
  const startSession = useCallback((hostName: string, formSchema: FormField[], startTime?: number, lateThreshold?: number, options?: { requireProfilePicture?: boolean, allowAvatars?: boolean }) => {
    const newSession: SessionData = {
      id: generateSessionId(),
      hostName,
      status: "active",
      formSchema,
      connectedClients: [],
      startTime,
      lateThreshold,
      createdAt: Date.now(),
      ...options
    };
    
    setStorageItem(SESSION_KEY, newSession);
    setStorageItem(SUBMISSIONS_KEY, []); 
    setStorageItem(CHAT_KEY, []);
    setSession(newSession);
  }, []);

  const sendMessage = useCallback((content: string, senderPhoto?: string) => {
    if (!session) return;
    const newMessage: ChatMessage = {
      id: Math.random().toString(36).substring(7),
      senderId: "host",
      senderName: session.hostName,
      senderPhoto,
      content,
      timestamp: Date.now(),
    };
    const existing = getStorageItem(CHAT_KEY, []);
    setStorageItem(CHAT_KEY, [...existing, newMessage]);
  }, [session]);

  const updateSubmissionStatus = useCallback((submissionId: string, status: "present" | "late", manualOverride: boolean = false) => {
    const existing = getStorageItem(SUBMISSIONS_KEY, []);
    const updated = existing.map((s: Submission) => 
      s.id === submissionId ? { ...s, status, manualOverride } : s
    );
    setStorageItem(SUBMISSIONS_KEY, updated);
    setSubmissions(updated);
  }, []);

  // Poll for changes
  useEffect(() => {
    if (!session) return;

    const interval = setInterval(() => {
      setSubmissions(getStorageItem(SUBMISSIONS_KEY, []));
      setMessages(getStorageItem(CHAT_KEY, []));
      setRegisteredFaces(getStorageItem(REGISTERED_FACES_KEY, []));
    }, 1000);

    return () => clearInterval(interval);
  }, [session]);

  const generateAnalytics = useCallback((clientId: string) => {
    const allSubmissions = getStorageItem(SUBMISSIONS_KEY, []);
    const clientSubs = allSubmissions.filter((s: Submission) => s.clientId === clientId);
    
    const present = clientSubs.length;
    const biometric = clientSubs.filter((s: Submission) => s.faceVerified).length;
    const late = clientSubs.filter((s: Submission) => s.status === "late").length;
    
    return {
      attendanceRate: 0,
      biometricSuccess: 0,
      lateRate: 0,
      totalPresent: present,
      history: clientSubs.map((s: Submission) => ({
        date: new Date(s.timestamp).toLocaleDateString(),
        status: s.status,
        verified: s.faceVerified
      }))
    };
  }, []);

  const pauseSession = useCallback(() => {
    const sess = getStorageItem<SessionData | null>(SESSION_KEY, null);
    if (sess) {
      const updated: SessionData = { ...sess, status: "paused" as const };
      setStorageItem(SESSION_KEY, updated);
      setSession(updated);
    }
  }, []);

  const resumeSession = useCallback(() => {
    const sess = getStorageItem<SessionData | null>(SESSION_KEY, null);
    if (sess) {
      const updated: SessionData = { ...sess, status: "active" as const };
      setStorageItem(SESSION_KEY, updated);
      setSession(updated);
    }
  }, []);

  // Close Session - Saves to history and clears current session
  const stopSession = useCallback(() => {
    const sess = getStorageItem<SessionData | null>(SESSION_KEY, null);
    if (sess) {
      const completed: SessionData = { ...sess, status: "completed" as const, stoppedAt: Date.now() };
      
      // Save to session history
      const history = getStorageItem<SessionData[]>("attend_sync_session_history", []);
      setStorageItem("attend_sync_session_history", [...history, completed]);
    }
    
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }, []);

  return { session, submissions, messages, registeredFaces, startSession, stopSession, pauseSession, resumeSession, sendMessage, updateSubmissionStatus, generateAnalytics };
}

// --- Client Hook ---

export function useClientSession() {
  const [availableSession, setAvailableSession] = useState<SessionData | null>(null);
  const [isConnected, setIsConnected] = useState(() => localStorage.getItem("client_connected") === "true");
  const [clientId] = useState(() => localStorage.getItem("client_id") || generateSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  useEffect(() => {
    localStorage.setItem("client_id", clientId);
  }, [clientId]);

  const syncData = useCallback(() => {
    const expectedSessionId = getSessionIdFromUrl();
    
    // First try localStorage (for same-origin)
    let sess = getStorageItem<SessionData | null>(SESSION_KEY, null);
    
    // If not found in localStorage, try fetching from API (for remote clients)
    if (!sess) {
      fetch("/api/session/active")
        .then(res => res.json())
        .then(data => {
          if (data.session && (data.session.status === "active" || data.session.status === "paused")) {
            // Validate session ID from URL matches the active session
            if (expectedSessionId && data.session.id !== expectedSessionId) {
              // Session ID in URL doesn't match active session - this is an old/invalid link
              setAvailableSession(null);
              setIsConnected(false);
              localStorage.setItem("client_connected", "false");
              return;
            }
            
            setAvailableSession(data.session);
            setIsConnected(true);
            localStorage.setItem("client_connected", "true");
          } else {
            setAvailableSession(null);
            setIsConnected(false);
            localStorage.setItem("client_connected", "false");
          }
        })
        .catch(() => {
          setAvailableSession(null);
          setIsConnected(false);
          localStorage.setItem("client_connected", "false");
        });
    } else if (sess && (sess.status === "active" || sess.status === "paused")) {
      // Validate session ID from URL matches localStorage session
      if (expectedSessionId && sess.id !== expectedSessionId) {
        // Session ID in URL doesn't match - this is an old/invalid link
        setAvailableSession(null);
        setIsConnected(false);
        localStorage.setItem("client_connected", "false");
      } else {
        setAvailableSession(sess);
      }
    } else {
      setAvailableSession(null);
      setIsConnected(false);
      localStorage.setItem("client_connected", "false");
    }
    
    setMessages(getStorageItem<ChatMessage[]>(CHAT_KEY, []));
    setSubmissions(getStorageItem<Submission[]>(SUBMISSIONS_KEY, []));
  }, []);

  useNetworkSync([SESSION_KEY, CHAT_KEY, SUBMISSIONS_KEY], syncData);

  // Initial scan
  useEffect(() => {
    syncData();
  }, [syncData]);

  const connect = () => {
    if (availableSession) {
      setIsConnected(true);
      localStorage.setItem("client_connected", "true");
    }
  };

  const registerFace = (name: string, photo: string) => {
    const newFace: RegisteredFace = {
      id: Math.random().toString(36).substring(7),
      clientName: name,
      photo,
      timestamp: Date.now()
    };
    const existing = getStorageItem<RegisteredFace[]>(REGISTERED_FACES_KEY, []);
    setStorageItem(REGISTERED_FACES_KEY, [...existing, newFace]);
    return newFace;
  };

  const verifyFace = useCallback((photo: string) => {
    // Advanced simulation: Check against master registry
    const masterRegistry = getStorageItem<RegisteredFace[]>(MASTER_REGISTRY_KEY, []);
    const match = masterRegistry.find((p: RegisteredFace) => p.photo === photo);
    
    if (match) return match;

    // Fallback to simple face registration matching
    const registered = getStorageItem<RegisteredFace[]>(REGISTERED_FACES_KEY, []);
    return registered.find((f: RegisteredFace) => f.photo === photo) || null;
  }, []);

  const validateSessionJoin = useCallback(() => {
    if (!availableSession) return { canJoin: false, reason: "No active session" };
    if (availableSession.status !== "active") return { canJoin: false, reason: "Session closed" };
    
    return { canJoin: true };
  }, [availableSession]);

  const sendMessage = (content: string, clientName: string, senderPhoto?: string) => {
    const newMessage: ChatMessage = {
      id: Math.random().toString(36).substring(7),
      senderId: clientId,
      senderName: clientName,
      senderPhoto,
      content,
      timestamp: Date.now(),
    };
    const existing = getStorageItem(CHAT_KEY, []);
    setStorageItem(CHAT_KEY, [...existing, newMessage]);
  };

  const submitData = (data: Record<string, any>, clientName: string, faceVerified: boolean = false, photo?: string) => {
    if (!availableSession) return;

    const timestamp = Date.now();
    let status: "present" | "late" = "present";
    
    if (availableSession.startTime && availableSession.lateThreshold) {
      const lateTime = availableSession.startTime + (availableSession.lateThreshold * 60000);
      if (timestamp > lateTime) {
        status = "late";
      }
    }

    const newSubmission: Submission = {
      id: Math.random().toString(36).substring(7),
      clientId,
      clientName,
      timestamp,
      data,
      photo,
      faceVerified,
      status
    };

    const existing = getStorageItem(SUBMISSIONS_KEY, []);
    setStorageItem(SUBMISSIONS_KEY, [...existing, newSubmission]);
  };

  return { availableSession, isConnected, clientId, messages, connect, submitData, sendMessage, registerFace, verifyFace, submissions, validateSessionJoin, syncData };
}

export function useNetworkMock() {
  return useClientSession();
}
