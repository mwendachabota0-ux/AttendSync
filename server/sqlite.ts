import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, '../data/attend_sync.db');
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
    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      sender_id TEXT,
      sender_name TEXT,
      content TEXT,
      timestamp TEXT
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
  `);
}
