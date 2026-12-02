import { useState, useRef, useEffect, useCallback } from "react";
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
  ChevronLeft,
  Home as HomeIcon,
  ScanFace,
  UserPlus,
  ShieldCheck,
  HelpCircle,
  BarChart3,
  TrendingUp,
  Activity,
  Share2,
  QrCode,
  Copy,
  Check,
  ChevronRight,
  Calendar,
  Clock,
  Camera,
  BookOpenCheck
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
  const [userName, setUserName] = useState("");
  const [clientId] = useState(() => `client_${Math.random().toString(36).substr(2, 9)}`);
  
  const [isScanning, setIsScanning] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  
  const [isSessionPaused, setIsSessionPaused] = useState(false);
  const { config: serverConfig } = useServerConfig();
  const [manualSessionId, setManualSessionId] = useState("");
  const [manualSessionLoading, setManualSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [requestedSessionId] = useState(() => new URLSearchParams(window.location.search).get("session") || "");
  
  // Session state
  const [availableSession, setAvailableSession] = useState<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [networkSubmissions, setNetworkSubmissions] = useState<any[]>([]);

  // Session discovery for network scanning
  const { sessions: discoveredSessions, isScanning: isDiscovering, rescan } = useSessionDiscovery(
    !isConnected && !availableSession, // Only scan when not connected
    2000 // Scan every 2 seconds
  );

  // Find the exact shared session when a session-specific link is opened.
  const refreshSession = useCallback(async () => {
    setSessionError("");
    try {
      const active = await apiGet("/api/session/active");
      let found = active?.session || null;
      if (requestedSessionId && found?.id !== requestedSessionId) found = null;
      setAvailableSession(found);
      setIsConnected(!!found);
      if (requestedSessionId && !found) setSessionError("That session link does not match an available session. Ask the host to share the current check-in link.");
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : "We couldn't find a session right now.");
      setAvailableSession(null);
      setIsConnected(false);
    } finally {
      setIsLoadingSession(false);
    }
  }, [apiGet, requestedSessionId]);

  // Initial session fetch
  useEffect(() => {
    refreshSession();
  }, [refreshSession]);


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

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();

  const [formData, setFormData] = useState<Record<string, any>>({});

  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [showFaceCapture, setShowFaceCapture] = useState(false);
  const [showFaceVerify, setShowFaceVerify] = useState(false);
  const [pendingReturningData, setPendingReturningData] = useState<any>(null);
  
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

  // Load submissions when connected to a session
  useEffect(() => {
    if (isConnected && availableSession?.id) {
      // Load submissions
      apiGet(`/api/submissions/list?sessionId=${encodeURIComponent(availableSession.id)}`)
        .then((rows: any) => setNetworkSubmissions(Array.isArray(rows) ? rows : []))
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
        sessionId: availableSession.id,
        clientId,
        clientName: nameToUse,
        timestamp: Date.now(),
        data: formData,
        faceVerified: true
      });
      if (response?.id) setNetworkSubmissions(current => [response, ...current.filter(item => item.id !== response.id)]);
      
      // Create submission data for UI display
      const displayData = {
        name: nameToUse,
        participantId: response.participantId || `FACE-${Date.now().toString(36).slice(-6).toUpperCase()}`,
        clientId,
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
      const response = await apiPost("/api/checkins", {
        sessionId: availableSession.id,
        clientId,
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
        clientId
      });
      return response;
    } catch (err) {
      console.error("Submission error:", err);
      alert(`Submission failed: ${err instanceof Error ? err.message : "Unknown error"}`);
      return null;
    }
  };

  const onSubmit = async (data: FieldValues) => {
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
        const isSameAsCurrent = submissionData && String(p.data?.["Full Name"]).toLowerCase() === String(submissionData["Full Name"]).toLowerCase();
        if (isSameAsCurrent) return false;
        return p.data && String(p.data["Full Name"]).toLowerCase() === String(fullName).toLowerCase();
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
        const isSameAsCurrent = submissionData && String(p.data?.[field.label]).toLowerCase() === String(submissionData[field.label]).toLowerCase();
        if (isSameAsCurrent) return false;
        
        return p.data && String(p.data[field.label]).toLowerCase() === String(value).toLowerCase();
      });

      if (isDuplicate) {
        alert(`Duplicate entry detected for "${field.label}". Please enter a unique value.`);
        return;
      }
    }

    setFormData(data);
    
    // STEP 1: If host requires profile picture, show upload step first
    // Profile picture is a single photo used for display/identification
    if (availableSession?.requireProfilePicture && !profilePhoto) {
      setShowPhotoUpload(true);
      return;
    }

    const name = String(data["Full Name"] || userName || "Guest");
    const response = await submitData(data, name, false, profilePhoto || undefined);
    if (response) {
      const displayData = {
        ...data,
        name,
        timestamp: response.timestamp || new Date().toISOString(),
        status: response.status || "present",
        faceVerified: false,
        id: response.id,
      };
      setSubmissionData(displayData);
      setUserName(name);
      reset();
    }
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

  const [activeTab, setActiveTab] = useState("form");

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

  const handleJoinDiscoveredSession = async (sessionId: string) => {
    setManualSessionLoading(true);
    try {
      const data = await apiGet("/api/session/active");
      if (data?.session?.id !== sessionId) throw new Error("That session is no longer active. Ask the host for an updated link.");
      setAvailableSession(data.session);
      setIsConnected(true);
      setSessionError("");
      setLocation(`/client?session=${encodeURIComponent(sessionId)}`);
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : "This session could not be opened.");
    } finally {
      setManualSessionLoading(false);
    }
  };

  const handleManualSessionLookup = async () => {
    if (!manualSessionId.trim()) return;
    
    setManualSessionLoading(true);
    try {
      const data = await apiGet("/api/session/active");
      
      if (data.session && data.session.id === manualSessionId.trim() && (data.session.status === "active" || data.session.status === "paused")) {
        setAvailableSession(data.session);
        setIsConnected(true);
        setSessionError("");
        setLocation(`/client?session=${encodeURIComponent(manualSessionId.trim())}`);
      } else {
        setSessionError("No active session matches that ID. Check the code or ask the host to share the current link.");
      }
    } catch (err) {
      console.error("Error looking up session:", err);
      setSessionError(err instanceof Error ? err.message : "Could not look up that session.");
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
                    <h3 className="text-2xl font-bold text-yellow-700">Check-in paused</h3>
                    <p className="text-base text-foreground leading-relaxed">
                      The host has paused check-in. Please wait for the host to resume before continuing.
                    </p>
                    <p className="text-sm text-muted-foreground italic pt-2">
                      Your information has not been submitted.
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
                          const color = ["#2c7469", "#be6c42", "#597d9b", "#a26471", "#677e49"][i % 5];
                          const initials = (formData["Full Name"] || userName || "A").split(/\s+/).map((part: string) => part[0]).slice(0, 2).join("").toUpperCase();
                          const avatarUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="24" fill="${color}"/><text x="48" y="58" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="#fbf8ef">${initials}</text></svg>`)}`;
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
                              title={`Initials tile ${i + 1}`}
                            >
                              <img 
                                src={avatarUrl}
                                alt={`Initials tile ${i + 1}`}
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
                      {"This existing face-matching flow is optional; standard check-in remains available."}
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
                    Confirm the session, then check in with the requested details.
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
                    Continue to check-in
                  </Button>
                  <Button
                    onClick={() => {
                      setUserType("new");
                      setIsReturning(false);
                    }}
                    className="h-24 text-lg font-black rounded-3xl border-2 border-accent/20 bg-card hover:bg-accent/5 text-foreground flex flex-col items-center justify-center gap-1 transition-all hover:scale-[1.02] shadow-xl"
                    variant="outline"
                  >
                    <UsersIcon className="w-6 h-6 text-accent" />
                    Check in again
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
                      <span aria-hidden="true" className="font-bold text-primary">{(userName || submissionData?.name || "A").split(/\s+/).map((part: string) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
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
              <TabsList className="grid w-full grid-cols-3 max-w-md mx-auto bg-card border shadow-sm h-11">
                <TabsTrigger
                  value="form"
                  disabled={isSessionPaused}
                  className="gap-1.5 font-bold px-1 text-[9px] py-1"
                >
                  <Activity className="w-3.5 h-3.5" /> Form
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
                            Session check-in
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Use the details requested for this session. No face matching is required.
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
                            .filter((field: any) => field.type !== "face_id")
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
                            Record check-in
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
                              <h2 className="text-4xl font-black tracking-tighter text-left">Check-in recorded</h2>
                              <CheckCircle className="w-5 h-5 text-primary opacity-20 shrink-0 mt-1" />
                            </div>
                            <p className="text-muted-foreground font-medium text-left">{submissionData.status === "late" ? "Your arrival is recorded as late." : "Your arrival is recorded for this session."}</p>
                          </div>
                        </div>
                        <div className="bg-background/50 backdrop-blur-md rounded-[2.5rem] p-8 border border-white/10 space-y-6 text-left">
                          {submissionData && (
                            <>
                              {Object.entries(submissionData)
                                .filter(([key]) => !["timestamp", "status", "id", "biometricType", "photo", "name", "participantId", "userId", "clientId", "faceVerified"].includes(key))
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
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-40">Check-in method</span>
                            <div className="flex items-center gap-2">
                              <CheckCircle className="w-4 h-4 text-primary" />
                              <span className="font-black uppercase text-[10px] tracking-wider text-primary">Standard check-in</span>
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

            {activeTab === "stats" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Card className="p-8 border-none shadow-2xl bg-card/80 backdrop-blur-xl rounded-[2.5rem]">
                  <div className="flex flex-col gap-8">
                    {/* Present List */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between px-2">
                        <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                          <UsersIcon className="w-4 h-4 text-primary" /> Recorded check-ins
                        </h3>
                        <span className="text-[10px] font-black bg-primary/10 text-primary px-2 py-1 rounded-lg uppercase">
                          {networkSubmissions.length} records
                        </span>
                      </div>
                      <div className="space-y-3">
                        {networkSubmissions && networkSubmissions.length > 0 ? (
                          networkSubmissions.map((sub, i) => (
                            <div key={sub.id} className="flex items-center justify-between p-4 bg-muted/30 rounded-2xl border border-transparent hover:border-primary/20 transition-all group">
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
                                      {sub.data?.["Student ID"] || `Record ${String(sub.id).slice(0, 8)}`}
                                    </p>
                                    <span className="flex items-center gap-0.5 text-[8px] font-black bg-accent/10 text-accent px-1.5 py-0.5 rounded uppercase tracking-tighter">
                                      <ShieldCheck className="w-2.5 h-2.5" /> {sub.faceVerified ? "Face-matched" : "Standard"}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-[8px] text-muted-foreground/60 font-black uppercase tracking-widest">Joined</p>
                                <p className="text-[10px] text-foreground font-bold">{format(new Date(sub.timestamp), "h:mm a")}</p>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-center py-8 opacity-40 italic text-xs">No active participants yet</div>
                        )}
                      </div>
                    </div>

                    <p className="border-t border-dashed pt-4 text-xs leading-5 text-muted-foreground">This session does not include an expected roster. No absences or attendance rate are inferred.</p>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "analytics" && (
              <Card className="border-none bg-card/80 p-6 shadow-xl sm:p-9">
                <div className="mx-auto max-w-2xl text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Calendar className="h-6 w-6" /></div>
                  <h2 className="mt-5 font-display text-2xl font-extrabold">Session summary</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{availableSession.hostName} · {format(new Date(availableSession.createdAt), "PP")}</p>
                  <div className="mt-7 grid gap-3 text-left sm:grid-cols-3">
                    <div className="rounded-xl border bg-background p-4"><p className="text-xs text-muted-foreground">Recorded check-ins</p><p className="mt-1 font-display text-3xl font-extrabold">{networkSubmissions.length}</p></div>
                    <div className="rounded-xl border bg-background p-4"><p className="text-xs text-muted-foreground">Marked late</p><p className="mt-1 font-display text-3xl font-extrabold">{networkSubmissions.filter((item: any) => item.status === "late").length}</p></div>
                    <div className="rounded-xl border bg-background p-4"><p className="text-xs text-muted-foreground">Late grace period</p><p className="mt-1 font-display text-3xl font-extrabold">{availableSession.lateThreshold ?? "—"}<span className="ml-1 text-sm font-semibold">min</span></p></div>
                  </div>
                  <p className="mt-6 text-left text-xs leading-5 text-muted-foreground">This is a count of records submitted to the current session only. An expected class roster and cross-session history are not available here, so no attendance rate or absent total is calculated.</p>
                </div>
              </Card>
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
    <div className="min-h-[100dvh] bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <button onClick={() => setLocation("/")} className="flex items-center gap-2 rounded-lg text-sm font-bold" aria-label="Return to AttendSync home"><div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground"><BookOpenCheck className="h-5 w-5" /></div>AttendSync</button>
        <span className="font-mono text-[10px] uppercase tracking-[.15em] text-muted-foreground">Attendee check-in</span>
      </header>
      <main className="mx-auto grid w-full max-w-5xl gap-8 px-5 pb-12 pt-5 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:pt-14">
        <section className="space-y-5">
          <p className="font-mono text-[10px] uppercase tracking-[.18em] text-primary">Join a session</p>
          <h1 className="font-display text-4xl font-extrabold tracking-[-.05em] sm:text-5xl">Find the right room.</h1>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">Open the link from your host or enter the session ID. Confirm the name before sharing your details.</p>
          {isLoadingSession && <Card className="animate-pulse p-5"><div className="h-3 w-24 rounded bg-muted" /><div className="mt-3 h-5 w-2/3 rounded bg-muted" /><div className="mt-2 h-3 w-1/2 rounded bg-muted" /></Card>}
          {availableSession && <Card className="border-primary/30 bg-primary/5 p-5"><p className="font-mono text-[10px] uppercase tracking-[.14em] text-primary">Session identified</p><h2 className="mt-2 font-display text-2xl font-extrabold">{availableSession.hostName}</h2><p className="mt-1 text-xs text-muted-foreground">{availableSession.status === "paused" ? "Check-in is paused by the host." : `Starts ${availableSession.startTime ? format(new Date(availableSession.startTime), "PPp") : "as scheduled"}`}</p><p className="mt-3 font-mono text-[10px] text-muted-foreground">SESSION ID / {availableSession.id}</p><Button className="mt-5 w-full" onClick={connect} disabled={availableSession.status === "paused"}>{availableSession.status === "paused" ? "Wait for the host to resume" : "Continue to check-in"} <ArrowRight className="ml-2 h-4 w-4" /></Button></Card>}
          {sessionError && <div role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">{sessionError}<Button variant="ghost" size="sm" className="mt-2 block" onClick={() => void refreshSession()}>Try again</Button></div>}
          {!isLoadingSession && !availableSession && !sessionError && discoveredSessions.length > 0 && <div className="space-y-2"><h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Available sessions</h2>{discoveredSessions.map(item => <Card key={item.id} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="truncate font-bold">{item.hostName}</p><p className="mt-1 font-mono text-[10px] text-muted-foreground">{item.id} · {item.status}</p></div><Button size="sm" onClick={() => handleJoinDiscoveredSession(item.id)}>Select</Button></Card>)}</div>}
        </section>
        <section className="h-fit rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
          <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-accent/20 text-foreground"><QrCode className="h-5 w-5" /></div><div><h2 className="font-display text-xl font-extrabold">Have a session ID?</h2><p className="text-xs text-muted-foreground">Enter the code shared by your host.</p></div></div>
          <div className="mt-5 flex gap-2"><Input value={manualSessionId} onChange={event => setManualSessionId(event.target.value)} onKeyDown={event => event.key === "Enter" && void handleManualSessionLookup()} placeholder="Session ID" aria-label="Session ID" disabled={manualSessionLoading} /><Button onClick={() => void handleManualSessionLookup()} disabled={manualSessionLoading || !manualSessionId.trim()}>{manualSessionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Find"}</Button></div>
          <div className="mt-5 border-t border-border pt-4"><p className="text-sm font-bold">A note about check-in</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Standard form check-in is available without a camera. A successful confirmation appears after the session accepts your record.</p></div>
        </section>
      </main>
      <PortDetector />
    </div>
  );
}
