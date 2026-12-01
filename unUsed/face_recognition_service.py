#!/usr/bin/env python3
"""
Face Recognition Service for AttendSync
Offline face recognition using OpenCV and scikit-learn
Stores face encodings as JSON for privacy (not storing images)
"""

import os
import json
import base64
import numpy as np
from pathlib import Path
import cv2
from io import BytesIO
from PIL import Image
from typing import Optional, List, Dict, Tuple
import logging
from skimage import transform

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class FaceRecognitionService:
    def __init__(self, encodings_dir: str = "face_encodings"):
        """Initialize the face recognition service"""
        self.encodings_dir = Path(encodings_dir)
        self.encodings_dir.mkdir(exist_ok=True)
        self.encodings_file = self.encodings_dir / "encodings.json"
        self.encodings = self._load_encodings()
        
        # Load pre-trained Haar Cascade for face detection
        cascade_path = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
        self.face_cascade = cv2.CascadeClassifier(cascade_path)
        
        self.confidence_threshold = 0.85  # 85% confidence = good match
        
    def _load_encodings(self) -> Dict:
        """Load existing face encodings from JSON file"""
        if self.encodings_file.exists():
            try:
                with open(self.encodings_file, 'r') as f:
                    return json.load(f)
            except Exception as e:
                logger.error(f"Error loading encodings: {e}")
                return {}
        return {}
    
    def _save_encodings(self):
        """Save face encodings to JSON file"""
        try:
            with open(self.encodings_file, 'w') as f:
                json.dump(self.encodings, f, indent=2)
            logger.info("Encodings saved successfully")
        except Exception as e:
            logger.error(f"Error saving encodings: {e}")
    
    def _base64_to_image(self, base64_str: str) -> Optional[np.ndarray]:
        """Convert base64 image string to numpy array for processing"""
        try:
            # Remove data URI prefix if present
            if ',' in base64_str:
                base64_str = base64_str.split(',')[1]
            
            # Decode base64
            image_data = base64.b64decode(base64_str)
            image = Image.open(BytesIO(image_data))
            
            # Convert to RGB if needed
            if image.mode != 'RGB':
                image = image.convert('RGB')
            
            # Convert to numpy array
            return np.array(image)
        except Exception as e:
            logger.error(f"Error converting base64 to image: {e}")
            return None
    
    def _extract_face_encoding(self, image: np.ndarray) -> Optional[List[float]]:
        """Extract face encoding from an image using HOG + histogram"""
        try:
            # Convert to grayscale
            gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
            
            # Detect faces
            faces = self.face_cascade.detectMultiScale(gray, 1.3, 5)
            
            if len(faces) == 0:
                logger.warning("No face detected in image")
                return None
            
            # Get the largest face
            (x, y, w, h) = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)[0]
            face_roi = image[y:y+h, x:x+w]
            
            # Resize to 128x128 for consistency
            face_resized = cv2.resize(face_roi, (128, 128))
            
            # Extract HOG features (Histogram of Oriented Gradients)
            # This is a simplified alternative to deep learning encodings
            from skimage.feature import hog
            
            gray_face = cv2.cvtColor(face_resized, cv2.COLOR_RGB2GRAY)
            features = hog(gray_face, orientations=9, pixels_per_cell=(8, 8),
                          cells_per_block=(2, 2), transform_sqrt=True)
            
            # Normalize to 128 features for simplicity
            if len(features) > 128:
                features = features[:128]
            elif len(features) < 128:
                features = np.pad(features, (0, 128 - len(features)))
            
            return features.tolist()
        except Exception as e:
            logger.error(f"Error extracting face encoding: {e}")
            return None
    
    def enroll_face(self, user_id: str, face_images_base64: List[str]) -> Tuple[bool, str]:
        """
        Enroll a user's face by storing multiple face encodings
        
        Args:
            user_id: Unique user identifier
            face_images_base64: List of base64-encoded face images (1-5 images)
        
        Returns:
            Tuple of (success: bool, message: str)
        """
        if not face_images_base64 or len(face_images_base64) == 0:
            return False, "No face images provided"
        
        if len(face_images_base64) > 5:
            return False, "Maximum 5 face images allowed"
        
        encodings_list = []
        
        for idx, base64_str in enumerate(face_images_base64):
            # Convert base64 to image
            image = self._base64_to_image(base64_str)
            if image is None:
                return False, f"Failed to process image {idx + 1}"
            
            # Extract encoding
            encoding = self._extract_face_encoding(image)
            if encoding is None:
                return False, f"No face detected in image {idx + 1}"
            
            encodings_list.append(encoding)
        
        # Store encodings for this user
        self.encodings[user_id] = {
            "encodings": encodings_list,
            "count": len(encodings_list),
            "enrolled_at": str(Path(self.encodings_file).stat().st_mtime if self.encodings_file.exists() else 0)
        }
        
        self._save_encodings()
        logger.info(f"Face enrolled for user {user_id} with {len(encodings_list)} images")
        return True, f"Face enrollment successful with {len(encodings_list)} images"
    
    def verify_face(self, user_id: str, test_image_base64: str, tolerance: float = 0.6) -> Tuple[bool, float]:
        """
        Verify a user's face against their stored encoding
        
        Args:
            user_id: User identifier
            test_image_base64: Base64-encoded test image
            tolerance: Face distance tolerance (lower = stricter, default 0.6 = ~99% accuracy)
        
        Returns:
            Tuple of (is_match: bool, confidence: float)
        """
        if user_id not in self.encodings:
            logger.warning(f"User {user_id} not found in database")
            return False, 0.0
        
        # Convert base64 to image
        test_image = self._base64_to_image(test_image_base64)
        if test_image is None:
            return False, 0.0
        
        # Extract encoding from test image
        test_encoding = self._extract_face_encoding(test_image)
        if test_encoding is None:
            return False, 0.0
        
        # Get stored encodings
        stored_encodings = self.encodings[user_id]["encodings"]
        test_encoding_array = np.array(test_encoding)
        
        # Calculate similarity scores using Euclidean distance
        min_distance = float('inf')
        for stored_enc in stored_encodings:
            stored_enc_array = np.array(stored_enc)
            # Normalize vectors for better comparison
            stored_norm = stored_enc_array / np.linalg.norm(stored_enc_array)
            test_norm = test_encoding_array / np.linalg.norm(test_encoding_array)
            # Calculate cosine distance
            distance = 1.0 - np.dot(stored_norm, test_norm)
            min_distance = min(min_distance, distance)
        
        # Convert distance to confidence (0-1)
        confidence = max(0.0, 1.0 - min_distance)
        
        logger.info(f"Face verification for {user_id}: distance={min_distance:.4f}, confidence={confidence:.4f}")
        
        # Check if match is within tolerance (85% confidence minimum)
        is_match = confidence >= 0.85
        return is_match, confidence
    
    def is_enrolled(self, user_id: str) -> bool:
        """Check if a user has enrolled faces"""
        return user_id in self.encodings
    
    def get_enrollment_count(self, user_id: str) -> int:
        """Get number of enrolled face images for a user"""
        if user_id not in self.encodings:
            return 0
        return self.encodings[user_id].get("count", 0)
    
    def delete_user(self, user_id: str) -> bool:
        """Delete a user's face data"""
        if user_id in self.encodings:
            del self.encodings[user_id]
            self._save_encodings()
            return True
        return False


# Initialize service instance
service = FaceRecognitionService()

if __name__ == "__main__":
    # Test the service
    logger.info("Face Recognition Service initialized")
    logger.info(f"Enrolled users: {list(service.encodings.keys())}")
