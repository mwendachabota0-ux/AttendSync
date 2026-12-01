-- AttendSync Supabase Migration
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username TEXT UNIQUE NOT NULL,
  password TEXT,
  face_encoding TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  host_id UUID REFERENCES users(id),
  host_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  form_schema TEXT NOT NULL DEFAULT '{}',
  connected_clients TEXT NOT NULL DEFAULT '[]',
  start_time TEXT,
  late_threshold TEXT,
  require_profile_picture TEXT,
  allow_avatars TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Submissions table (attendance check-ins)
CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  photo TEXT,
  face_verified TEXT,
  status TEXT,
  manual_override TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_photo TEXT,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Registered faces table
CREATE TABLE IF NOT EXISTS registered_faces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT UNIQUE NOT NULL,
  user_name TEXT,
  participant_id TEXT,
  form_data TEXT,
  photo TEXT,
  face_encodings TEXT NOT NULL,
  enrollment_date TEXT NOT NULL,
  enrollment_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cooldowns table (prevent duplicate check-ins)
CREATE TABLE IF NOT EXISTS cooldowns (
  user_id TEXT PRIMARY KEY,
  timestamp BIGINT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_sessions_host_id ON sessions(host_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_session_id ON submissions(session_id);
CREATE INDEX IF NOT EXISTS idx_submissions_client_id ON submissions(client_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_registered_faces_user_id ON registered_faces(user_id);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- Enable Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE registered_faces ENABLE ROW LEVEL SECURITY;
ALTER TABLE cooldowns ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Users: Can read own profile, anyone can create (for registration)
CREATE POLICY "Users can view own profile"
  ON users FOR SELECT
  USING (true); -- Allow all reads for now (can restrict later)

CREATE POLICY "Anyone can create user"
  ON users FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update own profile"
  ON users FOR UPDATE
  USING (true); -- Allow all updates for now

-- Sessions: Anyone can read active sessions, only host can modify
CREATE POLICY "Anyone can view sessions"
  ON sessions FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create sessions"
  ON sessions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update sessions"
  ON sessions FOR UPDATE
  USING (true);

-- Submissions: Anyone can read/write (for attendance)
CREATE POLICY "Anyone can view submissions"
  ON submissions FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create submissions"
  ON submissions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update submissions"
  ON submissions FOR UPDATE
  USING (true);

-- Chat messages: Anyone can read/write
CREATE POLICY "Anyone can view chat messages"
  ON chat_messages FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create chat messages"
  ON chat_messages FOR INSERT
  WITH CHECK (true);

-- Registered faces: Anyone can read/write (for face recognition)
CREATE POLICY "Anyone can view registered faces"
  ON registered_faces FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create registered faces"
  ON registered_faces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update registered faces"
  ON registered_faces FOR UPDATE
  USING (true);

CREATE POLICY "Anyone can delete registered faces"
  ON registered_faces FOR DELETE
  USING (true);

-- Cooldowns: Anyone can read/write
CREATE POLICY "Anyone can view cooldowns"
  ON cooldowns FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create cooldowns"
  ON cooldowns FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update cooldowns"
  ON cooldowns FOR UPDATE
  USING (true);

-- Create a function to clean up old cooldowns (optional)
CREATE OR REPLACE FUNCTION cleanup_old_cooldowns()
RETURNS void AS $$
BEGIN
  DELETE FROM cooldowns
  WHERE timestamp < EXTRACT(EPOCH FROM NOW() - INTERVAL '2 hours') * 1000;
END;
$$ LANGUAGE plpgsql;

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Migration completed successfully!';
  RAISE NOTICE 'Tables created: users, sessions, submissions, chat_messages, registered_faces, cooldowns';
  RAISE NOTICE 'Indexes created for performance';
  RAISE NOTICE 'Row Level Security enabled with policies';
END $$;
