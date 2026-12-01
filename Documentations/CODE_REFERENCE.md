# Face Recognition System - Code Reference

## Quick Reference: Changes Made

### 1. Threshold Update

**Location**: `server/file-storage.ts:172`

```typescript
async verifyFace(descriptor: number[], opts?: { expectedUserId?: string; expectedParticipantId?: string }) {
  const threshold = 0.6; // Threshold for face recognition accuracy (lower distance = better match)
  const faces = await readJson(FACES_FILE);
  // ... rest of method
}
```

---

### 2. Cooldown Tracker Variables

**Location**: `server/routes.ts:38-40`

```typescript
// In-memory cooldown tracker: userId -> timestamp of last verification
const faceVerificationCooldown = new Map<string, number>();
const COOLDOWN_DURATION_MS = 60000; // 60 seconds
```

---

### 3. Updated Face Verification Endpoint

**Location**: `server/routes.ts:264-320`

```typescript
// Face verification endpoint (server-side matching for cross-device)
app.post("/api/face/verify", async (req: Request, res: Response) => {
  try {
    const { descriptor, expectedUserId, expectedParticipantId } = req.body;
    
    console.log("🔍 Face verification request:", {
      descriptorLength: Array.isArray(descriptor) ? descriptor.length : 'not array',
      expectedUserId,
      expectedParticipantId,
    });
    
    if (!Array.isArray(descriptor) || descriptor.length === 0) {
      console.log("❌ Invalid descriptor");
      return res.status(400).json({ error: "descriptor array required" });
    }

    const result = await storage.verifyFace(descriptor, { expectedUserId, expectedParticipantId });
    
    console.log("🎯 Verification result:", {
      verified: result.verified,
      confidence: result.confidence,
      distance: result.distance,
      message: result.message,
      userId: result.userId,
      userName: result.userName,
    });
    
    // Check cooldown only if verification succeeded
    if (result.verified && result.userId) {
      const now = Date.now();
      const lastVerified = faceVerificationCooldown.get(result.userId);
      
      if (lastVerified && (now - lastVerified) < COOLDOWN_DURATION_MS) {
        const waitSeconds = Math.ceil((COOLDOWN_DURATION_MS - (now - lastVerified)) / 1000);
        console.log(`⏱️ Cooldown active for ${result.userId}. Wait ${waitSeconds}s before next attendance.`);
        return res.json({
          ...result,
          verified: false,
          cooldownActive: true,
          cooldownRemainingSeconds: waitSeconds,
          message: `Already marked present. Please wait ${waitSeconds} seconds.`
        });
      }
      
      // Update cooldown timestamp
      faceVerificationCooldown.set(result.userId, now);
      console.log(`✅ Cooldown set for ${result.userId}`);
    }
    
    res.json(result);
  } catch (err) {
    console.error("❌ Face verification error:", err);
    res.status(500).json({ error: "Failed to verify face" });
  }
});
```

---

### 4. Frontend Cooldown Handler

**Location**: `client/src/components/FaceVerify.tsx:41-90`

