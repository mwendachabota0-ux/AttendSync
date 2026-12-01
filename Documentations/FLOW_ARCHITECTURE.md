# Multi-Stage Attendance Flow - Visual Architecture

## User Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                   ATTENDANCE FLOW START                          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
                    ╔════════════════╗
                    ║  STAGE 1:       ║
                    ║  SEARCH         ║
                    ║  (User Input)   ║
                    ╚════════════════╝
                         ↓        ↑
                    [Search]  [Error]
                    [Button]  [Message]
                         ↓        ↑
              ┌──────────┴────────┬──────────┐
              ↓                   ↓          ↑
         [User      [Server      [Try
          Found]     Search]      Again]
              ↓
    ╔════════════════════╗
    ║  STAGE 2:          ║
    ║  USER FOUND        ║
    ║  (Confirmation)    ║
    ╚════════════════════╝
         ↓         ↑
    [Verify]   [Search
     Button]    Again]
         ↓         ↑
    ┌────┴─────────┘
    ↓
╔════════════════════╗
║  STAGE 3:          ║
║  CAMERA            ║
║  (Face Capture)    ║
╚════════════════════╝
    ↓
[Face Detection]
[Real-time Box]
    ↓
[User Captures]
    ↓
╔════════════════════╗
║  STAGE 4:          ║
║  REVIEW            ║
║  (Photo Check)     ║
╚════════════════════╝
    ↓     ↓      ↓
[Verify] [Retry] [Cancel]
    ↓     ↓      ↓
   ║      └──────┘
   ↓           ↑
   │      [Back to
   │       Search]
   ↓
╔════════════════════╗
║  STAGE 5:          ║
║  VERIFYING         ║
║  (Progress Steps)  ║
╚════════════════════╝
    ↓
[Step 1: Extract Features ⏳]
    ↓
[Step 2: Analyze Pattern ⏳]
    ↓
[Step 3: Search Database ⏳]
    ↓
   ┌──────────────────────┐
   ↓                      ↑
[Success?]         [Retry if Failed]
   ↓                      ↑
  Yes                    └──┘
   ↓                    (→ Stage 4)
[Step 4: Verified ✓]
   ↓
╔════════════════════╗
║  STAGE 6:          ║
║  CONFIRMATION      ║
║  (Success Page)    ║
╚════════════════════╝
    ↓
[✓ Check-In Verified]
[Name: John Doe]
[Confidence: 95%]
[Time: 2:45 PM]
    ↓      ↓
[Continue] [Check In Another]
    ↓      ↓
  END   → Stage 1 (Reset)
```

---

## Component Architecture

```
┌────────────────────────────────────────────────────────────┐
│                    Client.tsx (Main Page)                   │
├────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  showAttendanceFlow State                            │  │
│  │  onComplete Handler                                 │  │
│  └──────────────────────────────────────────────────────┘  │
│                            │                                │
│                            ↓                                │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  AttendanceFlow Component (Modal)                    │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 1: Search                               │ │  │
│  │  │ - Input field                                 │ │  │
│  │  │ - Search button                               │ │  │
│  │  │ - Error display                               │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 2: User Found                           │ │  │
│  │  │ - Confirmation card                           │ │  │
│  │  │ - User name display                           │ │  │
│  │  │ - Action buttons                              │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 3: Camera                               │ │  │
│  │  │ - CameraView component                        │ │  │
│  │  │ - Real-time detection                         │ │  │
│  │  │ - Face alignment feedback                     │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 4: Review                               │ │  │
│  │  │ - Photo preview                               │ │  │
│  │  │ - Action buttons (Verify/Retry/Cancel)       │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 5: Verifying                            │ │  │
│  │  │ - Progress steps                              │ │  │
│  │  │ - Status indicators (⏳ → ✓)                  │ │  │
│  │  │ - Error handling                              │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  ┌────────────────────────────────────────────────┐ │  │
│  │  │ Stage 6: Confirmation                         │ │  │
│  │  │ - Success message                             │ │  │
│  │  │ - Match confidence                            │ │  │
│  │  │ - Timestamp                                   │ │  │
│  │  │ - Action buttons                              │ │  │
│  │  └────────────────────────────────────────────────┘ │  │
│  │                                                      │  │
│  │  Uses:                                              │  │
│  │  - CameraView (for face detection)                 │  │
│  │  - extractFaceDescriptor (for feature extraction)  │  │
│  │  - /api/search-user (for user lookup)              │  │
│  │  - /api/face/verify (for verification)             │  │
│  │                                                      │  │
│  └──────────────────────────────────────────────────────┘  │
│                            │                                │
│                            ↓                                │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  onComplete (data)                                  │  │
│  │  - submitData()      (record attendance)            │  │
│  │  - wsSend()          (broadcast event)              │  │
│  │  - localStorage set  (persist data)                 │  │
│  │  - setShowAttendanceFlow(false)                     │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└────────────────────────────────────────────────────────────┘
```

---

## State Management

```
AttendanceFlow State Tree:
│
├─ stage: Stage
│  ├─ "search"
│  ├─ "userFound"
│  ├─ "camera"
│  ├─ "review"
│  ├─ "verifying"
│  └─ "confirmation"
│
├─ Search Stage
│  ├─ searchInput: string
│  ├─ searchError: string
│  ├─ isSearching: boolean
│  └─ foundUser: User | null
│
├─ Camera Stage
│  ├─ capturedPhoto: string
│  └─ cameraActive: boolean
│
├─ Verification Stage
│  ├─ verificationSteps: Step[]
│  │  ├─ step: string
│  │  └─ status: "pending" | "in-progress" | "complete" | "failed"
│  ├─ verificationError: string
│  ├─ verificationResult: VerificationResult | null
│  └─ isVerifying: boolean
│
└─ Shared
   ├─ modelsLoaded: boolean
   └─ Global handlers (handleSearch, handlePhotoCapture, etc.)
