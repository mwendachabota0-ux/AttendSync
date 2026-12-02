import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = process.env.ATTENDSYNC_DB_PATH || path.join(__dirname, '../data/attend_sync.db');
export const db = new Database(DB_PATH);

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT,
      password TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS faces (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      descriptors TEXT,
      enrollment_date TEXT,
      enrollment_count INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      timestamp TEXT,
      data TEXT
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      session_id TEXT,
      timestamp TEXT,
      data TEXT
    );
    CREATE TABLE IF NOT EXISTS cooldowns (
      user_id TEXT PRIMARY KEY,
      timestamp INTEGER
    );
    
    -- KnoMiFACE Identity Table (Centroids)
    CREATE TABLE IF NOT EXISTS face_identities (
      name TEXT PRIMARY KEY,
      centroid TEXT NOT NULL,
      sample_count INTEGER DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
    
    -- KnoMiFACE Embeddings Table (Individual Face Photos)
    CREATE TABLE IF NOT EXISTS face_embeddings (
      id TEXT PRIMARY KEY,
      identity_name TEXT NOT NULL,
      embedding TEXT NOT NULL,
      photo TEXT,
      captured_at TEXT
    );
    
    -- Session Attendance Tracking (Face-based)
    CREATE TABLE IF NOT EXISTS session_attendance (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      identity_name TEXT NOT NULL,
      confidence REAL,
      detected_at TEXT,
      detection_count INTEGER DEFAULT 1,
      status TEXT DEFAULT 'present'
    );
    CREATE TABLE IF NOT EXISTS class_series (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS class_series_by_host ON class_series(host_id, archived, created_at);
    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      class_id TEXT NOT NULL,
      name TEXT NOT NULL,
      identifier TEXT NOT NULL DEFAULT '',
      email TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS participants_by_class ON participants(host_id, class_id, active);
    CREATE UNIQUE INDEX IF NOT EXISTS participants_unique_identifier
      ON participants(host_id, class_id, lower(identifier)) WHERE identifier <> '';
    CREATE TABLE IF NOT EXISTS attendance_exceptions (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      participant_name TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      changed_at TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      previous_status TEXT,
      UNIQUE(session_id, participant_id)
    );
    CREATE INDEX IF NOT EXISTS attendance_exceptions_by_session ON attendance_exceptions(host_id, session_id);
    CREATE TABLE IF NOT EXISTS correction_requests (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      checkin_id TEXT,
      participant_id TEXT NOT NULL,
      participant_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_at TEXT NOT NULL,
      reviewed_at TEXT,
      reviewed_by TEXT,
      review_note TEXT
    );
    CREATE INDEX IF NOT EXISTS correction_requests_by_session ON correction_requests(host_id, session_id, status, submitted_at);
    CREATE TABLE IF NOT EXISTS attendance_audit (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      checkin_id TEXT,
      participant_id TEXT,
      previous_status TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      changed_at TEXT NOT NULL,
      changed_by TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS attendance_audit_by_session ON attendance_audit(host_id, session_id, changed_at);
  `);

  const correctionRequestColumns = db.pragma("table_info(correction_requests)") as Array<{ name: string }>;
  if (!correctionRequestColumns.some(column => column.name === "submitted_by_name")) {
    db.exec("ALTER TABLE correction_requests ADD COLUMN submitted_by_name TEXT");
  }
}
