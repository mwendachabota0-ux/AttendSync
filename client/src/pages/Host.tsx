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
  const [hostName, setHostName] = useState("");
  const [sessionDate, setSessionDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [startTime, setStartTime] = useState(format(new Date(), "HH:mm"));
  const [autoStartTime, setAutoStartTime] = useState(true);
  const [lateThreshold, setLateThreshold] = useState("15");
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<FormField["type"]>("text");
  const [requireProfilePicture, setRequireProfilePicture] = useState(false);
  const [allowAvatars, setAllowAvatars] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<any>(null);
  const [showOverrideDialog, setShowOverrideDialog] = useState<string | null>(null);
  const [showHealthBreakdown, setShowHealthBreakdown] = useState(false);
  const [showBiometricBreakdown, setShowBiometricBreakdown] = useState(false);
  const [showLateBreakdown, setShowLateBreakdown] = useState(false);
  const [activeTab, setActiveTab] = useState("live");
  const [searchTerm, setSearchTerm] = useState("");
  const [showShareModal, setShowShareModal] = useState(false);
  const [showFullQR, setShowFullQR] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [hostLoadError, setHostLoadError] = useState("");
  const { config: serverConfig } = useServerConfig();
  const [schema, setSchema] = useState<FormField[]>([
    { id: "1", label: "Full Name", type: "text", required: true, unique: true }, // Always unique
    { id: "2", label: "ID Number", type: "number", required: true },
  ]);

  // Session and submissions states
  const [session, setSession] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);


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
  const { post: postAPI, patch: patchAPI, get: apiGet } = useServerAPI();
  const { isAuthenticated, user, logout } = useServerAuth();
  const sessionSyncRef = useRef(false);
  const requestedSessionId = new URLSearchParams(window.location.search).get("session");
  
  // Load host session from server on mount
  useEffect(() => {
    if (!isAuthenticated) return;
    const restore = requestedSessionId
      ? apiGet(`/api/sessions/${encodeURIComponent(requestedSessionId)}`).then((record: any) => ({ session: record }))
      : postAPI("/api/host/session", {});
    restore.then((data: any) => {
      if (data.session && data.session.status !== "completed") {
        setSession(data.session);
        if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
        sessionSyncRef.current = true;
      }
    }).catch((error: unknown) => setHostLoadError(error instanceof Error ? error.message : "Couldn't restore your session."));
  }, [isAuthenticated, requestedSessionId, apiGet, postAPI]);
  
  useEffect(() => {
    if (session && isAuthenticated && sessionSyncRef.current) {
      console.log("Syncing session to server:", session.id, "Status:", session.status);
      postAPI("/api/session/sync", { session })
        .then(() => console.log("Session synced successfully"))
        .catch(err => console.error("Failed to sync session to server:", err));
    }
  }, [session, isAuthenticated]);

  // Load submissions from server when session loads
  useEffect(() => {
    if (session?.id && submissions.length === 0) {
      apiGet(`/api/submissions/list?sessionId=${encodeURIComponent(session.id)}`)
        .then((data: any) => {
          setSubmissions(Array.isArray(data) ? data : []);
        })
        .catch(err => console.error("Failed to load submissions:", err));
    }
  }, [session?.id]);

  // Derived values use only records returned for this session.
  const shareUrl = serverConfig 
    ? `${serverConfig.baseUrl}/client?session=${session?.id || 'active'}`
    : `${window.location.origin}/client?session=${session?.id || 'active'}`;
  // Fetch session history from server API
  const [sessionHistory, setSessionHistory] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  
  const { post: apiPost } = useServerAPI();
  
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
  
  const presentCount = submissions.length;
  const biometricSuccess = presentCount > 0 
    ? (submissions.filter(s => s.faceVerified).length / presentCount) * 100 
    : 0;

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

  const startSession = (hostName: string, formSchema: FormField[], startTime: number, lateThreshold: number, options: any, sessionId: string) => {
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
      try {
        await patchAPI(`/api/sessions/${session.id}`, updated);
        await postAPI("/api/session/sync", { session: updated });
        setSession(updated);
      } catch (err) {
        window.alert(err instanceof Error ? err.message : "Could not pause this session.");
        return;
      }
      wsSend("session-update", { session: updated, event: "paused" });
    }
  };

  const resumeSession = async () => {
    if (session) {
      const updated = { ...session, status: "active" as const };
      try {
        await patchAPI(`/api/sessions/${session.id}`, updated);
        await postAPI("/api/session/sync", { session: updated });
        setSession(updated);
      } catch (err) {
        window.alert(err instanceof Error ? err.message : "Could not resume this session.");
        return;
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
        await patchAPI(`/api/sessions/${session.id}`, completed);
        await postAPI("/api/session/sync", { session: completed });
        
        // Refresh session history
        if (user?.id) {
          const data = await apiGet(`/api/sessions?hostId=${user.id}`);
          setSessionHistory(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        window.alert(err instanceof Error ? err.message : "Could not close this session.");
        return;
      }
    }
    
    // Clear local state
    setSession(null);
    setSubmissions([]);
    
    // Broadcast to clients
    wsSend("session-update", { session: null, event: "stopped" });
  };

  const handleManualOverride = async (submissionId: string) => {
    if (!window.confirm("Mark this check-in as on time? The record will be flagged as manually corrected.")) return;
    try {
      const updated = await patchAPI(`/api/checkins/${submissionId}`, { status: "present", manualOverride: true });
      setSubmissions(current => current.map(item => item.id === submissionId ? { ...item, ...updated } : item));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not correct this check-in.");
    }
  };

  const exportToExcel = () => {
    if (!session) return;
    
    const data = submissions.map((submission: any) => {
      const row: any = {};
      session.formSchema.forEach((f: FormField) => {
        if (f.type !== "face_id") {
          row[f.label] = submission.data?.[f.label] ?? "—";
        }
      });
      row["Name"] = submission.clientName;
      row["Status"] = (submission.status || "present").toUpperCase();
      row["Check-in Time"] = format(new Date(submission.timestamp), "HH:mm:ss");
      row["Check-in method"] = submission.faceVerified ? "Face matching" : "Standard check-in";
      row["Manual correction"] = submission.manualOverride ? "Yes" : "No";
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");
    XLSX.writeFile(workbook, `Attendance_${session.hostName.replace(/\s+/g, '_')}_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
  };

  const exportToWord = () => {
    if (!session) return;

    const doc = new Document({
      sections: [{
        children: [
          new Paragraph({ text: `ATTENDANCE REPORT: ${session.hostName}`, heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: `Date: ${format(new Date(), "PPPP")}` }),
          new Paragraph({ text: `Recorded check-ins: ${submissions.length}` }),
          new Paragraph({ text: `Late arrivals: ${submissions.filter(s => s.status === "late").length}` }),
          new Paragraph({ text: `Rule: on time through ${session.lateThreshold} minute(s) after the configured start time. No expected class roster is stored, so absent totals are not calculated.` }),
          new Paragraph({ text: "" }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ text: "Name", style: "strong" })], shading: { fill: "f2f2f2" } }),
                  ...session.formSchema.filter((f: FormField) => f.type !== "face_id" && f.label !== "Full Name").map((f: FormField) => new TableCell({ children: [new Paragraph({ text: f.label, style: "strong" })], shading: { fill: "f2f2f2" } })),
                  new TableCell({ children: [new Paragraph({ text: "Status", style: "strong" })], shading: { fill: "f2f2f2" } }),
                  new TableCell({ children: [new Paragraph({ text: "Check-in", style: "strong" })], shading: { fill: "f2f2f2" } }),
                ]
              }),
              ...submissions.map((submission: any) => {
                return new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ text: submission.clientName || "—" })] }),
                    ...session.formSchema.filter((f: FormField) => f.type !== "face_id" && f.label !== "Full Name").map((f: FormField) => {
                      const value = submission.data?.[f.label] || "—";
                      return new TableCell({ children: [new Paragraph({ text: value.toString() })] });
                    }),
                    new TableCell({ children: [new Paragraph({ text: (submission.status || "present").toUpperCase() })] }),
                    new TableCell({ children: [new Paragraph({ text: format(new Date(submission.timestamp), "p") })] }),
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

  const handleStart = async () => {
    if (!hostName.trim()) {
      window.alert("Add a session name before starting check-in.");
      return;
    }
    const finalSchema = [...schema];
    const sessionStartTime = autoStartTime ? format(new Date(), "HH:mm") : startTime;
    const startTimestamp = new Date(`${sessionDate}T${sessionStartTime}:00`);
    const sessionId = Math.random().toString(36).slice(2, 11);
    const payload = {
      id: sessionId,
      hostId: user?.id,
      hostName: hostName.trim(),
      status: "active",
      formSchema: finalSchema,
      startTime: startTimestamp.getTime(),
      lateThreshold: Number(lateThreshold) || 0,
      requireProfilePicture,
      allowAvatars,
      createdAt: Date.now(),
    };
    setIsStarting(true);
    try {
      const created = await apiPost("/api/sessions", payload);
      startSession(hostName.trim(), finalSchema, startTimestamp.getTime(), Number(lateThreshold) || 0, {
        requireProfilePicture,
        allowAvatars
      }, created?.id || sessionId);
      setShowShareModal(true);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not create this session. Check your connection and try again.");
    } finally {
      setIsStarting(false);
    }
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

  const handleStop = () => {
    // TODO: Save session history to server API
    stopSession();
  };

  // Conditional Rendering Logic (Must be after all hooks)
  if (!session) {
    if (!isAuthenticated) return <LoginModal />;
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
              <h1 className="font-display text-2xl font-extrabold">Set up a session</h1>
              <p className="text-muted-foreground">Name the meeting, set its start time, and invite attendees.</p>
            </div>
          </div>
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                  <Label htmlFor="session-title">Session name</Label>
                <Input 
                    id="session-title"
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
                  <button type="button"
                    onClick={() => document.getElementById('host-photo-upload')?.click()}
                    className="w-14 h-14 rounded-xl bg-background border-2 border-dashed border-primary/20 flex flex-col items-center justify-center cursor-pointer hover:bg-primary/5 transition-all overflow-hidden shrink-0"
                    aria-label="Upload host profile photo"
                  >
                    {hostPhoto ? (
                      <img src={hostPhoto} className="w-full h-full object-cover" alt="Host" />
                    ) : (
                      <Plus className="w-5 h-5 text-muted-foreground" />
                    )}
                    <input id="host-photo-upload" type="file" accept="image/*" className="hidden" onChange={handleHostPhotoUpload} />
                  </button>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium leading-none">Upload your photo</p>
                    <p className="text-[10px] text-muted-foreground">This helps participants identify you.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="session-date">Session date</Label>
                <Input id="session-date" type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="session-start-time">Start time</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Auto</span>
                    <Switch className="scale-75" checked={autoStartTime} onCheckedChange={setAutoStartTime} />
                  </div>
                </div>
                <Input id="session-start-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={autoStartTime} className={autoStartTime ? "opacity-50" : ""} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="late-threshold">Late after (minutes)</Label>
                <Input id="late-threshold" type="number" min="0" value={lateThreshold} onChange={(e) => setLateThreshold(e.target.value)} />
              </div>
            </div>
            <Separator />
            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              <ScanFace className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="space-y-1"><p className="text-sm font-bold">Check-in method</p><p className="text-xs leading-5 text-muted-foreground">Standard name-and-details check-in is available to every attendee. Face matching is optional, but it is not configured in this session flow.</p></div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border/50">
                <div className="space-y-1">
                  <Label className="text-xs font-bold flex items-center gap-2">Require a profile photo</Label>
                  <p className="text-[10px] text-muted-foreground leading-tight">Optional setting; attendees can otherwise check in without a photo.</p>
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
            <Button className="w-full mt-6 h-14 text-lg font-black shadow-xl shadow-primary/20" size="lg" onClick={handleStart} disabled={isStarting || !hostName.trim()}>{isStarting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Play className="mr-2 h-5 w-5" />}{isStarting ? "Creating session…" : "Start check-in"}</Button>
            {hostLoadError && <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{hostLoadError}</p>}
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
                    onClick={() => setLocation("/sessions")}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${
                        historySession.status === 'active' ? 'bg-green-500' : 'bg-gray-400'
                      }`} />
                      <div>
                        <h4 className="font-medium">{historySession.hostName || historySession.title || 'Untitled Session'}</h4>
                        <p className="text-sm text-muted-foreground">
                          {new Date(historySession.createdAt || historySession.created_at || historySession.timestamp).toLocaleDateString()} • 
                          {historySession.status === 'active' ? ' Active' : historySession.status === 'paused' ? ' Paused' : ' Completed'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs capitalize">{historySession.status}</Badge>
                      <Button size="sm" variant="ghost" aria-label="Open all sessions" onClick={(event) => { event.stopPropagation(); setLocation("/sessions"); }}>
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

  if (selectedParticipant) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <header className="sticky top-0 z-20 border-b bg-card/90 px-4 py-3 backdrop-blur sm:px-8">
          <Button variant="ghost" onClick={() => setSelectedParticipant(null)} className="gap-2"><ChevronLeft className="h-4 w-4" /> Back to live roster</Button>
        </header>
        <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-8">
          <div><p className="font-mono text-[10px] uppercase tracking-[.16em] text-primary">Current session / check-in record</p><h1 className="mt-2 font-display text-3xl font-extrabold">{selectedParticipant.name}</h1></div>
          <Card className="p-5 sm:p-7">
            <div className="grid gap-5 sm:grid-cols-2">
              <div><Label className="text-xs uppercase text-muted-foreground">Arrival</Label><p className="mt-1 font-mono text-lg">{selectedParticipant.timestamp ? format(new Date(selectedParticipant.timestamp), "PPpp") : "Time unavailable"}</p></div>
              <div><Label className="text-xs uppercase text-muted-foreground">Recorded status</Label><p className="mt-1 text-lg font-bold capitalize">{selectedParticipant.status || "present"}{selectedParticipant.manualOverride ? " · corrected" : ""}</p></div>
              <div><Label className="text-xs uppercase text-muted-foreground">Check-in method</Label><p className="mt-1 text-sm">{selectedParticipant.faceVerified ? "Face matching" : "Standard check-in"}</p></div>
              <div><Label className="text-xs uppercase text-muted-foreground">Session</Label><p className="mt-1 text-sm">{session.hostName}</p></div>
            </div>
            <Separator className="my-5" />
            <div className="space-y-3"><h2 className="text-sm font-bold">Submitted details</h2>{Object.entries(selectedParticipant.data || {}).filter(([key]) => key !== "Full Name").length ? Object.entries(selectedParticipant.data || {}).filter(([key]) => key !== "Full Name").map(([key, value]) => <div key={key} className="flex flex-col justify-between gap-1 border-b border-border/60 py-2 text-sm sm:flex-row"><span className="text-muted-foreground">{key}</span><span className="font-medium">{String(value || "—")}</span></div>) : <p className="text-sm text-muted-foreground">No additional details were recorded for this check-in.</p>}</div>
            <p className="mt-5 text-xs leading-5 text-muted-foreground">This view contains this session's check-in only. No expected roster or cross-session participant history is available.</p>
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
                <span aria-hidden="true" className="font-bold text-primary">{session.hostName.split(/\s+/).map((part: string) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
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
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-2"><Clock className="w-4 h-4" /> Session rules</h3>
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-green-500/10 text-green-500 text-[10px] font-bold border border-green-500/20"><div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />ACTIVE</div>
                </div>
                <div className="text-[10px] font-mono text-muted-foreground leading-tight bg-background/50 p-2 rounded">SESSION ID: {session.id}<br/>CHECK-IN: STANDARD FORM<br/>LATE WINDOW: {session.lateThreshold ?? lateThreshold} MINS</div>
              </Card>
              <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Recorded check-ins", value: presentCount, icon: Users, color: "text-primary", tab: "live" },
                  { label: "Face-matched", value: submissions.filter(s => s.faceVerified).length, icon: ShieldCheck, color: "text-accent", onClick: () => setShowBiometricBreakdown(true) },
                  { label: "Late arrivals", value: submissions.filter(s => s.status === "late").length, icon: Clock, color: "text-orange-500", onClick: () => setShowLateBreakdown(true) },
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
                <div><h3 className="text-xl font-black">Recorded check-ins</h3><p className="text-sm text-muted-foreground">Only submitted attendance records are listed; there is no expected roster or absent count.</p></div>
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
                  <Input placeholder="Find a name..." aria-label="Search check-ins" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full sm:w-64 h-9" />
                </div>
              </div>
              <div className="overflow-x-auto border rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-muted/50 border-b"><tr><th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Name</th>{session.formSchema.filter((field: FormField) => field.type !== "face_id" && field.label !== "Full Name").map((field: FormField) => <th key={field.id} className="p-4 text-[10px] font-black uppercase text-muted-foreground">{field.label}</th>)}<th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Arrival</th><th className="p-4 text-[10px] font-black uppercase text-muted-foreground">Status</th></tr></thead>
                  <tbody className="divide-y divide-foreground/5">
                    {submissions.filter((record: any) => !searchTerm || record.clientName?.toLowerCase().includes(searchTerm.toLowerCase())).map((record: any) => (
                      <tr key={record.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-4 text-xs font-bold">{record.clientName}</td>
                        {session.formSchema.filter((field: FormField) => field.type !== "face_id" && field.label !== "Full Name").map((field: FormField) => <td key={field.id} className="p-4 text-xs">{record.data?.[field.label] || "—"}</td>)}
                        <td className="p-4 font-mono text-[10px]">{format(new Date(record.timestamp), "h:mm a")}</td>
                        <td className="p-4 text-xs capitalize">{record.status || "present"}{record.manualOverride ? " · corrected" : ""}</td>
                      </tr>
                    ))}
                    {submissions.length === 0 && <tr><td colSpan={session.formSchema.length + 3} className="p-10 text-center text-sm text-muted-foreground">No check-ins have been recorded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>
            <div className="grid md:grid-cols-2 gap-8">
              <Card className="p-8"><h3 className="font-black text-sm uppercase mb-6 flex items-center gap-2"><PieChart className="w-4 h-4 text-primary" /> Check-in methods</h3><div className="space-y-4"><div className="flex justify-between items-center"><span className="text-sm font-bold">Standard check-in</span><span className="text-sm font-mono">{submissions.filter(s => !s.faceVerified).length}</span></div><div className="flex justify-between items-center"><span className="text-sm font-bold">Face matching</span><span className="text-sm font-mono">{submissions.filter(s => s.faceVerified).length}</span></div><p className="text-xs leading-5 text-muted-foreground">Counts include recorded submissions only. Face matching is optional and is never required to check in.</p></div></Card>
              <Card className="p-8 bg-primary text-primary-foreground relative overflow-hidden"><div className="relative z-10"><h3 className="font-black text-sm uppercase mb-6 opacity-80">Attendance rules</h3><div className="font-display text-3xl font-extrabold mb-2">{session.lateThreshold ?? lateThreshold} min grace</div><p className="text-sm opacity-80">Arrivals after the session start plus this grace period are marked late. The API does not provide an expected roster, so this view does not calculate absence or attendance rate.</p></div></Card>
            </div>
          </TabsContent>
          <TabsContent value="live" className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-12"><Card className="border-none shadow-xl overflow-hidden bg-card/80 backdrop-blur-md"><div className="p-4 border-b bg-muted/30 flex items-center justify-between"><h3 className="text-sm font-black uppercase flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Live roster <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px]">{submissions.length}</span></h3><span className={cn("px-2 py-1 rounded-md text-[10px] font-black uppercase", session.status === "paused" ? "bg-accent/20 text-foreground" : "bg-primary/10 text-primary")}>{session.status}</span></div><div className="overflow-x-auto"><table className="w-full text-left border-collapse">                  <thead className="bg-muted/50 border-b">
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
                    {submissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-muted/30 transition-colors group">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-primary/10 bg-primary/10 text-[10px] font-bold text-primary">
                                {sub.photo ? (
                                  <img src={sub.photo} className="w-full h-full object-cover" alt={sub.clientName} />
                                ) : (
                                  <span aria-hidden="true">{sub.clientName?.split(/\s+/).map((part: string) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
                                )}
                              </div>
                              <span className="text-xs font-black">{sub.clientName}</span>
                            </div>
                          </td>
                          {session.formSchema.map((field: FormField) => (
                            field.label !== "Full Name" && field.type !== "face_id" && <td key={field.id} className="p-4 font-mono text-[10px]">{sub.data[field.label] || "—"}</td>
                          ))}
                          <td className="p-4 font-mono text-[10px]">{format(new Date(sub.timestamp), "h:mm a")}</td>
                          <td className="p-4">
                            <div className="flex gap-1">
                              {sub.faceVerified ? <span className="px-1.5 py-0.5 rounded-full bg-accent/10 text-accent text-[8px] font-black border border-accent/20">FACE MATCHED</span> : <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[8px] font-black border border-primary/20">STANDARD</span>}
                              {sub.status === "late" && <span className="px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive text-[8px] font-black border border-destructive/20">LATE</span>}
                              {sub.manualOverride && <span className="px-1.5 py-0.5 rounded-full bg-accent/15 text-foreground text-[8px] font-black">CORRECTED</span>}
                            </div>
                          </td>
                          <td className="p-4">
                            <div className="flex items-center gap-1">
                              {sub.status === "late" && <Button variant="outline" size="sm" onClick={() => handleManualOverride(sub.id)} className="h-8 px-2 text-[10px]">Mark on time</Button>}
                              <Button variant="ghost" size="sm" aria-label={`View ${sub.clientName} check-in`} onClick={() => setSelectedParticipant({ ...sub, name: sub.clientName })} className="h-8 px-2"><ChevronRight className="h-4 w-4" /></Button>
                            </div>
                          </td>
                        </tr>
                    ))}
                    {submissions.length === 0 && <tr><td colSpan={session.formSchema.filter((field: FormField) => field.label !== "Full Name" && field.type !== "face_id").length + 4} className="p-12 text-center"><div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-secondary text-primary"><Users className="h-5 w-5" /></div><p className="font-bold">No one has checked in yet</p><p className="mt-1 text-xs text-muted-foreground">Share the session link or QR code to begin the roster.</p><Button variant="outline" size="sm" className="mt-4" onClick={() => setShowShareModal(true)}><Share2 className="mr-2 h-4 w-4" />Share check-in</Button></td></tr>}
                  </tbody></table></div></Card></div>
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
