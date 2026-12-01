# Face Recognition System - Testing Guide

## Quick Start

### Prerequisites
- Server running: `npm run dev` (port 5000)
- Browser with HTTPS support (or localhost)
- Webcam access enabled

---

## Test Scenarios

### Scenario 1: Face Enrollment

**Objective**: Register a new user's face with 3-5 photos

**Steps**:
1. Navigate to the enrollment page
2. Click "Start Camera (Testing Mode)"
3. Capture 3-5 clear photos from different angles
4. Click "Complete Enrollment"
5. Verify response contains:
   - ✅ `success: true`
   - ✅ `enrollmentDate: "2026-01-23T..."`
   - ✅ `enrollmentCount: 3-5`

**Expected Result**: Face profile saved to `data/faces.json`

**Console Output**:
```
✅ Face enrollment saved successfully:
  userId: user-123
  enrollmentCount: 3
  descriptorsSaved: 3
```

---

### Scenario 2: Basic Face Verification (No Cooldown)

**Objective**: Verify a face and confirm match detection

**Steps**:
1. Enroll a face (Scenario 1)
2. Click "Start Camera" on verification page
3. Capture your face
4. System processes and matches

**Expected Result**:
- Server responds: `{ verified: true, confidence: 0.85, userName: "John" }`
- Frontend displays: "Hello John!" (Web Speech)
- Proceeds to next step

**Console Logs**:
```
🔍 Face verification request: { descriptorLength: 128, expectedUserId: undefined }
🎯 Verification result: { verified: true, confidence: 0.85, distance: 0.15, userName: "John" }
✅ Cooldown set for user-123
```

---

### Scenario 3: Cooldown Prevention (Critical Test)

**Objective**: Verify cooldown prevents duplicate attendance

**Setup**:
- Enroll a face first

**Steps**:
1. Verify face → Success (gets logged at time T)
2. **Immediately** verify same face again (time T + 2 seconds)
3. Observe error message
4. Wait 60 seconds
5. Verify face again → Should succeed

**Expected Results**:

**Second Verification (within 60s)**:
```json
{
  "verified": false,
  "cooldownActive": true,
  "cooldownRemainingSeconds": 58,
  "message": "Already marked present. Please wait 58 seconds."
}
```

**Frontend Message**: "Already checked in. Please wait 58 seconds."

**After 60 seconds**:
```json
{
  "verified": true,
  "confidence": 0.85,
  "cooldownRemainingSeconds": 0,
  "message": "Match found"
}
```

**Console Logs**:
```
✅ Cooldown set for user-123

⏱️ Cooldown active for user-123. Wait 58s before next attendance.

✅ Cooldown set for user-123  (after 60s expires)
```

---

### Scenario 4: Accuracy Test (0.6 Threshold)

**Objective**: Verify new 0.6 threshold rejects poor matches

**Setup**:
- Enroll User A (John)
- Enroll User B (Peter)

**Steps**:
1. Verify John's face → Should succeed (distance < 0.6)
2. Verify Peter's face → Should succeed
3. Try verifying a low-quality photo of John → Should fail (distance > 0.6)

**Expected Results**:

**Good Match**:
```
distance: 0.15 < threshold 0.6 → verified: true
```

**Poor Match**:
```
distance: 0.75 > threshold 0.6 → verified: false
message: "Face did not match (28% confidence)"
```

**Threshold Behavior**:
```typescript
// Confidence = 1 - distance
distance 0.15 → confidence = 0.85 (85%) → MATCH
distance 0.60 → confidence = 0.40 (40%) → REJECT
distance 0.75 → confidence = 0.25 (25%) → REJECT
```

---

## API Testing (curl/Postman)

### Test 1: Enrollment API

**Endpoint**: `POST /api/face/enroll`

```bash
curl -X POST http://localhost:5000/api/face/enroll \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "test-user-1",
    "userName": "John Doe",
    "enrollmentCount": 3,
    "faceDescriptors": [
      [0.1, 0.2, -0.3, ...128 values...],
      [0.15, 0.18, -0.25, ...128 values...],
      [0.12, 0.22, -0.28, ...128 values...]
    ],
    "participantId": "ATT-ABC123",
    "formData": { "email": "john@example.com" },
    "photo": "data:image/jpeg;base64,..."
  }'
```

**Expected Response**:
```json
{
  "success": true,
  "message": "Face enrollment recorded successfully",
  "userId": "test-user-1",
  "enrollmentDate": "2026-01-23T14:30:00Z",
  "enrollmentCount": 3,
  "participantId": "ATT-ABC123"
}
```

---

### Test 2: Verification API (First Call)

**Endpoint**: `POST /api/face/verify`

