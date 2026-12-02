import { useRef, useState, useCallback, useEffect } from "react";
import Webcam from "react-webcam";
import { AlertCircle } from "lucide-react";

interface CameraViewProps {
  onCapture?: (imageData: string) => void;
  onCancel?: () => void;
}

export function CameraView({ onCapture, onCancel }: CameraViewProps) {
  const webcamRef = useRef<Webcam>(null);
  const [cameraError, setCameraError] = useState<string>("");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);

  // Check if camera is ready - more aggressive checking
  useEffect(() => {
    let attempts = 0;
    const maxAttempts = 60; // 30 seconds max
    
    const checkCamera = () => {
      attempts++;
      if (webcamRef.current) {
        const video = webcamRef.current.video;
        if (video) {
          console.log(`Camera check attempt ${attempts}: readyState=${video.readyState}`);
          if (video.readyState === 4) {
            setIsCameraReady(true);
            console.log('Camera is ready via polling');
            return true;
          }
        } else {
          console.log(`Camera check attempt ${attempts}: video element not available`);
        }
      } else {
        console.log(`Camera check attempt ${attempts}: webcam ref not available`);
      }
      
      if (attempts >= maxAttempts) {
        console.log('Camera ready check timed out, enabling button anyway');
        setIsCameraReady(true); // Enable anyway after timeout
        return true;
      }
      return false;
    };

    const interval = setInterval(() => {
      if (checkCamera()) {
        clearInterval(interval);
      }
    }, 500);
    
    // Also try immediately
    checkCamera();
    
    return () => clearInterval(interval);
  }, []);

  const handleUserMedia = useCallback(() => {
    console.log('onUserMedia fired - camera stream active');
    setIsCameraReady(true);
  }, []);

  const handleUserMediaError = useCallback((error: string | DOMException) => {
    console.error("Camera permission error:", error);
    
    let errorMessage = "Camera access denied";
    const errorStr = typeof error === "string" ? error : error.message || error.name;
    
    if (
      (error instanceof DOMException && error.name === "NotAllowedError") ||
      errorStr.includes("Permission denied")
    ) {
      errorMessage = "Camera permission denied. Please grant camera access in browser settings.";
    } else if (
      (error instanceof DOMException && error.name === "NotFoundError") ||
      errorStr.includes("camera")
    ) {
      errorMessage = "No camera found. Please connect a camera device.";
    } else if (
      (error instanceof DOMException && error.name === "NotSupportedError") ||
      errorStr.includes("https")
    ) {
      errorMessage = "Secure connection (HTTPS) required. Use localhost for development.";
    }
    
    setCameraError(errorMessage);
  }, []);

  const capturePhoto = useCallback(() => {
    console.log('=== CAPTURE CLICKED ===');
    console.log('webcamRef exists:', !!webcamRef.current);
    
    if (isCapturing) {
      console.log('Already capturing, ignoring');
      return;
    }
    
    setIsCapturing(true);
    setCameraError("");
    
    // Small delay to let UI update
    setTimeout(() => {
      try {
        let imageSrc: string | null = null;
        
        // Method 1: Try getScreenshot
        if (webcamRef.current) {
          imageSrc = webcamRef.current.getScreenshot();
          console.log('getScreenshot result:', imageSrc ? 'success' : 'null');
        } else {
          console.error('webcamRef.current is null');
        }
        
        // Method 2: Fallback to canvas capture
        if (!imageSrc && webcamRef.current?.video) {
          const video = webcamRef.current.video;
          console.log('Trying canvas fallback, video readyState:', video.readyState);
          
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
          const ctx = canvas.getContext('2d');
          
          if (ctx && video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            imageSrc = canvas.toDataURL('image/jpeg', 0.9);
            console.log('Canvas capture result:', imageSrc ? 'success' : 'failed');
          } else {
            console.error('Canvas context or video not ready');
          }
        }
        
        if (imageSrc) {
          console.log('Capture successful, calling onCapture');
          onCapture?.(imageSrc);
        } else {
          console.error('All capture methods failed');
          setCameraError('Camera not ready. Wait 2 seconds and try again.');
        }
      } catch (err) {
        console.error('Capture error:', err);
        setCameraError('Capture failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
      } finally {
        setIsCapturing(false);
      }
    }, 100);
  }, [isCapturing, onCapture]);


  return (
    <div className="w-full space-y-4">
      {/* Camera Feed Container */}
      <div className="w-full bg-black rounded-lg overflow-hidden">
        {cameraError ? (
          <div className="w-full aspect-video bg-black flex flex-col items-center justify-center p-6">
            <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
            <h3 className="text-white font-bold text-lg mb-2 text-center">Camera Access Required</h3>
            <p className="text-gray-300 text-sm text-center mb-4 max-w-sm">{cameraError}</p>
            <ul className="text-xs text-red-300 space-y-1 mb-4">
              <li>• Check the address bar for a camera icon</li>
              <li>• Click and select "Allow"</li>
              <li>• Refresh the page</li>
            </ul>
            <div className="flex gap-3">
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <div className="relative w-full aspect-video">
            {/* Camera Feed */}
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 960 },
              }}
              className="w-full h-full object-cover"
              mirrored={true}
              onUserMedia={handleUserMedia}
              onUserMediaError={handleUserMediaError}
            />

            {/* Guide Circle Overlay */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-56 h-56 border-2 border-blue-400 rounded-full opacity-40"></div>
            </div>

            {/* Center Guide Text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <p className="text-white text-sm font-semibold bg-black/20 px-4 py-2 rounded opacity-50">
                Position your face in the circle
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Controls Below */}
      {!cameraError && (
        <div className="flex flex-col gap-3 items-center">
          {!isCameraReady && (
            <div className="flex items-center gap-2 text-blue-600">
              <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm font-medium">Initializing camera...</span>
            </div>
          )}
          <div className="flex gap-3 justify-center">
            <button
              onClick={capturePhoto}
              disabled={isCapturing || !isCameraReady}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold rounded-lg transition"
            >
              {isCapturing ? "Capturing..." : "Capture"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
