import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomBytes } from 'crypto';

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
    CREATE TABLE IF NOT EXISTS core_sessions (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      late_threshold INTEGER NOT NULL DEFAULT 10,
      form_fields TEXT NOT NULL DEFAULT '[]',
      rotating_code_enabled INTEGER NOT NULL DEFAULT 0,
      code_refresh_seconds INTEGER NOT NULL DEFAULT 5,
      join_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS core_sessions_by_host ON core_sessions(host_id, archived, created_at);
    CREATE TABLE IF NOT EXISTS core_meetings (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES core_sessions(id) ON DELETE RESTRICT,
      title TEXT NOT NULL DEFAULT '',
      starts_at INTEGER NOT NULL,
      late_threshold INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      closed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS core_meetings_by_session ON core_meetings(session_id, starts_at DESC);
    CREATE TABLE IF NOT EXISTS core_attendees (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES core_sessions(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      identifier TEXT NOT NULL DEFAULT '',
      identity_value TEXT NOT NULL DEFAULT '',
      attendee_key_hash TEXT,
      profile_data TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS core_attendees_by_session ON core_attendees(session_id, active, name COLLATE NOCASE);
    CREATE UNIQUE INDEX IF NOT EXISTS core_attendees_unique_identifier
      ON core_attendees(session_id, lower(identifier)) WHERE identifier <> '';
    CREATE UNIQUE INDEX IF NOT EXISTS core_attendees_unique_identity
      ON core_attendees(session_id, lower(identity_value)) WHERE identity_value <> '';
    CREATE UNIQUE INDEX IF NOT EXISTS core_attendees_unique_key
      ON core_attendees(session_id, attendee_key_hash) WHERE attendee_key_hash IS NOT NULL;
    CREATE TABLE IF NOT EXISTS core_absence_reports (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES core_sessions(id) ON DELETE RESTRICT,
      meeting_id TEXT NOT NULL REFERENCES core_meetings(id) ON DELETE RESTRICT,
      target_attendee_id TEXT NOT NULL REFERENCES core_attendees(id) ON DELETE RESTRICT,
      submitted_by_id TEXT NOT NULL REFERENCES core_attendees(id) ON DELETE RESTRICT,
      submitted_by_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_at TEXT NOT NULL,
      reviewed_at TEXT,
      reviewed_by TEXT,
      review_note TEXT
    );
    CREATE INDEX IF NOT EXISTS core_absence_reports_by_meeting
      ON core_absence_reports(session_id, meeting_id, status, submitted_at);
    CREATE TABLE IF NOT EXISTS core_uploads (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES core_sessions(id) ON DELETE RESTRICT,
      attendee_id TEXT REFERENCES core_attendees(id) ON DELETE RESTRICT,
      attendee_key_hash TEXT,
      field_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attendsync_migrations (
      name TEXT PRIMARY KEY,
      completed_at TEXT NOT NULL
    );
  `);

  const correctionRequestColumns = db.pragma("table_info(correction_requests)") as Array<{ name: string }>;
  if (!correctionRequestColumns.some(column => column.name === "submitted_by_name")) {
    db.exec("ALTER TABLE correction_requests ADD COLUMN submitted_by_name TEXT");
  }

  migrateLegacyAttendanceData();
}

function migrateLegacyAttendanceData() {
  const migrationName = "session-first-v1";
  if (db.prepare("SELECT 1 FROM attendsync_migrations WHERE name = ?").get(migrationName)) return;

  const migrate = db.transaction(() => {
    const classes = db.prepare("SELECT * FROM class_series ORDER BY created_at").all() as Array<Record<string, any>>;
    const byLegacyClass = new Map<string, string>();

    for (const legacyClass of classes) {
      const id = String(legacyClass.id);
      byLegacyClass.set(id, id);
      db.prepare(`
        INSERT OR IGNORE INTO core_sessions
          (id, host_id, name, description, location, late_threshold, form_fields,
           rotating_code_enabled, code_refresh_seconds, join_code, created_at, archived)
        VALUES (?, ?, ?, ?, ?, 10, '[]', 0, 5, ?, ?, ?)
      `).run(
        id,
        String(legacyClass.host_id || ""),
        String(legacyClass.name || "Imported session"),
        String(legacyClass.description || ""),
        String(legacyClass.location || ""),
        randomBytes(3).toString("hex").toUpperCase(),
        String(legacyClass.created_at || new Date().toISOString()),
        Number(legacyClass.archived || 0),
      );
    }

    const legacyMeetings = db.prepare("SELECT id, user_id, data FROM sessions").all() as Array<{
      id: string;
      user_id: string;
      data: string;
    }>;
    for (const row of legacyMeetings) {
      let legacy: Record<string, any>;
      try {
        legacy = JSON.parse(row.data);
      } catch {
        continue;
      }
      if (!row.id) continue;

      const legacyClassId = typeof legacy.classId === "string" && legacy.classId
        ? legacy.classId
        : `legacy-${row.id}`;
      const sessionId = byLegacyClass.get(legacyClassId) || legacyClassId;
      if (!byLegacyClass.has(legacyClassId)) {
        byLegacyClass.set(legacyClassId, sessionId);
        db.prepare(`
          INSERT OR IGNORE INTO core_sessions
            (id, host_id, name, description, location, late_threshold, form_fields,
             rotating_code_enabled, code_refresh_seconds, join_code, created_at, archived)
          VALUES (?, ?, ?, ?, ?, 10, '[]', 0, 5, ?, ?, 0)
        `).run(
          sessionId,
          String(legacy.hostId || legacy.userId || row.user_id || ""),
          String(legacy.className || legacy.title || "Imported session"),
          "",
          "",
          randomBytes(3).toString("hex").toUpperCase(),
          new Date().toISOString(),
        );
      }

      const startsAtRaw = legacy.startTime ?? legacy.createdAt ?? Date.now();
      const startsAt = typeof startsAtRaw === "number" ? startsAtRaw : Date.parse(String(startsAtRaw));
      db.prepare(`
        INSERT OR IGNORE INTO core_meetings
          (id, session_id, title, starts_at, late_threshold, status, created_at, closed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(row.id),
        sessionId,
        String(legacy.title || ""),
        Number.isFinite(startsAt) ? startsAt : Date.now(),
        Math.max(0, Number(legacy.lateThreshold) || 10),
        ["active", "paused", "completed"].includes(legacy.status) ? legacy.status : "completed",
        String(legacy.createdAt || new Date().toISOString()),
        legacy.stoppedAt ? String(legacy.stoppedAt) : null,
      );

      if (Array.isArray(legacy.expectedParticipants)) {
        for (const person of legacy.expectedParticipants) {
          if (!person?.id || !person?.name) continue;
          db.prepare(`
            INSERT OR IGNORE INTO core_attendees
              (id, session_id, name, identifier, identity_value, attendee_key_hash, profile_data, active, created_at)
            VALUES (?, ?, ?, ?, '', NULL, '{}', 1, ?)
          `).run(
            String(person.id),
            sessionId,
            String(person.name),
            String(person.identifier || ""),
            new Date().toISOString(),
          );
        }
      }
    }

    const participants = db.prepare("SELECT * FROM participants").all() as Array<Record<string, any>>;
    for (const person of participants) {
      const sessionId = byLegacyClass.get(String(person.class_id)) || String(person.class_id);
      if (!db.prepare("SELECT 1 FROM core_sessions WHERE id = ?").get(sessionId)) continue;
      db.prepare(`
        INSERT OR IGNORE INTO core_attendees
          (id, session_id, name, identifier, identity_value, attendee_key_hash, profile_data, active, created_at)
        VALUES (?, ?, ?, ?, '', NULL, ?, ?, ?)
      `).run(
        String(person.id),
        sessionId,
        String(person.name || "Attendee"),
        String(person.identifier || ""),
        JSON.stringify({ Name: String(person.name || ""), Identifier: String(person.identifier || "") }),
        Number(person.active ?? 1),
        String(person.created_at || new Date().toISOString()),
      );
    }

    db.prepare("INSERT INTO attendsync_migrations (name, completed_at) VALUES (?, ?)")
      .run(migrationName, new Date().toISOString());
  });

  migrate();
}
