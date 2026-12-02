import React, { useRef, useState, useCallback, useEffect } from "react";
import Webcam from "react-webcam";
import { AlertCircle, Users, Loader2, ScanFace } from "lucide-react";
import { loadFaceAPIModels, extractFaceDescriptor } from "@/lib/faceDB";

// Cosine similarity for client-side use
function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }
  magnitudeA = Math.sqrt(magnitudeA);
  magnitudeB = Math.sqrt(magnitudeB);
  if (magnitudeA === 0 || magnitudeB === 0) return 0;
  return dotProduct / (magnitudeA * magnitudeB);
}

interface FaceRecognitionProps {
  sessionId: string;
  onFaceDetected?: (name: string, confidence: number) => void;
}

interface DetectedFace {
  id: number;
  name: string | null;
  confidence: number;
  status: "match" | "uncertain" | "unknown";
  box: { x: number; y: number; width: number; height: number };
}

export const FaceRecognition: React.FC<FaceRecognitionProps> = ({
  sessionId,
  onFaceDetected,
}) => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isModelsLoaded, setIsModelsLoaded] = useState(false);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [error, setError] = useState<string>("");
  const [detectedFaces, setDetectedFaces] = useState<DetectedFace[]>([]);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const recognitionIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load face models
  useEffect(() => {
    loadFaceAPIModels()
      .then(() => {
        setIsModelsLoaded(true);
        fetchEnrolledCount();
      })
      .catch((err) => {
        console.error("Failed to load face models:", err);
        setError("Failed to load face recognition models");
      });
  }, []);

  // Fetch enrolled faces count
  const fetchEnrolledCount = async () => {
    try {
      const response = await fetch("/api/face/status");
      if (response.ok) {
        const data = await response.json();
        setEnrolledCount(data.enrolledCount);
      }
    } catch (err) {
      console.error("Failed to fetch enrolled count:", err);
    }
  };

  // Recognition loop
  const startRecognition = useCallback(() => {
    if (!webcamRef.current || !canvasRef.current) return;

    setIsRecognizing(true);
    setError("");

    recognitionIntervalRef.current = setInterval(async () => {
      const video = webcamRef.current?.video;
      if (!video || video.readyState !== 4) return;

      try {
        // Capture frame
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(video, 0, 0);

        // Extract face descriptor
        const descriptor = await extractFaceDescriptor(canvas);
        if (!descriptor) {
          setDetectedFaces([]);
          return;
        }

        // Send to server for recognition
        const response = await fetch("/api/face/recognize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            embedding: descriptor,
            sessionId,
          }),
        });

        if (!response.ok) throw new Error("Recognition failed");

        const result = await response.json();

        // Update detected faces
        const face: DetectedFace = {
          id: Date.now(),
          name: result.name,
          confidence: result.confidence,
          status: result.match
            ? "match"
            : result.uncertain
              ? "uncertain"
              : "unknown",
          box: { x: 0, y: 0, width: 100, height: 100 }, // Placeholder
        };

        setDetectedFaces([face]);

        // Notify parent
        if (result.match && result.name) {
          onFaceDetected?.(result.name, result.confidence);
        }
      } catch (err) {
        console.error("Recognition error:", err);
      }
    }, 1000); // Every 1 second
  }, [sessionId, onFaceDetected]);

  const stopRecognition = useCallback(() => {
    if (recognitionIntervalRef.current) {
      clearInterval(recognitionIntervalRef.current);
      recognitionIntervalRef.current = null;
    }
    setIsRecognizing(false);
    setDetectedFaces([]);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionIntervalRef.current) {
        clearInterval(recognitionIntervalRef.current);
      }
    };
  }, []);

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-center gap-2 text-red-600">
          <AlertCircle className="w-5 h-5" />
          <span className="font-medium">{error}</span>
        </div>
      </div>
    );
  }

  if (!isModelsLoaded) {
    return (
      <div className="p-8 flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm text-gray-600">Loading face models...</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ScanFace className="w-5 h-5 text-blue-600" />
          <span className="font-semibold">Face Recognition</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Users className="w-4 h-4" />
          <span>{enrolledCount} enrolled</span>
        </div>
      </div>

      {/* Camera View */}
      <div className="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
        <Webcam
          ref={webcamRef}
          audio={false}
          screenshotFormat="image/jpeg"
          videoConstraints={{ facingMode: "user" }}
          className="w-full h-full object-cover"
          mirrored={true}
        />

        {/* Overlay Canvas for face boxes */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Status Overlay */}
        {detectedFaces.length > 0 && (
          <div className="absolute top-4 left-4 space-y-2">
            {detectedFaces.map((face) => (
              <div
                key={face.id}
                className={`px-3 py-2 rounded-lg text-white font-medium ${
                  face.status === "match"
                    ? "bg-green-500"
                    : face.status === "uncertain"
                      ? "bg-yellow-500"
                      : "bg-gray-500"
                }`}
              >
                {face.name || "Unknown"} ({Math.round(face.confidence * 100)}%)
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex gap-2">
        {!isRecognizing ? (
          <button
            onClick={startRecognition}
            disabled={enrolledCount === 0}
            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition"
          >
            {enrolledCount === 0
              ? "Enroll faces first"
              : "Start Recognition"}
          </button>
        ) : (
          <button
            onClick={stopRecognition}
            className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition"
          >
            Stop Recognition
          </button>
        )}
      </div>

      {/* Detected Faces List */}
      {detectedFaces.length > 0 && (
        <div className="p-3 bg-gray-50 rounded-lg">
          <h4 className="font-medium text-sm mb-2">Detected:</h4>
          <div className="space-y-1">
            {detectedFaces.map((face) => (
              <div
                key={face.id}
                className="flex items-center justify-between text-sm"
              >
                <span>
                  {face.name || "Unknown"} -{" "}
                  {face.status === "match"
                    ? "✅ Match"
                    : face.status === "uncertain"
                      ? "⚠️ Uncertain"
                      : "❓ Unknown"}
                </span>
                <span className="text-gray-600">
                  {Math.round(face.confidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
