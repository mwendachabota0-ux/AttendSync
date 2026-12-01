# Phase 1 Quick Start Guide

## Prerequisites

- Node.js installed
- Supabase account (free at https://supabase.com)

---

## Step-by-Step Setup (15 minutes)

### 1. Install Supabase Client

```powershell
npm install @supabase/supabase-js
```

### 2. Create Supabase Project

1. Go to https://supabase.com
2. Sign in with GitHub or email
3. Click "New Project"
4. Fill in:
   - Name: `attendsync`
   - Database Password: (generate and save it)
   - Region: (choose closest)
5. Wait ~2 minutes for project creation

### 3. Get Your Credentials

1. In Supabase Dashboard, go to **Settings** → **API**
2. Copy these values:
   - **URL**: `https://xxxxx.supabase.co`
   - **anon public**: `eyJhbGc...` (the shorter one)
   - **service_role**: `eyJhbGc...` (the longer one, keep secret!)

### 4. Configure Environment

Create `.env.local` in project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
PORT=5000
NODE_ENV=development
```

### 5. Run Database Migration

**Option A: Automatic (Recommended)**

```powershell
npm run migrate:supabase
```

**Option B: Manual (If automatic fails)**

1. Go to Supabase Dashboard
2. Click **SQL Editor** in sidebar
3. Open `UPGRADE/supabase-migration.sql`
4. Copy all contents
5. Paste in SQL Editor and click "Run"

### 6. Verify Setup

```powershell
npm run test:supabase
```

Expected output:
```
✅ Connected to Supabase
✅ All tables verified
✅ Write operations working
✅ Read operations working
✅ All tests passed!
```

### 7. Start Development Server

```powershell
npm run dev
```

You should see:
```
✅ Using Supabase cloud storage
serving on port 5000
```

---

## Verify It's Working

1. Open http://localhost:5000
2. Create a new session as host
3. Check Supabase Dashboard → Table Editor → sessions
4. You should see your session in the cloud!

---

## Troubleshooting

### "Missing Supabase credentials"
- Check `.env.local` exists in project root
- Verify all three variables are set
- Restart dev server: `Ctrl+C` then `npm run dev`

### "relation does not exist"
- Run migration: `npm run migrate:supabase`
- Or use manual migration (Option B above)

### "Invalid API key"
- Make sure you copied the **anon key** for `VITE_SUPABASE_ANON_KEY`
- Make sure you copied the **service_role key** for `SUPABASE_SERVICE_ROLE_KEY`
- Don't mix them up!

### Still using SQLite?
Check server logs. Should say:
```
✅ Using Supabase cloud storage
```

If it says:
```
ℹ️  Using SQLite local storage
```

Then environment variables aren't loaded. Make sure `.env.local` is in the root directory.

---

## What Changed?

| Before | After |
|--------|-------|
| SQLite file on disk | PostgreSQL in Supabase cloud |
| Data lost on device change | Data persists across devices |
| Requires local setup | Works from any device |
| ~200MB PostgreSQL install | Zero installation |

---

## Next Steps

After Phase 1 is complete:
- ✅ Database is in the cloud
- ✅ No more local dependencies
- ✅ Ready for multi-device access

**Next**: Phase 2 - PWA Conversion (make app installable on phones)

See `UPGRADE/IMPLEMENTATION_PLAN.md` for full roadmap.