```typescript
const handlePhotoCapture = useCallback(
  async (imageData: string) => {
    setIsVerifying(true);
    setVerificationStatus("verifying");

    try {
      // Convert base64 to image element
      const img = new Image();
      img.src = imageData;

      img.onload = async () => {
        // Extract face descriptor using face-api.js
        const descriptor = await extractFaceDescriptor(img);

        if (!descriptor) {
          setVerificationStatus("failed");
          setError("No face detected. Please try again with better lighting.");
          setIsVerifying(false);
          return;
        }

        // Verify via server-side matching (cross-device)
        console.log("Sending verification request:", {
          descriptorLength: descriptor.length,
          expectedUserId: userId || undefined,
        });
        
        const response = await fetch("/api/face/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            descriptor,
            expectedUserId: userId || undefined,
          }),
        });

        console.log("Verification response status:", response.status);

        if (!response.ok) {
          const errorText = await response.text();
          console.error("Verification failed:", errorText);
          throw new Error(`Verification request failed: ${errorText}`);
        }

        const result = await response.json();

        // Handle cooldown response
        if (result.cooldownActive) {
          setVerificationStatus("failed");
          setError(`Already checked in. Please wait ${result.cooldownRemainingSeconds} seconds.`);
          setIsVerifying(false);
          return;
        }

        if (result.verified) {
          setConfidence(result.confidence * 100);
          setMatchedName(result.userName);
          setVerificationStatus("success");

          // Announce name using Web Speech API
          const utterance = new SpeechSynthesisUtterance(`Hello ${result.userName}`);
          utterance.rate = 0.9;
          window.speechSynthesis.speak(utterance);

          // Call callback after a short delay
          setTimeout(() => {
            onSuccess(result);
          }, 1500);
        } else {
          setVerificationStatus("failed");
          const detectedConfidence = result.confidence ? result.confidence * 100 : 0;
          setConfidence(detectedConfidence);
          setError(
            result.message || `Face did not match (${Math.round(detectedConfidence)}% confidence). Please try again.`
          );
        }
      };

      img.onerror = () => {
        setVerificationStatus("failed");
        setError("Failed to load image. Please try again.");
      };
    } catch (err) {
      setVerificationStatus("failed");
      setError(err instanceof Error ? err.message : "Verification error");
      console.error("Verification error:", err);
    } finally {
      setIsVerifying(false);
    }
  },
  [userId, onSuccess]
);
```

---

## Response Schemas

### Success Response (First Verification)

```json
{
  "verified": true,
  "distance": 0.15,
  "confidence": 0.85,
  "userId": "user-123",
  "userName": "John Doe",
  "participantId": "ATT-ABC123",
  "formData": {
    "email": "john@example.com"
  },
  "photo": "data:image/jpeg;base64,..."
}
```

### Cooldown Response (Blocked)

```json
{
  "verified": false,
  "distance": 0.15,
  "confidence": 0.85,
  "userId": "user-123",
  "userName": "John Doe",
  "participantId": "ATT-ABC123",
  "cooldownActive": true,
  "cooldownRemainingSeconds": 45,
  "message": "Already marked present. Please wait 45 seconds."
}
```

### No Match Response

```json
{
  "verified": false,
  "confidence": 0,
  "distance": null,
  "message": "No match"
}
```

---

## API Endpoint Changes

### POST /api/face/verify

**Request Body**:
```typescript
interface VerifyFaceRequest {
  descriptor: number[];           // 128-dimensional vector
  expectedUserId?: string;        // Optional: restrict to specific user
  expectedParticipantId?: string; // Optional: restrict to specific participant
}
```

**Response Body**:
```typescript
interface VerifyFaceResponse {
  verified: boolean;
  distance?: number;
  confidence: number;
  userId?: string;
  userName?: string;
  participantId?: string;
  formData?: any;
  photo?: string;
  message: string;
  // NEW FIELDS:
  cooldownActive?: boolean;
  cooldownRemainingSeconds?: number;
}
```

---

## Distance to Confidence Conversion

### Formula
```
confidence = 1 - distance
```

### Examples
| Distance | Confidence | Match? |
|----------|-----------|--------|
| 0.10 | 90% | ✅ YES |
| 0.15 | 85% | ✅ YES |
| 0.30 | 70% | ✅ YES |
| 0.40 | 60% | ✅ YES |
| 0.60 | 40% | ❌ NO (threshold=0.6) |
| 0.70 | 30% | ❌ NO |
| 0.80 | 20% | ❌ NO |

---

## Cooldown Logic Flowchart

