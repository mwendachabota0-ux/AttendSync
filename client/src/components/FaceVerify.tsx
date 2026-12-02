import React, { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertCircle, Camera, CheckCircle, Loader } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CameraView } from "./CameraView";
import { faceDB, loadFaceAPIModels, extractFaceDescriptor, findBestFaceMatch } from "@/lib/faceDB";

interface FaceVerifyProps {
  userId?: string; // Optional: if provided, restrict verification to this user
  onSuccess: (match: any) => void; // Return the matched profile data
  onCancel?: () => void;
}

export const FaceVerify: React.FC<FaceVerifyProps> = ({ userId, onSuccess, onCancel }) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<
    "idle" | "verifying" | "success" | "failed"
  >("idle");
  const [error, setError] = useState<string>("");
  const [confidence, setConfidence] = useState(0);
  const [matchedName, setMatchedName] = useState<string>("");
  const [modelsLoaded, setModelsLoaded] = useState(false);

  // Load face-api.js models on component mount
  useEffect(() => {
    loadFaceAPIModels()
      .then(() => setModelsLoaded(true))
      .catch(() => setError("Failed to load face recognition models. Please refresh the page."));
  }, []);

  const handlePhotoCapture = useCallback(
    async (imageData: string) => {
      setIsVerifying(true);
      setVerificationStatus("verifying");

      try {
        const img = new Image();
        img.src = imageData;

        img.onload = async () => {
          const descriptor = await extractFaceDescriptor(img);

          if (!descriptor) {
            setVerificationStatus("failed");
            setError("No face detected. Please try again with better lighting.");
            setIsVerifying(false);
            return;
          }

          const response = await fetch("/api/face/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              descriptor,
              expectedUserId: userId || undefined,
            }),
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Verification request failed: ${errorText}`);
          }

          const result = await response.json();

          if (result.cooldownActive) {
            setVerificationStatus("failed");
            setError(`Already checked in. Please wait ${result.cooldownRemainingSeconds} seconds.`);
            setIsVerifying(false);
            return;
          }

          if (result.verified) {
            setConfidence(result.confidence * 100);
            setMatchedName(result.userName);
            setVerificationStatus("success");

            const utterance = new SpeechSynthesisUtterance(`Hello ${result.userName}`);
            utterance.rate = 0.9;
            window.speechSynthesis.speak(utterance);

            setTimeout(() => {
              onSuccess(result);
            }, 1500);
          } else {
            setVerificationStatus("failed");
            const detectedConfidence = result.confidence ? result.confidence * 100 : 0;
            setConfidence(detectedConfidence);
            setError(
              result.message || `Face did not match (${Math.round(detectedConfidence)}% confidence). Please try again.`
            );
          }
        };

        img.onerror = () => {
          setVerificationStatus("failed");
          setError("Failed to load image. Please try again.");
        };
      } catch (err) {
        setVerificationStatus("failed");
        setError(err instanceof Error ? err.message : "Verification error");
      } finally {
        setIsVerifying(false);
      }
    },
    [userId, onSuccess]
  );

  if (!cameraActive) {
    return (
      <div className="w-full max-w-2xl mx-auto p-3">
        {!modelsLoaded && (
          <Alert className="border-blue-200 bg-blue-50 mb-2">
            <Loader className="h-3.5 w-3.5 text-blue-600 animate-spin" />
            <AlertDescription className="text-blue-800 ml-2 text-xs">Loading models...</AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert className="border-red-200 bg-red-50 mb-2">
            <AlertCircle className="h-3.5 w-3.5 text-red-600" />
            <AlertDescription className="text-red-800 text-xs">{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex gap-2">
          <Button
            onClick={() => {
              setCameraActive(true);
              setVerificationStatus("idle");
              setError("");
              setConfidence(0);
            }}
            disabled={!modelsLoaded}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 h-9 text-sm"
          >
            <Camera className="mr-1.5 h-3.5 w-3.5" />
            Verify
          </Button>
          {onCancel && (
            <Button onClick={onCancel} variant="outline" size="sm" className="h-9 text-sm">
              Cancel
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto p-3 space-y-2">
      {/* Camera View */}
      <div className="flex flex-col items-center mb-1.5">
        <CameraView
          onCapture={handlePhotoCapture}
          onCancel={onCancel}
        />
      </div>

      {/* Confidence Display */}
      {confidence > 0 && (
        <div className="text-center p-2 bg-gray-50 rounded text-xs">
          <p className="text-gray-600">Confidence: </p>
          <p className="text-lg font-bold text-blue-600">{Math.round(confidence)}%</p>
        </div>
      )}

      {/* Success Message with Name */}
      {verificationStatus === "success" && (
        <Alert className="bg-green-50 border-green-200 py-2 px-3">
          <CheckCircle className="h-3.5 w-3.5 text-green-600" />
          <AlertDescription className="text-green-800 text-xs ml-2">Welcome {matchedName}!</AlertDescription>
        </Alert>
      )}

      {/* Error Message */}
      {error && verificationStatus === "failed" && (
        <Alert className="border-red-200 bg-red-50 py-2 px-3">
          <AlertCircle className="h-3.5 w-3.5 text-red-600" />
          <AlertDescription className="text-red-800 text-xs ml-2">{error}</AlertDescription>
        </Alert>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        {verificationStatus === "failed" && (
          <Button
            onClick={() => {
              setVerificationStatus("idle");
              setError("");
              setConfidence(0);
            }}
            className="flex-1 bg-orange-600 hover:bg-orange-700 h-9 text-sm"
          >
            Try Again
          </Button>
        )}
        <Button
          onClick={() => {
            setCameraActive(false);
            onCancel?.();
          }}
          variant="outline"
          size="sm"
          className="flex-1 h-9 text-sm"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
};
