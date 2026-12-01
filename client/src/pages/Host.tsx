import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { useWebSocket } from "@/hooks/use-websocket";
import { useServerAuth } from "@/hooks/use-server-auth";
import { useServerAPI } from "@/hooks/use-server-api";
import { LoginModal } from "@/components/LoginModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { History, ExternalLink, Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { 
  Wifi, 
  Users, 
  FileText, 
  Plus, 
  Trash2, 
  Activity, 
  ShieldCheck, 
  Play, 
  StopCircle,
  MessageSquare,
  Send,
  Download,
  Home as HomeIcon,
  ChevronLeft,
  LogOut,
  ScanFace,
  UserCheck,
  BarChart3,
  PieChart,
  TrendingUp,
  AlertCircle,
  FileSpreadsheet,
  Calendar,
  Clock,
  ChevronRight,
  ArrowUpRight,
  Target,
  Share2,
  QrCode,
  Link as LinkIcon,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Fingerprint,
  X
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { useLocation } from "wouter";
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel } from "docx";
import { useServerConfig } from "@/lib/config-service";
import { PortDetector } from "@/components/PortDetector";
import { cn } from "@/lib/utils";

type FormField = {
  id: string;
  label: string;
  type: "text" | "number" | "email" | "textarea" | "face_id" | "select";
  required?: boolean;
  optional?: boolean;
  unique?: boolean;
  options?: string[];
};

