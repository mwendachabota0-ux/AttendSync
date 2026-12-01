import { useState, useRef, useEffect } from "react";
import { apiRequest } from "@/lib/queryClient";
import { useSessionDiscovery } from "@/hooks/use-session-discovery";
import { useWebSocket } from "@/hooks/use-websocket";
import { useServerAuth } from "@/hooks/use-server-auth";
import { useServerAPI } from "@/hooks/use-server-api";
import { FaceCapture } from "@/components/FaceCapture";
import { FaceVerify } from "@/components/FaceVerify";
import { CameraView } from "@/components/CameraView";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Smartphone,
  CheckCircle,
  ArrowRight,
  Loader2,
  MessageSquare,
  ChevronLeft,
  Home as HomeIcon,
  ScanFace,
  UserPlus,
  ShieldCheck,
  HelpCircle,
  Send,
  BarChart3,
  TrendingUp,
  Activity,
  Share2,
  QrCode,
  Copy,
  Check,
  ChevronRight,
  Calendar,
  X,
  Bell,
  Clock,
  Camera
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";
import { loadFaceAPIModels, extractFaceDescriptor } from "@/lib/faceDB";
import { motion, AnimatePresence } from "framer-motion";
import { useForm, FieldValues } from "react-hook-form";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Users as UsersIcon } from "lucide-react";
import { useServerConfig } from "@/lib/config-service";
import { PortDetector } from "@/components/PortDetector";
import { useLocation } from "wouter";
import { format } from "date-fns";

