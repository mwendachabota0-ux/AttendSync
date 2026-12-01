import React, { useState, useCallback, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  AlertCircle,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Loader2,
  X,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { CameraView } from "./CameraView";
import { loadFaceAPIModels, extractFaceDescriptor } from "@/lib/faceDB";
import { cn } from "@/lib/utils";

interface User {
  id: string;
  name: string;
  email?: string;
  registrationId?: string;
  enrolledFaceCount?: number;
}

interface VerificationResult {
  verified: boolean;
  userName: string;
  userId: string;
  confidence: number;
  cooldownActive?: boolean;
  cooldownRemainingSeconds?: number;
  message?: string;
}

type Stage = "search" | "userFound" | "camera" | "review" | "verifying" | "confirmation";

interface AttendanceFlowProps {
  sessionId?: string;
  onComplete: (data: {
    userId: string;
    userName: string;
    capturedPhoto: string;
    verificationResult: VerificationResult;
  }) => void;
  onCancel?: () => void;
}

export const AttendanceFlow: React.FC<AttendanceFlowProps> = ({
  sessionId,
  onComplete,
  onCancel,
}) => {
  // Stages
  const [stage, setStage] = useState<Stage>("search");
  const [modelsLoaded, setModelsLoaded] = useState(false);

  // Search stage
  const [searchInput, setSearchInput] = useState("");
  const [searchError, setSearchError] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [foundUser, setFoundUser] = useState<User | null>(null);

  // Camera stage
  const [capturedPhoto, setCapturedPhoto] = useState<string>("");
  const [cameraActive, setCameraActive] = useState(false);

  // Verification stage
  const [verificationSteps, setVerificationSteps] = useState<
    Array<{ step: string; status: "pending" | "in-progress" | "complete" | "failed" }>
  >([]);
  const [verificationError, setVerificationError] = useState("");
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Load face-api models on mount
  useEffect(() => {
    loadFaceAPIModels()
      .then(() => setModelsLoaded(true))
      .catch((err) => {
        console.error("Failed to load face recognition models:", err);
        setSearchError("Face recognition models unavailable. Please refresh.");
      });
  }, []);

  // ========== Stage 1: Search ==========
  const handleSearch = async () => {
    setSearchError("");
    setIsSearching(true);

    try {
      const response = await fetch("/api/search-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchInput, sessionId }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const user = await response.json();
      setFoundUser(user);
      setStage("userFound");
    } catch (error) {
      setSearchError(
        error instanceof Error ? error.message : "User not found. Please check your information."
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchAgain = () => {
    setSearchInput("");
    setSearchError("");
    setFoundUser(null);
    setStage("search");
  };

  // ========== Stage 3: Camera ==========
  const handlePhotoCapture = useCallback((imageData: string) => {
    setCapturedPhoto(imageData);
    setCameraActive(false);
    setStage("review");
  }, []);

  // ========== Stage 4: Review ==========
  const handleCaptureAgain = () => {
    setCapturedPhoto("");
    setCameraActive(true);
  };

  const handleVerify = async () => {
    if (!capturedPhoto || !foundUser) {
      setVerificationError("Missing photo or user data");
      return;
    }

    setStage("verifying");
    setIsVerifying(true);

    // Initialize progress steps
    const steps = [
      { step: "Extracting face features...", status: "pending" as const },
      { step: "Analyzing facial pattern...", status: "pending" as const },
      { step: "Searching database...", status: "pending" as const },
    ];
    setVerificationSteps(steps);
    setVerificationError("");

    try {
      // Step 1: Extract face features
      setVerificationSteps((prev) =>
        prev.map((s, i) => (i === 0 ? { ...s, status: "in-progress" } : s))
      );

      const img = new Image();
      img.src = capturedPhoto;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const descriptor = await extractFaceDescriptor(img);

      if (!descriptor) {
        setVerificationSteps((prev) =>
          prev.map((s, i) => (i === 0 ? { ...s, status: "failed" } : s))
        );
        setVerificationError("No face detected in photo. Please try again.");
        setIsVerifying(false);
        setStage("review");
        return;
      }

      setVerificationSteps((prev) =>
        prev.map((s, i) => (i === 0 ? { ...s, status: "complete" } : s))
      );

      // Step 2: Analyze pattern (simulated)
      await new Promise((resolve) => setTimeout(resolve, 500));
      setVerificationSteps((prev) =>
        prev.map((s, i) => (i === 1 ? { ...s, status: "in-progress" } : s))
      );

      await new Promise((resolve) => setTimeout(resolve, 1000));
      setVerificationSteps((prev) =>
        prev.map((s, i) => (i === 1 ? { ...s, status: "complete" } : s))
      );

      // Step 3: Search database
      await new Promise((resolve) => setTimeout(resolve, 300));
      setVerificationSteps((prev) =>
        prev.map((s, i) => (i === 2 ? { ...s, status: "in-progress" } : s))
      );

      const verifyResponse = await fetch("/api/face/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descriptor,
          expectedUserId: foundUser.id,
        }),
      });

      if (!verifyResponse.ok) {
        throw new Error(await verifyResponse.text());
      }

      const result = await verifyResponse.json();

      // Check cooldown
      if (result.cooldownActive) {
        setVerificationSteps((prev) =>
          prev.map((s, i) => (i === 2 ? { ...s, status: "failed" } : s))
        );
        setVerificationResult(result);
        setVerificationError(
          `Already checked in. Please wait ${result.cooldownRemainingSeconds}s.`
        );
        setIsVerifying(false);

        // Show cooldown timer
        const timerInterval = setInterval(() => {
          setVerificationResult((prev) => {
            if (prev && prev.cooldownRemainingSeconds! > 1) {
              return { ...prev, cooldownRemainingSeconds: prev.cooldownRemainingSeconds! - 1 };
            }
            clearInterval(timerInterval);
            return prev;
          });
        }, 1000);

        return;
      }

      if (result.verified) {
        setVerificationSteps((prev) =>
          prev.map((s, i) => (i === 2 ? { ...s, status: "complete" } : s))
        );

        // Add identity verified step
        await new Promise((resolve) => setTimeout(resolve, 800));

        const newSteps = [
          ...steps,
          { step: "Identity verified! Processing...", status: "in-progress" as const },
        ];
        setVerificationSteps(newSteps);

        await new Promise((resolve) => setTimeout(resolve, 1200));
        setVerificationSteps((prev) =>
          prev.map((s, i) => (i === 3 ? { ...s, status: "complete" } : s))
        );

        setVerificationResult(result);

        // Navigate to confirmation after brief delay
        await new Promise((resolve) => setTimeout(resolve, 1000));
        setStage("confirmation");
      } else {
        setVerificationSteps((prev) =>
          prev.map((s, i) => (i === 2 ? { ...s, status: "failed" } : s))
        );

        const confidence = Math.round((result.confidence || 0) * 100);
        setVerificationError(
          `Face did not match (${confidence}% confidence). Please try again.`
        );
        setVerificationResult(result);
        setIsVerifying(false);

        // Allow retry
        await new Promise((resolve) => setTimeout(resolve, 2000));
        setStage("review");
      }
    } catch (error) {
      setVerificationSteps((prev) =>
        prev.map((s) => (s.status === "in-progress" ? { ...s, status: "failed" } : s))
      );
      setVerificationError(error instanceof Error ? error.message : "Verification failed");
      setIsVerifying(false);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      setStage("review");
    }
  };

  const handleReviewCancel = () => {
    setCapturedPhoto("");
    setStage("userFound");
  };

  // ========== Stage 6: Confirmation ==========
  const handleConfirmationComplete = () => {
    if (foundUser && capturedPhoto && verificationResult) {
      onComplete({
        userId: foundUser.id,
        userName: foundUser.name,
        capturedPhoto,
        verificationResult,
      });
    }
  };

  const handleReset = () => {
    setStage("search");
    setSearchInput("");
    setSearchError("");
    setFoundUser(null);
    setCapturedPhoto("");
    setVerificationSteps([]);
    setVerificationError("");
    setVerificationResult(null);
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-4 sm:p-6">
      <AnimatePresence mode="wait">
        {/* ========== STAGE 1: SEARCH ========== */}
        {stage === "search" && (
          <motion.div
            key="search"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="text-center space-y-2">
                <h1 className="text-3xl sm:text-4xl font-bold">Attendance Check-In</h1>
                <p className="text-gray-600">Search for your account to begin</p>
              </div>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="search-input" className="text-base font-semibold">
                    Enter Registration Information
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    Name, ID, or Email
                  </p>
                  <Input
                    id="search-input"
                    placeholder="e.g., John Doe or ID-12345"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setSearchError("");
                    }}
                    onKeyPress={(e) => {
                      if (e.key === "Enter" && !isSearching && searchInput.trim()) {
                        handleSearch();
                      }
                    }}
                    disabled={isSearching}
                    className="mt-2 text-base h-10"
                    autoFocus
                  />
                </div>

                {searchError && (
                  <Alert className="border-red-200 bg-red-50">
                    <AlertCircle className="h-4 w-4 text-red-600" />
                    <AlertDescription className="text-red-800">{searchError}</AlertDescription>
                  </Alert>
                )}

                <Button
                  onClick={handleSearch}
                  disabled={isSearching || !searchInput.trim() || !modelsLoaded}
                  size="lg"
                  className="w-full h-11 text-base font-semibold bg-blue-600 hover:bg-blue-700"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Searching...
                    </>
                  ) : (
                    <>
                      Search
                      <ChevronRight className="ml-2 h-5 w-5" />
                    </>
                  )}
                </Button>

                {!modelsLoaded && (
                  <Alert className="border-blue-200 bg-blue-50">
                    <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
                    <AlertDescription className="text-blue-800 ml-2">
                      Loading face recognition models...
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {onCancel && (
                <Button
                  onClick={onCancel}
                  variant="outline"
                  className="w-full"
                >
                  Cancel
                </Button>
              )}
            </Card>
          </motion.div>
        )}

        {/* ========== STAGE 2: USER FOUND ========== */}
        {stage === "userFound" && foundUser && (
          <motion.div
            key="userFound"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="text-center space-y-4">
                <CheckCircle2 className="w-16 h-16 mx-auto text-green-600" />
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold">User Found</h2>
                  <p className="text-xl text-gray-700 mt-2">{foundUser.name}</p>
                  {foundUser.registrationId && (
                    <p className="text-sm text-gray-500 mt-1">ID: {foundUser.registrationId}</p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <Button
                  onClick={() => {
                    setCameraActive(true);
                    setStage("camera");
                  }}
                  size="lg"
                  className="w-full h-12 text-base font-semibold bg-green-600 hover:bg-green-700"
                >
                  <Camera className="mr-2 h-5 w-5" />
                  Go to Face Verification
                  <ChevronRight className="ml-2 h-5 w-5" />
                </Button>

                <Button
                  onClick={handleSearchAgain}
                  variant="outline"
                  className="w-full h-11"
                >
                  Search Again
                </Button>
              </div>
            </Card>
          </motion.div>
        )}

        {/* ========== STAGE 3: CAMERA ========== */}
        {stage === "camera" && cameraActive && (
          <motion.div
            key="camera"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">Face Verification</h2>
                <Button
                  onClick={() => {
                    setCameraActive(false);
                    setStage("userFound");
                  }}
                  variant="ghost"
                  size="sm"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="relative bg-black rounded-lg overflow-hidden">
                <CameraView
                  onCapture={handlePhotoCapture}
                  mode="verify"
                  label="Position your face in the camera"
                  isProcessing={false}
                />
              </div>

              <p className="text-sm text-gray-600 text-center">
                Position your face clearly in the center and click capture
              </p>
            </Card>
          </motion.div>
        )}

        {/* ========== STAGE 4: PHOTO REVIEW ========== */}
        {stage === "review" && capturedPhoto && (
          <motion.div
            key="review"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="p-6 sm:p-8 space-y-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-center">Review Your Photo</h2>

              <div className="relative bg-gray-100 rounded-lg overflow-hidden">
                <img
                  src={capturedPhoto}
                  alt="Captured"
                  className="w-full h-auto object-cover aspect-video"
                />
              </div>

              {verificationError && (
                <Alert className="border-red-200 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">{verificationError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-3">
                <Button
                  onClick={handleVerify}
                  disabled={isVerifying}
                  size="lg"
                  className="w-full h-12 text-base font-semibold bg-green-600 hover:bg-green-700"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <Check className="mr-2 h-5 w-5" />
                      Verify
                    </>
                  )}
                </Button>

                <Button
                  onClick={handleCaptureAgain}
                  disabled={isVerifying}
                  variant="outline"
                  className="w-full h-11"
                >
                  <Camera className="mr-2 h-5 w-5" />
                  Capture Again
                </Button>

                <Button
                  onClick={handleReviewCancel}
                  disabled={isVerifying}
                  variant="ghost"
                  className="w-full h-11"
                >
                  <ArrowLeft className="mr-2 h-5 w-5" />
                  Cancel
                </Button>
              </div>
            </Card>
          </motion.div>
        )}

        {/* ========== STAGE 5: VERIFICATION PROGRESS ========== */}
        {stage === "verifying" && (
          <motion.div
            key="verifying"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="p-6 sm:p-8 space-y-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-center">Verifying Identity</h2>

              <div className="space-y-4">
                {verificationSteps.map((step, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className={cn(
                      "flex items-center space-x-4 p-4 rounded-lg transition-colors",
                      step.status === "complete" && "bg-green-50",
                      step.status === "in-progress" && "bg-blue-50",
                      step.status === "failed" && "bg-red-50",
                      step.status === "pending" && "bg-gray-50"
                    )}
                  >
                    <div className="flex-shrink-0">
                      {step.status === "pending" && (
                        <div className="w-6 h-6 rounded-full bg-gray-300" />
                      )}
                      {step.status === "in-progress" && (
                        <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                      )}
                      {step.status === "complete" && (
                        <Check className="w-6 h-6 text-green-600" />
                      )}
                      {step.status === "failed" && (
                        <X className="w-6 h-6 text-red-600" />
                      )}
                    </div>
                    <span
                      className={cn(
                        "text-base font-medium",
                        step.status === "complete" && "text-green-700",
                        step.status === "in-progress" && "text-blue-700",
                        step.status === "failed" && "text-red-700",
                        step.status === "pending" && "text-gray-600"
                      )}
                    >
                      {step.step}
                    </span>
                  </motion.div>
                ))}
              </div>

              {verificationError && (
                <Alert className="border-red-200 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">{verificationError}</AlertDescription>
                </Alert>
              )}

              {verificationResult?.cooldownActive && (
                <div className="flex items-center justify-center space-x-2 p-4 bg-orange-50 border border-orange-200 rounded-lg">
                  <Clock className="h-5 w-5 text-orange-600" />
                  <span className="text-orange-800 font-semibold">
                    Wait {verificationResult.cooldownRemainingSeconds || 0}s
                  </span>
                </div>
              )}
            </Card>
          </motion.div>
        )}

        {/* ========== STAGE 6: CONFIRMATION ========== */}
        {stage === "confirmation" && verificationResult?.verified && (
          <motion.div
            key="confirmation"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4 }}
          >
            <Card className="p-6 sm:p-8 space-y-6 bg-gradient-to-br from-green-50 to-emerald-50">
              <div className="text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
                >
                  <CheckCircle2 className="w-24 h-24 mx-auto text-green-600" />
                </motion.div>

                <div>
                  <h2 className="text-3xl sm:text-4xl font-bold text-green-700">
                    Check-In Verified
                  </h2>
                  <p className="text-lg text-green-600 mt-2">
                    Welcome, {verificationResult.userName}!
                  </p>
                </div>

                <div className="space-y-2 text-center text-sm text-gray-700">
                  <p>
                    <span className="font-semibold">
                      {Math.round(verificationResult.confidence * 100)}%
                    </span>{" "}
                    Match Confidence
                  </p>
                  <p className="text-gray-500">
                    {new Date().toLocaleString("en-US", {
                      dateStyle: "long",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-lg p-4 border border-green-200">
                <p className="text-sm text-gray-700 text-center">
                  ✓ Attendance marked and recorded
                </p>
              </div>

              <div className="space-y-3">
                <Button
                  onClick={handleConfirmationComplete}
                  size="lg"
                  className="w-full h-12 text-base font-semibold bg-green-600 hover:bg-green-700"
                >
                  Continue
                  <ChevronRight className="ml-2 h-5 w-5" />
                </Button>

                <Button onClick={handleReset} variant="outline" className="w-full h-11">
                  Check In Another Person
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