```bash
curl -X POST http://localhost:5000/api/face/verify \
  -H "Content-Type: application/json" \
  -d '{
    "descriptor": [0.12, 0.21, -0.27, ...128 values...],
    "expectedUserId": "test-user-1"
  }'
```

**Expected Response** (Success):
```json
{
  "verified": true,
  "distance": 0.15,
  "confidence": 0.85,
  "userId": "test-user-1",
  "userName": "John Doe",
  "message": "Match found"
}
```

---

### Test 3: Verification API (Within Cooldown)

**Endpoint**: `POST /api/face/verify`
**Time**: 5 seconds after first verification

**Request**:
```bash
curl -X POST http://localhost:5000/api/face/verify \
  -H "Content-Type: application/json" \
  -d '{
    "descriptor": [0.12, 0.21, -0.27, ...128 values...],
    "expectedUserId": "test-user-1"
  }'
```

**Expected Response** (Cooldown Active):
```json
{
  "verified": false,
  "cooldownActive": true,
  "cooldownRemainingSeconds": 55,
  "message": "Already marked present. Please wait 55 seconds."
}
```

---

### Test 4: After Cooldown Expires

**Time**: 65 seconds after first verification

**Request**: Same as Test 3

**Expected Response** (Succeeds):
```json
{
  "verified": true,
  "distance": 0.15,
  "confidence": 0.85,
  "userId": "test-user-1",
  "userName": "John Doe",
  "cooldownRemainingSeconds": 0
}
```

---

## Debugging Console Logs

### Server Logs

**Successful Verification**:
```
🔍 Face verification request: { descriptorLength: 128, expectedUserId: 'test-user-1' }
Checking profile test-user-1 with 3 encodings
  - Distance to encoding: 0.1523
  - Distance to encoding: 0.1648
  - Distance to encoding: 0.1502
Final verification: distance=0.1502, confidence=0.8498, verified=true, threshold=0.6
🎯 Verification result: { verified: true, confidence: 0.8498, distance: 0.1502, userId: 'test-user-1', userName: 'John Doe' }
✅ Cooldown set for test-user-1
```

**Cooldown Active**:
```
⏱️ Cooldown active for test-user-1. Wait 55s before next attendance.
```

**Rejected by Threshold**:
```
Final verification: distance=0.75, confidence=0.25, verified=false, threshold=0.6
🎯 Verification result: { verified: false, confidence: 0.25, message: 'No match' }
```

---

## Performance Metrics to Monitor

### Timing
- Descriptor extraction: ~200-500ms
- Server-side matching: ~10-50ms
- Total verification: ~250-600ms

### Accuracy
- True positive rate (correct matches): 95%+
- False positive rate (wrong matches): <5%
- False negative rate (rejecting valid users): <2%

---

## Troubleshooting

### Issue: "Face did not match (X% confidence)"

**Cause**: Distance > 0.6 threshold

**Solutions**:
- Better lighting
- Face closer to camera
- Ensure straight-on angle
- Verify enrolled face is clear
- Check if threshold needs adjustment

### Issue: "Already marked present. Please wait X seconds"

**Cause**: Cooldown active (normal behavior)

**Solution**: Wait 60 seconds and try again

### Issue: Server doesn't recognize enrolled face

**Cause**: Descriptors not properly saved

**Check**:
1. Verify `data/faces.json` contains entry
2. Check enrollment response shows correct count
3. Ensure descriptors are 128-dimensional arrays

---

## Data Files

### Enrollment Data Location
```
data/faces.json
```

**Structure**:
```json
[
  {
    "userId": "test-user-1",
    "userName": "John Doe",
    "participantId": "ATT-ABC123",
    "faceDescriptors": [[...], [...], [...]],
    "enrollmentCount": 3,
    "enrollmentDate": "2026-01-23T14:30:00Z",
    "formData": { "email": "john@example.com" },
    "photo": "data:image/jpeg;base64,..."
  }
]
```

---

## Reset Instructions

### Clear All Enrollment Data
```bash
# On PowerShell
Remove-Item "c:\path\to\data\faces.json"
# Or manually edit and replace with empty array: []
```

### Restart Server
```bash
# Press Ctrl+C in terminal running "npm run dev"
npm run dev
```

---

## Success Checklist

- [x] Server starts without errors
- [x] Face enrollment works (3-5 photos)
- [x] Face verification matches enrolled faces
- [x] Threshold (0.6) rejects poor matches
- [x] Cooldown prevents duplicate attendance
- [x] User sees "Already checked in" message
- [x] After 60 seconds, new verification succeeds
- [x] No console errors in browser or server

---

**Test Environment**: January 23, 2026  
**System**: Windows PowerShell + Node.js + Express  
**Status**: Ready for QA
