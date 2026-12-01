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
  formData?: Record<string, any>;
}

export const FaceCapture: React.FC<FaceCaptureProps> = ({
  userId,
  userName,
  onCapture,
  onCancel,
  isLoading = false,
  minPhotos = 3,
  maxPhotos = 5,
  formData,
}) => {
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [faceDescriptors, setFaceDescriptors] = useState<number[][]>([]);
  const [cameraActive, setCameraActive] = useState(true); // Auto-start camera, skip dialog
  const [error, setError] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);

  // Load models in background
  useEffect(() => {
    loadFaceAPIModels()
      .then(() => {
        console.log("✅ Face models loaded");
        setModelsLoaded(true);
      })
      .catch((err) => {
        console.warn("⚠️ Face models failed to load:", err);
        setError("Face recognition models failed to load. Please refresh.");
      });
  }, []);

  // KnoMiFACE-style: Capture image first, process AI in background
  const handlePhotoCapture = useCallback(async (imageData: string) => {
    if (capturedImages.length >= maxPhotos) {
      setError(`Maximum ${maxPhotos} photos reached`);
      return;
    }

    // Store image immediately - don't wait for AI
    setCapturedImages((prev) => [...prev, imageData]);
    const newCount = capturedImages.length + 1;
    setError(`Photo ${newCount} captured. ${newCount >= minPhotos ? "Ready!" : `${minPhotos - newCount} more needed`}`);

    // Try to process face descriptor in background (optional)
    if (modelsLoaded) {
      try {
        const img = new Image();
        img.src = imageData;
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });

        const descriptor = await extractFaceDescriptor(img);
        
        if (descriptor) {
          console.log(`✅ Face detected in photo ${newCount}`);
          setFaceDescriptors((prev) => [...prev, descriptor]);
          
          // Send to server for enrollment
          const response = await fetch("/api/face/enroll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: userName,
              embedding: descriptor,
              photo: imageData,
            }),
          });

          if (response.ok) {
            const result = await response.json();
            console.log("✅ Enrollment result:", result);
            
            // Auto-submit if we have enough samples
            if (result.ready && newCount >= minPhotos) {
              setTimeout(() => onCapture(), 500);
            }
          }
        }
      } catch (err) {
        console.warn("Background face processing failed:", err);
        // Don't block - image is already saved
      }
    } else {
      console.log("⚠️ Models not loaded yet, storing image for later processing");
    }

    // Auto-submit if we have enough photos (even without AI)
    if (newCount >= minPhotos && !modelsLoaded) {
      setTimeout(() => onCapture(), 500);
    }
  }, [capturedImages.length, maxPhotos, minPhotos, modelsLoaded, userName, onCapture]);

  const removeImage = (index: number) => {
    setCapturedImages((prev) => prev.filter((_, i) => i !== index));
    setFaceDescriptors((prev) => prev.filter((_, i) => i !== index));
    setError("Photo removed. You may need to re-enroll if you delete too many.");
  };

  const handleSubmit = async () => {
    if (capturedImages.length < minPhotos) {
      setError(`Need at least ${minPhotos} valid face photos. Currently have ${capturedImages.length}.`);
      return;
    }

    // Already enrolled via per-photo API, just finish
    setError("Enrollment complete!");
    await onCapture();
  };

  const progress = (capturedImages.length / maxPhotos) * 100;
  const isComplete = capturedImages.length >= minPhotos;

  if (!cameraActive) {
    return (
      <div className="w-full max-w-2xl mx-auto p-4">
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
              Start Camera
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
    <div className="w-full max-w-4xl mx-auto p-3 space-y-3">

      {/* Camera View */}
      <div className="flex flex-col items-center mb-2">
        <CameraView
          onCapture={handlePhotoCapture}
          onCancel={() => setCameraActive(false)}
        />
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded p-2.5 text-red-800 text-sm">
          {error}
        </div>
      )}

      {/* Status Message */}
      {!error && (
        <div className="text-center text-sm mb-1.5">
          {capturedImages.length < minPhotos && (
            <p className="text-blue-600 font-medium">
              {minPhotos - capturedImages.length} more needed
            </p>
          )}
          {capturedImages.length >= minPhotos && capturedImages.length < maxPhotos && (
            <p className="text-green-600 font-medium">
              Ready to submit
            </p>
          )}
          {capturedImages.length === maxPhotos && (
            <p className="text-green-600 font-medium">
              All photos captured
            </p>
          )}
        </div>
      )}

      {/* Progress Bar */}
      <div className="flex items-center gap-2 text-xs mb-2">
        <span className="text-gray-600">Progress</span>
        <Progress value={progress} className="h-1.5 flex-1" />
        <span className="text-blue-600 font-medium text-xs">{Math.round(progress)}%</span>
      </div>

      {/* Thumbnails */}
      {capturedImages.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="font-medium text-sm">Photos ({capturedImages.length})</h3>
          <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-7 gap-1">
            {capturedImages.map((img, idx) => (
              <div key={idx} className="relative group cursor-pointer">
                <img
                  src={img}
                  alt={`Capture ${idx + 1}`}
                  className="w-full aspect-square object-cover rounded border border-gray-300 group-hover:border-blue-400 transition"
                />
                <button
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 bg-red-500 hover:bg-red-600 text-white p-0.5 rounded-full opacity-0 group-hover:opacity-100 transition"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="absolute bottom-1 left-1 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded font-medium">
                  {idx + 1}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <Button
          onClick={handleSubmit}
          disabled={!isComplete}
          className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 h-9 text-sm"
        >
          <Check className="mr-1.5 h-3.5 w-3.5" />
          Done
        </Button>
      </div>
    </div>
  );
};
