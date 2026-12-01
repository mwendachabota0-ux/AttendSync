import { useEffect, useRef, useState, useCallback } from "react";
import Webcam from "react-webcam";
import { Loader2, ScanFace, CheckCircle, AlertCircle } from "lucide-react";
import { loadFaceAPIModels } from "@/lib/faceDB";

interface CameraViewProps {
  onCapture?: (imageData: string) => void;
  onFaceDetected?: (hasFace: boolean) => void;
  mode?: "register" | "verify";
  isProcessing?: boolean;
  label?: string;
}

export function CameraView({
  onCapture,
  onFaceDetected,
  mode = "verify",
  isProcessing = false,
  label = "Position your face",
}: CameraViewProps) {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [detectionState, setDetectionState] = useState<"idle" | "detecting" | "found" | "error" | "permission-denied">("idle");
  const [statusMessage, setStatusMessage] = useState("Initializing camera...");
  const [cameraError, setCameraError] = useState<string>("");
  const [facesDetected, setFacesDetected] = useState(0);
  const detectionLoopRef = useRef<number | null>(null);
  const [modelsReady, setModelsReady] = useState(false);

  useEffect(() => {
    setStatusMessage(label);
    setDetectionState("detecting");
  }, [label]);

  // Load face detection models and start real-time detection
  useEffect(() => {
    const initDetection = async () => {
      try {
        await loadFaceAPIModels();
        setModelsReady(true);
      } catch (err) {
        console.error("Failed to load face models:", err);
        setCameraError("Face detection models unavailable");
      }
    };

    initDetection();
  }, []);

  // Real-time face detection loop - DISABLED for performance
  // Detection will happen AFTER user captures and confirms photos
  useEffect(() => {
    // Just initialize detection state
    if (modelsReady) {
      setDetectionState("detecting");
    }
  }, [modelsReady]);

  const handleUserMediaError = useCallback((error: string | DOMException) => {
    console.error("Camera permission error:", error);
    
    let errorMessage = "Camera access denied";
    const errorStr = typeof error === 'string' ? error : error.message || error.name;
    
    if ((error instanceof DOMException && error.name === "NotAllowedError") || errorStr.includes("Permission denied")) {
      errorMessage = "Camera permission denied. Please grant camera access in browser settings.";
      setDetectionState("permission-denied");
    } else if ((error instanceof DOMException && error.name === "NotFoundError") || errorStr.includes("camera")) {
      errorMessage = "No camera found. Please connect a camera device.";
      setDetectionState("error");
    } else if ((error instanceof DOMException && error.name === "NotSupportedError") || errorStr.includes("https")) {
      errorMessage = "Secure connection (HTTPS) required for camera access. Use localhost for development.";
      setDetectionState("permission-denied");
    } else {
      setDetectionState("error");
    }
    
    setCameraError(errorMessage);
    setStatusMessage(errorMessage);
  }, []);

  const capturePhoto = useCallback(() => {
    if (!webcamRef.current || isProcessing) return;

    try {
      const imageSrc = webcamRef.current.getScreenshot();
      if (imageSrc && onCapture) {
        onCapture(imageSrc);
        setDetectionState("found");
        setStatusMessage("Photo captured!");
        
        // Reset to detecting state after 1 second for register mode
        setTimeout(() => {
          setDetectionState("detecting");
          setStatusMessage("Ready for next photo...");
        }, 1000);
      }
    } catch (err) {
      console.error("Capture error:", err);
      setDetectionState("error");
      setStatusMessage("Failed to capture photo");
    }
  }, [isProcessing, onCapture]);

  return (
    <div className="relative w-full aspect-[3/4] max-w-sm mx-auto overflow-hidden rounded-3xl bg-black border-4 border-gray-800 shadow-2xl">
      {/* Camera Feed */}
      {detectionState !== "permission-denied" && detectionState !== "error" && (
        <Webcam
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          videoConstraints={{ facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } }}
          className="w-full h-full object-cover"
          mirrored={true}
          onUserMediaError={handleUserMediaError}
        />
      )}

      {/* Face Detection Canvas Overlay - DISABLED for performance */}
      {false && modelsReady && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          width={1280}
          height={1280}
        />
      )}

      {/* Error State - Permission Denied */}
      {(detectionState === "permission-denied" || detectionState === "error") && (
        <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-4">
          <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
          <h3 className="text-white font-bold text-lg mb-2 text-center">Camera Access Required</h3>
          <p className="text-gray-300 text-sm text-center mb-4">{cameraError}</p>
          <div className="bg-red-900/30 border border-red-500 rounded p-3 text-xs text-red-200 max-w-xs">
            <p className="font-semibold mb-1">How to fix:</p>
            <ul className="space-y-1">
              {detectionState === "permission-denied" && (
                <>
                  <li>• Check the address bar for a camera icon</li>
                  <li>• Click and select "Allow"</li>
                  <li>• Refresh the page if needed</li>
                  <li>• Check browser privacy settings</li>
                </>
              )}
              {detectionState === "error" && (
                <>
                  <li>• Connect a camera device</li>
                  <li>• Check if another app is using the camera</li>
                  <li>• Restart your browser</li>
                </>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* UI Overlays - Only show when camera is working */}
      {detectionState !== "permission-denied" && detectionState !== "error" && (
        <div className="absolute inset-0 pointer-events-none">
          {/* Face Frame */}
          <div className={`
            absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
            w-64 h-80 border-2 rounded-[3rem] transition-colors duration-300
            ${detectionState === "found" ? "border-green-500 shadow-[0_0_30px_rgba(34,197,94,0.3)]" : "border-white/30"}
          `}>
            {/* Corner accents */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-blue-500 rounded-tl-2xl -mt-1 -ml-1"></div>
            <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-blue-500 rounded-tr-2xl -mt-1 -mr-1"></div>
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-blue-500 rounded-bl-2xl -mb-1 -ml-1"></div>
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-blue-500 rounded-br-2xl -mb-1 -mr-1"></div>
          </div>

          {/* Status Badge */}
          <div className="absolute bottom-8 left-0 right-0 flex justify-center">
            <div className="bg-black/60 backdrop-blur-md px-6 py-3 rounded-full flex items-center gap-3 border border-white/10">
              {isProcessing ? (
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
              ) : (
                <ScanFace className="w-5 h-5 text-blue-500" />
              )}
              <span className="text-sm font-semibold text-white">
                {isProcessing ? "Processing..." : statusMessage}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Capture Button (for manual capture) - Only show when camera is working */}
      {detectionState !== "permission-denied" && detectionState !== "error" && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            onClick={capturePhoto}
            disabled={isProcessing}
            className={`w-20 h-20 rounded-full border-4 flex items-center justify-center transition-all ${
              isProcessing
                ? "bg-gray-600 border-gray-500 cursor-not-allowed opacity-50"
                : "bg-white border-white hover:scale-110"
            }`}
          >
            <div className={`w-12 h-12 rounded-full transition-all ${
              isProcessing
                ? "bg-gray-500"
                : "bg-blue-600 hover:bg-blue-700"
            }`} />
          </button>
        </div>
      )}
    </div>
  );
}
