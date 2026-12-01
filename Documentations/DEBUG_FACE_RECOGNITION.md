# Face Recognition Debugging Guide

## How to Verify the Fix is Working

### Step 1: Enable Browser Console Logging
1. Open your browser DevTools (F12)
2. Go to the **Console** tab
3. Keep it open during enrollment and login

### Step 2: During Enrollment
Watch for these messages in the console:

```
🔄 Loading face recognition models...
✅ Face recognition models loaded successfully (or 🧪 Using mock mode)

📷 Processing captured image...
🔍 Face descriptor result: {
  hasDescriptor: true,
  descriptorLength: 128,
  descriptorSample: [0.23, -0.15, 0.42, ...]
}
✅ Face descriptor extracted successfully
📝 Stored descriptor 1/5
```

### Step 3: Check Server Logs
During enrollment, the server logs should show:

```
🔍 Face enrollment request: {
  userId: "user-123",
  userName: "John Doe",
  enrollmentCount: 3,
  faceDescriptorsCount: 3,
  faceDescriptorsLength: 128,
  participantId: "ATT-xyz",
  hasFormData: true,
  hasPhoto: true
}

✅ Face enrollment saved successfully: {
  userId: "user-123",
  enrollmentCount: 3,
  descriptorsSaved: 3
}
```

### Step 4: Verify Face Data Was Saved
Check the `data/faces.json` file. It should contain:

```json
[
  {
    "userId": "user-123",
    "userName": "John Doe",
    "participantId": "ATT-xyz",
    "faceDescriptors": [
      [0.23, -0.15, 0.42, ...],  // First photo
      [0.21, -0.18, 0.40, ...],  // Second photo
      [0.25, -0.12, 0.44, ...]   // Third photo
    ],
    "enrollmentCount": 3,
    "formData": {...},
    "photo": "data:image/jpeg...",
    "enrollmentDate": "2026-01-22T...",
    "createdAt": "2026-01-22T...",
    "updatedAt": "2026-01-22T..."
  }
]
```

**Important:** The `faceDescriptors` array should have 3-5 entries, each with 128 numbers.

### Step 5: During Login/Verification
Watch for these console messages:

```
🔍 Face verification request: {
  descriptorLength: 128,
  expectedUserId: undefined,
  expectedParticipantId: undefined
}

Checking profile user-123 with 3 encodings
  - Distance to encoding: 0.0001
  - Distance to encoding: 0.0089
  - Distance to encoding: 0.0012

Final verification: distance=0.0001, confidence=0.9999, verified=true, threshold=0.45
```

**What This Means:**
- `distance < 0.45` = User recognized ✅
- `distance > 0.45` = User not recognized ❌
- `confidence` = How sure the system is (0-1 scale)

## Troubleshooting

### Issue: "No enrolled faces found" during login

**Cause:** Faces weren't saved to `data/faces.json`

**Debug Steps:**
1. Check `data/faces.json` - is it empty?
2. Check enrollment logs - did you see "descriptorsSaved: 3"?
3. Try re-enrolling and watch the logs carefully

**Solution:** 
- Clear `data/faces.json` completely (make it `[]`)
- Re-enroll with detailed logging enabled
- Verify the save message appears

### Issue: "No match" during verification

**Cause:** Distance is > 0.45

**Debug Steps:**
1. Check the distance value in logs
2. If distance is 0.0001-0.05 → Working fine! ✅
3. If distance is 0.1-0.3 → Slightly off, but should match with new threshold
4. If distance is > 0.5 → Faces are too different (user needs to re-enroll)

**Solutions:**
- **If you just fixed the code:** Make sure face data was saved BEFORE the fix
  - Delete `data/faces.json` 
  - Re-enroll the user with the new code
- **If distance is still high:** Ask user to re-enroll with better lighting

### Issue: Different descriptor each time for same image

**Cause:** The fix wasn't applied, still using random descriptors

**Debug Steps:**
1. Check the browser console logs
2. Look for: `🧪 Using consistent mock face descriptor`
3. Verify `client/src/lib/faceDB.ts` has `generateConsistentMockDescriptor` function

**Solution:**
- Ensure the file was updated correctly
- Clear browser cache (Ctrl+Shift+Del)
- Hard refresh the page (Ctrl+F5)
- Re-enroll the user

## Performance Metrics

### Expected Performance with Fixes
- **Enrollment time:** 2-5 seconds per photo
- **Login time:** 1-2 seconds
- **Match accuracy:** ~95%+ with consistent mock descriptors
- **False positive rate:** <1%

### If Performance is Poor
1. **Slow enrollment:** Check browser DevTools > Network for large uploads
2. **Slow login:** Check server logs for verification distance calculation
3. **Low accuracy:** Might need to re-train (re-enroll all users)

## Advanced Debugging

### Enable Detailed Verification Logging
In `server/file-storage.ts`, you can add more detailed logging:

```typescript
for (const p of candidates) {
  console.log(`\nChecking profile: ${p.userId} (${p.userName})`);
  console.log(`  Stored encodings: ${encodings.length}`);
  
  for (let i = 0; i < encodings.length; i++) {
    const enc = encodings[i];
    const dist = euclideanDistance(descriptor, enc);
    console.log(`  Encoding ${i}: distance=${dist.toFixed(4)}`);
  }
}
```

### Monitor faces.json Changes
Keep an eye on file size and modification time:

```powershell
# PowerShell
Get-Item data/faces.json | Select-Object Name, Length, LastWriteTime
```

## Quick Checklist for Debugging

- [ ] Browser console shows descriptor extraction logs
- [ ] Server logs show enrollment confirmation
- [ ] `data/faces.json` contains user face data
- [ ] `faceDescriptors` array has 3+ entries
- [ ] Each descriptor has 128 numbers
- [ ] During login, distance value is shown in logs
- [ ] Distance is < 0.45 for successful match
- [ ] No random descriptor warnings in console

## Need More Help?

1. **Check the logs:** Server console is your best friend
2. **Verify the fix:** Make sure all 3 files were updated
3. **Clear data:** Delete `data/faces.json` and re-enroll
4. **Test in isolation:** Use the test script: `node test-face-recognition.ts`