```

---

## Data Flow

```
User Input
    ↓
    ├─→ [Search API] → /api/search-user
    │       ↓
    │   Server queries faces.json
    │       ↓
    │   Returns user profile
    │       ↓
    │   Display confirmation
    │
    ├─→ [Camera] → Face Detection (face-api.js)
    │       ↓
    │   Real-time bounding box
    │       ↓
    │   User captures → Base64 image
    │       ↓
    │   Display preview
    │
    └─→ [Verify API] → /api/face/verify
            ↓
        extractFaceDescriptor()
            ↓
        Send descriptor to server
            ↓
        Server compares with enrolled faces
            ↓
        Check cooldown
            ↓
        Return verification result
            ↓
        Display confirmation or retry
            ↓
        onComplete callback
            ↓
        submitData() → record attendance
            ↓
        wsSend() → broadcast to host
            ↓
        localStorage → persist data
```

---

## API Integration

```
┌─────────────────────────────────────────────────────────┐
│              API Endpoints Used                          │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  1. POST /api/search-user                              │
│     Request:  { query: string }                        │
│     Response: {                                         │
│       id: string                                        │
│       name: string                                      │
│       email?: string                                    │
│       registrationId?: string                           │
│       enrolledFaceCount: number                         │
│     }                                                   │
│     Errors:  400 (invalid), 404 (not found), 500      │
│                                                          │
│     Stage Used: 1 (Search)                             │
│     Handler: handleSearch()                            │
│                                                          │
│  ─────────────────────────────────────────────────────  │
│                                                          │
│  2. POST /api/face/verify                              │
│     Request:  {                                         │
│       descriptor: number[]                              │
│       expectedUserId?: string                           │
│     }                                                   │
│     Response: {                                         │
│       verified: boolean                                 │
│       confidence: number (0-1)                          │
│       userName: string                                  │
│       userId: string                                    │
│       cooldownActive?: boolean                          │
│       cooldownRemainingSeconds?: number                │
│     }                                                   │
│     Errors:  400 (invalid), 500                        │
│                                                          │
│     Stage Used: 5 (Verifying)                          │
│     Handler: handleVerify()                            │
│                                                          │
│  ─────────────────────────────────────────────────────  │
│                                                          │
│  3. WebSocket: wsSend("submission", {...})             │
│     Broadcasts completion to connected hosts           │
│     Triggered: After successful verification           │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## Error Handling Flow

