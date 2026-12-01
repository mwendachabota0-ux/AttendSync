#!/usr/bin/env python3
"""
Face Recognition API Server
Flask microservice that provides REST API for face recognition
Runs on port 5001 and is called by the main Node.js server
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import base64
import os
import sys
import logging

# Add current directory to Python path
sys.path.insert(0, os.path.dirname(__file__))

from face_recognition_service import service

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({"status": "ok", "service": "face-recognition"}), 200

@app.route('/api/face/enroll', methods=['POST'])
def enroll_face():
    """
    Enroll a user's face
    
    Expected JSON:
    {
        "user_id": "string",
        "images": ["base64_image_1", "base64_image_2", ...]
    }
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({"error": "No JSON data provided"}), 400
        
        user_id = data.get('user_id')
        images = data.get('images', [])
        
        if not user_id:
            return jsonify({"error": "user_id is required"}), 400
        
        if not images:
            return jsonify({"error": "images array is required"}), 400
        
        # Call service to enroll face
        success, message = service.enroll_face(user_id, images)
        
        if success:
            return jsonify({
                "success": True,
                "message": message,
                "user_id": user_id,
                "enrollment_count": service.get_enrollment_count(user_id)
            }), 200
        else:
            return jsonify({
                "success": False,
                "error": message
            }), 400
    
    except Exception as e:
        logger.error(f"Error in enroll_face: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/face/verify', methods=['POST'])
def verify_face():
    """
    Verify a user's face
    
    Expected JSON:
    {
        "user_id": "string",
        "image": "base64_image"
    }
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({"error": "No JSON data provided"}), 400
        
        user_id = data.get('user_id')
        image = data.get('image')
        
        if not user_id:
            return jsonify({"error": "user_id is required"}), 400
        
        if not image:
            return jsonify({"error": "image is required"}), 400
        
        # Call service to verify face
        is_match, confidence = service.verify_face(user_id, image)
        
        return jsonify({
            "user_id": user_id,
            "match": is_match,
            "confidence": round(confidence, 4)
        }), 200
    
    except Exception as e:
        logger.error(f"Error in verify_face: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/face/is-enrolled/<user_id>', methods=['GET'])
def is_enrolled(user_id):
    """
    Check if a user has enrolled faces
    """
    try:
        enrolled = service.is_enrolled(user_id)
        count = service.get_enrollment_count(user_id) if enrolled else 0
        
        return jsonify({
            "user_id": user_id,
            "enrolled": enrolled,
            "enrollment_count": count
        }), 200
    
    except Exception as e:
        logger.error(f"Error in is_enrolled: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/face/delete/<user_id>', methods=['DELETE'])
def delete_user(user_id):
    """
    Delete a user's face data (admin only)
    """
    try:
        success = service.delete_user(user_id)
        
        if success:
            return jsonify({
                "success": True,
                "message": f"Face data deleted for user {user_id}"
            }), 200
        else:
            return jsonify({
                "success": False,
                "error": f"User {user_id} not found"
            }), 404
    
    except Exception as e:
        logger.error(f"Error in delete_user: {e}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    logger.info("Starting Face Recognition API Server on port 5001")
    app.run(host='0.0.0.0', port=5001, debug=False)