```
User Verifies Face
    ↓
Extract Face Descriptor
    ↓
Send to /api/face/verify
    ↓
Calculate Distance to Enrolled Faces
    ↓
Compare Distance to Threshold (0.6)
    ↓
    ├─ Distance < 0.6? (MATCH)
    │   ↓
    │   Check Cooldown Map
    │   ↓
    │   ├─ Cooldown Active? (< 60 seconds)
    │   │   ↓
    │   │   Return {verified: false, cooldownActive: true, remainingSeconds: X}
    │   │   ↓
    │   │   User sees: "Already checked in. Wait X seconds."
    │   │
    │   └─ Cooldown Expired? (> 60 seconds)
    │       ↓
    │       Update Cooldown Timer
    │       ↓
    │       Return {verified: true, confidence: 0.85}
    │       ↓
    │       User proceeds to next step
    │
    └─ Distance > 0.6? (NO MATCH)
        ↓
        Return {verified: false, message: "No match"}
        ↓
        User sees: "Face did not match"
```

---

## Configuration Examples

### Option 1: Loose Matching (Less Strict)

```typescript
// server/file-storage.ts:172
const threshold = 0.5;  // Accept similar-looking faces

// Pros: Fewer rejections, faster authentication
// Cons: Higher false positive rate
```

### Option 2: Strict Matching (More Strict)

```typescript
// server/file-storage.ts:172
const threshold = 0.7;  // Only accept very similar faces

// Pros: Better security, fewer false positives
// Cons: More rejections, requires clear photos
```

### Option 3: Quick Cooldown (Fast Sessions)

```typescript
// server/routes.ts:39
const COOLDOWN_DURATION_MS = 30000;  // 30 seconds

// Pros: Students can mark attendance faster
// Cons: Higher spam risk
```

### Option 4: Long Cooldown (Slow Sessions)

```typescript
// server/routes.ts:39
const COOLDOWN_DURATION_MS = 300000;  // 5 minutes

// Pros: Prevents spam completely
// Cons: Students must wait longer
```

---

## Testing Commands

### Enroll via cURL

```bash
curl -X POST http://localhost:5000/api/face/enroll \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-1",
    "userName": "John Doe",
    "enrollmentCount": 3,
    "faceDescriptors": [
      [0.1, -0.2, 0.3, ...],
      [0.12, -0.18, 0.31, ...],
      [0.11, -0.19, 0.29, ...]
    ]
  }'
```

### Verify via cURL

```bash
curl -X POST http://localhost:5000/api/face/verify \
  -H "Content-Type: application/json" \
  -d '{
    "descriptor": [0.11, -0.19, 0.30, ...],
    "expectedUserId": "user-1"
  }'
```

### Check Server Logs

```bash
# Watch server output
npm run dev

# Look for:
# ✅ Cooldown set for user-123
# ⏱️ Cooldown active for user-123. Wait 55s...
# 🎯 Verification result: { verified: true, confidence: 0.85 }
```

---

## Troubleshooting Reference

### Problem: Face verification fails (distance > 0.6)

**Possible Causes**:
1. Poor lighting in the room
2. Face at unusual angle
3. Descriptor generation error
4. Threshold too strict

**Solutions**:
- Improve lighting
- Position face straight-on
- Verify descriptor has 128 values
- Lower threshold to 0.5 (test only)

### Problem: Cooldown not working

**Check**:
1. Server logs show "✅ Cooldown set"?
2. Second verification within 60s?
3. Response includes `cooldownActive: true`?

**Debug**:
```typescript
// Add to routes.ts for debugging
console.log("Cooldown map:", Array.from(faceVerificationCooldown.entries()));
```

### Problem: Server restarts lose cooldown data

**Expected Behavior**: In-memory cooldown clears on restart

**Workaround**: Implement persistence:
```typescript
// Save to data/cooldowns.json
const cooldownPath = path.join(DATA_DIR, 'cooldowns.json');
// Load on startup, save on verification
```

---

**Code Reference Complete**  
**Last Updated**: January 23, 2026  
**Status**: Ready for Implementation