export default function HostDashboard() {
  const [, setLocation] = useLocation();
  const [showSessionConfirm, setShowSessionConfirm] = useState(false);
  // TODO: Replace with real API hooks using React Query
  // const { data: session } = useQuery(...)
  
  // State Hooks (Must be at the top)
  const [hostName, setHostName] = useState("Local Check-in PC");
  const [startTime, setStartTime] = useState(format(new Date(), "HH:mm"));
  const [autoStartTime, setAutoStartTime] = useState(true);
  const [lateThreshold, setLateThreshold] = useState("15");
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<FormField["type"]>("text");
  const [chatInput, setChatInput] = useState("");
  const [useBiometrics, setUseBiometrics] = useState(true);
  const [requireProfilePicture, setRequireProfilePicture] = useState(true);
  const [allowAvatars, setAllowAvatars] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<any>(null);
  const [showOverrideDialog, setShowOverrideDialog] = useState<string | null>(null);
  const [showHealthBreakdown, setShowHealthBreakdown] = useState(false);
  const [showBiometricBreakdown, setShowBiometricBreakdown] = useState(false);
  const [showLateBreakdown, setShowLateBreakdown] = useState(false);
  const [activeTab, setActiveTab] = useState("live");
  const [showShareModal, setShowShareModal] = useState(false);
  const [showFullQR, setShowFullQR] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const { config: serverConfig } = useServerConfig();
  const [schema, setSchema] = useState<FormField[]>([
    { id: "1", label: "Full Name", type: "text", required: true, unique: true }, // Always unique
    { id: "2", label: "ID Number", type: "number", required: true },
  ]);

  // Session and submissions states
  const [session, setSession] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  // Chat States
  const [showSettings, setShowSettings] = useState(false);
  const [chatVolume, setChatVolume] = useState(0.5);
  const [selectedSound, setSelectedSound] = useState("classic");
  const [replyTo, setReplyTo] = useState<any>(null);
  const [autoScroll, setAutoScroll] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const settingsRef = useRef<HTMLDivElement>(null);


  // Setup WebSocket for real-time broadcasting
  const { send: wsSend, isConnected: wsConnected } = useWebSocket(
    (message) => {
      // Handle incoming WebSocket messages
      console.log("Host received WebSocket event:", message.event, message.data);
      
      if (message.event === "submission") {
        // Add new submission to list
        const newSubmission = message.data;
        setSubmissions(prev => {
          // Check if already exists (by userId or participantId)
          const exists = prev.some(s => 
            s.userId === newSubmission.userId || 
            s.participantId === newSubmission.participantId ||
            s.clientName === newSubmission.clientName
          );
          if (exists) {
            // Update existing
            return prev.map(s => 
              (s.userId === newSubmission.userId || 
               s.participantId === newSubmission.participantId ||
               s.clientName === newSubmission.clientName) 
                ? { ...s, ...newSubmission, timestamp: newSubmission.timestamp || Date.now() }
                : s
            );
          }
          // Add new
          return [...prev, { ...newSubmission, timestamp: newSubmission.timestamp || Date.now() }];
        });
        
        // Play notification sound if enabled
        if (notificationEnabled && audioRef.current) {
          audioRef.current.play().catch(() => {});
        }
      } else if (message.event === "message") {
        // Add new chat message
        const newMessage = message.data?.message || message.data;
        if (newMessage) {
          setMessages(prev => {
            const exists = prev.some(m => m.id === newMessage.id);
            if (exists) return prev;
            return [...prev, newMessage];
          });
        }
      } else if (message.event === "session-update") {
        // Handle session updates from other clients
        if (message.data?.session) {
          setSession(message.data.session);
        } else if (message.data?.event === "stopped") {
          setSession(null);
          setSubmissions([]);
        }
      } else if (message.event === "activity") {
        // Update participant activity status
        console.log("Activity update:", message.data);
      }
    }
  );

  // Sync session to server whenever it changes
  const { post: postAPI } = useServerAPI();
  const { isAuthenticated, user, logout } = useServerAuth();
  const sessionSyncRef = useRef(false);
  
  // Load host session from server on mount
  useEffect(() => {
    if (isAuthenticated) {
      console.log("Loading host session from server...");
      postAPI("/api/host/session", {})
        .then((data: any) => {
          console.log("Host session response:", data);
          if (data.session && data.session.status !== 'completed') {
            console.log("Restoring session:", data.session.id, "Status:", data.session.status);
            setSession(data.session);
            if (data.submissions && data.submissions.length > 0) {
              console.log("Restoring", data.submissions.length, "submissions");
              setSubmissions(data.submissions);
            }
            if (data.messages && data.messages.length > 0) {
              console.log("Restoring", data.messages.length, "messages");
              setMessages(data.messages);
            }
            // Enable sync after loading is complete
            sessionSyncRef.current = true;
          } else {
            console.log("No active session found or session is completed");
          }
        })
        .catch(err => console.error("Failed to load host session:", err));
    }
  }, [isAuthenticated]);
  
  useEffect(() => {
    if (session && isAuthenticated && sessionSyncRef.current) {
      console.log("Syncing session to server:", session.id, "Status:", session.status);
      postAPI("/api/session/sync", { session })
        .then(() => console.log("Session synced successfully"))
        .catch(err => console.error("Failed to sync session to server:", err));
    }
  }, [session, isAuthenticated]);

  // Load submissions and messages from server when session loads
  useEffect(() => {
    if (session?.id && submissions.length === 0) {
      postAPI("/api/submissions/list", { sessionId: session.id })
        .then((data: any) => {
          if (data.submissions) setSubmissions(data.submissions);
        })
        .catch(err => console.error("Failed to load submissions:", err));
    }
  }, [session?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };

    if (showSettings) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showSettings]);

  useEffect(() => {
    if (autoScroll && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, autoScroll]);

  const handleChatScroll = (e: React.UIEvent<HTMLDivElement>) => {
    // Autoscroll disabled per user request
  };

  const notificationSounds = [
    { id: "classic", name: "Classic Ping", url: "https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3" },
    { id: "modern", name: "Modern Pop", url: "https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3" },
    { id: "soft", name: "Soft Chime", url: "https://assets.mixkit.co/active_storage/sfx/2359/2359-preview.mp3" }
  ];

  // Derived Values
  /**
   * BIOMETRIC LOGIN IMPLEMENTATION GUIDE (WebAuthn)
   * 
   * To implement real biometric login on a local network:
   * 
   * 1. SECURE CONTEXT (HTTPS):
   *    - WebAuthn requires HTTPS.
   *    - Solution: Install 'vite-plugin-mkcert' and enable https: true in vite.config.ts.
   * 
   * 2. FRONTEND CEREMONY (Registration/Login):
   *    - Use '@simplewebauthn/browser' for handling the client-side binary data.
   *    - Registration: Fetch options from server -> startRegistration(options) -> Send response to server.
   *    - Login: Fetch options -> startAuthentication(options) -> Send response to server.
   * 
   * 3. BACKEND REQUIREMENTS (Graduation Needed):
   *    - Use '@simplewebauthn/server' to generate challenges and verify responses.
   *    - rpID must match the IP/Domain used in the browser (e.g., '192.168.x.x').
   *    - Store Public Key and Credential ID in a database (e.g., Drizzle ORM).
   * 
   * 4. AUTHENTICATION FLOW:
   *    - Replace the mock 'faceVerified' logic in HostDashboard and Client pages 
   *      with actual WebAuthn verification results.
   */
  const shareUrl = serverConfig 
    ? `${serverConfig.baseUrl}/client?session=${session?.id || 'active'}`
    : `${window.location.origin}/client?session=${session?.id || 'active'}`;
  // Fetch session history from server API
  const [sessionHistory, setSessionHistory] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  
  const { get: apiGet, post: apiPost } = useServerAPI();
  
  useEffect(() => {
    if (isAuthenticated && user) {
      setIsLoadingHistory(true);
      apiGet(`/api/sessions?hostId=${user.id}`)
        .then(data => {
          setSessionHistory(Array.isArray(data) ? data : []);
          console.log('📊 Loaded session history:', data);
        })
        .catch(err => {
          console.error('Failed to load session history:', err);
          setSessionHistory([]);
        })
        .finally(() => {
          setIsLoadingHistory(false);
        });
    }
  }, [isAuthenticated, user, apiGet]);
  
  const [masterRegistry, setMasterRegistry] = useState<any[]>([]);
  
  // Fetch registry from server API
  useEffect(() => {
    if (session?.id) {
      apiGet(`/api/face/enrolled`)
        .then(data => {
          if (data.identities) {
            setMasterRegistry(data.identities.map((identity: any) => ({
              name: identity.name,
              photo: identity.photo,
              participantId: identity.name,
              userId: identity.name,
              enrollmentDate: identity.createdAt
            })));
          }
        })
        .catch(err => console.error("Failed to load registry:", err));
    }
  }, [session?.id, apiGet]);
  const filteredHistory = session && session.hostName 
    ? sessionHistory.filter((h: any) => h.hostName === session.hostName)
    : sessionHistory;
  
  const totalEnrolled = masterRegistry.length;
  const presentCount = submissions.length;
  const biometricSuccess = presentCount > 0 
    ? (submissions.filter(s => s.faceVerified).length / presentCount) * 100 
    : 100;

  const attendanceRate = totalEnrolled > 0 
    ? Math.round((presentCount / totalEnrolled) * 100) 
    : 0;
  
  const SYSTEM_AVERAGE = filteredHistory.length > 0 
    ? Math.round(filteredHistory.reduce((acc: number, curr: any) => acc + (curr.attendanceRate || 0), 0) / filteredHistory.length)
    : 0;

  const sessionHealth = attendanceRate >= 90 
    ? "Excellent" 
    : attendanceRate >= 75 
      ? "Good" 
      : attendanceRate >= 60 
        ? "Average" 
        : "Below Average";
  const healthDescription = `Your attendance is ${Math.abs(attendanceRate - SYSTEM_AVERAGE)}% ${attendanceRate >= SYSTEM_AVERAGE ? 'higher' : 'lower'} than your historical average (${SYSTEM_AVERAGE}%).`;

  // Handlers
  const copyToClipboard = async () => {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      
      // Fallback for non-secure contexts or older browsers
      const textArea = document.createElement("textarea");
      textArea.value = shareUrl;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      
      if (successful) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        throw new Error('Copy command failed');
      }
    } catch (err) {
      console.error('Failed to copy:', err);
      // Show the URL in a prompt as last resort
      window.prompt('Copy this link:', shareUrl);
    }
  };

  const sendMessage = (content: string, senderPhoto?: string) => {
    const newMessage = {
      id: Math.random().toString(36).substr(2, 9),
      sessionId: session?.id,
      senderId: "host",
      senderName: hostName,
      senderPhoto: senderPhoto || null,
      content,
      timestamp: new Date().toISOString(),
    };
    setMessages([...messages, newMessage]);
    // Broadcast message to all connected clients
    wsSend("message", { message: newMessage });
    // Persist to server
    if (session?.id) {
      postAPI("/api/chat", newMessage).catch(err => console.error("Failed to save message:", err));
    }
  };

  const startSession = (hostName: string, formSchema: FormField[], startTime: number, lateThreshold: number, options: any) => {
    const sessionId = Math.random().toString(36).substr(2, 9);
    const newSession = {
      id: sessionId,
      hostId: user?.id || "host_1",
      hostName,
      status: "active" as const,
      formSchema,
      startTime,
      lateThreshold,
      requireProfilePicture: options.requireProfilePicture,
      allowAvatars: options.allowAvatars,
      connectedClients: [],
      createdAt: Date.now(),
    };
    setSession(newSession);
    sessionSyncRef.current = true;
  };

  const pauseSession = async () => {
    if (session) {
      const updated = { ...session, status: "paused" as const };
      setSession(updated);
      
      try {
        // Update on server
        await apiPost(`/api/sessions/${session.id}`, updated);
        console.log("✅ Session paused");
      } catch (err) {
        console.error("Failed to pause session:", err);
      }
      
      // Broadcast pause event to all connected clients
      wsSend("session-update", { session: updated, event: "paused" });
    }
  };

  const resumeSession = async () => {
    if (session) {
      const updated = { ...session, status: "active" as const };
      setSession(updated);
      
      try {
        // Update on server
        await apiPost(`/api/sessions/${session.id}`, updated);
        console.log("✅ Session resumed");
      } catch (err) {
        console.error("Failed to resume session:", err);
      }
      
      // Broadcast resume event to all connected clients
      wsSend("session-update", { session: updated, event: "resumed" });
    }
  };

  const stopSession = async () => {
    if (session) {
      // First update session status to completed
      const completed = { ...session, status: "completed" as const, stoppedAt: Date.now() };
      
      try {
        // Update the session on server
        await apiPost(`/api/sessions/${session.id}`, completed);
        console.log("✅ Session marked as completed");
        
        // Then clear from active session
        await postAPI("/api/session/sync", { session: null });
        console.log("✅ Session cleared from active");
        
        // Refresh session history
        if (user?.id) {
          const data = await apiGet(`/api/sessions?hostId=${user.id}`);
          setSessionHistory(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Failed to stop session:", err);
      }
    }
    
    // Clear local state
    setSession(null);
    setSubmissions([]);
    setMessages([]);
    
    // Broadcast to clients
    wsSend("session-update", { session: null, event: "stopped" });
  };

  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));

  const handleManualOverride = (participantId: string) => setShowOverrideDialog(participantId);

  const exportToExcel = () => {
    if (!session) return;
    
    // Sort logic: Present first, then absent, both sub-sorted alphabetically
    const presentClients = submissions.map(s => s.clientName);
    const sortedRegistry = [...masterRegistry].sort((a: any, b: any) => {
      const aPresent = presentClients.includes(a.name);
      const bPresent = presentClients.includes(b.name);
      
      if (aPresent && !bPresent) return -1;
      if (!aPresent && bPresent) return 1;
      return a.name.localeCompare(b.name);
    });

    const data = sortedRegistry.map((participant: any) => {
      const submission = submissions.find(s => s.clientName === participant.name);
      const row: any = {};
      
      // Include all form fields
      session.formSchema.forEach((f: FormField) => {
        if (f.type !== "face_id") {
          row[f.label] = participant.data?.[f.label] || participant[f.id] || submission?.data[f.label] || "—";
        }
      });
      
      row["Status"] = submission ? (submission.status || "present").toUpperCase() : "ABSENT";
      row["Check-in Time"] = submission ? format(submission.timestamp, "HH:mm:ss") : "—";
      row["Verification"] = submission ? (submission.faceVerified ? "Biometric" : "Manual") : "—";
      row["Attendance"] = submission ? "PRESENT" : "ABSENT";
      
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");
    XLSX.writeFile(workbook, `Attendance_${session.hostName.replace(/\s+/g, '_')}_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
  };

  const exportToWord = () => {
    if (!session) return;

    // Sort logic: Present first, then absent, both sub-sorted alphabetically
    const presentClients = submissions.map(s => s.clientName);
    const sortedRegistry = [...masterRegistry].sort((a: any, b: any) => {
      const aPresent = presentClients.includes(a.name);
      const bPresent = presentClients.includes(b.name);
      
      if (aPresent && !bPresent) return -1;
      if (!aPresent && bPresent) return 1;
      return a.name.localeCompare(b.name);
    });

    const doc = new Document({
      sections: [{
        children: [
          new Paragraph({ text: `ATTENDANCE REPORT: ${session.hostName}`, heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: `Date: ${format(new Date(), "PPPP")}` }),
          new Paragraph({ text: `Total Participants: ${masterRegistry.length}` }),
          new Paragraph({ text: `Present: ${submissions.length} | Absent: ${masterRegistry.length - submissions.length}` }),
          new Paragraph({ text: "" }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  ...session.formSchema.filter((f: FormField) => f.type !== "face_id").map((f: FormField) => new TableCell({ children: [new Paragraph({ text: f.label, style: "strong" })], shading: { fill: "f2f2f2" } })),
                  new TableCell({ children: [new Paragraph({ text: "Status", style: "strong" })], shading: { fill: "f2f2f2" } }),
                  new TableCell({ children: [new Paragraph({ text: "Check-in", style: "strong" })], shading: { fill: "f2f2f2" } }),
                  new TableCell({ children: [new Paragraph({ text: "Attendance", style: "strong" })], shading: { fill: "f2f2f2" } }),
                ]
              }),
              ...sortedRegistry.map((participant: any) => {
                const submission = submissions.find(s => s.clientName === participant.name);
                return new TableRow({
                  children: [
                    ...session.formSchema.filter((f: FormField) => f.type !== "face_id").map((f: FormField) => {
                      const value = participant.data?.[f.label] || participant[f.id] || submission?.data[f.label] || "—";
                      return new TableCell({ children: [new Paragraph({ text: value.toString() })] });
                    }),
                    new TableCell({ 
                      children: [new Paragraph({ text: submission ? (submission.status || "present").toUpperCase() : "ABSENT" })],
                      shading: submission ? undefined : { fill: "fff1f1" } 
                    }),
                    new TableCell({ children: [new Paragraph({ text: submission ? format(submission.timestamp, "p") : "—" })] }),
                    new TableCell({ 
                      children: [new Paragraph({ text: submission ? "PRESENT" : "ABSENT" })],
                      shading: submission ? undefined : { fill: "fff1f1" }
                    }),
                  ]
                });
              })
            ]
          })
        ],
      }],
    });
    Packer.toBlob(doc).then(blob => saveAs(blob, `Report_${session.hostName.replace(/\s+/g, '_')}_${format(new Date(), "yyyy-MM-dd")}.docx`));
  };

  const addField = () => {
    if (!newFieldLabel) return;
    setSchema([...schema, { id: Math.random().toString(), label: newFieldLabel, type: newFieldType, required: true, unique: false, optional: false }]);
    setNewFieldLabel("");
  };

  const toggleUnique = (id: string) => {
    // Full Name must always be unique - prevent toggling
    const field = schema.find(f => f.id === id);
    if (field && field.label === "Full Name") return;
    setSchema(schema.map(f => f.id === id ? { ...f, unique: !f.unique } : f));
  };

  const toggleOptional = (id: string) => {
    setSchema(schema.map(f => f.id === id ? { ...f, optional: !f.optional, required: f.optional ? true : false } : f));
  };

  const removeField = (id: string) => setSchema(schema.filter(f => f.id !== id));
  const updateFieldLabel = (id: string, newLabel: string) => setSchema(schema.map(f => f.id === id ? { ...f, label: newLabel } : f));
  const updateFieldType = (id: string, newType: FormField["type"]) => setSchema(schema.map(f => f.id === id ? { ...f, type: newType } : f));

  const handleStart = () => {
    const finalSchema = [...schema];
    if (useBiometrics) {
      finalSchema.push({ 
        id: "biometric_id", 
        label: "Identity Verification", 
        type: "face_id", 
        required: true,
        unique: false 
      });
    }
    let startTimestamp = new Date();
    if (!autoStartTime) {
      const [hours, minutes] = startTime.split(':').map(Number);
      startTimestamp.setHours(hours, minutes, 0, 0);
    }
    startSession(hostName, finalSchema, startTimestamp.getTime(), parseInt(lateThreshold), {
      requireProfilePicture,
      allowAvatars
    });
    setShowShareModal(true);
  };
  
  const addQuickField = (label: string, type: FormField["type"]) => setSchema([...schema, { id: Math.random().toString(), label, type, required: true, unique: false }]);
  const [hostPhoto, setHostPhoto] = useState<string | null>(null);

  const handleHostPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setHostPhoto(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSendChat = () => { if (!chatInput.trim()) return; sendMessage(chatInput, hostPhoto || undefined); setChatInput(""); };

  const handleStop = () => {
    // TODO: Save session history to server API
    stopSession();
  };

  const getAnalytics = (participant: any) => {
    if (!participant) return null;
    return { 
      rate: 0, 
      score: "0",
      attended: 0, 
      totalSched: 0 
    };
  };

  const analytics = getAnalytics(selectedParticipant);
  const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();
  const monthNameLabel = format(currentMonth, "MMM yyyy");

  // Conditional Rendering Logic (Must be after all hooks)
  if (!session) {
    return (
      <div className="min-h-screen bg-muted/30 p-8 flex flex-col items-center">
        <div className="w-full max-w-2xl mb-6">
          <Button variant="ghost" className="gap-2" onClick={() => setLocation("/")}>
            <ChevronLeft className="w-4 h-4" /> Back to Home
          </Button>
        </div>
        <Card className="max-w-2xl w-full p-8 shadow-xl rounded-2xl">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 bg-primary/10 rounded-xl text-primary"><ScanFace className="w-6 h-6" /></div>
            <div>
              <h1 className="text-2xl font-bold">Configure Attendance System</h1>
              <p className="text-muted-foreground">Setup host server</p>
            </div>
          </div>
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Session Title</Label>
                <Input 
                  className="w-full h-12 text-lg font-semibold" 
                  value={hostName} 
                  onChange={(e) => setHostName(e.target.value)} 
                  placeholder="Enter session title..." 
                  data-testid="input-session-title"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-2">
                  Host Profile Photo <span className="text-[10px] font-normal lowercase opacity-70">(Optional)</span>
                </Label>
                <div className="flex items-center gap-4 p-3 bg-muted/30 rounded-xl border border-dashed border-border/50">
                  <div 
                    onClick={() => document.getElementById('host-photo-upload')?.click()}
                    className="w-14 h-14 rounded-xl bg-background border-2 border-dashed border-primary/20 flex flex-col items-center justify-center cursor-pointer hover:bg-primary/5 transition-all overflow-hidden shrink-0"
                  >
                    {hostPhoto ? (
                      <img src={hostPhoto} className="w-full h-full object-cover" alt="Host" />
                    ) : (
                      <Plus className="w-5 h-5 text-muted-foreground" />
                    )}
                    <input id="host-photo-upload" type="file" accept="image/*" className="hidden" onChange={handleHostPhotoUpload} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium leading-none">Upload your photo</p>
                    <p className="text-[10px] text-muted-foreground">This helps participants identify you.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Start Time</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Auto</span>
                    <Switch className="scale-75" checked={autoStartTime} onCheckedChange={setAutoStartTime} />
                  </div>
                </div>
                <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={autoStartTime} className={autoStartTime ? "opacity-50" : ""} />
              </div>
              <div className="space-y-2">
                <Label>Late Threshold (mins)</Label>
                <Input type="number" value={lateThreshold} onChange={(e) => setLateThreshold(e.target.value)} />
              </div>
            </div>
            <Separator />
            <div className="flex items-center justify-between p-4 bg-primary/5 rounded-xl border border-primary/20">
              <div className="space-y-1">
                <Label className="text-sm font-bold flex items-center gap-2"><ScanFace className="w-4 h-4 text-primary" /> Require Biometrics</Label>
                <p className="text-xs text-muted-foreground">Participants must verify with Face ID</p>
              </div>
              <Switch checked={useBiometrics} onCheckedChange={setUseBiometrics} />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border/50">
                <div className="space-y-1">
                  <Label className="text-xs font-bold flex items-center gap-2">Profile Picture Requirement</Label>
                  <p className="text-[10px] text-muted-foreground leading-tight">Enable mandatory profile photo uploads</p>
                </div>
                <Switch checked={requireProfilePicture} onCheckedChange={setRequireProfilePicture} className="scale-90" />
              </div>

              {requireProfilePicture && (
                <div className="flex items-center justify-between p-4 bg-accent/5 rounded-xl border border-accent/20 animate-in fade-in slide-in-from-top-2">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold flex items-center gap-2">Allow Avatars</Label>
                    <p className="text-[10px] text-muted-foreground leading-tight">If off, users MUST upload a real image (no avatar list shown)</p>
                  </div>
                  <Switch checked={allowAvatars} onCheckedChange={setAllowAvatars} className="scale-90 data-[state=checked]:bg-accent" />
                </div>
              )}
            </div>

            <Separator />
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Registration Form</Label>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold px-2 rounded-lg border-primary/20 hover:bg-primary/5" onClick={() => addQuickField("Email Address", "email")}>+ Email</Button>
                  <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold px-2 rounded-lg border-primary/20 hover:bg-primary/5" onClick={() => addQuickField("Phone Number", "number")}>+ Phone</Button>
                  <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold px-2 rounded-lg border-primary/20 hover:bg-primary/5" onClick={() => addQuickField("Meeting Goal", "text")}>+ Goal</Button>
                </div>
              </div>
              <div className="space-y-3">
                {schema.map((field) => (
                  <div key={field.id} className="flex items-center gap-3 bg-muted/50 p-3 rounded-lg border group/field">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <div className="bg-background p-2 rounded border text-[10px] font-mono uppercase font-bold text-primary cursor-pointer hover:bg-primary/5 transition-colors select-none">{field.type}</div>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onClick={() => updateFieldType(field.id, "text")}>Text</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateFieldType(field.id, "number")}>Number</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateFieldType(field.id, "email")}>Email</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <input className="flex-1 font-medium bg-transparent border-none focus:outline-none focus:ring-1 focus:ring-primary/30 rounded px-1 transition-all" value={field.label} onChange={(e) => updateFieldLabel(field.id, e.target.value)} disabled={field.label === "Full Name"} />
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-background border transition-all hover:bg-muted/10 cursor-pointer" onClick={() => toggleOptional(field.id)}>
                        <span className="text-[9px] font-black uppercase tracking-tight opacity-70">Optional</span>
                        <Switch 
                          checked={field.optional} 
                          onCheckedChange={() => toggleOptional(field.id)}
                          className="scale-[0.65] data-[state=checked]:bg-accent pointer-events-none"
                        />
                      </div>
                      <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md bg-background border transition-all ${field.label === "Full Name" ? "opacity-50 cursor-not-allowed" : "hover:bg-muted/10 cursor-pointer"}`} onClick={() => field.label !== "Full Name" && toggleUnique(field.id)}>
                        <span className="text-[9px] font-black uppercase tracking-tight opacity-70">Unique</span>
                        <Switch 
                          checked={field.unique} 
                          onCheckedChange={() => field.label !== "Full Name" && toggleUnique(field.id)}
                          disabled={field.label === "Full Name"}
                          className="scale-[0.65] data-[state=checked]:bg-primary pointer-events-none"
                        />
                      </div>
                      {field.label !== "Full Name" && (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => removeField(field.id)} 
                          className="text-destructive opacity-0 group-hover/field:opacity-100 transition-opacity h-8 w-8"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {useBiometrics && <div className="flex items-center gap-3 bg-accent/5 p-3 rounded-lg border border-accent/20"><div className="bg-background p-2 rounded border text-[10px] font-mono uppercase font-bold text-accent">Biometric</div><span className="flex-1 font-medium italic">Face ID Verification (Auto-added)</span></div>}
              </div>
              <div className="flex gap-2">
                <Input placeholder="Extra field (e.g. Organization)..." value={newFieldLabel} onChange={(e) => setNewFieldLabel(e.target.value)} />
                <select className="h-10 rounded-md border bg-background px-3 text-sm" value={newFieldType} onChange={(e) => setNewFieldType(e.target.value as any)}>
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="email">Email</option>
                </select>
                <Button onClick={addField} size="icon" variant="secondary"><Plus className="w-4 h-4" /></Button>
              </div>
            </div>
            <Button className="w-full mt-6 h-14 text-lg font-black shadow-xl shadow-primary/20" size="lg" onClick={handleStart}><Play className="w-5 h-5 mr-2" /> Start Session</Button>
          </div>
        </Card>
        
        {/* Session History */}
        <Card className="bg-card/50 backdrop-blur-sm shadow-xl border border-primary/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <History className="w-5 h-5 text-primary" />
              Session History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingHistory ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <span className="ml-2 text-muted-foreground">Loading sessions...</span>
              </div>
            ) : sessionHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No previous sessions found</p>
                <p className="text-sm">Start your first session to begin tracking attendance</p>
              </div>
            ) : (
              <div className="space-y-3">
                {sessionHistory.map((historySession) => (
                  <div 
                    key={historySession.id} 
                    className="flex items-center justify-between p-4 rounded-lg border bg-background/50 hover:bg-background transition-colors cursor-pointer"
                    onClick={() => {
                      // Load historical session data
                      console.log('Load session:', historySession.id);
                      if (historySession.id) {
                        apiGet(`/api/sessions/${historySession.id}`)
                          .then(data => {
                            console.log('Loaded historical session:', data);
                            // You could load this session data into the current state
                            // For now, just log it
                          })
                          .catch(err => {
                            console.error('Failed to load historical session:', err);
                          });
                      }
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${
                        historySession.status === 'active' ? 'bg-green-500' : 'bg-gray-400'
                      }`} />
                      <div>
                        <h4 className="font-medium">{historySession.hostName || historySession.title || 'Untitled Session'}</h4>
                        <p className="text-sm text-muted-foreground">
                          {new Date(historySession.createdAt || historySession.created_at || historySession.timestamp).toLocaleDateString()} • 
                          {historySession.status === 'active' ? ' Active' : ' Ended'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {historySession.connectedClients?.length || historySession.participant_count || 0} participants
                      </Badge>
                      <Button size="sm" variant="ghost">
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (selectedParticipant && analytics) {
    return (
      <div className="min-h-screen bg-muted/30 flex flex-col">
        <header className="bg-card border-b px-8 py-4 flex items-center justify-between sticky top-0 z-50">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => setSelectedParticipant(null)} className="gap-2"><ChevronLeft className="w-4 h-4" /> Back to Dashboard</Button>
            <Separator orientation="vertical" className="h-8" />
            <h1 className="font-bold">Participant Analytics: <span className="text-primary">{selectedParticipant.name}</span></h1>
          </div>
        </header>
        <main className="p-8 max-w-6xl mx-auto w-full space-y-8">
          <div className="grid md:grid-cols-3 gap-6">
            <Card className="p-6 text-center space-y-4">
              <div className="w-24 h-24 rounded-full bg-primary/10 mx-auto overflow-hidden border-4 border-primary/20"><img src={selectedParticipant.photo} alt={selectedParticipant.name} className="w-full h-full object-cover" /></div>
              <div><h2 className="text-2xl font-black">{selectedParticipant.name}</h2><p className="text-muted-foreground font-mono">{selectedParticipant.participantId}</p></div>
            </Card>
            <Card className="p-6 md:col-span-2 grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-xs uppercase font-bold text-muted-foreground">Attendance Rate</Label>
                <div className="text-4xl font-black text-primary">{analytics.rate}%</div>
                <Progress value={analytics.rate} className="h-2" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase font-bold text-muted-foreground">Verification Score</Label>
                <div className="text-4xl font-black text-accent">{analytics.score}%</div>
                <div className="text-[10px] font-bold text-accent uppercase tracking-widest">{Number(analytics.score) > 90 ? "High Biometric Reliability" : "Standard Reliability"}</div>
              </div>
            </Card>
          </div>
          <Card className="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-black uppercase tracking-widest flex items-center gap-2"><Calendar className="w-4 h-4 text-primary" /> Activity Heatmap</h3>
              <div className="flex items-center gap-2 bg-muted/50 p-1 rounded-lg">
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={prevMonth}><ChevronLeft className="w-3 h-3" /></Button>
                <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground min-w-[60px] text-center">{monthNameLabel}</div>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={nextMonth}><ChevronRight className="w-3 h-3" /></Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {["S", "M", "T", "W", "T", "F", "S"].map((day) => <div key={day} className="text-center text-[8px] font-black text-muted-foreground pb-1">{day}</div>)}
              {Array.from({ length: firstDayOfMonth }).map((_, i) => <div key={`pad-${i}`} className="h-8 rounded-md border border-dashed border-muted bg-muted/5 opacity-20" />)}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const isToday = dayNum === 17 && currentMonth.getMonth() === 0;
                const dDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), dayNum);
                const dDayOfWeek = dDate.getDay();
                const isSched = [1, 3, 5].includes(dDayOfWeek);
                const isPst = dDate < new Date(2026, 0, 18);
                const attSeed = (selectedParticipant.name.length * 7 + dayNum * 3) % 10;
                const attnd = isSched && isPst && attSeed > 2; 
                const mssd = isSched && isPst && !attnd;
                let bClr = "bg-muted/5 border-muted/10 text-muted-foreground/30"; 
                if (isSched && isPst) {
                  if (attnd) bClr = "bg-green-500/20 text-green-600 border-green-500/30";
                  else if (mssd) bClr = "bg-destructive/20 text-destructive border-destructive/30";
                }
                return (
                  <div key={`day-${i}`} className={`h-8 rounded-md border flex flex-col items-center justify-center transition-all hover:scale-105 cursor-default relative overflow-hidden ${isToday ? 'ring-1 ring-primary ring-offset-1 ring-offset-background z-10' : ''} ${bClr} ${dDayOfWeek === 0 || dDayOfWeek === 6 ? 'opacity-40' : ''}`}>
                    {isToday && <div className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-primary" />}
                    <span className="text-[9px] font-bold">{dayNum}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex gap-3">
                <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase"><div className="w-2 h-2 rounded-sm bg-green-500/20 border border-green-500/30" /> Attended</div>
                <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase"><div className="w-2 h-2 rounded-sm bg-destructive/20 border border-destructive/30" /> Missed</div>
                <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase"><div className="w-2 h-2 rounded-sm bg-muted/10 border border-muted/20" /> Off-day</div>
              </div>
              <div className="text-[10px] font-black text-primary bg-primary/5 px-2 py-1 rounded border border-primary/10 uppercase">
                Attendance: {analytics.rate}% ({analytics.attended}/{analytics.totalSched} Scheduled)
              </div>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  // Don't render dashboard until authenticated
  console.log('🔍 Host page: isAuthenticated =', isAuthenticated);
  if (!isAuthenticated) {
    console.log('🔍 Showing LoginModal');
    return <LoginModal key="login-modal" />;
  }
  console.log('🔍 Showing Host Dashboard');

  return (
    <>
      <div className="min-h-screen bg-muted/30 flex flex-col">
      <header className="bg-card/80 backdrop-blur-md border-b px-4 py-2 flex items-center justify-between sticky top-0 z-50 h-14">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setLocation("/")}><HomeIcon className="w-4 h-4" /></Button>
          <div className="flex items-center gap-2">
            <div className={cn(
              "w-2 h-2 rounded-full shadow-[0_0_8px_rgba(var(--accent),0.5)]",
              session?.status === 'paused' ? "bg-orange-500 animate-pulse" : "bg-accent animate-pulse"
            )} />
            <h1 className="font-bold text-sm truncate max-w-[120px] sm:max-w-none">
              Host: <span className="text-primary">{session.hostName}</span>
              {session?.status === 'paused' && <span className="ml-2 text-[10px] font-black text-orange-500 uppercase">(Paused)</span>}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 pr-3 border-r">
            <div className="flex flex-col items-end hidden md:flex">
              <span className="text-[10px] font-black text-foreground leading-none">{session.hostName}</span>
              <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-tighter">Session Host</span>
            </div>
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 overflow-hidden shadow-sm shrink-0">
              {hostPhoto ? (
                <img src={hostPhoto} className="w-full h-full object-cover" alt={session.hostName} />
              ) : (
                <img src={`https://api.dicebear.com/7.x/identicon/svg?seed=${session.hostName}`} className="w-full h-full object-cover" alt={session.hostName} />
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setShowShareModal(true)} 
              className="h-8 gap-1.5 font-bold border-primary/20 hover:bg-primary/5 text-xs px-3"
            >
              <Share2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Share</span>
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={logout} 
              className="h-8 gap-1.5 font-bold text-xs px-3 text-muted-foreground hover:text-foreground"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
            </Button>
            <Button 
              size="sm" 
              onClick={() => setShowSessionConfirm(true)} 
              className={cn(
                "h-8 gap-1.5 font-bold text-xs px-3 shadow-sm transition-all duration-300 bg-orange-500 hover:bg-orange-600 text-white"
              )}
            >
              <Activity className="w-3.5 h-3.5" /> 
              <span className="hidden sm:inline">
                {session?.status === 'paused' ? 'Continue Session' : 'Manage'}
              </span>
            </Button>
          </div>
        </div>
      </header>
      <main className="p-4 sm:p-8 max-w-[1400px] mx-auto w-full flex-1 space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 max-w-sm bg-card border shadow-sm h-11 mb-6">
            <TabsTrigger value="live" className="gap-1.5 font-bold data-[state=active]:bg-primary/10"><Activity className="w-4 h-4" /> Live Feed</TabsTrigger>
            <TabsTrigger value="stats" className="gap-1.5 font-bold data-[state=active]:bg-primary/10"><BarChart3 className="w-4 h-4" /> Stats</TabsTrigger>
          </TabsList>
          <TabsContent value="stats" className="space-y-6">
            <div className="grid md:grid-cols-3 gap-6">
              <Card className="p-6 border-l-4 border-l-primary shadow-lg bg-gradient-to-br from-card to-primary/5 flex flex-col justify-center">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-2"><ScanFace className="w-4 h-4" /> Tunnel Status</h3>
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-green-500/10 text-green-500 text-[10px] font-bold border border-green-500/20"><div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />ACTIVE</div>
                </div>
                <div className="text-[10px] font-mono text-muted-foreground leading-tight bg-background/50 p-2 rounded">SESSION ID: {session.id.toUpperCase()}<br/>VERIFICATION: {useBiometrics ? "BIOMETRIC" : "MANUAL"}<br/>LATE WINDOW: {lateThreshold} MINS</div>
              </Card>
              <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Attendance", value: `${presentCount}/${totalEnrolled}`, icon: Users, color: "text-primary", tab: "live" },
                  { label: "Biometric Success", value: `${biometricSuccess.toFixed(1)}%`, icon: ShieldCheck, color: "text-accent", onClick: () => setShowBiometricBreakdown(true) },
                  { label: "Late Arrivals", value: submissions.filter(s => s.status === "late").length, icon: Clock, color: "text-orange-500", onClick: () => setShowLateBreakdown(true) },
                ].map((stat, i) => (
                  <Card key={i} className="p-4 flex flex-col justify-center gap-2 border-none shadow-sm bg-card/50 hover:bg-primary/5 cursor-pointer transition-all" onClick={() => {
                    if (stat.tab) setActiveTab(stat.tab);
                    if (stat.onClick) stat.onClick();
                  }}>
                    <div className={`p-2 w-fit rounded-xl bg-background border ${stat.color}`}><stat.icon className="w-4 h-4" /></div>
                    <div><p className="text-[9px] uppercase font-black text-muted-foreground">{stat.label}</p><p className="text-lg font-black">{stat.value}</p></div>
                  </Card>
                ))}
              </div>
            </div>
            <Card className="p-4 sm:p-8 border-none shadow-xl">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
                <div><h3 className="text-xl font-black">Master Registry</h3><p className="text-sm text-muted-foreground">Enrolled participants database.</p></div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Select onValueChange={(v) => v === 'excel' ? exportToExcel() : exportToWord()}>
                    <SelectTrigger className="h-9 w-[160px] bg-background text-xs px-3">
                      <Download className="w-4 h-4 mr-2" />
                      <SelectValue placeholder="Export Report" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="excel">
                        <div className="flex items-center">
                          <FileSpreadsheet className="w-4 h-4 text-green-600 mr-2" /> 
                          Excel (.xlsx)
                        </div>
                      </SelectItem>
                      <SelectItem value="word">
                        <div className="flex items-center">
                          <FileText className="w-4 h-4 text-blue-600 mr-2" /> 
                          Word (.docx)
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <Input placeholder="Search..." className="w-full sm:w-64 h-9" />
                </div>
              </div>
              <div className="overflow-x-auto border rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-muted/50 border-b"><tr>{session.formSchema.map((field: FormField) => <th key={field.id} className="p-4 text-[10px] font-black uppercase text-muted-foreground">{field.label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-foreground/5">
                    {masterRegistry.map((student: any) => (
                      <tr key={student.id} className="hover:bg-muted/30 transition-colors">
                        {session.formSchema.map((field: FormField) => {
                          if (field.type === "face_id") {
                            return (
                              <td key={field.id} className="p-4 text-xs">
                                {student.biometricType === "face" ? (
                                  <div className="flex items-center gap-1.5 text-accent font-bold">
                                    <ScanFace className="w-3.5 h-3.5" /> Face ID
                                  </div>
                                ) : student.biometricType === "fingerprint" ? (
                                  <div className="flex items-center gap-1.5 text-primary font-bold">
                                    <Fingerprint className="w-3.5 h-3.5" /> Fingerprint
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground italic">No Biometric</span>
                                )}
                              </td>
                            );
                          }
                          return (
                            <td key={field.id} className="p-4 text-xs">
                              {student.data?.[field.label] || student[field.id] || "—"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <div className="grid md:grid-cols-2 gap-8">
              <Card className="p-8"><h3 className="font-black text-sm uppercase mb-6 flex items-center gap-2"><PieChart className="w-4 h-4 text-primary" /> Verification Mix</h3><div className="space-y-6"><div className="flex justify-between items-center"><span className="text-sm font-bold">Biometric</span><span className="text-sm font-bold text-accent">{biometricSuccess.toFixed(1)}%</span></div><Progress value={biometricSuccess} className="h-2" /><div className="flex justify-between items-center"><span className="text-sm font-bold">Manual</span><span className="text-sm font-bold text-muted-foreground">{(100-biometricSuccess).toFixed(1)}%</span></div><Progress value={100-biometricSuccess} className="h-2" /></div></Card>
              <Card className="p-8 bg-primary text-primary-foreground relative overflow-hidden"><div className="relative z-10"><h3 className="font-black text-sm uppercase mb-6 opacity-80">Engagement Index</h3><div className="text-6xl font-black mb-2">{sessionHealth}</div><p className="text-sm opacity-80">{healthDescription}</p></div><Target className="absolute -right-8 -bottom-8 w-48 h-48 opacity-10 rotate-12" /></Card>
            </div>
          </TabsContent>
          <TabsContent value="live" className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8"><Card className="border-none shadow-xl overflow-hidden bg-card/80 backdrop-blur-md"><div className="p-4 border-b bg-muted/30 flex items-center justify-between"><h3 className="text-sm font-black uppercase flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Live Feed</h3><span className="px-2 py-1 rounded-md bg-primary/10 text-primary text-[10px] font-black uppercase">Active</span></div><div className="overflow-x-auto"><table className="w-full text-left border-collapse">                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Participant</th>
                      {session.formSchema.map((field: FormField) => (
                        field.label !== "Full Name" && field.type !== "face_id" && <th key={field.id} className="p-4 text-[10px] font-black uppercase text-muted-foreground">{field.label}</th>
                      ))}
                      <th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Check-in</th>
                      <th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Status</th>
                      <th className="p-4"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-foreground/5">
                    {submissions.map((sub) => {
                      const participantPhoto = masterRegistry.find((r: any) => r.name === sub.clientName)?.photo;
                      return (
                        <tr key={sub.id} className="hover:bg-muted/30 transition-colors group">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg overflow-hidden border border-primary/10 shadow-sm shrink-0">
                                {sub.photo ? (
                                  <img src={sub.photo} className="w-full h-full object-cover" alt={sub.clientName} />
                                ) : participantPhoto ? (
                                  <img src={participantPhoto} className="w-full h-full object-cover" alt={sub.clientName} />
                                ) : (
                                  <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${sub.clientName}`} className="w-full h-full object-cover" alt={sub.clientName} />
                                )}
                              </div>
                              <span className="text-xs font-black">{sub.clientName}</span>
                            </div>
                          </td>
                          {session.formSchema.map((field: FormField) => (
                            field.label !== "Full Name" && field.type !== "face_id" && <td key={field.id} className="p-4 font-mono text-[10px]">{sub.data[field.label] || "—"}</td>
                          ))}
                          <td className="p-4 text-[10px]">{format(sub.timestamp, "h:mm a")}</td>
                          <td className="p-4">
                            <div className="flex gap-1">
                              {sub.faceVerified ? <span className="px-1.5 py-0.5 rounded-full bg-accent/10 text-accent text-[8px] font-black border border-accent/20">BIO</span> : <span className="px-1.5 py-0.5 rounded-full bg-orange-500/10 text-orange-500 text-[8px] font-black border border-orange-500/20">MANUAL</span>}
                              {sub.status === "late" && <span className="px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive text-[8px] font-black border border-destructive/20">LATE</span>}
                            </div>
                          </td>
                          <td className="p-4">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => setSelectedParticipant(masterRegistry.find((r:any) => r.name === sub.clientName) || { name: sub.clientName, photo: participantPhoto || `https://api.dicebear.com/7.x/avataaars/svg?seed=${sub.clientName}`, participantId: sub.data["ID Number"] })} 
                              className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody></table></div></Card></div>
            <div className="lg:col-span-4 h-full">
              <Card className="flex flex-col min-h-[300px] max-h-[600px] p-6 border-none shadow-2xl bg-card/80 backdrop-blur-xl rounded-[2.5rem] overflow-hidden transition-all duration-300">
                <div className="flex items-center gap-4 mb-6 pb-4 border-b">
                  <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
                    <MessageSquare className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex items-center justify-between flex-1 pr-2">
                    <div>
                      <h3 className="font-black tracking-tight">Session Chat</h3>
                      <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest text-left">Live Discussion</p>
                    </div>
                    
                    <div className="relative">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setShowSettings(!showSettings)}
                        className={cn("h-10 w-10 rounded-xl transition-all", showSettings ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted")}
                      >
                        <Activity className="w-5 h-5" />
                      </Button>

                      <AnimatePresence>
                        {showSettings && (
                          <motion.div 
                            ref={settingsRef}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10 }}
                            className="absolute top-full right-0 mt-2 w-64 p-5 bg-card border shadow-2xl rounded-3xl z-[100] space-y-4 text-left"
                          >
                            <div className="space-y-3">
                              <Label className="text-[10px] font-black uppercase tracking-widest opacity-50">Notification Sound</Label>
                              <div className="grid grid-cols-1 gap-1.5">
                                {notificationSounds.map((sound) => (
                                  <button
                                    key={sound.id}
                                    onClick={() => {
                                      setSelectedSound(sound.id);
                                      const preview = new Audio(sound.url);
                                      preview.volume = chatVolume;
                                      preview.play().catch(() => {});
                                    }}
                                    className={cn(
                                      "w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold transition-all flex items-center justify-between",
                                      selectedSound === sound.id ? "bg-primary text-primary-foreground shadow-lg" : "hover:bg-muted"
                                    )}
                                  >
                                    {sound.name}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-3 pt-2 border-t border-dashed">
                              <div className="flex items-center justify-between">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-50">Volume</Label>
                                <span className="text-[10px] font-black font-mono">{Math.round(chatVolume * 100)}%</span>
                              </div>
                              <Progress value={chatVolume * 100} className="h-1.5" />
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto pr-4" onScroll={handleChatScroll} ref={chatEndRef}>
                  <div className="space-y-6">
                    {messages.map((msg, i) => (
                      <div key={i} className={cn("flex gap-3", msg.senderId === 'host' ? "flex-row-reverse" : "flex-row")}>
                        <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0 border-2 border-background shadow-sm mt-6">
                          {msg.senderId === 'host' ? (
                            hostPhoto ? (
                              <img src={hostPhoto} alt={msg.senderName} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full bg-primary/10 flex items-center justify-center text-[10px] font-black text-primary">
                                {msg.senderName.charAt(0)}
                              </div>
                            )
                          ) : msg.senderPhoto ? (
                            <img src={msg.senderPhoto} alt={msg.senderName} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-muted flex items-center justify-center text-[10px] font-black text-muted-foreground">
                              {msg.senderName.charAt(0)}
                            </div>
                          )}
                        </div>
                        <div className={cn("flex flex-col gap-1.5 max-w-[85%]", msg.senderId === 'host' ? "items-end" : "items-start")}>
                          <div className="flex items-center gap-2 px-1">
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">{msg.senderName}</span>
                            <span className="text-[8px] text-muted-foreground/40 font-bold">{format(msg.timestamp, "HH:mm")}</span>
                          </div>
                          <div className={cn("px-5 py-3 rounded-2xl text-sm font-medium shadow-sm relative group/msg transition-all duration-500", msg.senderId === 'host' ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-muted rounded-tl-none")}>
                            {msg.content.startsWith("[Reply to") ? (
                              <div className="mb-2 pb-2 border-b border-current/20 opacity-80 text-[11px] italic text-left">
                                {msg.content.split("]")[0].replace("[", "")}
                              </div>
                            ) : null}
                            {msg.content.startsWith("[Reply to") ? msg.content.split("]").slice(1).join("]").trim() : msg.content}
                            
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setReplyTo(msg)}
                              className={cn(
                                "absolute top-1/2 -translate-y-1/2 opacity-0 group-hover/msg:opacity-100 transition-opacity h-8 w-8 rounded-full bg-background border shadow-sm z-10",
                                msg.senderId === 'host' ? "-left-10" : "-right-10"
                              )}
                            >
                              <MessageSquare className="w-4 h-4 text-foreground" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t space-y-3">
                  {replyTo && (
                    <div className="flex items-center justify-between px-4 py-2 bg-muted/50 rounded-xl text-xs">
                      <div className="flex items-center gap-2 text-muted-foreground truncate">
                        <MessageSquare className="w-3 h-3" />
                        <span>Replying to <span className="font-bold">{replyTo.senderName}</span></span>
                        <span className="opacity-60 truncate">"{replyTo.content}"</span>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setReplyTo(null)} className="h-6 w-6"><X className="w-3 h-3" /></Button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyPress={(e) => e.key === "Enter" && handleSendChat()}
                      placeholder={replyTo ? "Type your reply..." : "Type a message..."}
                      className="h-12 bg-muted/50 border-none rounded-2xl font-medium px-5"
                    />
                    <Button onClick={handleSendChat} size="icon" className="h-12 w-12 rounded-2xl shadow-lg shadow-primary/20 shrink-0">
                      <Send className="w-5 h-5" />
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
      <AnimatePresence>
        {showSessionConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-sm">
              <Card className="p-8 border-none shadow-2xl space-y-8 relative bg-card/90 backdrop-blur-xl rounded-[2.5rem]">
                <div className="text-center space-y-2">
                  <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4 text-primary">
                    <Activity className="w-8 h-8" />
                  </div>
                  <h2 className="text-2xl font-black tracking-tight">Session Control</h2>
                  <p className="text-sm text-muted-foreground font-medium px-4 text-center">Manage your active attendance session.</p>
                </div>
                
                <div className="space-y-3">
                  <Button 
                    onClick={() => {
                      if (session?.status === 'paused') {
                        resumeSession();
                      } else {
                        pauseSession();
                      }
                      setShowSessionConfirm(false);
                    }} 
                    className="w-full h-14 rounded-2xl font-black uppercase tracking-widest shadow-lg bg-primary hover:bg-primary/90"
                  >
                    {session?.status === 'paused' ? "Resume Session" : "Pause Session"}
                  </Button>
                  <Button 
                    variant="destructive"
                    onClick={() => {
                      handleStop();
                      setShowSessionConfirm(false);
                    }} 
                    className="w-full h-14 rounded-2xl font-black uppercase tracking-widest shadow-lg"
                  >
                    End Session
                  </Button>
                  <Button 
                    variant="ghost" 
                    onClick={() => setShowSessionConfirm(false)}
                    className="w-full h-12 rounded-xl font-bold text-muted-foreground"
                  >
                    Go Back
                  </Button>
                </div>
              </Card>
            </motion.div>
          </div>
        )}
        {showBiometricBreakdown && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-lg">
              <Card className="p-6 border-none shadow-2xl space-y-6 bg-card/90 backdrop-blur-xl rounded-2xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black">Biometric Breakdown</h2>
                  <Button variant="ghost" size="icon" onClick={() => setShowBiometricBreakdown(false)}><X className="w-4 h-4" /></Button>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-accent/5 border border-accent/10">
                      <p className="text-[10px] font-black uppercase text-muted-foreground">Biometric Success</p>
                      <p className="text-2xl font-black text-accent">{submissions.filter(s => s.faceVerified).length}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
                      <p className="text-[10px] font-black uppercase text-muted-foreground">Manual Entries</p>
                      <p className="text-2xl font-black">{(presentCount - submissions.filter(s => s.faceVerified).length)}</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/30 border">
                    <p className="text-xs font-bold mb-2">Recent Failures / Manual Overrides</p>
                    <div className="space-y-2">
                      {submissions.filter(s => !s.faceVerified).slice(0, 3).map(s => (
                        <div key={s.id} className="flex items-center justify-between text-[10px] font-medium p-2 bg-background rounded-lg border">
                          <span>{s.clientName}</span>
                          <span className="text-orange-500 font-black">MANUAL</span>
                        </div>
                      ))}
                      {submissions.filter(s => !s.faceVerified).length === 0 && <p className="text-[10px] text-muted-foreground italic">No manual overrides recorded.</p>}
                    </div>
                  </div>
                </div>
                <Button onClick={() => setShowBiometricBreakdown(false)} className="w-full font-black uppercase tracking-widest h-12 rounded-xl">Close</Button>
              </Card>
            </motion.div>
          </div>
        )}
        {showLateBreakdown && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-lg">
              <Card className="p-6 border-none shadow-2xl space-y-6 bg-card/90 backdrop-blur-xl rounded-2xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black">Late Arrivals Report</h2>
                  <Button variant="ghost" size="icon" onClick={() => setShowLateBreakdown(false)}><X className="w-4 h-4" /></Button>
                </div>
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/10">
                    <p className="text-[10px] font-black uppercase text-muted-foreground">Total Late Today</p>
                    <p className="text-4xl font-black text-orange-500">{submissions.filter(s => s.status === 'late').length}</p>
                  </div>
                  <ScrollArea className="h-[200px] pr-4">
                    <div className="space-y-2">
                      {submissions.filter(s => s.status === 'late').map(s => (
                        <div key={s.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
                          <div>
                            <p className="text-xs font-black">{s.clientName}</p>
                            <p className="text-[9px] text-muted-foreground font-mono">{format(s.timestamp, "h:mm a")}</p>
                          </div>
                          <span className="text-[10px] font-black text-destructive">LATE</span>
                        </div>
                      ))}
                      {submissions.filter(s => s.status === 'late').length === 0 && <p className="text-xs text-muted-foreground text-center py-8 italic">No late arrivals yet.</p>}
                    </div>
                  </ScrollArea>
                </div>
                <Button onClick={() => setShowLateBreakdown(false)} className="w-full font-black uppercase tracking-widest h-12 rounded-xl">Done</Button>
              </Card>
            </motion.div>
          </div>
        )}
        {showFullQR && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[200] bg-background flex flex-col items-center justify-center p-8 text-center"><Button size="icon" variant="ghost" className="absolute top-6 right-6 h-12 w-12 rounded-full" onClick={() => setShowFullQR(false)}><Minimize2 className="w-6 h-6" /></Button><div className="space-y-8 max-w-2xl w-full"><div className="space-y-2"><h2 className="text-4xl font-black tracking-tighter">Scan to Join</h2><p className="text-muted-foreground font-medium">Join "{session?.hostName}"</p></div><div className="aspect-square bg-white p-8 rounded-[3rem] shadow-2xl flex items-center justify-center mx-auto max-w-md w-full border-8 border-primary/5"><QRCodeSVG value={shareUrl} size={400} level="H" className="w-full h-full" /></div><p className="text-center font-bold font-mono text-2xl">{session?.id}</p><div className="p-6 bg-muted/50 rounded-2xl border border-foreground/5 max-w-sm mx-auto"><p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-4">Direct Link</p><div className="flex gap-3"><Input readOnly value={shareUrl} className="font-mono text-xs bg-background border-none h-12" /><Button size="icon" className="h-12 w-12 shrink-0 rounded-xl" onClick={copyToClipboard}>{copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}</Button></div></div></div></motion.div>}
        {showShareModal && <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"><motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-sm"><Card className="p-6 border-none shadow-2xl space-y-6 relative bg-card/90 backdrop-blur-xl rounded-2xl"><div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-primary" /><div className="text-center space-y-2"><div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-2"><QrCode className="w-6 h-6 text-primary" /></div><h2 className="text-xl font-black tracking-tight">Share Meeting</h2><p className="text-xs text-muted-foreground font-medium">Scan code or use link to join.</p></div><div className="flex justify-center p-4 bg-white rounded-3xl shadow-inner relative group/qr"><QRCodeSVG value={shareUrl} size={160} level="H" includeMargin={false} /><Button size="icon" variant="secondary" className="absolute bottom-2 right-2 h-8 w-8 rounded-lg opacity-0 group-hover/qr:opacity-100 transition-opacity shadow-md" onClick={() => setShowFullQR(true)}><Maximize2 className="w-4 h-4" /></Button></div><p className="text-center font-bold font-mono text-lg">{session?.id}</p><div className="space-y-4"><div className="space-y-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Direct Link</Label><div className="flex gap-2"><Input readOnly value={shareUrl} className="h-10 bg-muted/50 border-none font-mono text-xs" /><Button size="icon" className="h-10 w-10 shrink-0 rounded-lg" onClick={copyToClipboard}>{copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}</Button></div></div></div><Button onClick={() => setShowShareModal(false)} className="w-full font-black uppercase tracking-widest h-12 rounded-xl shadow-lg">Done</Button></Card></motion.div></div>}
      </AnimatePresence>
      <PortDetector />
    </div>
    </>
  );
}
