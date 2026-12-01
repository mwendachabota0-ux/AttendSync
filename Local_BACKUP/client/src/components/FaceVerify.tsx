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
      <div className="w-full max-w-2xl mx-auto p-6">
        <Card className="p-8 text-center space-y-6">
          <div>
            <CheckCircle className="w-16 h-16 mx-auto mb-4 text-blue-600" />
            <h2 className="text-3xl font-bold mb-2">Face Verification</h2>
            <p className="text-gray-600">Position your face in front of the camera to verify your identity</p>
          </div>

          {!modelsLoaded && (
            <Alert className="border-blue-200 bg-blue-50">
              <Loader className="h-4 w-4 text-blue-600 animate-spin" />
              <AlertDescription className="text-blue-800 ml-2">Loading face recognition models...</AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert className="border-red-200 bg-red-50">
              <AlertCircle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-red-800">{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            <Button
              onClick={() => {
                setCameraActive(true);
                setVerificationStatus("idle");
                setError("");
                setConfidence(0);
              }}
              disabled={!modelsLoaded}
              size="lg"
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 h-12 text-base"
            >
              <Camera className="mr-2 h-5 w-5" />
              {modelsLoaded ? "Start Camera" : "Loading..."}
            </Button>
            {onCancel && (
              <Button onClick={onCancel} variant="outline" size="lg" className="w-full">
                Cancel
              </Button>
            )}
          </div>

          <div className="p-4 bg-blue-50 rounded-lg text-left space-y-2">
            <p className="font-semibold text-blue-900">📸 For best results:</p>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>✓ Clear lighting on your face</li>
              <li>✓ Look directly at the camera</li>
              <li>✓ No extreme angles</li>
              <li>✓ Remove glasses if possible</li>
            </ul>
          </div>

          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
            <strong>🔒 Privacy:</strong> Face recognition happens on your device. No data is sent to servers.
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto p-4 space-y-6">
      {/* Camera View */}
      <div className="flex flex-col items-center">
        <CameraView
          onCapture={handlePhotoCapture}
          mode="verify"
          isProcessing={isVerifying}
          label={
            verificationStatus === "verifying"
              ? "Processing face..."
              : verificationStatus === "success"
              ? "✓ Face verified!"
              : verificationStatus === "failed"
              ? "Face did not match"
              : "Look at the camera"
          }
        />
      </div>

      {/* Confidence Display */}
      {confidence > 0 && (
        <div className="text-center p-4 bg-gray-50 rounded-lg">
          <p className="text-sm text-gray-600 mb-2">Confidence</p>
          <p className="text-3xl font-bold text-blue-600">{Math.round(confidence)}%</p>
        </div>
      )}

      {/* Success Message with Name */}
      {verificationStatus === "success" && (
        <Alert className="bg-green-50 border-green-200">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            Welcome {matchedName}! Face verified successfully. You are logged in.
          </AlertDescription>
        </Alert>
      )}

      {/* Error Message */}
      {error && verificationStatus === "failed" && (
        <Alert className="border-red-200 bg-red-50">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        {verificationStatus === "failed" && (
          <Button
            onClick={() => {
              setVerificationStatus("idle");
              setError("");
              setConfidence(0);
            }}
            size="lg"
            className="flex-1 bg-orange-600 hover:bg-orange-700 h-12"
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
          size="lg"
          className="flex-1 h-12"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
};
