# KnoMiFACE — Complete Technical Guide

**Version:** 1.0.0  
**Purpose:** A face recognition system that learns faces and identifies people in real-time  
**Date:** February 2026

---

## Table of Contents

1. [What Is KnoMiFACE?](#what-is-knowmiface)
2. [How It Works (High Level)](#how-it-works-high-level)
3. [System Architecture](#system-architecture)
4. [Project Structure](#project-structure)
5. [Component Details](#component-details)
6. [Complete Workflows](#complete-workflows)
7. [Installation & Setup](#installation--setup)
8. [Technical Details & Algorithms](#technical-details--algorithms)
9. [API Reference](#api-reference)
10. [Recreating the App Step-by-Step](#recreating-the-app-step-by-step)

---

## What Is KnoMiFACE?

KnoMiFACE is a **face recognition application** that:

1. **Enrolls people** — captures 3-5 photos of a person and learns their face
2. **Recognizes people** — identifies who appears in a camera frame or uploaded photo
3. **Manages identities** — stores enrolled faces and lets you delete them
4. **Detects spoofing** — checks if a face is real (moving) or a static photo
5. **Analyzes quality** — provides guidance on lighting, positioning, and brightness

**Key features:**
- Live camera recognition (real-time face detection in video)
- Photo upload recognition
- Local database (no cloud, no internet required)
- Works offline on a single machine
- Instant feedback on face quality and recognition confidence

---

## How It Works (High Level)

### The Core Concept

Every face is a unique mathematical pattern (128 numbers). The system works like this:

```
ENROLLMENT (Learning Phase)
├─ User says "I'm Alice"
├─ Camera captures 3-5 photos of Alice
├─ System extracts a 128-number "fingerprint" from each photo
├─ System averages all 5 fingerprints into ONE "centroid"
└─ Saves Alice's centroid to database

RECOGNITION (Identification Phase)
├─ Camera shows a face
├─ System extracts that face's 128-number fingerprint
├─ Compare against all stored centroids
├─ If match score is > 0.45 → "This is Alice!" (green)
├─ If match score is 0.33–0.45 → "Maybe Alice?" (yellow)
└─ If match score is < 0.33 → "Unknown" (gray)
```

### The Three Layers

| Layer | What It Does | Technology |
|-------|------------|-----------|
| **Frontend** | User sees camera, clicks buttons, uploads photos | HTML, CSS, JavaScript, face-api.js |
| **Backend** | Processes faces, matches them, stores data | Python, FastAPI, NumPy |
| **Database** | Remembers enrolled faces | SQLite (local file) |

---

## System Architecture

### Diagram of Data Flow

```
User's Browser (Frontend)
    ↓
Video stream from camera
    ↓
face-api.js library (extracts 128-number fingerprint)
    ↓
JavaScript sends fingerprint to Backend API
    ↓
Python Backend (FastAPI server)
    ├─ Matches fingerprint against database
    ├─ Reads/writes to SQLite database
    └─ Returns result to Frontend
    ↓
JavaScript receives result
    ↓
Browser highlights face with color & name
```

### How The Layers Communicate

**Frontend → Backend:**
- Browser makes HTTP requests (POST, GET, DELETE)
- Sends JSON data (lists of 128 numbers)
- Requests go to `http://localhost:8000/enroll`, `/recognize`, etc.

**Backend → Database:**
- Python code reads/writes to `data/identities.db` (SQLite file)
- All data stays on the local computer

**Backend → Frontend:**
- Returns JSON responses (match/no-match, confidence scores)
- Frontend displays results on screen

---

## Project Structure

The app is organized into folders:

```
KnowmiFACE/
├── backend/               ← Python code (server)
│   ├── main.py           ← FastAPI app & endpoints
│   ├── database.py       ← SQLite database functions
│   ├── matcher.py        ← Face comparison logic
│   ├── launcher.py       ← Starts server
│   ├── KnoMiFACE.spec    ← Configuration for packaging app as .exe
│   └── __pycache__/      ← Compiled Python files (ignore)
│
├── frontend/             ← HTML/CSS/JavaScript (visual UI)
│   ├── index.html        ← The webpage structure
│   ├── app.js            ← All the app logic (camera, enrollment, recognition)
│   ├── style.css         ← Visual styling
│   └── models/           ← Pre-trained face detection models
│       ├── tiny_face_detector_model-*.json
│       ├── face_landmark_68_model-*.json
│       └── face_recognition_model-*.json
│
├── data/                 ← Database folder
│   └── identities.db     ← SQLite database (created automatically)
│
└── what2do.md            ← Setup instructions

```

---

## Component Details

### 1. Database (`backend/database.py`)

**Purpose:** Store and retrieve face data

**Tables:**

#### identities table
Stores one entry per enrolled person

| Column | Type | Meaning |
|--------|------|---------|
| id | INTEGER | Unique ID |
| name | TEXT | Person's name (unique) |
| centroid | TEXT | 128 numbers averaged from all photos (stored as JSON) |
| sample_count | INTEGER | How many photos were used |
| created_at | TIMESTAMP | When they were enrolled |

**Example row:**
```
id=1, name="Alice", centroid="[0.234, -0.156, 0.892, ...]", sample_count=5, created_at="2026-02-19..."
```

#### embeddings table
Stores every individual face photo's fingerprint (for history/audit)

| Column | Type | Meaning |
|--------|------|---------|
| id | INTEGER | Unique ID |
| identity_name | TEXT | Links to identities.name |
| embedding | TEXT | Single 128-number fingerprint (stored as JSON) |
| captured_at | TIMESTAMP | When this photo was taken |

**Key Functions:**

- `init_db()` — Creates tables if they don't exist
- `save_embedding(name, embedding)` — Saves a new face photo and recalculates the centroid
- `get_all_identities()` — Returns all enrolled people with centroids
- `delete_identity(name)` — Removes a person and all their photos

---

### 2. Matcher (`backend/matcher.py`)

**Purpose:** Compare faces and decide if they match

**Core Algorithm:**

```python
# Cosine Similarity: measure how similar two vectors are
# Formula: (A · B) / (|A| × |B|)
# Result: 1.0 = identical, 0.5 = somewhat similar, 0.0 = completely different

THRESHOLD_MATCH = 0.45      # Score ≥ 0.45 → Confident match (GREEN)
THRESHOLD_UNCERTAIN = 0.33  # Score 0.33–0.45 → Maybe? (YELLOW)
                             # Score < 0.33 → Unknown (GRAY)
```

**Process for Single Face:**

1. Get query face's 128-number fingerprint
2. Loop through all enrolled people's centroids
3. Calculate similarity score for each comparison
4. Sort by best score
5. Compare best score against thresholds
6. Return: "Match" / "Maybe" / "Unknown"

**Process for Multiple Faces:**

- Same as single, but repeat for each face in the frame
- Returns list of results (one per face)

**Liveness Detection (Anti-Spoofing):**
- Tracks face landmarks (eye corners, nose tip, etc.) between frames
- If face stays perfectly still for 8+ frames → Flag as "static image" (someone showed a photo)
- If face moves → Considered "live" (real person)

---

### 3. Backend API (`backend/main.py`)

**FastAPI Application**

Exposes endpoints (URLs) that the frontend calls

#### Endpoints

##### `GET /status`
**Returns:** Server health check + count of enrolled people

```json
{
  "status": "ok",
  "enrolled_count": 3,
  "enrolled_names": ["Alice", "Bob", "Charlie"]
}
```

##### `POST /enroll`
**Called when:** User finishes capturing a photo during enrollment

**Request:**
```json
{
  "name": "Alice",
  "embedding": [0.123, -0.456, 0.789, ...]  // 128 numbers
}
```

**Response:**
```json
{
  "success": true,
  "name": "Alice",
  "sample_count": 3,
  "message": "Embedding 3 saved for 'Alice'.",
  "ready": true  // True if 3+ samples
}
```

**What happens:**
1. Saves embedding to database
2. Recalculates centroid (average of all embeddings for this person)
3. Returns success message

##### `POST /recognize`
**Called when:** Single face is detected (enrollment or recognition)

**Request:**
```json
{
  "embedding": [0.123, -0.456, 0.789, ...],  // 128 numbers
  "occluded": false  // Was top/bottom visible?
}
```

**Response:**
```json
{
  "match": true,
  "uncertain": false,
  "name": "Alice",
  "confidence": 0.87,
  "confidence_pct": 87,
  "all_scores": [
    {"name": "Alice", "score": 0.87, "sample_count": 5},
    {"name": "Bob", "score": 0.32, "sample_count": 4}
  ]
}
```

**What happens:**
1. Compares embedding against all centroids
2. Finds best match
3. Checks thresholds
4. Returns match status and confidence

##### `POST /recognize/multiple`
**Called when:** Multiple faces in one frame (group photo)

**Request:**
```json
{
  "embeddings": [
    [0.123, -0.456, ...],  // Face 1
    [0.789, 0.234, ...]    // Face 2
  ],
  "occluded_flags": [false, true]  // Optional
}
```

**Response:**
```json
{
  "results": [
    {
      "match": true,
      "uncertain": false,
      "name": "Alice",
      "confidence": 0.87,
      ...
    },
    {
      "match": false,
      "uncertain": true,
      "name": "Bob",
      "confidence": 0.38,
      ...
    }
  ],
  "face_count": 2
}
```

##### `GET /enrolled`
**Returns:** List of all enrolled people with metadata

```json
{
  "count": 2,
  "people": [
    {
      "name": "Alice",
      "sample_count": 5,
      "enrolled_at": "2026-02-19T10:30:00"
    },
    {
      "name": "Bob",
      "sample_count": 4,
      "enrolled_at": "2026-02-19T11:00:00"
    }
  ]
}
```

##### `DELETE /delete/{name}`
**Called when:** User clicks delete in Manage tab

**Example:** `DELETE /delete/Alice`

**Response:**
```json
{
  "success": true,
  "message": "'Alice' removed from database."
}
```

---

### 4. Frontend (`frontend/index.html`, `app.js`, `style.css`)

#### HTML Structure (`index.html`)

Creates the visual layout: header, tabs, video elements, buttons

**Main Sections:**

1. **Header** — Title "KnoMiFACE", status indicators
2. **Tabs** — 3 tabs (Enroll, Recognize, Manage)
3. **Enroll Tab** — Name input, camera, capture button, upload, progress bar
4. **Recognize Tab** — Camera live recognition, photo upload recognition
5. **Manage Tab** — List of enrolled people, delete buttons

#### Styling (`style.css`)

- Dark theme (dark gray background, light text)
- 480px wide video elements
- Color coding:
  - **Green** — Confident match
  - **Yellow** — Uncertain
  - **Gray** — Unknown
  - **Red** — Errors

#### JavaScript Logic (`app.js`)

All interactivity happens here (~900 lines)

**Major Functions:**

| Function | Purpose |
|----------|---------|
| `loadModels()` | Load face detection models from `/frontend/models/` |
| `startEnrollCam()` | Open camera for enrollment |
| `captureBtn` listener | Extract face from video frame |
| `finishEnrollBtn` listener | Send all captured embeddings to backend |
| `enrollUploadPhoto` listener | Accept photo file upload |
| `startRecognizeCam()` | Open camera for live recognition |
| `startRecognitionLoop()` | Continuously analyze camera frames |
| `uploadPhoto` listener | Recognize faces in uploaded photo |
| `refreshPeopleList()` | Load enrolled people from database |

**Face Detection Library: face-api.js**

Uses pre-trained neural networks to:
- Detect face location in image
- Find 68 landmarks (eyes, nose, mouth corners, etc.)
- Extract 128-number descriptor (face fingerprint)

**Models loaded from `frontend/models/`:**
- `tiny_face_detector_model` — Fast face detection (finds where face is)
- `face_landmark_68_model` — Finds 68 points on face
- `face_recognition_model` — Extracts 128-number descriptor

---

## Complete Workflows

### Workflow 1: Enrolling a New Person

**User's perspective:**
> "I want to teach the app about Alice"

**Steps:**

1. User clicks "Enroll" tab
2. User types "Alice" in name field
3. User clicks "Start Camera"
4. JavaScript calls `navigator.mediaDevices.getUserMedia()` to open camera
5. JavaScript runs `startLiveFaceDetection()` — draws green box around any detected face
6. User positions face in frame
7. User clicks "Capture Photo" 5 times (different angles)
8. JavaScript calls `getEmbeddingFromElement(enrollVideo)`:
   - Runs face detection on video frame
   - Finds landmarks on face
   - Extracts 128-number descriptor
   - Stores descriptor in `capturedEmbeddings` array
8. Thumbnail appears below with delete button
9. User clicks "Finish Enrollment" (enabled after 3+ photos)
10. JavaScript loop sends 5 POST requests to `/enroll`:
    ```
    POST /enroll
    {
      "name": "Alice",
      "embedding": [0.123, -0.456, 0.789, ...]
    }
    ```
11. Backend (`database.py`):
    - Saves embedding to `embeddings` table
    - Recalculates centroid (average of 5 embeddings)
    - Updates `identities` table with new centroid
    - Returns success
12. Frontend shows "✅ Alice enrolled successfully with 5 photos"
13. `refreshEnrolledCount()` updates header to show "Enrolled: 1"

**Data created:**

DB table `identities`:
```
id=1, name="Alice", centroid="[0.146, -0.234, 0.567, ...]", sample_count=5
```

DB table `embeddings` (5 rows):
```
id=1, identity_name="Alice", embedding="[0.123, -0.456, 0.789, ...]", captured_at="..."
id=2, identity_name="Alice", embedding="[0.134, -0.245, 0.678, ...]", captured_at="..."
... (3 more rows)
```

---

### Workflow 2: Recognizing a Face in Live Video

**User's perspective:**
> "I want to see who is in front of the camera right now"

**Steps:**

1. User clicks "Recognize" tab
2. User clicks "Start Camera"
3. JavaScript calls `getUserMedia()` to open camera
4. JavaScript runs `startRecognitionLoop()` which repeats every 800ms:
   - Captures current video frame
   - Calls `getAllEmbeddingsFromElement(recognizeVideo)`:
     - Detects all faces in frame
     - Extracts 128-number descriptor for each
     - Returns array of detections
   - **Liveness check** (anti-spoofing):
     - Tracks face landmark movement
     - If face completely still for 8+ frames → Flag as "Static image - move your face"
     - If face moves → Continue
   - **Quality analysis**:
     - Checks frame brightness
     - Checks face size (too close/far?)
     - Checks positioning (centered?)
     - Returns "Too dark", "Get closer", "Good lighting & position", etc.
   - If faces detected and quality OK:
     - Sends POST request to `/recognize/multiple`:
       ```
       POST /recognize/multiple
       {
         "embeddings": [
           [0.234, -0.567, 0.891, ...],  // Person 1
           [0.345, -0.678, 0.912, ...],  // Person 2
         ]
       }
       ```
5. Backend (`matcher.py`):
   - For each embedding:
     - Compare against all centroids using cosine similarity
     - Check if score ≥ 0.45 (match), 0.33-0.45 (uncertain), or < 0.33 (unknown)
     - Return best match
6. Frontend receives results:
   ```json
   {
     "results": [
       {"match": true, "name": "Alice", "confidence": 0.87, ...},
       {"match": false, "uncertain": true, "name": "Bob", "confidence": 0.38, ...}
     ]
   }
   ```
7. **Temporal smoothing** (prevent flickering):
   - Keeps last 5 results for each face
   - Uses "majority vote" to decide label
   - Example: If last 5 results were [Alice, Alice, Bob, Alice, Alice], face is labeled "Alice"
8. Frontend draws on canvas:
   - Green box (4px) around Alice
   - Gray box around unknown face
   - Large white name label above box
   - Confidence percentage below box
9. Result cards shown below video:
   - Green card: "✅ Alice — Face 1"
   - Gray card: "❓ Unknown — Face 2"

**Loop continues every 800ms** while camera is running

---

### Workflow 3: Uploading a Photo for Recognition

**User's perspective:**
> "I have a photo. Who is in it?"

**Steps:**

1. User clicks "Recognize" tab → "Or upload a photo" section
2. User clicks file input, selects image file
3. JavaScript `uploadPhoto` event listener:
   - Reads file as Data URL (base64 encoded image)
   - Creates `<img>` element with file data
   - Waits for image to load
   - Calls `getAllEmbeddingsFromElement(uploadPreview)`:
     - Detects faces, extracts 128-numbers
   - Sends POST to `/recognize/multiple`
   - Receives match results
   - Draws boxes and labels on `<canvas>` overlaid on image
   - Shows result cards below
4. User sees faces highlighted with names and confidence scores

---

### Workflow 4: Managing Enrolled People

**User's perspective:**
> "Show me everyone in the database"

**Steps:**

1. User clicks "Manage People" tab
2. JavaScript `refreshPeopleList()`:
   - Sends GET request to `/enrolled`
   - Receives:
     ```json
     {
       "count": 2,
       "people": [
         {"name": "Alice", "sample_count": 5, "enrolled_at": "..."},
         {"name": "Bob", "sample_count": 4, "enrolled_at": "..."}
       ]
     }
     ```
   - Creates list item for each person:
     ```
     Alice — 5 photos, enrolled 2026-02-19 [Delete]
     Bob — 4 photos, enrolled 2026-02-19 [Delete]
     ```
3. User clicks [Delete] button next to "Alice"
4. JavaScript shows confirmation dialog: "Delete Alice from database?"
5. If user clicks OK:
   - Sends DELETE request to `/delete/Alice`
   - Backend deletes all rows from `identities` and `embeddings` where name="Alice"
   - Returns success
   - Frontend refreshes list

---

## Installation & Setup

### Prerequisites

- **Windows 10/11** or **Linux** or **Mac**
- **Python 3.9+** installed
- **pip** (Python package manager)
- **Camera** (laptop built-in or USB webcam)
- **Modern web browser** (Chrome, Firefox, Edge, Safari)

### Step 1: Create Project Folders

Create this folder structure:

```
C:\Users\YourName\Documents\KnowmiFACE\
├── backend/
├── frontend/
├── data/
└── venv/  (virtual environment)
```

### Step 2: Create Virtual Environment

This isolates Python packages for this project:

```bash
cd C:\Users\YourName\Documents\KnowmiFACE
python -m venv venv
venv\Scripts\activate  # On Mac/Linux: source venv/bin/activate
```

### Step 3: Install Dependencies

```bash
pip install fastapi uvicorn numpy aiofiles
```

**What each does:**
- `fastapi` — Web framework (creates API endpoints)
- `uvicorn` — Server (runs FastAPI app)
- `numpy` — Math library (cosine similarity calculations)
- `aiofiles` — File handling

### Step 4: Create Backend Files

Create `backend/database.py`, `backend/matcher.py`, `backend/main.py` with code from [Component Details](#component-details) section

### Step 5: Create Frontend Files

Create:
- `frontend/index.html` — HTML page structure
- `frontend/app.js` — JavaScript logic
- `frontend/style.css` — Styling

### Step 6: Download Face Models

Download pre-trained models (trained neural networks):

```
https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/
```

Download these 6 files into `frontend/models/`:

1. `tiny_face_detector_model-shard1`
2. `tiny_face_detector_model-weights_manifest.json`
3. `face_landmark_68_model-shard1`
4. `face_landmark_68_model-weights_manifest.json`
5. `face_recognition_model-shard1`
6. `face_recognition_model-shard2`
7. `face_recognition_model-weights_manifest.json`

(7 files total — some models have multiple .shard files)

### Step 7: Start the Backend Server

```bash
cd backend
uvicorn main:app --reload --port 8000
```

You should see:
```
✅ Database initialized
✅ KnoMiFACE backend running
👉 Open http://localhost:8000/app in your browser
INFO: Uvicorn running on http://127.0.0.1:8000
```

### Step 8: Open the App

In your browser, go to:
```
http://localhost:8000/app
```

You should see the KnoMiFACE interface with 3 tabs.

### Step 9: Test

1. Click "Enroll" tab
2. Type a name
3. Click "Start Camera"
4. Allow camera permission
5. Capture 5 photos of a face
6. Click "Finish Enrollment"
7. Click "Recognize" tab
8. Click "Start Camera" again
9. Same face should be recognized as green ✅

---

## Technical Details & Algorithms

### Face Recognition Math

#### Step 1: Face Detection

**Tool:** TinyFaceDetector (lightweight neural network)

**Input:** Image pixels

**Process:**
1. Downscale image to 416×416
2. Run through 10+ layers of convolution (sliding pattern matcher)
3. Output: Coordinates of faces (x, y, width, height)
4. Score: Confidence 0.0–1.0 (how sure is it a face?)

**Filtering:** Faces with score < 0.35 are rejected

#### Step 2: Facial Landmarks

**Tool:** FaceLandmark68Net (another neural network)

**Input:** Face region from face detector

**Output:** 68 points on face
```
Points: Left eye (6), Right eye (6), Nose (9), Mouth (20),
        Jawline (17)

Used for:
- Drawing on canvas (showing where eyes/mouth are)
- Face alignment (normalizing rotation)
- Liveness detection (tracking movement)
```

#### Step 3: Face Descriptor Extraction

**Tool:** FaceRecognitionNet

**Input:** Aligned face region + landmarks

**Output:** 128 floating-point numbers (the "fingerprint")

**Mathematical Concept:**

The model learns to convert a face image into 128 numbers such that:
- Similar faces → vectors are close (low distance)
- Different faces → vectors are far apart (high distance)

This is trained on millions of face images using **loss functions** that penalize:
- Same faces having different descriptors
- Different faces having similar descriptors

#### Step 4: Enrollment (Training Time)

**Goal:** Create one "centroid" vector for each person

**Process:**

```python
# User provides 5 photos of Alice
photos = [photo1, photo2, photo3, photo4, photo5]

# Extract 128-number descriptor from each
descriptors = []
for photo in photos:
    descriptor = FaceRecognitionNet.extract(photo)
    descriptors.append(descriptor)  # [128 numbers]

# Calculate centroid (average)
centroid = mean(descriptors)
# centroid = [ (desc1[0]+desc2[0]+...)/5, (desc1[1]+desc2[1]+...)/5, ... ]
# Result: One 128-number vector representing "Alice"
```

**Why average?**
- Reduces noise (inconsistencies between photos)
- Captures the "core" of Alice's face
- More robust to one bad photo

#### Step 5: Recognition (Runtime)

**Goal:** Match a test face against all enrolled peoples' centroids

**Process:**

```python
# New face detected in camera frame
test_embedding = FaceRecognitionNet.extract(test_face)

# List of all enrolled people
db.query("SELECT name, centroid FROM identities")
# Results:
#   Alice: [-0.123, 0.456, -0.789, ...]
#   Bob: [0.234, -0.567, 0.891, ...]

# Calculate similarity to each person
similarities = {
    "Alice": cosine_similarity(test_embedding, alice_centroid),
    "Bob": cosine_similarity(test_embedding, bob_centroid)
}

# Example results:
#   Alice: 0.87 (87% similar)
#   Bob: 0.32 (32% similar)

# Compare against thresholds
if similarities["Alice"] >= 0.45:
    result = "✅ This is Alice! (confidence: 87%)"
elif similarities["Alice"] >= 0.33:
    result = "⚠️ Maybe Alice? (confidence: 87%)"
else:
    result = "❓ Unknown"
```

#### Cosine Similarity (The Math)

```
Formula: (A · B) / (|A| × |B|)

Where:
- A · B = dot product (sum of element-wise products)
- |A|, |B| = magnitudes (length of vectors)
- Result: 0.0 to 1.0

Example with small vectors:
A = [1, 0]     (points right)
B = [1, 0]     (points right)
Similarity = (1×1 + 0×0) / (√(1²+0²) × √(1²+0²)) = 1 / 1 = 1.0 ✅ Identical

A = [1, 0]     (points right)
B = [0, 1]     (points up)
Similarity = (1×0 + 0×1) / (√(1²+0²) × √(0²+1²)) = 0 / 1 = 0.0 ✅ Perpendicular

A = [1, 0]     (points right)
B = [0.7, 0.7] (points diagonal)
Similarity = (1×0.7 + 0×0.7) / (1 × 1) = 0.7 ✅ Similar direction
```

### Thresholds (Tuning)

The numbers 0.45 and 0.33 are calibrated based on:
- Test data: photos of same person, photos of different people
- ROC curve analysis: optimal points between false positives and false negatives
- Lower thresholds = more false positives (thinks different people are same)
- Higher thresholds = more false negatives (thinks same person is different)

**Current tuning:**
- 0.45 → Balanced for high confidence
- 0.33 → Catches likely-but-uncertain matches
- 0.05 penalty for occlusion (lower bar when part of face hidden)

### Liveness Detection (Anti-Spoofing)

**Problem:** Someone shows a photo of an enrolled person to fool the system

**Solution:** Check if face is moving

**Algorithm:**

```python
# Track landmarks across frames
frame_1_landmarks = [(x1, y1), (x2, y2), ..., (x68, y68)]
frame_2_landmarks = [(x1', y1'), (x2', y2'), ..., (x68', y68')]

# Calculate average pixel movement
total_distance = 0
for i in range(68):
    dx = frame_2_landmarks[i][0] - frame_1_landmarks[i][0]
    dy = frame_2_landmarks[i][1] - frame_1_landmarks[i][1]
    distance = sqrt(dx² + dy²)
    total_distance += distance

avg_movement = total_distance / 68

# Decision
if avg_movement < 15 pixels:
    static_count += 1
    if static_count >= 8:
        return "Static image detected"
else:
    static_count = 0  # Reset
    return "Face is live"
```

**Why it works:**
- Real faces move constantly (micro-expressions, jitter)
- Photos stay perfectly still
- Threshold of 8 frames = ~6.4 seconds at 1.25 FPS

---

## API Reference

### Base URL
```
http://localhost:8000
```

### Authentication
None required (local-only app)

### Content-Type
All requests/responses: `application/json`

### Endpoints Summary

| Method | Path | Purpose |
|--------|------|---------|
| GET | /status | Health check |
| POST | /enroll | Save face embedding |
| POST | /recognize | Match single face |
| POST | /recognize/multiple | Match multiple faces |
| GET | /enrolled | List all enrolled people |
| DELETE | /delete/{name} | Remove person |
| GET | / | API info |
| GET | /app | Serve frontend UI |
| GET | /docs | Interactive API docs |

### Full Endpoint Documentation

See [API Reference](#api-reference) section in Component Details

---

## Recreating the App Step-by-Step

### For a Person Without Programming Knowledge

If you want to rebuild this app from scratch and understand every part:

#### Phase 1: Understand the Concept (1 hour)

1. **Read "How It Works" above** — understand the 128-number face fingerprints
2. **Google "facial recognition"** — learn how face recognition technology works
3. **Understand databases** — SQLite stores data in tables (rows & columns)
4. **Understand APIs** — backend server
5. **Understand HTTP** — frontend sends requests, backend sends responses

#### Phase 2: Set Up Environment (30 minutes)

1. Install Python 3.9+
2. Create folder structure
3. Create virtual environment
4. Install dependencies
5. Download face models

#### Phase 3: Build Database Layer (1 hour)

Create `backend/database.py`:
- Create SQLite database file
- Create `identities` table (stores people)
- Create `embeddings` table (stores individual photos)
- Write functions to:
  - Save new embeddings
  - Calculate centroid (average)
  - Retrieve all people
  - Delete people

#### Phase 4: Build Matching Logic (1 hour)

Create `backend/matcher.py`:
- Understand cosine similarity (dot product / magnitudes)
- Create function to compare two vectors
- Create function to find best match
- Handle thresholds (0.45, 0.33)

#### Phase 5: Build Backend API (1 hour)

Create `backend/main.py`:
- Use FastAPI framework (defines endpoints)
- Create `/enroll` endpoint
- Create `/recognize` endpoint
- Create `/recognize/multiple` endpoint
- Create `/enrolled` endpoint
- Create `/delete/{name}` endpoint
- Connect to database layer
- Connect to matcher logic

#### Phase 6: Build Frontend UI (2 hours)

Create `frontend/index.html`:
- Create layout with 3 tabs
- Add video elements
- Add input fields
- Add buttons

Create `frontend/style.css`:
- Style elements
- Dark theme
- Color coding (green/yellow/gray)

#### Phase 7: Build Frontend Logic (3 hours)

Create `frontend/app.js`:
- Load face-api.js models
- Handle camera access
- Create enrollment workflow
- Create recognition workflow
- Create photo upload workflow
- Create manage people workflow
- Handle API communication

#### Phase 8: Integration & Testing (1 hour)

1. Start backend server
2. Open frontend in browser
3. Test enrollment
4. Test recognition
5. Test photo upload
6. Test deletion

**Total time: ~10 hours for a beginner**

### For a Programmer

Rebuild using this structure:

```
Step 1: Set up Flask/FastAPI server
        └─ Create endpoints matching API reference

Step 2: Set up SQLite database
        └─ Create tables
        └─ Write CRUD functions
        └─ Implement centroid calculation

Step 3: Implement face matching
        └─ Implement cosine similarity
        └─ Implement threshold-based classification
        └─ Add liveness detection

Step 4: Create HTML frontend structure
        └─ 3 tabs (Enroll, Recognize, Manage)
        └─ Video elements
        └─ File inputs

Step 5: Implement JavaScript logic
        └─ Load face-api.js models
        └─ Camera access & video streams
        └─ Face detection & descriptor extraction
        └─ API communication
        └─ Canvas drawing
        └─ Temporal smoothing

Step 6: Wire everything together
        ├─ Frontend calls backend endpoints
        ├─ Backend processes faces
        ├─ Results displayed on frontend
        └─ Database persists across sessions
```

**Key libraries:**
- **FastAPI** — REST API with automatic documentation
- **face-api.js** — Face detection (runs in browser)
- **TensorFlow.js** — Powers face-api.js (under the hood)
- **NumPy** — Vector math (cosine similarity)
- **SQLite** — Local database

---

## Deployment & Packaging

### Run as Development Server

```bash
cd backend
uvicorn main:app --reload --port 8000
```

Visit: `http://localhost:8000/app`

### Package as Standalone .exe (Windows)

Use PyInstaller:

```bash
pip install pyinstaller
pyinstaller KnoMiFACE.spec -y
```

Creates `dist/KnoMiFACE/KnoMiFACE.exe` — standalone executable

Users can run without installing Python

### Deployment Gotchas

1. **Models must be included** in `frontend/models/` — They're large (~30 MB total) — can't download at runtime
2. **Database paths** must be relative or absolute — App must find `data/identities.db`
3. **CORS** (Cross-Origin) is disabled — Frontend and backend on same machine
4. **Port 8000** — Make sure it's not in use

---

## Summary

KnoMiFACE is a complete face recognition system split into:

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Frontend** | HTML/CSS/JS | User interface |
| **Face Detection** | face-api.js | Find & extract faces |
| **Backend** | FastAPI/Python | Matching logic & API |
| **Database** | SQLite | Store centroids |

**Core insight:** Faces are converted to 128 numbers. Similarity = cosine similarity between vectors.

**Three main workflows:**
1. **Enroll** — Add person's face pattern to database
2. **Recognize** — Match face against database
3. **Manage** — View/delete people

**Security features:**
- Liveness detection (prevent static photo spoofing)
- Quality analysis (lighting, position, brightness)
- Local-only (no cloud, no internet required)

---

### Final Notes

- **Accuracy depends on:** Training data quality, enrollment photo quality, thresholds
- **Performance depends on:** CPU (face detection is slow), browser (JavaScript), camera quality
- **Customization:** Thresholds, models, database location can all be changed
- **Scalability:** For 100+ enrolled people, cosine similarity searches stay fast

This guide contains everything needed to understand, rebuild, or modify KnoMiFACE.