```
Error Detection
    ↓
    ├─ Search Error
    │  └─→ Display error message
    │      └─→ User can retry
    │
    ├─ Face Detection Error
    │  └─→ Display error message
    │      └─→ User can retry with "Capture Again"
    │
    ├─ Verification Error
    │  ├─ Face not found (confidence too low)
    │  │  └─→ Display confidence %
    │  │      └─→ Suggest retry
    │  │
    │  ├─ Cooldown active
    │  │  └─→ Display remaining time
    │  │      └─→ Auto-update countdown
    │  │
    │  └─ Network/Server error
    │     └─→ Display error message
    │         └─→ User can retry
    │
    └─ Model Loading Error
       └─→ Show loading state
           └─→ Display error if fails
```

---

## Performance Timeline

```
Timeline View:
│
├─ 0s:     User clicks "Start Multi-Stage Check-In"
│          Modal opens, loads face-api models
│
├─ 2-3s:   Models loaded
│          Stage 1 (Search) ready
│
├─ 3-5s:   User enters search query + clicks Search
│          API request sent
│
├─ 5.1s:   API response received
│          User found, transition to Stage 2
│
├─ 5.5s:   User clicks "Go to Face Verification"
│          Stage 3 (Camera) loads
│
├─ 6-15s:  Real-time face detection
│          User positions face
│
├─ 15s:    User clicks Capture
│          Transition to Stage 4 (Review)
│
├─ 15.5s:  User reviews photo
│
├─ 16s:    User clicks Verify
│          Stage 5 (Verifying) starts
│
├─ 16.1s:  Extract features (500ms)
├─ 16.6s:  Analyze pattern (1000ms)
├─ 17.6s:  Search database (API call ~1000ms)
├─ 18.6s:  "Verified" message (800ms delay)
│
├─ 19.4s:  Transition to Stage 6 (Confirmation)
│
├─ 20.5s:  User clicks Continue or "Check In Another"
│          Flow completes / resets
│
└─ Total time: ~20-30 seconds for full flow
```

---

## UI Component Hierarchy

```
AttendanceFlow (Main)
│
├─ AnimatePresence (Framer Motion)
│
├─ Stage 1: Search
│  ├─ Card (Shadcn)
│  ├─ Label
│  ├─ Input
│  ├─ Button
│  ├─ Alert (error)
│  └─ Loader2 (icon)
│
├─ Stage 2: User Found
│  ├─ Card
│  ├─ CheckCircle2 (icon)
│  ├─ Heading (h2)
│  └─ Button (x2)
│
├─ Stage 3: Camera
│  ├─ Card
│  ├─ CameraView (component)
│  ├─ Button (close)
│  └─ Text
│
├─ Stage 4: Review
│  ├─ Card
│  ├─ Image (preview)
│  ├─ Alert (error)
│  └─ Button (x3)
│
├─ Stage 5: Verifying
│  ├─ Card
│  ├─ Heading
│  ├─ Progress Item (x4)
│  │  ├─ Loader2 or Check or X (icon)
│  │  └─ Text
│  └─ Alert (error/cooldown)
│
└─ Stage 6: Confirmation
   ├─ Card (gradient)
   ├─ CheckCircle2 (animated)
   ├─ Heading
   ├─ Text (name, confidence, timestamp)
   ├─ Box (success badge)
   └─ Button (x2)
```

---

## Testing Checklist

```
Unit Testing:
□ Search function validates input
□ User found state updates correctly
□ Photo capture saves base64 correctly
□ Verification steps progress properly
□ Error states display correctly
□ Cooldown timer counts down

Integration Testing:
□ API endpoints respond correctly
□ Search returns accurate results
□ Verification matches known faces
□ WebSocket broadcasts fire
□ LocalStorage saves data
□ Session state persists

UI Testing:
□ All buttons clickable
□ All forms submittable
□ Animations play smoothly
□ Responsive on all screen sizes
□ Touch works on mobile
□ Camera permissions requested

User Flow Testing:
□ Complete successful flow
□ Retry at each stage
□ Error recovery
□ Cooldown blocking
□ Navigation between stages
```

---

## Conclusion

The Multi-Stage Attendance Flow is a well-architected, component-based system that:
- ✅ Guides users through 6 clear stages
- ✅ Provides real-time feedback
- ✅ Handles errors gracefully
- ✅ Integrates seamlessly with existing systems
- ✅ Performs efficiently
- ✅ Scales to multiple users