export default function ClientView() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user, login, logout } = useServerAuth();
  const { get: apiGet, post: apiPost } = useServerAPI();
  const [submissionData, setSubmissionData] = useState<any>(null);
  const [chatInput, setChatInput] = useState("");
  const [userName, setUserName] = useState("");
  const [clientId] = useState(() => `client_${Math.random().toString(36).substr(2, 9)}`);
  
  const [isScanning, setIsScanning] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isSessionPaused, setIsSessionPaused] = useState(false);
  const { config: serverConfig } = useServerConfig();
  const [manualSessionId, setManualSessionId] = useState("");
  const [manualSessionLoading, setManualSessionLoading] = useState(false);
  
  // Session state
  const [availableSession, setAvailableSession] = useState<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [networkSubmissions, setNetworkSubmissions] = useState<any[]>([]);

  // Session discovery for network scanning
  const { sessions: discoveredSessions, isScanning: isDiscovering, rescan } = useSessionDiscovery(
    !isConnected && !availableSession, // Only scan when not connected
    2000 // Scan every 2 seconds
  );

  // Refresh session data from server
  const refreshSession = async () => {
    try {
      // Try without auth first for public session discovery
      const response = await fetch("/api/session/active");
      if (response.ok) {
        const data = await response.json();
        if (data.session) {
          setAvailableSession(data.session);
          setIsConnected(true);
        } else {
          setAvailableSession(null);
          setIsConnected(false);
        }
      } else {
        // If unauthorized, try with auth
        const authResponse = await apiGet("/api/session/active");
        if (authResponse.session) {
          setAvailableSession(authResponse.session);
          setIsConnected(true);
        } else {
          setAvailableSession(null);
          setIsConnected(false);
        }
      }
    } catch (error) {
      console.error("Failed to refresh session:", error);
      setAvailableSession(null);
      setIsConnected(false);
    }
  };

  // Initial session fetch
  useEffect(() => {
    refreshSession();
  }, []);


  // Setup WebSocket for real-time updates
  const { isConnected: wsConnected, send: wsSend } = useWebSocket(
    (message) => {
      console.log("Client received WebSocket event:", message.event, message.data);
      
      // Handle session updates (pause, resume, stop)
      if (message.event === "session-update") {
        const { session, event } = message.data;
        
        // Immediately update pause state
        if (event === "paused") {
          setIsSessionPaused(true);
        } else if (event === "resumed") {
          setIsSessionPaused(false);
        } else if (event === "stopped") {
          // Session ended, clear everything
          setIsSessionPaused(false);
        }
        
        // Refresh session data from server to pick up status change
        refreshSession();
      } else if (message.event === "session-cleared") {
        setIsSessionPaused(false);
        refreshSession();
      }
      // Handle submission broadcasts
      else if (message.event === "submission") {
        // Could trigger UI refresh if needed
      }
      // Handle message broadcasts
      else if (message.event === "message") {
        // Could trigger UI refresh if needed
      }
    }
  );

  // Session state is managed via WebSocket and API calls
  // No need for localStorage listeners

  // Also check initial session state and monitor polling
  useEffect(() => {
    if (availableSession) {
      setIsSessionPaused(availableSession.status === "paused");
    }
  }, [availableSession?.status]);

  const getAnalytics = (name: string) => {
    return { 
      rate: 0, 
      score: "0",
      attended: 0, 
      totalSched: 0 
    };
  };

  const analytics = getAnalytics(userName);

  const monthNameLabel = format(currentMonth, "MMM yyyy");
  const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();
  
  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();

  const isBiometricMode = availableSession?.formSchema.some(
    (f: any) => f.type === "face_id",
  );

  const [formData, setFormData] = useState<Record<string, any>>({});

  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [showFaceCapture, setShowFaceCapture] = useState(false);
  const [showFaceVerify, setShowFaceVerify] = useState(false);
  const [pendingReturningData, setPendingReturningData] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  
  // Returning participant flow states
  const [foundReturningUser, setFoundReturningUser] = useState<any>(null);
  const [showReturningCamera, setShowReturningCamera] = useState(false);
  const [capturedPhotoForVerification, setCapturedPhotoForVerification] = useState<string | null>(null);
  const [isVerifyingReturning, setIsVerifyingReturning] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState<string>("");
  const [modelsLoaded, setModelsLoaded] = useState(false);

  // Load face-api models on mount
  useEffect(() => {
    const loadModels = async () => {
      try {
        console.log('Loading face recognition models...');
        await loadFaceAPIModels();
        setModelsLoaded(true);
        console.log('Face models loaded successfully');
      } catch (error) {
        console.error('Failed to load face models:', error);
        // Don't set modelsLoaded to true if loading failed
      }
    };
    
    loadModels();
  }, []);

  // Poll for data updates every 2 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refreshSession();
    }, 2000);
    return () => clearInterval(interval);
  }, [refreshSession]);

  // Connect to session
  const connect = () => {
    if (availableSession) {
      setIsConnected(true);
    }
  };

  // Load messages and submissions when connected to a session
  useEffect(() => {
    if (isConnected && availableSession?.id) {
      // Load messages
      apiGet(`/api/chat/${availableSession.id}`)
        .then(setMessages)
        .catch(console.error);
      
      // Load submissions
      apiGet(`/api/checkins/${availableSession.id}`)
        .then(setNetworkSubmissions)
        .catch(console.error);
    }
  }, [isConnected, availableSession?.id]);

  // Check if device is mobile
  const isMobileDevice = () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  };

  // Face enrollment and verification handlers
  const handleFaceCapture = async () => {
    try {
      const nameToUse = formData["Full Name"] || userName || "Guest";
      
      // Submit the form data with face verification
      const response = await apiPost("/api/checkins", {
        userId: clientId,
        sessionId: availableSession.id,
        clientName: nameToUse,
        timestamp: Date.now(),
        data: formData,
        faceVerified: true
      });
      
      // Create submission data for UI display
      const displayData = {
        name: nameToUse,
        participantId: response.participantId || `FACE-${Date.now().toString(36).slice(-6).toUpperCase()}`,
        userId: clientId,
        formData: formData,
        photo: profilePhoto || "",
        timestamp: new Date().toISOString(),
        faceVerified: true,
      };
      
      setSubmissionData(displayData);
      setIsLoggedIn(true);
      setSubmitted(true);
      setShowFaceCapture(false);
      setShowPhotoUpload(false);
      
      // Broadcast submission to host with full user details
      wsSend("submission", {
        clientName: nameToUse,
        timestamp: Date.now(),
        faceVerified: true,
        photo: profilePhoto || "",
        userId: clientId,
        participantId: response.participantId || `FACE-${Date.now().toString(36).slice(-6).toUpperCase()}`,
        formData: formData
      });
    } catch (err) {
      console.error("Face enrollment error:", err);
      alert(`Face enrollment failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const submitData = async (data: any, name?: string, faceVerified?: boolean, photo?: string) => {
    try {
      await apiPost("/api/checkins", {
        userId: clientId,
        sessionId: availableSession.id,
        clientName: name || data["Full Name"] || userName || "Guest",
        timestamp: Date.now(),
        data: data,
        faceVerified: faceVerified || false,
        photo: photo
      });
      
      setIsLoggedIn(true);
      setSubmitted(true);
      
      wsSend("submission", {
        clientName: name || data["Full Name"] || userName || "Guest",
        timestamp: Date.now(),
        faceVerified: faceVerified || false,
        photo: photo || "",
        userId: clientId
      });
    } catch (err) {
      console.error("Submission error:", err);
      alert(`Submission failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const onSubmit = async (data: FieldValues) => {
    // If editing existing submission with biometric mode, require face verification first
    if (isEditing && isBiometricMode && submissionData) {
      setFormData(data);
      setPendingReturningData({
        formData: data,
        name: data["Full Name"] || userName,
        userId: submissionData.userId,
        participantId: submissionData.participantId
      });
      setShowFaceVerify(true);
      return;
    }

    // Check for unique fields uniqueness across all registered participants
    // Fetch from server API
    let masterRegistry: any[] = [];
    try {
      if (availableSession?.id) {
        const submissions = await apiGet(`/api/submissions/list?sessionId=${availableSession.id}`);
        masterRegistry = submissions || [];
      }
    } catch (error) {
      console.error("Failed to fetch submissions for duplicate check:", error);
    }

    // Always check if Full Name is unique (names must always be unique)
    const fullName = data["Full Name"];
    if (fullName) {
      const isDuplicateName = masterRegistry.some((p: any) => {
        const isSameAsCurrent = submissionData && String(p.formData?.["Full Name"]).toLowerCase() === String(submissionData["Full Name"]).toLowerCase();
        if (isSameAsCurrent) return false;
        return p.formData && String(p.formData["Full Name"]).toLowerCase() === String(fullName).toLowerCase();
      });

      if (isDuplicateName) {
        alert('Duplicate name detected. User names must always be unique. Please enter a different name.');
        return;
      }
    }

    const uniqueFields = availableSession?.formSchema.filter((f: any) => f.unique) || [];
    for (const field of uniqueFields) {
      const value = data[field.label];
      // When editing (submissionData exists), skip duplicate check if the value is the same as before
      const isDuplicate = masterRegistry.some((p: any) => {
        const isSameAsCurrent = submissionData && String(p.formData?.[field.label]).toLowerCase() === String(submissionData[field.label]).toLowerCase();
        if (isSameAsCurrent) return false;
        
        return p.formData && String(p.formData[field.label]).toLowerCase() === String(value).toLowerCase();
      });

      if (isDuplicate) {
        alert(`Duplicate entry detected for "${field.label}". Please enter a unique value.`);
        return;
      }
    }

    setFormData(data);
    setIsEditing(false);
    
    // STEP 1: If host requires profile picture, show upload step first
    // Profile picture is a single photo used for display/identification
    if (availableSession?.requireProfilePicture && !profilePhoto) {
      setShowPhotoUpload(true);
      return;
    }

    // STEP 2: Show face capture if biometrics are required (regardless of user type)
    // Face enrollment captures 3-5 photos for biometric face recognition (different from profile picture)
    if (isBiometricMode) {
      setShowFaceCapture(true);
      return;
    }

    if (userType === "new") {
      // Show face capture for new users (if not already required above)
      setShowFaceCapture(true);
      return;
    } else {
      // Non-biometric or returning without face scan
      const timestamp = Date.now().toString(36);
      const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
      const generatedCode = `AS-${timestamp.slice(-4).toUpperCase()}-${randomPart}`;
      
      submitData(data, data["Full Name"] || userName || "Guest", false, profilePhoto || undefined);
      // Broadcast submission to host
      wsSend("submission", {
        clientName: data["Full Name"] || userName || "Guest",
        timestamp: Date.now(),
        faceVerified: false,
        photo: profilePhoto || "",
        userId: clientId,
        participantId: generatedCode
      });
      const displayData = {
        name: data["Full Name"] || userName || "Guest",
        participantId: generatedCode,
        timestamp: new Date().toISOString(),
        photo: profilePhoto || "",
        ...data
      };
      setSubmissionData(displayData);
      setSubmitted(true);
      reset();
    }
  };

  const [replyTo, setReplyTo] = useState<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [chatVolume, setChatVolume] = useState(0.6);
  const [selectedSound, setSelectedSound] = useState("crisp-click");
  const [showSettings, setShowSettings] = useState(false);

  const notificationSounds = [
    { id: "minimal-ping", name: "Minimal Ping", url: "https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3" },
    { id: "glass-tap", name: "Glass Tap", url: "https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3" },
    { id: "soft-pulse", name: "Soft Pulse", url: "https://assets.mixkit.co/active_storage/sfx/3005/3005-preview.mp3" },
    { id: "crisp-click", name: "Crisp Click", url: "https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3" },
    { id: "zen-bowl", name: "Zen Bowl", url: "https://assets.mixkit.co/active_storage/sfx/1114/1114-preview.mp3" }
  ];

  const settingsRef = useRef<HTMLDivElement>(null);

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
    const sound = notificationSounds.find(s => s.id === selectedSound);
    if (sound) {
      audioRef.current = new Audio(sound.url);
      audioRef.current.loop = false;
      audioRef.current.volume = chatVolume;
    }
  }, [selectedSound, chatVolume]);

  const [lastMessageId, setLastMessageId] = useState<number | null>(() => {
    // Initialize with the timestamp of the last message to avoid alerting on already existing messages
    if (messages.length > 0) {
      return messages[messages.length - 1].timestamp;
    }
    return null;
  });

  useEffect(() => {
    if (messages.length > 0) {
      const latestMsg = messages[messages.length - 1];
      // Only play sound if it's a new message that arrived after our initial state
      if (lastMessageId !== null && latestMsg.timestamp > lastMessageId) {
        setLastMessageId(latestMsg.timestamp);
        // Reset and play
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(() => console.log("Audio play blocked"));
        }
      } else if (lastMessageId === null) {
        // First set of messages received, just track the ID without sound
        setLastMessageId(latestMsg.timestamp);
      }
    }
  }, [messages, lastMessageId]);

  const scrollToMessage = (msgId: string) => {
    const element = document.getElementById(`msg-${msgId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      element.classList.add("ring-2", "ring-primary", "ring-offset-2");
      setTimeout(() => {
        element.classList.remove("ring-2", "ring-primary", "ring-offset-2");
      }, 2000);
    }
  };

  const sendMessage = async (content: string, senderName: string, photo?: string | null) => {
    try {
      const message = {
        sessionId: availableSession.id,
        senderId: clientId,
        senderName: senderName,
        content: content,
        timestamp: Date.now(),
        photo: photo
      };
      
      await apiPost("/api/chat", message);
    } catch (err) {
      console.error("Failed to send message:", err);
    }
  };

  const handleSendChat = () => {
    if (!chatInput.trim()) return;
    const nameToUse = submissionData?.name || submissionData?.["Full Name"] || userName || "Guest";
    const photoToUse = submissionData?.photo || profilePhoto;
    // Include the original message ID in the content for linking
    const content = replyTo ? `[Reply to ${replyTo.senderName} ID:${replyTo.timestamp}: ${replyTo.content.substring(0, 20)}...] ${chatInput}` : chatInput;
    sendMessage(content, nameToUse, photoToUse);
    // Broadcast message to host
    wsSend("message", { 
      senderName: nameToUse, 
      content,
      timestamp: new Date().toISOString()
    });
    setChatInput("");
    setReplyTo(null);
  };

  const handleSetUserName = (val: string) => {
    setUserName(val);
  };

  const [isReturning, setIsReturning] = useState(false);
  const [lookupId, setLookupId] = useState("");
  const [userType, setUserType] = useState<"new" | "returning" | null>(null);

  const handleReturningCheckin = () => {
    if (!lookupId.trim()) return;
    setIsScanning(true);
    
    setTimeout(async () => {
      try {
        // First try server-side search
        const res = await fetch(`/api/face/search?query=${encodeURIComponent(lookupId)}`);
        const data = await res.json();
        
        if (data.results?.length > 0) {
          const student = data.results[0];
          setFoundReturningUser(student);
          setIsScanning(false);
          return;
        }
      } catch (err) {
        console.error("Server search failed, trying local registry:", err);
      }

      // Fetch master registry from server API
      const masterRegistryResponse = await apiGet("/api/face/enrolled");
      const masterRegistry = masterRegistryResponse?.identities || [];
      
      const student = masterRegistry.find((s: any) => {
        const searchId = lookupId.toLowerCase();
        if (s.participantId?.toLowerCase() === searchId) return true;
        if (s.name?.toLowerCase().includes(searchId)) return true;
        if (s.userId?.toLowerCase() === searchId) return true;
        if (s.formData) {
          return Object.values(s.formData).some(val => 
            String(val).toLowerCase().includes(searchId)
          );
        }
        return false;
      });

      if (student) {
        setFoundReturningUser(student);
      } else {
        alert("No profile found. Please check the information and try again, or register as a new participant.");
      }
      setIsScanning(false);
    }, 500);
  };

  // Handle successful face verification for returning participants
  const handleReturningFaceSuccess = (match: any) => {
    console.log("Face verification success for returning participant:", match);
    console.log("Pending returning data:", pendingReturningData);
    
    if (pendingReturningData) {
      // Validate that the match is for the expected person
      // Check userId as primary identifier since participantId might be optional
      const matchUserId = match.userId || match.userId;
      const pendingUserId = pendingReturningData.userId || "";
      const matchParticipantId = match.participantId || "";
      const pendingParticipantId = pendingReturningData.participantId || "";
      
      console.log("Comparing:", { matchUserId, pendingUserId, matchParticipantId, pendingParticipantId });
      
      // If we have userId to compare, use that (more reliable)
      if (pendingUserId && matchUserId && matchUserId !== pendingUserId) {
        alert("Face matched a different person. Please try again or contact support.");
        setShowFaceVerify(false);
        setPendingReturningData(null);
        setLookupId("");
        return;
      }
      
      // Otherwise try participantId if both have it
      if (pendingParticipantId && matchParticipantId && matchParticipantId !== pendingParticipantId) {
        alert("Face matched a different person. Please try again or contact support.");
        setShowFaceVerify(false);
        setPendingReturningData(null);
        setLookupId("");
        return;
      }

      // Update submission data with the matched profile from verification
      // If editing, merge new formData from pendingReturningData
      const finalSubmissionData = {
        name: pendingReturningData.formData?.["Full Name"] || match.userName || pendingReturningData.name || "",
        participantId: match.participantId || pendingReturningData.participantId || "",
        userId: match.userId || pendingReturningData.userId || "",
        formData: pendingReturningData.formData || match.formData || {},
        photo: match.photo || pendingReturningData.photo || "",
        timestamp: new Date().toISOString(),
        faceVerified: true,
      };

      console.log("Final submission data:", finalSubmissionData);
      
      handleSetUserName(pendingReturningData.formData?.["Full Name"] || match.userName || pendingReturningData.name);
      setSubmissionData(finalSubmissionData);
      setShowFaceVerify(false);
      setIsReturning(false);
      setUserType("returning");
      setSubmitted(true);
      setPendingReturningData(null);
      setLookupId("");
      
      // Broadcast check-in to host with full data including photo
      wsSend("submission", {
        clientName: pendingReturningData.formData?.["Full Name"] || match.userName || pendingReturningData.name,
        timestamp: Date.now(),
        faceVerified: true,
        isReturning: true,
        photo: match.photo || pendingReturningData.photo || "",
        participantId: match.participantId || pendingReturningData.participantId || "",
        userId: match.userId || pendingReturningData.userId || "",
        formData: pendingReturningData.formData || match.formData || {}
      });
    }
  };

  // Handle returning participant camera capture
  const handleReturningFaceCapture = (imageData: string) => {
    setCapturedPhotoForVerification(imageData);
    setVerificationError("");
    setShowReturningCamera(false);
  };

  // Handle returning participant verification with progress
  const handleReturningVerify = async () => {
    if (!modelsLoaded) {
      setVerificationMessage("Loading face recognition models...");
      try {
        await loadFaceAPIModels();
        setModelsLoaded(true);
      } catch (err) {
        setVerificationMessage("✗ Failed to load models. Please refresh and try again.");
        setIsVerifyingReturning(false);
        return;
      }
    }

    setIsVerifyingReturning(true);
    setVerificationMessage("Extracting face features...");
    
    try {
      const img = new Image();
      img.src = capturedPhotoForVerification || "";
      
      img.onload = async () => {
        setVerificationMessage("Analyzing facial pattern...");
        
        // Extract descriptor using face-api
        const detections = await (window as any).faceapi
          .detectAllFaces(img)
          .withFaceLandmarks()
          .withFaceDescriptors();
        
        if (detections.length === 0) {
          setVerificationMessage("");
          setVerificationError("✗ No face detected in photo. Please try again.");
          setIsVerifyingReturning(false);
          return;
        }
        
        const descriptor = detections[0].descriptor;
        
        setVerificationMessage("Searching database...");
        
        // Send to server for verification
        const response = await apiPost("/api/face/verify", {
          descriptor: Array.from(descriptor),
          expectedUserId: foundReturningUser?.userId,
        });
        
        const result = response;
        
        if (result.verified && !result.cooldownActive) {
          setVerificationMessage("✓ Identity verified! Processing...");
          setVerificationError("");
          
          // Wait for visual feedback then mark as submitted
          setTimeout(() => {
            handleReturningVerificationSuccess(result);
          }, 1500);
        } else if (result.cooldownActive) {
          setVerificationMessage("");
          setVerificationError(`⏱ Already checked in. Wait ${result.cooldownRemainingSeconds}s.`);
          setIsVerifyingReturning(false);
        } else {
          const confidence = Math.round((result.confidence || 0) * 100);
          setVerificationMessage("");
          setVerificationError(`✗ Face did not match (${confidence}% confidence). Please try again.`);
          setIsVerifyingReturning(false);
        }
      };
      
      img.onerror = () => {
        setVerificationMessage("");
        setVerificationError("Error loading image. Please try again.");
        setIsVerifyingReturning(false);
      };
    } catch (err) {
      console.error("Verification error:", err);
      setVerificationMessage("");
      setVerificationError("Error during verification. Please try again.");
      setIsVerifyingReturning(false);
    }
  };

  // Handle returning participant verification success
  const handleReturningVerificationSuccess = (result: any) => {
    const finalSubmissionData = {
      name: result.userName || foundReturningUser?.userName || "",
      participantId: result.participantId || foundReturningUser?.participantId || "",
      userId: result.userId || foundReturningUser?.userId || "",
      formData: result.formData || foundReturningUser?.formData || {},
      photo: result.photo || foundReturningUser?.photo || "",
      timestamp: new Date().toISOString(),
      faceVerified: true,
    };

    handleSetUserName(result.userName || foundReturningUser?.userName);
    setSubmissionData(finalSubmissionData);
    setIsVerifyingReturning(false);
    setShowReturningCamera(false);
    setCapturedPhotoForVerification(null);
    setFoundReturningUser(null);
    setLookupId("");
    setIsReturning(false);
    setUserType("returning");
    setSubmitted(true);
    setIsLoggedIn(true);
    
    // Record submission both locally and broadcast to host
    submitData(
      finalSubmissionData.formData,
      result.userName || foundReturningUser?.userName,
      true,
      finalSubmissionData.photo
    );
    
    // Broadcast check-in to host via WebSocket with full data
    wsSend("submission", {
      clientName: result.userName || foundReturningUser?.userName,
      timestamp: Date.now(),
      faceVerified: true,
      isReturning: true,
      photo: finalSubmissionData.photo || "",
      participantId: result.participantId || foundReturningUser?.participantId || "",
      userId: result.userId || foundReturningUser?.userId || "",
      formData: finalSubmissionData.formData || {}
    });
  };

  const chatEndRef = useRef<HTMLDivElement>(null);
  const prevMessageCount = useRef(0);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [activeTab, setActiveTab] = useState("form");

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    chatEndRef.current?.scrollIntoView({ behavior, block: "nearest" });
  };

  useEffect(() => {
    if (activeTab === "chat" && messages.length > prevMessageCount.current) {
      if (isAtBottom) {
        scrollToBottom("smooth");
      }
      prevMessageCount.current = messages.length;
    }
  }, [messages, activeTab, isAtBottom]);

  const handleChatScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isBottom = Math.abs(target.scrollHeight - target.clientHeight - target.scrollTop) < 50;
    setIsAtBottom(isBottom);
  };

  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  
  const shareUrl = serverConfig 
    ? `${serverConfig.baseUrl}${window.location.pathname}${window.location.search}`
    : window.location.href;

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

  const handleLogout = () => {
    // DO NOT delete face profile from server - keep enrolled data persistent
    // Users need to find their data if there are issues
    setUserName("");
    setUserType(null);
    setSubmitted(false);
    setIsLoggedIn(false);
    setSubmissionData(null);
    setProfilePhoto(null);
    setActiveTab("form");
  };

  const handleJoinDiscoveredSession = (sessionId: string) => {
    // Join the selected session by redirecting with session ID
    window.location.href = `/client?session=${sessionId}`;
  };

  const handleManualSessionLookup = async () => {
    if (!manualSessionId.trim()) return;
    
    setManualSessionLoading(true);
    try {
      const data = await apiGet("/api/session/active");
      
      if (data.session && data.session.id === manualSessionId && (data.session.status === "active" || data.session.status === "paused")) {
        // Session found and ID matches!
        // Redirect to the correct URL with this session ID
        window.location.href = `/client?session=${manualSessionId}`;
      } else {
        // Session not found or ID doesn't match
        alert("Session not found. Please check the session ID and try again.");
      }
    } catch (err) {
      console.error("Error looking up session:", err);
      alert("Failed to look up session. Please try again.");
    } finally {
      setManualSessionLoading(false);
    }
  };

  if (isConnected && availableSession) {
    return (
      <div className="min-h-screen bg-muted/30 flex flex-col relative overflow-hidden">
        {/* Session Paused Overlay */}
        <AnimatePresence>
          {isSessionPaused && (
            <>
              {/* Greyed out background overlay */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm"
              />
              {/* Pause modal */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="fixed inset-0 z-[201] flex items-center justify-center p-6"
              >
                <div className="bg-card border-2 border-yellow-500/30 rounded-3xl p-10 shadow-2xl max-w-md w-full space-y-6 text-center">
                  <div className="w-16 h-16 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto">
                    <Clock className="w-8 h-8 text-yellow-600" />
                  </div>
                  <div className="space-y-3">
                    <h3 className="text-2xl font-bold text-yellow-700">Session Paused</h3>
                    <p className="text-base text-foreground leading-relaxed">
                      The host has paused the session. Please wait for the host to resume before you can continue.
                    </p>
                    <p className="text-sm text-muted-foreground italic pt-2">
                      All activities have been temporarily frozen.
                    </p>
                  </div>
                  <div className="pt-4">
                    <div className="flex items-center justify-center gap-2 text-yellow-600">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                      >
                        <Clock className="w-5 h-5" />
                      </motion.div>
                      <span className="text-sm font-medium">Waiting for host...</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showPhotoUpload && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[115] bg-background/80 backdrop-blur-xl flex flex-col items-center justify-center p-8"
            >
              <div className="max-w-md w-full p-8 bg-card border shadow-2xl rounded-[3rem] text-center space-y-8">
                <div className="space-y-2">
                  <h3 className="text-2xl font-black tracking-tighter">
                    Profile Identity
                  </h3>
                  <p className="text-muted-foreground font-medium">
                    {availableSession.allowAvatars 
                      ? "Choose an avatar or upload a real photo for your profile."
                      : "The host requires a real profile photo for identification."}
                  </p>
                </div>

                <div className="space-y-6">
                  <div className="relative mx-auto w-32 h-32">
                    <div className="w-32 h-32 rounded-[2rem] bg-muted flex items-center justify-center overflow-hidden border-4 border-dashed border-primary/20 hover:border-primary/40 transition-colors pointer-events-none">
                      {profilePhoto ? (
                        <img src={profilePhoto} className="w-full h-full object-cover" alt="Profile preview" />
                      ) : (
                        <UsersIcon className="w-12 h-12 text-muted-foreground/40" />
                      )}
                    </div>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handlePhotoUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer z-10 w-full h-full"
                    />
                  </div>

                  {availableSession.allowAvatars && (
                    <div className="space-y-3">
                      <Label className="text-[10px] font-black uppercase tracking-widest opacity-50">Quick Avatars</Label>
                      <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto p-2">
                        {Array.from({ length: 20 }).map((_, i) => {
                          const avatarSeed = `avatar-${i}`;
                          const avatarUrl = `https://api.dicebear.com/7.x/lorelei/svg?seed=${avatarSeed}&scale=80`;
                          return (
                            <button
                              key={i}
                              onClick={() => {
                                setProfilePhoto(avatarUrl);
                              }}
                              className={cn(
                                "w-14 h-14 rounded-xl border-2 transition-all overflow-hidden hover:scale-110 cursor-pointer",
                                profilePhoto === avatarUrl 
                                  ? "border-primary shadow-lg shadow-primary/40" 
                                  : "border-primary/20 hover:border-primary/40"
                              )}
                              title={`Avatar ${i + 1}`}
                            >
                              <img 
                                src={avatarUrl}
                                alt={`Avatar ${i + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-3">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setProfilePhoto(null);
                      setShowPhotoUpload(false);
                    }}
                    className="flex-1 font-bold"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      if (!profilePhoto) {
                        alert(availableSession.allowAvatars ? "Please select an avatar or upload a photo." : "Please upload a profile photo.");
                        return;
                      }
                      setShowPhotoUpload(false);
                    }}
                    className="flex-1 font-black uppercase tracking-widest shadow-lg shadow-primary/20"
                    disabled={!profilePhoto}
                  >
                    Confirm
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showFaceCapture && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] bg-background/80 backdrop-blur-xl flex flex-col items-center justify-center p-4 overflow-y-auto"
            >
              <div className="max-w-2xl w-full my-auto">
                <Card className="p-8 bg-card border shadow-2xl rounded-3xl">
                  <div className="mb-6 space-y-2">
                    <h3 className="text-3xl font-black tracking-tighter">Face Recognition</h3>
                    <p className="text-muted-foreground font-medium">
                      Capture 3-5 photos of your face for enrollment
                    </p>
                  </div>

                  <FaceCapture
                    userId={user?.id || Math.random().toString(36).substring(7)}
                    userName={formData["Full Name"] || userName || "Guest"}
                    formData={formData}
                    onCapture={handleFaceCapture}
                    onCancel={() => {
                      setShowFaceCapture(false);
                      setShowPhotoUpload(false);
                    }}
                    minPhotos={3}
                    maxPhotos={5}
                  />
                </Card>
              </div>
            </motion.div>
          )}

          {showFaceVerify && pendingReturningData && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] bg-background/80 backdrop-blur-xl flex flex-col items-center justify-center p-4 overflow-y-auto"
            >
              <div className="max-w-2xl w-full my-auto">
                <Card className="p-8 bg-card border shadow-2xl rounded-3xl">
                  <div className="mb-6 space-y-2">
                    <h3 className="text-3xl font-black tracking-tighter">Face Verification</h3>
                    <p className="text-muted-foreground font-medium">
                      {isEditing 
                        ? "Verify your identity to save your changes" 
                        : "Verify your identity to complete check-in"}
                    </p>
                  </div>

                  <FaceVerify
                    userId={pendingReturningData?.participantId || undefined}
                    onSuccess={handleReturningFaceSuccess}
                    onCancel={() => {
                      setShowFaceVerify(false);
                      setPendingReturningData(null);
                      setLookupId("");
                    }}
                  />
                </Card>
              </div>
            </motion.div>
          )}

        </AnimatePresence>

        <AnimatePresence>
          {!userType && !submitted && activeTab === "form" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] bg-background/80 backdrop-blur-xl flex flex-col items-center justify-center p-8"
            >
              <div className="max-w-md w-full space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-3xl font-black tracking-tighter text-foreground">
                    Connect to:{" "}
                    <span className="text-primary font-black">
                      {availableSession.hostName}
                    </span>
                  </h2>
                  <p className="text-muted-foreground font-medium">
                    Please select your registration status to continue.
                  </p>
                </div>
                <div className="grid gap-4">
                  <Button
                    onClick={() => {
                      setUserType("new");
                      setIsReturning(false);
                    }}
                    className="h-24 text-lg font-black rounded-3xl border-2 border-primary/20 bg-card hover:bg-primary/5 text-foreground flex flex-col items-center justify-center gap-1 transition-all hover:scale-[1.02] shadow-xl"
                    variant="outline"
                  >
                    <UserPlus className="w-6 h-6 text-primary" />
                    New Participant
                  </Button>
                  <Button
                    onClick={() => {
                      setUserType("returning");
                      setIsReturning(true);
                    }}
                    className="h-24 text-lg font-black rounded-3xl border-2 border-accent/20 bg-card hover:bg-accent/5 text-foreground flex flex-col items-center justify-center gap-1 transition-all hover:scale-[1.02] shadow-xl"
                    variant="outline"
                  >
                    <UsersIcon className="w-6 h-6 text-accent" />
                    Returning Participant
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <header className="bg-card border-b px-8 py-4 flex items-center justify-between sticky top-0 z-50">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-accent animate-pulse" />
            <h1 className="font-bold text-lg">
              <span className="text-primary">
                {availableSession.hostName}
              </span>
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setShowShareModal(true)}
              className="gap-2 font-bold text-primary hover:bg-primary/5"
              disabled={isSessionPaused}
            >
              <Share2 className="w-4 h-4" /> Share
            </Button>
            
            {(isLoggedIn || submitted) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-xs font-bold text-destructive hover:text-destructive hover:bg-destructive/10 gap-2"
                disabled={isSessionPaused}
              >
                Logout
              </Button>
            )}

            <div className="flex items-center gap-4">
              {(isLoggedIn || submitted) && (userName || submissionData?.name) ? (
                <div className="flex items-center gap-3 pl-4 border-l">
                  <div className="flex flex-col items-end hidden sm:flex text-right">
                    <span className="text-xs font-black text-foreground leading-none">{userName || submissionData?.name}</span>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-accent/10 flex items-center justify-center border-2 border-accent/20 overflow-hidden shadow-sm">
                    {submissionData?.photo ? (
                      <img src={submissionData?.photo} className="w-full h-full object-cover" alt={userName || submissionData?.name} />
                    ) : (
                      <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${userName || submissionData?.name}`} className="w-full h-full object-cover" alt={userName || submissionData?.name} />
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className={cn(
          "p-4 md:p-8 flex flex-col gap-8 max-w-[1700px] mx-auto w-full flex-1 mb-8 transition-all duration-300",
          isSessionPaused && "opacity-40 pointer-events-none"
        )}>
          <div className="px-4">
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-4 max-w-md mx-auto bg-card border shadow-sm h-11">
                <TabsTrigger
                  value="form"
                  disabled={isSessionPaused}
                  className="gap-1.5 font-bold px-1 text-[9px] py-1"
                >
                  <Activity className="w-3.5 h-3.5" /> Form
                </TabsTrigger>
                <TabsTrigger
                  value="chat"
                  disabled={!isLoggedIn || isSessionPaused}
                  className="gap-1.5 font-bold px-1 text-[9px] py-1 disabled:opacity-50 data-[state=active]:bg-primary/10"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Chat
                </TabsTrigger>
                <TabsTrigger
                  value="stats"
                  disabled={!isLoggedIn || isSessionPaused}
                  className="gap-1.5 font-bold px-1 text-[9px] py-1 relative disabled:opacity-50 data-[state=active]:bg-primary/10"
                >
                  <BarChart3 className="w-3.5 h-3.5" /> Network
                  <span className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-[7px] text-white ring-1 ring-background">
                    3
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="analytics"
                  disabled={!isLoggedIn || isSessionPaused}
                  className="gap-1.5 font-bold px-1 text-[9px] py-1 disabled:opacity-50 data-[state=active]:bg-primary/10"
                >
                  <TrendingUp className="w-3.5 h-3.5" /> My Stats
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="w-full max-w-2xl mx-auto space-y-6">
            {activeTab === "form" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {userType && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setUserType(null)}
                    className="mb-2 gap-2 font-bold text-muted-foreground hover:text-foreground"
                    disabled={isSessionPaused}
                  >
                    <ChevronLeft className="w-4 h-4" /> Change Status
                  </Button>
                )}

                {!isLoggedIn && !userType && !submitted && (
                  <div className="p-8 text-center space-y-4 bg-card rounded-3xl border border-dashed">
                    <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                      <ShieldCheck className="w-8 h-8 text-primary" />
                    </div>
                    <h3 className="font-bold">Authentication Required</h3>
                    <p className="text-sm text-muted-foreground">
                      Please complete the setup process to access other features.
                    </p>
                  </div>
                )}

                {isReturning && !submitted ? (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Card className="p-8 border-none shadow-2xl bg-card/80 backdrop-blur-xl relative overflow-hidden">
                      <div className="relative z-10 space-y-6">
                        <div>
                          <h3 className="text-sm font-black text-foreground uppercase tracking-widest mb-2">
                            Returning Participant
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Enter any information from your registration (ID, Name, Email, etc.) to check in.
                          </p>
                        </div>

                        {/* Classic check-in flow */}

                        {!foundReturningUser ? (
                          // Search stage
                          <div className="space-y-4">
                            <div className="space-y-2 text-left">
                              <Label className="text-[10px] font-black uppercase tracking-widest opacity-50 ml-1">
                                Registration Information
                              </Label>
                              <Input
                                placeholder="Enter any registered detail"
                                value={lookupId}
                                onChange={(e) => setLookupId(e.target.value)}
                                disabled={isSessionPaused}
                                className="h-12 bg-muted/50 border-none rounded-2xl font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                              />
                            </div>
                            <Button
                              onClick={handleReturningCheckin}
                              disabled={!lookupId.trim() || isScanning || isSessionPaused}
                              className="w-full h-12 rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-primary/20"
                            >
                              {isScanning ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                              Search
                            </Button>
                          </div>
                        ) : (
                          // User found stage
                          <div className="space-y-6">
                            <div className="bg-primary/10 border border-primary/30 rounded-2xl p-6 text-center space-y-3">
                              <p className="text-sm text-foreground">User Found:</p>
                              <h2 className="text-2xl font-black text-primary">
                                {foundReturningUser.userName || foundReturningUser.name || "User"}
                              </h2>
                            </div>

                            {!showReturningCamera && !capturedPhotoForVerification ? (
                              // Button to start camera
                              <div className="space-y-3">
                                <Button
                                  onClick={() => setShowReturningCamera(true)}
                                  disabled={isSessionPaused}
                                  className="w-full h-12 rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-primary/20 gap-2"
                                >
                                  <Camera className="w-4 h-4" />
                                  Go to Face Verification
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setFoundReturningUser(null);
                                    setLookupId("");
                                  }}
                                  disabled={isSessionPaused}
                                  className="w-full h-10 rounded-2xl font-bold uppercase tracking-widest"
                                >
                                  Search Again
                                </Button>
                              </div>
                            ) : null}

                            {showReturningCamera && !capturedPhotoForVerification && (
                              // Camera component
                              <div className="space-y-4">
                                <CameraView
                                  onCapture={handleReturningFaceCapture}
                                  onCancel={() => setShowReturningCamera(false)}
                                />
                              </div>
                            )}

                            {capturedPhotoForVerification && !isVerifyingReturning ? (
                              // Photo review stage
                              <div className="space-y-4">
                                <div className="rounded-3xl overflow-hidden border-4 border-primary/20 aspect-square max-h-64 mx-auto bg-muted">
                                  <img src={capturedPhotoForVerification} className="w-full h-full object-cover" alt="Captured face" />
                                </div>
                                
                                {verificationError && (
                                  <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-lg text-sm font-bold">
                                    {verificationError}
                                  </div>
                                )}
                                
                                <div className="space-y-3">
                                  <Button
                                    onClick={handleReturningVerify}
                                    disabled={isSessionPaused}
                                    className="w-full h-12 rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-primary/20 gap-2"
                                  >
                                    <ShieldCheck className="w-4 h-4" />
                                    Verify
                                  </Button>
                                  <Button
                                    variant="outline"
                                    onClick={() => {
                                      setCapturedPhotoForVerification(null);
                                      setVerificationError("");
                                      setShowReturningCamera(true);
                                    }}
                                    disabled={isSessionPaused}
                                    className="w-full h-10 rounded-2xl font-bold uppercase tracking-widest"
                                  >
                                    Capture Again
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    onClick={() => {
                                      setCapturedPhotoForVerification(null);
                                      setShowReturningCamera(false);
                                      setFoundReturningUser(null);
                                      setLookupId("");
                                      setIsReturning(false);
                                      setUserType(null);
                                    }}
                                    disabled={isSessionPaused}
                                    className="w-full h-10 rounded-2xl font-bold text-destructive hover:bg-destructive/10"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : null}

                            {isVerifyingReturning ? (
                              // Verification progress stage
                              <div className="space-y-6">
                                <div className="bg-gradient-to-b from-primary/10 to-transparent rounded-2xl p-8 text-center space-y-4">
                                  <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                                    className="flex justify-center"
                                  >
                                    <ScanFace className="w-12 h-12 text-primary" />
                                  </motion.div>
                                  <p className="text-base font-bold text-foreground">
                                    {verificationMessage}
                                  </p>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                ) : userType === "new" && !submitted ? (
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                    <Card className="p-8 border-none shadow-2xl bg-card/80 backdrop-blur-xl relative overflow-hidden">
                      <div className="relative z-10 space-y-8">
                        <div>
                          <h3 className="text-sm font-black text-foreground uppercase tracking-widest mb-1">
                            New Registration
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Complete the fields below to join the session.
                          </p>
                        </div>

                        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 text-left">
                          {availableSession?.requireProfilePicture && (
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black uppercase tracking-widest opacity-50 ml-1">
                                Profile Picture
                                <span className="text-primary ml-1">*</span>
                              </Label>
                              <div 
                                onClick={() => setShowPhotoUpload(true)}
                                className="aspect-square w-32 bg-muted/50 border-2 border-dashed border-primary/20 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:bg-primary/5 transition-colors group overflow-hidden"
                              >
                                {profilePhoto ? (
                                  <img src={profilePhoto} className="w-full h-full object-cover" alt="Profile" />
                                ) : (
                                  <>
                                    <div className="p-3 bg-primary/10 rounded-xl mb-2 group-hover:scale-110 transition-transform">
                                      <UsersIcon className="w-6 h-6 text-primary" />
                                    </div>
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider text-center px-2">Upload Photo</span>
                                  </>
                                )}
                              </div>
                            </div>
                          )}

                          {availableSession.formSchema
                            .filter((field: any) => field.label !== "Identity Verification")
                            .map((field: any) => (
                              <div key={field.label} className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-50 ml-1">
                                  {field.label}
                                  {field.required && !field.optional && <span className="text-primary ml-1">*</span>}
                                  {field.optional && <span className="text-[10px] lowercase font-normal opacity-50 ml-1">(Optional)</span>}
                                </Label>
                                <Input
                                  type={field.type === "number" ? "number" : "text"}
                                  placeholder={`Enter ${field.label.toLowerCase()}${field.optional ? ' (optional)' : ''}`}
                                  disabled={isSessionPaused}
                                  className={cn(
                                    "h-12 bg-muted/50 border-none rounded-2xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                    errors[field.label] && "ring-2 ring-destructive ring-offset-2"
                                  )}
                                  {...register(field.label, { required: !field.optional })}
                                />
                                {errors[field.label] && (
                                  <span className="text-[10px] font-bold text-destructive uppercase tracking-tighter ml-1">
                                    This field is required
                                  </span>
                                )}
                              </div>
                            ))}
                          <Button
                            type="submit"
                            disabled={isSessionPaused}
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-lg shadow-xl shadow-primary/20 mt-4 group disabled:opacity-50"
                          >
                            {isEditing ? "Save Edits" : "Continue"}
                            <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                          </Button>
                        </form>
                      </div>
                    </Card>
                  </motion.div>
                ) : null}

                {submitted && submissionData && (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                    <Card className="p-10 border-none shadow-2xl bg-gradient-to-br from-primary/5 via-card to-accent/5 rounded-[3rem] relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-8">
                        <CheckCircle className="w-20 h-20 text-primary/10" />
                      </div>
                      <div className="relative z-10 space-y-8 text-center">
                        <div className="flex items-center justify-between pb-6 mb-2 border-b">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <h2 className="text-4xl font-black tracking-tighter text-left">Check-in Verified</h2>
                              <CheckCircle className="w-5 h-5 text-primary opacity-20 shrink-0 mt-1" />
                            </div>
                            <p className="text-muted-foreground font-medium text-left">Your attendance has been recorded successfully.</p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              reset(submissionData);
                              setSubmitted(false);
                              setUserType("new");
                              setIsEditing(true);
                            }}
                            className="rounded-xl border-primary/20 hover:bg-primary/5 font-bold gap-2 shrink-0"
                          >
                            <UserPlus className="w-4 h-4" /> Edit Info
                          </Button>
                        </div>
                        <div className="bg-background/50 backdrop-blur-md rounded-[2.5rem] p-8 border border-white/10 space-y-6 text-left">
                          {submissionData && (
                            <>
                              {Object.entries(submissionData)
                                .filter(([key]) => !["timestamp", "biometricType", "photo", "name", "participantId", "userId", "faceVerified"].includes(key))
                                .map(([key, value]) => (
                                  <div key={key} className="flex items-center justify-between pb-4 border-b border-dashed">
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-40">{key}</span>
                                    <span className={cn("font-black text-foreground text-sm", key.toLowerCase().includes("id") && "font-mono text-primary")}>
                                      {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                    </span>
                                  </div>
                                ))}
                            </>
                          )}
                          
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-40">Verification</span>
                            <div className="flex items-center gap-2">
                              <ScanFace className="w-4 h-4 text-accent" />
                              <span className="font-black uppercase text-[10px] tracking-wider text-accent">
                                Face Secure
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                )}

                {submitted && !submissionData && (
                  <Card className="p-8 text-center space-y-4 bg-card rounded-3xl border border-dashed">
                    <div className="animate-spin">
                      <Loader2 className="w-8 h-8 text-primary mx-auto" />
                    </div>
                    <h3 className="font-bold">Processing Check-in...</h3>
                    <p className="text-sm text-muted-foreground">
                      Your data is being saved. Please wait.
                    </p>
                  </Card>
                )}
              </div>
            )}

            {activeTab === "chat" && (
              <div className="flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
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
                          <Bell className="w-5 h-5" />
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
                        <div key={i} id={`msg-${msg.timestamp}`} className={cn("flex gap-3", msg.senderId === user?.id ? "flex-row-reverse" : "flex-row")}>
                          <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0 border-2 border-background shadow-sm mt-6">
                            {msg.senderPhoto ? (
                              <img src={msg.senderPhoto} alt={msg.senderName} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full bg-muted flex items-center justify-center text-[10px] font-black text-muted-foreground">
                                {msg.senderName.charAt(0)}
                              </div>
                            )}
                          </div>
                          <div className={cn("flex flex-col gap-1.5 max-w-[85%]", msg.senderId === user?.id ? "items-end" : "items-start")}>
                            <div className="flex items-center gap-2 px-1">
                              <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">{msg.senderName}</span>
                              <span className="text-[8px] text-muted-foreground/40 font-bold">{format(new Date(msg.timestamp), "HH:mm")}</span>
                            </div>
                            <div className={cn("px-5 py-3 rounded-2xl text-sm font-medium shadow-sm relative group/msg transition-all duration-500", msg.senderId === user?.id ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-muted rounded-tl-none")}>
                              {msg.content.startsWith("[Reply to") ? (
                                <div 
                                  className="mb-2 pb-2 border-b border-current/20 opacity-80 text-[11px] italic cursor-pointer hover:underline text-left"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const idMatch = msg.content.match(/ID:(\d+)/);
                                    if (idMatch) scrollToMessage(idMatch[1]);
                                  }}
                                >
                                  {msg.content.split("]")[0].replace("[", "").replace(/ID:\d+/, "")}
                                </div>
                              ) : null}
                              {msg.content.startsWith("[Reply to") ? msg.content.split("]").slice(1).join("]").trim() : msg.content}
                              
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setReplyTo(msg)}
                                title="Reply to message"
                                className={cn(
                                  "absolute top-1/2 -translate-y-1/2 opacity-0 group-hover/msg:opacity-100 transition-opacity h-8 w-8 rounded-full bg-background border shadow-sm z-10",
                                  msg.senderId === user?.id ? "-left-10" : "-right-10"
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
                      <div className="flex items-center justify-between px-4 py-2 bg-muted/50 rounded-xl text-xs animate-in slide-in-from-bottom-2">
                        <div className="flex items-center gap-2 text-muted-foreground truncate">
                          <MessageSquare className="w-3 h-3" />
                          <span>Replying to <span className="font-bold">{replyTo.senderName}</span></span>
                          <span className="opacity-60 truncate">"{replyTo.content}"</span>
                        </div>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => setReplyTo(null)}
                          className="h-6 w-6 rounded-lg hover:bg-muted"
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyPress={(e) => e.key === "Enter" && !isSessionPaused && handleSendChat()}
                        placeholder={replyTo ? "Type your reply..." : "Type a message..."}
                        disabled={isSessionPaused}
                        className="h-12 bg-muted/50 border-none rounded-2xl font-medium px-5 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <Button onClick={handleSendChat} size="icon" disabled={isSessionPaused} className="h-12 w-12 rounded-2xl shadow-lg shadow-primary/20 shrink-0">
                        <Send className="w-5 h-5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "stats" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Card className="p-8 border-none shadow-2xl bg-card/80 backdrop-blur-xl rounded-[2.5rem]">
                  <div className="flex flex-col gap-8">
                    {/* Present List */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between px-2">
                        <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                          <UsersIcon className="w-4 h-4 text-primary" /> Present Now
                        </h3>
                        <span className="text-[10px] font-black bg-primary/10 text-primary px-2 py-1 rounded-lg uppercase">
                          3 Active
                        </span>
                      </div>
                      <div className="space-y-3">
                        {networkSubmissions && networkSubmissions.length > 0 ? (
                          networkSubmissions.map((sub, i) => (
                            <div key={sub.id} className="flex items-center justify-between p-4 bg-muted/30 rounded-3xl border border-transparent hover:border-primary/20 transition-all group">
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-background shadow-md bg-accent/10">
                                  {sub.photo || sub.data?.photo ? (
                                    <img 
                                      src={sub.photo || sub.data?.photo} 
                                      className="w-full h-full object-cover" 
                                      alt={sub.clientName}
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-xs font-black text-primary/40 bg-primary/5">
                                      {sub.clientName.charAt(0)}
                                    </div>
                                  )}
                                </div>
                                <div className="text-left">
                                  <p className="font-black text-sm">{sub.clientName}</p>
                                  <div className="flex items-center gap-2">
                                    <p className="text-[10px] font-mono text-muted-foreground uppercase">
                                      {sub.data["Student ID"] || sub.id.toUpperCase()}
                                    </p>
                                    <span className="flex items-center gap-0.5 text-[8px] font-black bg-accent/10 text-accent px-1.5 py-0.5 rounded uppercase tracking-tighter">
                                      <ShieldCheck className="w-2.5 h-2.5" /> {sub.faceVerified ? "Verified" : "System"}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-[8px] text-muted-foreground/60 font-black uppercase tracking-widest">Joined</p>
                                <p className="text-[10px] text-foreground font-bold">{format(sub.timestamp, "h:mm a")}</p>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-center py-8 opacity-40 italic text-xs">No active participants yet</div>
                        )}
                      </div>
                    </div>

                    {/* Absent List (Greyed Out) */}
                    <div className="space-y-4 pt-4 border-t border-dashed">
                      <div className="flex items-center justify-between px-2">
                        <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-50">
                          <Clock className="w-4 h-4" /> Expected Participants
                        </h3>
                      </div>
                      <div className="space-y-3 grayscale opacity-40">
                        {/* No hardcoded absent users */}
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "analytics" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="grid md:grid-cols-3 gap-6">
                  <Card className="p-6 text-center space-y-4 shadow-xl border-none bg-card/50">
                    <div className="w-24 h-24 rounded-full bg-primary/10 mx-auto overflow-hidden border-4 border-primary/20 flex items-center justify-center">
                      {submissionData?.photo ? (
                        <img 
                          src={submissionData?.photo} 
                          alt={userName} 
                          className="w-full h-full object-cover" 
                        />
                      ) : (
                        <span className="text-2xl font-black text-primary/40">{userName.charAt(0)}</span>
                      )}
                    </div>
                    <div>
                      <h2 className="text-2xl font-black">{userName}</h2>
                      <p className="text-muted-foreground font-mono text-xs uppercase tracking-tighter">
                        {submissionData?.["Student ID"] || "ABCAS-0FC2-K7JBG"}
                      </p>
                    </div>
                  </Card>
                  <Card className="p-6 md:col-span-2 grid grid-cols-2 gap-6 shadow-xl border-none bg-card/50">
                    <div className="space-y-2">
                      <Label className="text-xs uppercase font-bold text-muted-foreground">Attendance Rate</Label>
                      <div className="text-4xl font-black text-primary">{analytics.rate}%</div>
                      <Progress value={analytics.rate} className="h-2" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs uppercase font-bold text-muted-foreground">Verification Score</Label>
                      <div className="text-4xl font-black text-accent">{analytics.score}%</div>
                      <div className="text-[10px] font-bold text-accent uppercase tracking-widest">
                        {Number(analytics.score) > 90 ? "High Biometric Reliability" : "Standard Reliability"}
                      </div>
                    </div>
                  </Card>
                </div>

                <Card className="p-4 sm:p-6 shadow-xl border-none bg-card/50">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xs font-black uppercase tracking-widest flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-primary" /> Activity Heatmap
                    </h3>
                    <div className="flex items-center gap-2 bg-muted/50 p-1 rounded-lg">
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={prevMonth}>
                        <ChevronLeft className="w-3 h-3" />
                      </Button>
                      <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground min-w-[60px] text-center">
                        {monthNameLabel}
                      </div>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={nextMonth}>
                        <ChevronRight className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {["S", "M", "T", "W", "T", "F", "S"].map((day, idx) => (
                      <div key={`${day}-${idx}`} className="text-center text-[8px] font-black text-muted-foreground pb-1">{day}</div>
                    ))}
                    {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                      <div key={`pad-${i}`} className="h-8 rounded-md border border-dashed border-muted bg-muted/5 opacity-20" />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const dayNum = i + 1;
                      const isToday = dayNum === new Date().getDate() && currentMonth.getMonth() === new Date().getMonth();
                      const dDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), dayNum);
                      const dDayOfWeek = dDate.getDay();
                      const isSched = [1, 3, 5].includes(dDayOfWeek);
                      const isPst = dDate < new Date();
                      const attSeed = ((userName?.length || 5) * 7 + dayNum * 3) % 10;
                      const attnd = isSched && isPst && attSeed > 2; 
                      const mssd = isSched && isPst && !attnd;
                      let bClr = "bg-muted/5 border-muted/10 text-muted-foreground/30"; 
                      if (isSched && isPst) {
                        if (attnd) bClr = "bg-green-500/20 text-green-600 border-green-500/30";
                        else if (mssd) bClr = "bg-destructive/20 text-destructive border-destructive/30";
                      }
                      return (
                        <div 
                          key={`day-${i}`} 
                          className={cn(
                            "h-8 rounded-md border flex flex-col items-center justify-center transition-all hover:scale-105 cursor-default relative overflow-hidden",
                            isToday && "ring-1 ring-primary ring-offset-1 ring-offset-background z-10",
                            bClr,
                            (dDayOfWeek === 0 || dDayOfWeek === 6) && "opacity-40"
                          )}
                        >
                          {isToday && <div className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-primary" />}
                          <span className="text-[9px] font-bold">{dayNum}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex gap-3">
                      <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase">
                        <div className="w-2 h-2 rounded-sm bg-green-500/20 border border-green-500/30" /> Attended
                      </div>
                      <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase">
                        <div className="w-2 h-2 rounded-sm bg-destructive/20 border border-destructive/30" /> Missed
                      </div>
                      <div className="flex items-center gap-1.5 text-[8px] font-bold text-muted-foreground uppercase">
                        <div className="w-2 h-2 rounded-sm bg-muted/10 border border-muted/20" /> Off-day
                      </div>
                    </div>
                    <div className="text-[10px] font-black text-primary bg-primary/5 px-2 py-1 rounded border border-primary/10 uppercase">
                      Attendance: {analytics.rate}% ({analytics.attended}/{analytics.totalSched} Scheduled)
                    </div>
                  </div>
                </Card>
              </div>
            )}
          </div>
        </main>

        <AnimatePresence>
          {showShareModal && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-background/80 backdrop-blur-md">
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-sm">
                <Card className="p-6 border-none shadow-2xl space-y-6 relative bg-card/90 backdrop-blur-xl h-auto rounded-2xl">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-primary" />
                  <div className="text-center space-y-2">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <QrCode className="w-6 h-6 text-primary" />
                    </div>
                    <h2 className="text-xl font-black tracking-tight">Share Meeting</h2>
                    <p className="text-xs text-muted-foreground font-medium">Invite others to join this session.</p>
                  </div>
                  <div className="flex justify-center p-4 bg-white rounded-3xl shadow-inner">
                    <QRCodeSVG value={shareUrl} size={160} level="H" includeMargin={false} />
                  </div>
                  <div className="space-y-4 text-left">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Direct Link</Label>
                      <div className="flex gap-2">
                        <Input readOnly value={shareUrl} className="h-10 bg-muted/50 border-none font-mono text-xs" />
                        <Button size="icon" className="h-10 w-10 shrink-0 rounded-lg" onClick={copyToClipboard}>
                          {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                  <Button onClick={() => setShowShareModal(false)} className="w-full font-black uppercase tracking-widest h-12 rounded-xl shadow-lg">Close</Button>
                </Card>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
      {/* No navigation buttons - users must stay on this page until session is found */}

      <div className="mb-12 relative">
        <div className="w-28 h-28 bg-primary/10 rounded-full flex items-center justify-center animate-pulse">
          <Smartphone className="w-12 h-12 text-primary" />
        </div>
        {!availableSession && (
          <div className="absolute inset-0 rounded-full border-4 border-primary/20 animate-ping" />
        )}
      </div>
      <h1 className="text-3xl font-bold mb-4">
        {availableSession ? (
          "Session Found!"
        ) : (
          <span className="inline-flex">
            Scanning
            <span className="inline-flex w-8">
              <motion.span
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, times: [0, 0.5, 1], delay: 0 }}
              >
                .
              </motion.span>
              <motion.span
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, times: [0, 0.5, 1], delay: 0.5 }}
              >
                .
              </motion.span>
              <motion.span
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, times: [0, 0.5, 1], delay: 1 }}
              >
                .
              </motion.span>
            </span>
          </span>
        )}
      </h1>
      <p className="text-muted-foreground max-w-[280px] mb-12">
        {availableSession
          ? (
            <span>
              Connect to:{" "}
              <span className="font-black text-foreground">
                {availableSession.hostName}
              </span>
            </span>
          )
          : "We are searching for your host's local server."}
      </p>

      <div className="grid grid-cols-1 gap-4 w-full max-w-xs">
        {availableSession ? (
          <Button
            size="lg"
            className="w-full h-16 text-xl font-bold rounded-2xl shadow-2xl shadow-primary/30"
            onClick={connect}
          >
            Enter Session
          </Button>
        ) : (
          <div className="flex flex-col items-center gap-4 w-full">
            <div className="flex items-center gap-3 text-muted-foreground font-medium">
              <Loader2 className="w-5 h-5 animate-spin" /> Scanning network...
            </div>

            {/* Discovered Sessions List */}
            {discoveredSessions.length > 0 ? (
              <div className="w-full space-y-2">
                <p className="text-xs font-bold text-muted-foreground ml-1">Available Sessions</p>
                {discoveredSessions.map((session) => (
                  <Card 
                    key={session.id}
                    className="p-3 cursor-pointer hover:bg-primary/5 transition-colors border-primary/20 bg-card/50"
                    onClick={() => handleJoinDiscoveredSession(session.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold truncate">{session.hostName}</h3>
                        <p className="text-xs text-muted-foreground">
                          Status: <span className="capitalize font-medium">{session.status}</span>
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">{session.id}</p>
                      </div>
                      <Button
                        size="sm"
                        className="shrink-0 h-8"
                        onClick={() => handleJoinDiscoveredSession(session.id)}
                      >
                        Join
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">No sessions found. Searching...</p>
            )}

            <Card className="p-4 bg-muted/50 border-dashed w-full text-left">
              <div className="flex items-start gap-3">
                <HelpCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div className="w-full">
                  <h4 className="text-sm font-bold">Not finding it?</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">
                    Ensure you are connected to the local Wi-Fi. The host
                    must have the session active.
                  </p>
                  <div className="flex gap-2">
                    <Input
                      type="text"
                      placeholder="Enter session ID"
                      value={manualSessionId}
                      onChange={(e) => setManualSessionId(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleManualSessionLookup()}
                      disabled={manualSessionLoading}
                      className="h-8 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleManualSessionLookup}
                      disabled={manualSessionLoading || !manualSessionId.trim()}
                      className="h-8 text-xs whitespace-nowrap"
                    >
                      {manualSessionLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Check"
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}
      </div>
      <PortDetector />
    </div>
  );
}
