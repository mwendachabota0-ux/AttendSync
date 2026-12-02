/**
 * FaceDB - Client-side face recognition using face-api.js
 * Face descriptors are sent to server for storage and verification
 */

import * as faceapi from 'face-api.js';

export interface FaceDescriptor {
  userId: string;
  name: string;
  descriptors: number[][];
  enrollmentDate: string;
  enrollmentCount: number;
}

// Load face-api models with timeout and retry
export async function loadFaceAPIModels(maxRetries = 3): Promise<void> {
  const modelUrl = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@latest/model';
  const timeout = 30000; // 30 second timeout
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`Loading face models from CDN (attempt ${attempt}/${maxRetries}):`, modelUrl);
      
      // Create a timeout promise
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Model loading timeout')), timeout);
      });
      
      // Load models with race against timeout
      const loadPromise = Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
        faceapi.nets.faceLandmark68Net.loadFromUri(modelUrl),
        faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl),
        faceapi.nets.faceExpressionNet.loadFromUri(modelUrl)
      ]);
      
      await Promise.race([loadPromise, timeoutPromise]);
      
      console.log('All face models loaded successfully');
      return; // Success, exit retry loop
    } catch (error) {
      console.error(`Face model loading attempt ${attempt} failed:`, error);
      
      if (attempt === maxRetries) {
        throw new Error(`Failed to load face recognition models after ${maxRetries} attempts. Please check your internet connection and refresh.`);
      }
      
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// Extract face descriptor from image
export async function extractFaceDescriptor(
  imageElement: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement
): Promise<number[] | null> {
  try {
    const detection = await faceapi
      .detectSingleFace(imageElement, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      return null;
    }

    return Array.from(detection.descriptor);
  } catch (error) {
    console.error('Error extracting face descriptor:', error);
    return null;
  }
}

// Compare two face descriptors using Euclidean distance
export function compareFaceDescriptors(
  descriptor1: number[],
  descriptor2: number[]
): number {
  if (descriptor1.length !== descriptor2.length) {
    throw new Error('Descriptor lengths must match');
  }

  let sum = 0;
  for (let i = 0; i < descriptor1.length; i++) {
    const diff = descriptor1[i] - descriptor2[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
}

// Find best match from a list of known faces
export async function findBestFaceMatch(
  queryDescriptor: number[],
  knownFaces: Array<{ userId: string; name: string; descriptors: number[][] }>,
  maxDistance: number = 0.6
): Promise<{ userId: string; name: string; confidence: number } | null> {
  let bestMatch: { userId: string; name: string; confidence: number } | null = null;
  let minDistance = maxDistance;

  for (const face of knownFaces) {
    for (const descriptor of face.descriptors) {
      const distance = compareFaceDescriptors(queryDescriptor, descriptor);
      
      if (distance < minDistance) {
        minDistance = distance;
        const confidence = 1 - (distance / maxDistance);
        bestMatch = {
          userId: face.userId,
          name: face.name,
          confidence: Math.max(0, Math.min(1, confidence))
        };
      }
    }
  }

  return bestMatch;
}

// Stub for backwards compatibility
export const faceDB = {
  init: async () => {},
  enrollFace: async () => ({}),
  getAllFaces: async () => [],
};


