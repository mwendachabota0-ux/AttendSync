# Persistent Cooldown Storage Implementation

## Overview
Replaced in-memory cooldown tracking with persistent file-based storage so attendance cooldowns persist across server restarts.

## Changes Made

### 1. File Storage Layer (server/file-storage.ts)

**Added COOLDOWN_FILE path:**
```typescript
const COOLDOWN_FILE = path.join(DATA_DIR, "cooldowns.json");
```

**Updated ensureDataFiles():**
- Added COOLDOWN_FILE to file initialization
- Uses `{}` format (object) instead of `[]` format for JSON structure

**Updated readJson():**
- Handles both array files (users, sessions, etc.) and object files (cooldowns)
- Returns `{}` for cooldown file, `[]` for others

**New cooldown methods:**
```typescript
async getCooldown(userId: string): Promise<{ timestamp: number; remainingMs: number } | null>
async setCooldown(userId: string): Promise<void>
async clearCooldown(userId: string): Promise<void>
```

### 2. Storage Interface (server/storage.ts)

**Added methods to IStorage interface:**
```typescript
getCooldown(userId: string): Promise<{ timestamp: number; remainingMs: number } | null>;
setCooldown(userId: string): Promise<void>;
clearCooldown(userId: string): Promise<void>;
```

### 3. Verification Routes (server/routes.ts)

**Replaced in-memory Map:**
```typescript
// OLD: const faceVerificationCooldown = new Map<string, number>();
// NEW: Uses storage.getCooldown() and storage.setCooldown()
```

**Updated /api/face/verify endpoint:**
- Calls `storage.getCooldown(userId)` to check existing cooldown
- Calls `storage.setCooldown(userId)` to persist new cooldown
- Response includes `cooldownRemainingSeconds` for client feedback

## Data Structure

### cooldowns.json Format
```json
{
  "user123": 1674432000000,
  "user456": 1674432015000,
  "user789": 1674432030000
}
```

**Keys:** User IDs
**Values:** Timestamp (milliseconds) when cooldown was set

## Features

### 1. **Persistent Across Restarts**
- Cooldowns survive server restarts
- Data stored in `data/cooldowns.json` file

### 2. **Automatic Cleanup**
- Expired cooldowns automatically removed (older than 2 hours)
- Happens during `setCooldown()` operations
- Prevents cooldown file from growing indefinitely

### 3. **Precise Calculations**
```typescript
const remainingMs = COOLDOWN_DURATION_MS - elapsedMs;
const remainingSeconds = Math.ceil(remainingMs / 1000);
```

### 4. **Graceful Expiration**
- If cooldown expired, automatically cleared
- Returns `null` when no active cooldown
- Client feedback shows countdown in real-time

## Integration Points

### Verification Flow
```
1. User submits face for verification
2. Server matches face against stored profiles
3. If matched:
   - Check getCooldown(userId)
   - If active: return cooldownActive=true + remainingSeconds
   - If expired/none: setCooldown(userId) + allow verification
4. Client shows countdown message to user
5. After 60 seconds: user can verify again
```

### Client Feedback (FaceVerify.tsx)
```typescript
if (result.cooldownActive) {
  setError(`Already checked in. Please wait ${result.cooldownRemainingSeconds}s.`);
}
```

## Performance Characteristics

- **Read:** O(1) hash lookup in JSON object
- **Write:** O(n) where n = total cooldowns (array filtering for cleanup)
- **File I/O:** Async, non-blocking
- **Typical cooldown file size:** < 1KB for 100 users

## Backward Compatibility

✅ **No breaking changes**
- Existing face profiles unaffected
- Existing sessions/submissions unaffected
- Client code unchanged (already handles cooldownActive response)
- API response format identical

## Security Considerations

1. **Timestamp Validation**
   - Server-side timestamp used (not client-provided)
   - Prevents time-based manipulation

2. **Cleanup Schedule**
   - Automatic removal of old cooldowns (2-hour window)
   - Prevents storage bloat

3. **No User PII**
   - Only stores user ID and timestamp
   - No sensitive enrollment data

## Testing Scenarios

1. **Cooldown persists after restart:**
   - Mark attendance at 10:00
   - Cooldown set in data/cooldowns.json
   - Restart server
   - Try attendance at 10:30 → blocked with countdown

2. **Cooldown expires correctly:**
   - Mark attendance at 10:00
   - Cooldown active until 10:01
   - After 10:01 → can mark attendance again

3. **Multiple users independent:**
   - User A: attendance at 10:00
   - User B: attendance at 10:30
   - User A cooldown expires at 10:01, can attend again
   - User B cooldown expires at 10:31

4. **Cleanup on write:**
   - cooldowns.json accumulates entries
   - Old entries (> 2 hours) auto-removed on next setCooldown()
   - File stays small over time

## Files Modified

- `server/file-storage.ts` - Cooldown CRUD methods
- `server/routes.ts` - Verification endpoint using persistent storage
- `server/storage.ts` - IStorage interface with cooldown methods

## Data Persistence

**Location:** `data/cooldowns.json`

**Created automatically:** Yes (on first verification)

**Manual inspection:** `cat data/cooldowns.json`

**Manual cleanup:** Delete file (recreates on next verification)

## Future Enhancements

1. **Configurable cooldown duration** - Move COOLDOWN_DURATION_MS to config
2. **Admin API** - Clear specific user cooldown or all cooldowns
3. **Metrics** - Track cooldown hits/misses for analytics
4. **Database migration** - Move to SQLite/PostgreSQL for scaling
