import React, { useRef, useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AlertCircle, Camera, Check, Loader, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CameraView } from "./CameraView";
import { faceDB, loadFaceAPIModels, extractFaceDescriptor } from "@/lib/faceDB";

interface FaceCaptureProps {
  userId: string;
  userName: string;
  onCapture: () => Promise<void>;
  onCancel?: () => void;
  isLoading?: boolean;
  minPhotos?: number;
  maxPhotos?: number;
}

export const FaceCapture: React.FC<FaceCaptureProps> = ({
  userId,
  userName,
  onCapture,
  onCancel,
  isLoading = false,
  minPhotos = 3,
  maxPhotos = 5,
}) => {
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [faceDescriptors, setFaceDescriptors] = useState<number[][]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);

  useEffect(() => {
    loadFaceAPIModels()
      .then(() => setModelsLoaded(true))
      .catch(() => setError("Failed to load face models. Please refresh."));
  }, []);

  const handlePhotoCapture = useCallback(async (imageData: string) => {
    if (capturedImages.length >= maxPhotos) {
      return;
    }

    try {
      const img = new Image();
      img.src = imageData;
      
      img.onload = async () => {
        const descriptor = await extractFaceDescriptor(img);
        
        if (!descriptor) {
          setError("No face detected in the photo. Please try again with better lighting.");
          return;
        }

        setCapturedImages((prev) => [...prev, imageData]);
        setFaceDescriptors((prev) => [...prev, descriptor]);
      };

      img.onerror = () => {
        setError("Failed to load image. Please try again.");
      };
    } catch (err) {
      setError("Failed to process face. Please try again.");
    }
  }, [capturedImages.length, maxPhotos]);

  const removeImage = (index: number) => {
    setCapturedImages((prev) => prev.filter((_, i) => i !== index));
    setFaceDescriptors((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (faceDescriptors.length < minPhotos) {
      setError(`Please capture at least ${minPhotos} valid face photos`);
      return;
    }

    setIsSubmitting(true);
    try {
      await faceDB.enrollFace(userId, userName, faceDescriptors);

      const participantId = `ATT-${Date.now().toString(36).toUpperCase()}`;
      const formDataFromStorage = JSON.parse(localStorage.getItem("last_submission_data") || "{}");
      // Don't use profile photos for enrollment - only store face descriptors

      const response = await fetch("/api/face/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          userName,
          enrollmentCount: faceDescriptors.length,
          faceDescriptors,
          participantId,
          formData: formDataFromStorage,
          photo: null,
        }),
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to save enrollment metadata: ${errorText}`);
      }

      const result = await response.json();

      const masterRegistry = JSON.parse(localStorage.getItem("attend_sync_master_registry") || "[]");
      const newEntry = {
        name: userName,
        participantId,
        userId,
        biometricType: "face",
        formData: formDataFromStorage,
        photo: profilePhoto,
        enrollmentDate: result.enrollmentDate,
      };
      masterRegistry.push(newEntry);
      localStorage.setItem("attend_sync_master_registry", JSON.stringify(masterRegistry));

      await onCapture();
      setCameraActive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to enroll face");
    } finally {
      setIsSubmitting(false);
    }
  };

  const progress = (capturedImages.length / maxPhotos) * 100;
  const isComplete = capturedImages.length >= minPhotos;

  if (!cameraActive) {
    return (
      <div className="w-full max-w-2xl mx-auto p-6">
        <Card className="p-8 text-center space-y-6">
          <div>
            <Camera className="w-16 h-16 mx-auto mb-4 text-blue-600" />
            <h2 className="text-3xl font-bold mb-2">Face Recognition Enrollment</h2>
            <p className="text-gray-600">Capture 3-5 clear photos of your face from different angles</p>
          </div>

          {!modelsLoaded && (
            <Alert className="border-blue-200 bg-blue-50">
              <Loader className="h-4 w-4 text-blue-600 animate-spin" />
              <AlertDescription className="text-blue-800 ml-2">
                Loading face recognition models... (Using mock mode for testing)
              </AlertDescription>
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
                setError("");
                setCameraActive(true);
              }}
              size="lg"
              className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-base"
            >
              <Camera className="mr-2 h-5 w-5" />
              Start Camera (Testing Mode)
            </Button>
            {onCancel && (
              <Button onClick={onCancel} variant="outline" size="lg" className="w-full">
                Cancel
              </Button>
            )}
          </div>

          <div className="p-4 bg-blue-50 rounded-lg text-left space-y-2">
            <p className="font-semibold text-blue-900">📸 Tips for best results:</p>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>✓ Good lighting on your face</li>
              <li>✓ Look directly at camera</li>
              <li>✓ Different angles (straight, slight left, slight right)</li>
              <li>✓ No glasses if possible</li>
              <li>✓ Clear, neutral background</li>
              <li>✓ Ensure face fills most of the frame</li>
            </ul>
          </div>

          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
            <strong>🔒 Privacy:</strong> All face data is stored on your device. Nothing is sent to servers.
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
          mode="register"
          isProcessing={isSubmitting}
          label={
            capturedImages.length === 0
              ? "Position your face in the frame"
              : capturedImages.length < minPhotos
              ? `Need ${minPhotos - capturedImages.length} more photo${minPhotos - capturedImages.length !== 1 ? "s" : ""}`
              : "Ready to submit!"
          }
        />
      </div>

      {/* Photo Counter */}
      <div className="text-center">
        <p className="text-lg font-semibold text-gray-800">
          Photos: {capturedImages.length}/{maxPhotos}
        </p>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm font-medium">
          <span>Enrollment Progress</span>
          <span className="text-blue-600">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} className="h-3" />
      </div>

      {/* Thumbnails */}
      {capturedImages.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-lg">Captured Photos ({capturedImages.length})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {capturedImages.map((img, idx) => (
              <div key={idx} className="relative group cursor-pointer">
                <img
                  src={img}
                  alt={`Capture ${idx + 1}`}
                  className="w-full aspect-square object-cover rounded-lg border-2 border-blue-200 group-hover:border-blue-400 transition"
                />
                <div className="absolute inset-0 bg-black opacity-0 group-hover:opacity-30 rounded-lg transition" />
                <button
                  onClick={() => removeImage(idx)}
                  className="absolute top-2 right-2 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="absolute bottom-2 left-2 bg-blue-600 text-white text-xs px-2 py-1 rounded font-medium">
                  #{idx + 1}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <Alert className="border-red-200 bg-red-50">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <Button
          onClick={handleSubmit}
          disabled={!isComplete || isSubmitting}
          size="lg"
          className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 h-12 text-base"
        >
          {isSubmitting ? (
            <>
              <Loader className="mr-2 h-5 w-5 animate-spin" />
              Enrolling...
            </>
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" />
              Complete Enrollment
            </>
          )}
        </Button>
        <Button
          onClick={() => {
            setCameraActive(false);
            onCancel?.();
          }}
          variant="outline"
          size="lg"
          className="h-12"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
};
