# Phase 1: Cloud Backend Migration - Setup Guide

## Step 1: Create Supabase Project (5 minutes)

### 1.1 Sign Up and Create Project

1. Go to https://supabase.com
2. Click "Start your project"
3. Sign in with GitHub (recommended) or email
4. Click "New Project"
5. Fill in:
   - **Name**: `attendsync`
   - **Database Password**: Generate a strong password (save it!)
   - **Region**: Choose closest to your location
   - **Pricing Plan**: Free
6. Click "Create new project" (takes ~2 minutes)

### 1.2 Get Your Credentials

Once project is ready:

1. Go to **Project Settings** (gear icon in sidebar)
2. Click **API** tab
3. Copy these values:
   - **Project URL**: `https://xxxxx.supabase.co`
   - **anon/public key**: `eyJhbGc...` (long JWT token)
   - **service_role key**: `eyJhbGc...` (keep this secret!)

### 1.3 Save Credentials

Create `.env.local` in project root:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Keep existing if any
PORT=5000
```

---

## Step 2: Run Database Migration Script

I've created a migration script that will:
- Create all tables in Supabase
- Set up Row Level Security policies
- Create indexes for performance

### 2.1 Run Migration

```powershell
npm run migrate:supabase
```

This will execute the SQL migration file and set up your database.

### 2.2 Verify Tables

1. Go to Supabase Dashboard
2. Click **Table Editor** in sidebar
3. You should see:
   - `users`
   - `sessions`
   - `submissions`
   - `chat_messages`
   - `registered_faces`

---

## Step 3: Install Dependencies

```powershell
npm install @supabase/supabase-js
```

---

## Step 4: Test Connection

Run the test script:

```powershell
npm run test:supabase
```

Expected output:
```
✅ Connected to Supabase
✅ Database tables verified
✅ Ready to migrate!
```

---

## Step 5: Start Development Server

```powershell
npm run dev
```

The app will now use Supabase instead of SQLite!

---

## Troubleshooting

### Error: "Invalid API key"
- Double-check your `.env.local` file
- Make sure you copied the **anon key**, not service_role key for VITE_SUPABASE_ANON_KEY
- Restart dev server after changing .env

### Error: "relation does not exist"
- Run migration script again: `npm run migrate:supabase`
- Check Supabase dashboard → SQL Editor for errors

### Error: "Row Level Security policy violation"
- RLS policies are active
- Make sure you're authenticated before making requests
- Check migration script created policies correctly

---

## What's Next?

After Phase 1 is complete:
- ✅ Database is in the cloud (Supabase)
- ✅ No more SQLite dependency
- ✅ Data persists across devices
- ✅ Ready for PWA conversion (Phase 2)

**Next**: Phase 2 - PWA Conversion (makes app installable on phones)
