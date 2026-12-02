import { createHash, createHmac, randomBytes, randomUUID } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { db } from "./sqlite";
import { storage } from "./storage";

export type SessionFormField = {
  id: string;
  label: string;
  type: "text" | "number" | "image" | "audio" | "video";
  required: boolean;
  visibility: "private" | "attendees";
  frequency: "registration" | "each_meeting";
  identity?: boolean;
};

type CoreSession = {
  id: string;
  hostId: string;
  name: string;
  description: string;
  location: string;
  lateThreshold: number;
  formFields: SessionFormField[];
  rotatingCodeEnabled: boolean;
  codeRefreshSeconds: number;
  joinCode: string;
  createdAt: string;
  archived: boolean;
};

type CoreMeeting = {
  id: string;
  sessionId: string;
  title: string;
  startsAt: number;
  lateThreshold: number;
  status: "active" | "paused" | "completed";
  createdAt: string;
  closedAt?: string;
};

type CoreAttendee = {
  id: string;
  sessionId: string;
  name: string;
  identifier: string;
  active: boolean;
  profileData: Record<string, unknown>;
  createdAt: string;
};

const uploadDirectory = path.join(process.cwd(), "data", "attendsync-uploads");

function safeJson(value: string | null | undefined, fallback: unknown) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function sessionFromRow(row: any): CoreSession {
  return {
    id: row.id,
    hostId: row.host_id,
    name: row.name,
    description: row.description || "",
    location: row.location || "",
    lateThreshold: Number(row.late_threshold) || 0,
    formFields: safeJson(row.form_fields, []),
    rotatingCodeEnabled: Boolean(row.rotating_code_enabled),
    codeRefreshSeconds: Number(row.code_refresh_seconds) || 5,
    joinCode: row.join_code,
    createdAt: row.created_at,
    archived: Boolean(row.archived),
  };
}

function meetingFromRow(row: any): CoreMeeting {
  return {
    id: row.id,
    sessionId: row.session_id,
    title: row.title || "",
    startsAt: Number(row.starts_at),
    lateThreshold: Number(row.late_threshold) || 0,
    status: row.status,
    createdAt: row.created_at,
    closedAt: row.closed_at || undefined,
  };
}

function attendeeFromRow(row: any): CoreAttendee {
  return {
    id: row.id,
    sessionId: row.session_id,
    name: row.name,
    identifier: row.identifier || "",
    active: Boolean(row.active),
    profileData: safeJson(row.profile_data, {}),
    createdAt: row.created_at,
  };
}

function joinCode() {
  return randomBytes(3).toString("hex").toUpperCase();
}

function createUniqueJoinCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const value = joinCode();
    if (!db.prepare("SELECT 1 FROM core_sessions WHERE join_code = ?").get(value)) return value;
  }
  throw new Error("Could not generate a unique join code.");
}

export function hashAttendeeKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function getSessionRow(id: string) {
  return db.prepare("SELECT * FROM core_sessions WHERE id = ? AND archived = 0").get(id) as any;
}

function getMeetingRow(id: string) {
  return db.prepare("SELECT * FROM core_meetings WHERE id = ?").get(id) as any;
}

function getAttendeeRow(id: string) {
  return db.prepare("SELECT * FROM core_attendees WHERE id = ?").get(id) as any;
}

function getAttendeeByKey(sessionId: string, keyHash: string) {
  return db.prepare(`
    SELECT * FROM core_attendees
    WHERE session_id = ? AND attendee_key_hash = ? AND active = 1
  `).get(sessionId, keyHash) as any;
}

function safeSession(session: CoreSession) {
  const { hostId: _hostId, archived: _archived, ...publicData } = session;
  return publicData;
}

export function listCoreSessions(hostId: string) {
  const rows = db.prepare(`
    SELECT s.*,
      (SELECT COUNT(*) FROM core_attendees a WHERE a.session_id = s.id AND a.active = 1) AS attendee_count,
      (SELECT COUNT(*) FROM core_meetings m WHERE m.session_id = s.id) AS meeting_count,
      (SELECT m.id FROM core_meetings m WHERE m.session_id = s.id AND m.status IN ('active', 'paused')
        ORDER BY m.starts_at DESC LIMIT 1) AS active_meeting_id
    FROM core_sessions s
    WHERE s.host_id = ? AND s.archived = 0
    ORDER BY s.created_at DESC
  `).all(hostId) as any[];
  return rows.map(row => ({
    ...safeSession(sessionFromRow(row)),
    attendeeCount: Number(row.attendee_count) || 0,
    meetingCount: Number(row.meeting_count) || 0,
    activeMeetingId: row.active_meeting_id || undefined,
  }));
}

export function getCoreSessionForHost(id: string, hostId: string) {
  const row = getSessionRow(id);
  return row && row.host_id === hostId ? sessionFromRow(row) : undefined;
}

export function getCoreSessionForAttendee(id: string) {
  const row = getSessionRow(id);
  return row ? sessionFromRow(row) : undefined;
}

export function getCoreSessionDetails(id: string, hostId: string) {
  const session = getCoreSessionForHost(id, hostId);
  if (!session) return undefined;
  const attendees = db.prepare(`
    SELECT * FROM core_attendees WHERE session_id = ? ORDER BY active DESC, name COLLATE NOCASE
  `).all(id).map(attendeeFromRow);
  const meetings = db.prepare(`
    SELECT * FROM core_meetings WHERE session_id = ? ORDER BY starts_at DESC, created_at DESC
  `).all(id).map(meetingFromRow);
  return { session, attendees, meetings };
}

export function createCoreSession(hostId: string, input: {
  name: string;
  description: string;
  location: string;
  lateThreshold: number;
  formFields: SessionFormField[];
  rotatingCodeEnabled: boolean;
  codeRefreshSeconds: number;
  firstMeetingAt: number;
}) {
  const create = db.transaction(() => {
    const sessionId = randomUUID();
    const meetingId = randomUUID();
    const now = new Date().toISOString();
    const code = createUniqueJoinCode();
    db.prepare(`
      INSERT INTO core_sessions
        (id, host_id, name, description, location, late_threshold, form_fields,
         rotating_code_enabled, code_refresh_seconds, join_code, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sessionId, hostId, input.name.trim(), input.description.trim(), input.location.trim(),
      input.lateThreshold, JSON.stringify(input.formFields), input.rotatingCodeEnabled ? 1 : 0,
      input.codeRefreshSeconds, code, now,
    );
    db.prepare(`
      INSERT INTO core_meetings
        (id, session_id, title, starts_at, late_threshold, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(meetingId, sessionId, "", input.firstMeetingAt, input.lateThreshold, now);
    return {
      session: sessionFromRow(getSessionRow(sessionId)),
      firstMeeting: meetingFromRow(getMeetingRow(meetingId)),
    };
  });
  return create();
}

export function updateCoreSession(id: string, hostId: string, updates: Partial<{
  name: string;
  description: string;
  location: string;
  lateThreshold: number;
  formFields: SessionFormField[];
  rotatingCodeEnabled: boolean;
  codeRefreshSeconds: number;
}>) {
  const current = getCoreSessionForHost(id, hostId);
  if (!current) return undefined;
  const next = {
    name: updates.name === undefined ? current.name : updates.name.trim(),
    description: updates.description === undefined ? current.description : updates.description.trim(),
    location: updates.location === undefined ? current.location : updates.location.trim(),
    lateThreshold: updates.lateThreshold ?? current.lateThreshold,
    formFields: updates.formFields ?? current.formFields,
    rotatingCodeEnabled: updates.rotatingCodeEnabled ?? current.rotatingCodeEnabled,
    codeRefreshSeconds: updates.codeRefreshSeconds ?? current.codeRefreshSeconds,
  };
  db.prepare(`
    UPDATE core_sessions
    SET name = ?, description = ?, location = ?, late_threshold = ?, form_fields = ?,
      rotating_code_enabled = ?, code_refresh_seconds = ?
    WHERE id = ? AND host_id = ?
  `).run(
    next.name, next.description, next.location, next.lateThreshold, JSON.stringify(next.formFields),
    next.rotatingCodeEnabled ? 1 : 0, next.codeRefreshSeconds, id, hostId,
  );
  return getCoreSessionForHost(id, hostId);
}

export function createCoreMeeting(sessionId: string, hostId: string, input: {
  title: string;
  startsAt: number;
  lateThreshold?: number;
}) {
  const session = getCoreSessionForHost(sessionId, hostId);
  if (!session) return undefined;
  const create = db.transaction(() => {
    const open = db.prepare(`
      SELECT id FROM core_meetings WHERE session_id = ? AND status IN ('active', 'paused') LIMIT 1
    `).get(sessionId);
    if (open) throw new Error("Complete the current meeting before adding another date.");
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO core_meetings
        (id, session_id, title, starts_at, late_threshold, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(id, sessionId, input.title.trim(), input.startsAt, input.lateThreshold ?? session.lateThreshold, now);
    return meetingFromRow(getMeetingRow(id));
  });
  return create();
}

export function updateCoreMeeting(id: string, hostId: string, status: "active" | "paused" | "completed") {
  const row = getMeetingRow(id);
  if (!row) return undefined;
  const session = getCoreSessionForHost(row.session_id, hostId);
  if (!session) return undefined;
  if (status === "active") {
    const another = db.prepare(`
      SELECT id FROM core_meetings
      WHERE session_id = ? AND id <> ? AND status IN ('active', 'paused') LIMIT 1
    `).get(session.id, id);
    if (another) throw new Error("Close the other open meeting first.");
  }
  const closedAt = status === "completed" ? new Date().toISOString() : null;
  db.prepare("UPDATE core_meetings SET status = ?, closed_at = ? WHERE id = ?")
    .run(status, closedAt, id);
  return meetingFromRow(getMeetingRow(id));
}

export function createCoreAttendee(sessionId: string, hostId: string, input: {
  name: string;
  identifier?: string;
  profileData?: Record<string, unknown>;
}) {
  const session = getCoreSessionForHost(sessionId, hostId);
  if (!session) return undefined;
  const id = randomUUID();
  db.prepare(`
    INSERT INTO core_attendees
      (id, session_id, name, identifier, profile_data, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    id, sessionId, input.name.trim(), String(input.identifier || "").trim(),
    JSON.stringify(input.profileData || {}), new Date().toISOString(),
  );
  return attendeeFromRow(getAttendeeRow(id));
}

export function updateCoreAttendee(id: string, hostId: string, updates: {
  active?: boolean;
  name?: string;
  identifier?: string;
  profileData?: Record<string, unknown>;
}) {
  const current = getAttendeeRow(id);
  if (!current) return undefined;
  const session = getCoreSessionForHost(current.session_id, hostId);
  if (!session) return undefined;
  db.prepare(`
    UPDATE core_attendees SET name = ?, identifier = ?, profile_data = ?, active = ? WHERE id = ?
  `).run(
    updates.name === undefined ? current.name : updates.name.trim(),
    updates.identifier === undefined ? current.identifier : updates.identifier.trim(),
    updates.profileData === undefined ? current.profile_data : JSON.stringify(updates.profileData),
    updates.active === undefined ? current.active : (updates.active ? 1 : 0),
    id,
  );
  return attendeeFromRow(getAttendeeRow(id));
}

export function getPublicCoreSession(id: string) {
  const session = getCoreSessionForAttendee(id);
  if (!session) return undefined;
  const activeRow = db.prepare(`
    SELECT * FROM core_meetings WHERE session_id = ? AND status IN ('active', 'paused')
    ORDER BY starts_at DESC LIMIT 1
  `).get(id) as any;
  return {
    session: safeSession(session),
    activeMeeting: activeRow ? meetingFromRow(activeRow) : null,
  };
}

export function getPublicCoreSessionByJoinCode(code: string) {
  const row = db.prepare(`
    SELECT id FROM core_sessions
    WHERE lower(join_code) = lower(?) AND archived = 0
  `).get(code.trim()) as { id: string } | undefined;
  return row ? getPublicCoreSession(row.id) : undefined;
}

export function getCoreAttendeeForKey(sessionId: string, attendeeKey: string) {
  const key = attendeeKey.trim();
  if (key.length < 16 || key.length > 160) return undefined;
  const attendee = getAttendeeByKey(sessionId, hashAttendeeKey(key));
  return attendee ? { id: attendee.id, name: attendee.name } : undefined;
}

export function computeRotatingCode(session: CoreSession, now = Date.now()) {
  if (!session.rotatingCodeEnabled) return undefined;
  const intervalMs = Math.max(5, session.codeRefreshSeconds) * 1000;
  const bucket = Math.floor(now / intervalMs);
  const secret = process.env.SESSION_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("Rotating codes require SESSION_SECRET or JWT_SECRET.");
  const code = createHmac("sha256", secret)
    .update(`${session.id}:${bucket}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return {
    code,
    expiresAt: (bucket + 1) * intervalMs,
    refreshSeconds: session.codeRefreshSeconds,
  };
}

function normalized(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function validateFormAnswers(
  fields: SessionFormField[],
  answers: Record<string, unknown>,
  frequency: "registration" | "each_meeting",
) {
  const allowed = fields.filter(field => field.frequency === frequency);
  for (const field of allowed) {
    const value = answers[field.id];
    if ((value === undefined || value === null || value === "") && field.required) {
      throw new Error(`Complete the required field: ${field.label}.`);
    }
    if (value === undefined || value === null || value === "") continue;
    if (field.type === "text") {
      if (typeof value !== "string" || value.length > 2000) {
        throw new Error(`Enter a valid value for ${field.label}.`);
      }
    } else if (field.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Error(`Enter a valid number for ${field.label}.`);
      }
    } else if (!value || typeof value !== "object" || typeof (value as any).uploadId !== "string") {
      throw new Error(`Upload a file for ${field.label}.`);
    }
  }
}

function verifyUploadRefs(
  sessionId: string,
  keyHash: string,
  attendeeId: string,
  fields: SessionFormField[],
  answers: Record<string, unknown>,
  frequency: "registration" | "each_meeting",
) {
  const mediaFields = new Map(fields.filter(field => field.type !== "text" && field.type !== "number" && field.frequency === frequency).map(field => [field.id, field]));
  for (const [fieldId, value] of Object.entries(answers)) {
    const field = mediaFields.get(fieldId);
    if (!field || !value || typeof value !== "object") continue;
    const uploadId = String((value as any).uploadId || "");
    const upload = db.prepare(`
      SELECT id FROM core_uploads
      WHERE id = ? AND session_id = ? AND field_id = ?
        AND (attendee_key_hash = ? OR attendee_id = ?)
    `).get(uploadId, sessionId, fieldId, keyHash, attendeeId) as any;
    if (!upload) throw new Error(`The upload for ${field.label} is no longer available. Please upload it again.`);
    db.prepare("UPDATE core_uploads SET attendee_id = ? WHERE id = ?").run(attendeeId, uploadId);
  }
}

export async function registerAndCheckIn(sessionId: string, input: {
  meetingId: string;
  attendeeKey: string;
  name: string;
  identifier?: string;
  responses?: Record<string, unknown>;
  meetingResponses?: Record<string, unknown>;
  roomCode?: string;
}) {
  const sessionRow = getSessionRow(sessionId);
  if (!sessionRow) throw new Error("Session not found.");
  const session = sessionFromRow(sessionRow);
  const meetingRow = getMeetingRow(input.meetingId);
  if (!meetingRow || meetingRow.session_id !== sessionId) throw new Error("Meeting not found.");
  const meeting = meetingFromRow(meetingRow);
  if (meeting.status !== "active") throw new Error("Check-in is not open for this meeting.");
  if (session.rotatingCodeEnabled) {
    const current = computeRotatingCode(session);
    if (!input.roomCode || normalized(input.roomCode) !== normalized(current?.code)) {
      throw new Error("Enter the current room code shown by the host.");
    }
  }

  const attendeeKey = input.attendeeKey.trim();
  if (attendeeKey.length < 16 || attendeeKey.length > 160) throw new Error("Refresh the page and try again.");
  const keyHash = hashAttendeeKey(attendeeKey);
  const fields = session.formFields;
  const profileAnswers = input.responses || {};
  const meetingAnswers = input.meetingResponses || {};
  let attendeeRow = getAttendeeByKey(sessionId, keyHash);
  const identityField = fields.find(field => field.identity && field.type === "text");
  const identityValue = identityField ? normalized(profileAnswers[identityField.id]) : "";
  const identifier = String(input.identifier || "").trim();
  if (!attendeeRow && identityValue) {
    attendeeRow = db.prepare(`
      SELECT * FROM core_attendees
      WHERE session_id = ? AND lower(identity_value) = lower(?) AND active = 1
    `).get(sessionId, identityValue) as any;
  }
  if (!attendeeRow && identifier) {
    attendeeRow = db.prepare(`
      SELECT * FROM core_attendees
      WHERE session_id = ? AND lower(identifier) = lower(?) AND active = 1
    `).get(sessionId, identifier) as any;
  }
  if (!attendeeRow) validateFormAnswers(fields, profileAnswers, "registration");
  validateFormAnswers(fields, meetingAnswers, "each_meeting");

  const createOrUpdate = db.transaction(() => {
    let attendee: CoreAttendee;
    if (attendeeRow) {
      attendee = attendeeFromRow(attendeeRow);
      if (normalized(attendee.name) !== normalized(input.name)) {
        throw new Error("The name does not match this session’s attendee record.");
      }
      const savedProfile = { ...attendee.profileData };
      verifyUploadRefs(sessionId, keyHash, attendee.id, fields, meetingAnswers, "each_meeting");
      db.prepare(`
        UPDATE core_attendees
        SET attendee_key_hash = COALESCE(attendee_key_hash, ?), profile_data = ?
        WHERE id = ?
      `).run(keyHash, JSON.stringify(savedProfile), attendee.id);
      attendee = attendeeFromRow(getAttendeeRow(attendee.id));
    } else {
      const id = randomUUID();
      const profile = Object.fromEntries(
        fields.filter(field => field.frequency === "registration")
          .flatMap(field => profileAnswers[field.id] === undefined ? [] : [[field.id, profileAnswers[field.id]]]),
      );
      db.prepare(`
        INSERT INTO core_attendees
          (id, session_id, name, identifier, identity_value, attendee_key_hash, profile_data, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        id, sessionId, input.name.trim(), identifier, identityValue, keyHash, JSON.stringify(profile), new Date().toISOString(),
      );
      attendee = attendeeFromRow(getAttendeeRow(id));
      verifyUploadRefs(sessionId, keyHash, attendee.id, fields, profileAnswers, "registration");
      verifyUploadRefs(sessionId, keyHash, attendee.id, fields, meetingAnswers, "each_meeting");
    }
    return attendee;
  });

  let attendee: CoreAttendee;
  try {
    attendee = createOrUpdate();
  } catch (error: any) {
    if (error?.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new Error("That identifier is already registered in this session.");
    }
    throw error;
  }

  const timestamp = Date.now();
  const lateAfter = meeting.startsAt + meeting.lateThreshold * 60_000;
  const checkin = await storage.insertUniqueCheckin({
    id: randomUUID(),
    sessionId: meeting.id,
    userId: session.hostId,
    participantId: attendee.id,
    clientId: randomUUID(),
    clientName: attendee.name,
    timestamp,
    status: timestamp > lateAfter ? "late" : "present",
    data: {
      Name: attendee.name,
      Identifier: attendee.identifier,
      meetingResponses: meetingAnswers,
    },
  });
  if (checkin.duplicate) throw new Error("You are already checked in for this meeting.");

  return {
    attendee: { id: attendee.id, name: attendee.name, identifier: attendee.identifier },
    checkin: {
      id: checkin.record.id,
      meetingId: meeting.id,
      attendeeId: attendee.id,
      name: attendee.name,
      status: checkin.record.status,
      checkedInAt: checkin.record.timestamp,
      meetingResponses: meetingAnswers,
    },
  };
}

export async function getCoreMeetingWorkspace(meetingId: string, hostId: string) {
  const row = getMeetingRow(meetingId);
  if (!row) return undefined;
  const meeting = meetingFromRow(row);
  const session = getCoreSessionForHost(meeting.sessionId, hostId);
  if (!session) return undefined;
  const attendees = db.prepare(`
    SELECT * FROM core_attendees WHERE session_id = ? ORDER BY active DESC, name COLLATE NOCASE
  `).all(session.id).map(attendeeFromRow);
  const submissions = await storage.getSubmissions(meeting.id);
  const exceptions = db.prepare(`
    SELECT * FROM attendance_exceptions WHERE session_id = ? AND host_id = ?
  `).all(meeting.id, hostId).map((item: any) => ({
    id: item.id,
    attendeeId: item.participant_id,
    name: item.participant_name,
    status: item.status,
    reason: item.reason,
    changedAt: item.changed_at,
    changedBy: item.changed_by,
  }));
  const checkins = submissions.map((submission: any) => ({
    id: submission.id,
    meetingId: meeting.id,
    attendeeId: submission.participantId,
    name: submission.clientName || submission.data?.Name || "Attendee",
    status: submission.manualOverride
      ? (submission.status === "late" ? "late" : "present")
      : (Number(submission.timestamp) > meeting.startsAt + meeting.lateThreshold * 60_000 ? "late" : "present"),
    checkedInAt: submission.timestamp,
    meetingResponses: submission.data?.meetingResponses || {},
    correction: submission.correction,
  }));
  const absenceReports = db.prepare(`
    SELECT r.*, target.name AS target_name
    FROM core_absence_reports r
    JOIN core_attendees target ON target.id = r.target_attendee_id
    WHERE r.session_id = ? AND r.meeting_id = ?
    ORDER BY r.submitted_at DESC
  `).all(session.id, meeting.id).map((item: any) => ({
    id: item.id,
    meetingId: item.meeting_id,
    targetAttendeeId: item.target_attendee_id,
    targetName: item.target_name,
    submittedByName: item.submitted_by_name,
    reason: item.reason,
    status: item.status,
    submittedAt: item.submitted_at,
    reviewedAt: item.reviewed_at || undefined,
    reviewedBy: item.reviewed_by || undefined,
    reviewNote: item.review_note || undefined,
  }));
  return { session, meeting, attendees, checkins, attendanceExceptions: exceptions, absenceReports };
}

export async function getPublicMeetingRoster(meetingId: string, attendeeKey: string) {
  const meetingRow = getMeetingRow(meetingId);
  if (!meetingRow) return undefined;
  const meeting = meetingFromRow(meetingRow);
  const session = getCoreSessionForAttendee(meeting.sessionId);
  if (!session) return undefined;
  const keyHash = hashAttendeeKey(attendeeKey);
  if (!getAttendeeByKey(session.id, keyHash)) return undefined;

  const attendees = db.prepare(`
    SELECT * FROM core_attendees WHERE session_id = ? AND active = 1 ORDER BY name COLLATE NOCASE
  `).all(session.id).map(attendeeFromRow);
  const checkins = await storage.getSubmissions(meeting.id);
  const exceptions = db.prepare(`
    SELECT participant_id, status FROM attendance_exceptions WHERE session_id = ? AND host_id = ?
  `).all(meeting.id, session.hostId) as Array<{ participant_id: string; status: string }>;
  const checkedInById = new Map<string, any>();
  for (const item of checkins) checkedInById.set(String(item.participantId), item);
  const exceptionById = new Map(exceptions.map(item => [item.participant_id, item.status]));

  return {
    attendees: attendees.map(attendee => {
      const checkin = checkedInById.get(attendee.id);
      const status = checkin
        ? (checkin.manualOverride ? (checkin.status === "late" ? "late" : "present") : (Number(checkin.timestamp) > meeting.startsAt + meeting.lateThreshold * 60_000 ? "late" : "present"))
        : (exceptionById.get(attendee.id) || "absent");
      const visibleFields: Record<string, unknown> = {};
      for (const field of session.formFields.filter(item => item.visibility === "attendees")) {
        const source = field.frequency === "each_meeting"
          ? (checkin?.data?.meetingResponses || {})
          : attendee.profileData;
        const value = source[field.id];
        if (value !== undefined) visibleFields[field.label] = value;
      }
      return { id: attendee.id, name: attendee.name, status, visibleFields };
    }),
  };
}

export function submitCoreAbsenceReport(meetingId: string, attendeeKey: string, targetAttendeeId: string, reason: string) {
  const meetingRow = getMeetingRow(meetingId);
  if (!meetingRow) return undefined;
  const meeting = meetingFromRow(meetingRow);
  const session = getCoreSessionForAttendee(meeting.sessionId);
  if (!session) return undefined;
  const submitter = getAttendeeByKey(session.id, hashAttendeeKey(attendeeKey));
  if (!submitter) return undefined;
  const target = db.prepare(`
    SELECT * FROM core_attendees WHERE id = ? AND session_id = ? AND active = 1
  `).get(targetAttendeeId, session.id) as any;
  if (!target) throw new Error("Choose an attendee in this session.");
  const checkin = db.prepare(`
    SELECT 1 FROM submissions WHERE session_id = ? AND json_extract(data, '$.participantId') = ?
  `).get(meeting.id, target.id);
  if (checkin) throw new Error("That attendee has already checked in.");
  const existing = db.prepare(`
    SELECT 1 FROM core_absence_reports
    WHERE meeting_id = ? AND target_attendee_id = ? AND submitted_by_id = ? AND status = 'pending'
  `).get(meeting.id, target.id, submitter.id);
  if (existing) throw new Error("You already sent an explanation for this attendee.");
  const id = randomUUID();
  const submittedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO core_absence_reports
      (id, session_id, meeting_id, target_attendee_id, submitted_by_id, submitted_by_name, reason, status, submitted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, session.id, meeting.id, target.id, submitter.id, submitter.name, reason.trim(), submittedAt);
  return { id, meetingId, targetAttendeeId, targetName: target.name, submittedByName: submitter.name, reason: reason.trim(), status: "pending", submittedAt };
}

export function reviewCoreAbsenceReport(
  id: string,
  hostId: string,
  status: "acknowledged" | "dismissed",
  reviewNote = "",
  changedBy = hostId,
) {
  const review = db.transaction(() => {
    const row = db.prepare(`
      SELECT report.*, target.name AS target_name
      FROM core_absence_reports report
      JOIN core_attendees target ON target.id = report.target_attendee_id
      WHERE report.id = ? AND report.status = 'pending'
    `).get(id) as any;
    if (!row) return undefined;
    const session = getCoreSessionForHost(row.session_id, hostId);
    if (!session) return undefined;
    if (status === "acknowledged") {
      const checkin = db.prepare(`
        SELECT 1 FROM submissions
        WHERE session_id = ? AND json_extract(data, '$.participantId') = ?
      `).get(row.meeting_id, row.target_attendee_id);
      if (checkin) throw new Error("This attendee has checked in, so the absence report cannot be acknowledged.");
    }
    const reviewedAt = new Date().toISOString();
    const result = db.prepare(`
      UPDATE core_absence_reports
      SET status = ?, reviewed_at = ?, reviewed_by = ?, review_note = ?
      WHERE id = ? AND session_id = ? AND status = 'pending'
    `).run(status, reviewedAt, hostId, reviewNote.trim(), id, session.id);
    if (!result.changes) return undefined;

    if (status === "acknowledged") {
      const previous = db.prepare(`
        SELECT status FROM attendance_exceptions WHERE session_id = ? AND participant_id = ? AND host_id = ?
      `).get(row.meeting_id, row.target_attendee_id, hostId) as { status: string } | undefined;
      db.prepare(`
        INSERT INTO attendance_exceptions
          (id, host_id, session_id, participant_id, participant_name, status, reason, changed_at, changed_by, previous_status)
        VALUES (?, ?, ?, ?, ?, 'excused', ?, ?, ?, ?)
        ON CONFLICT(session_id, participant_id) DO UPDATE SET
          host_id = excluded.host_id,
          participant_name = excluded.participant_name,
          status = excluded.status,
          reason = excluded.reason,
          changed_at = excluded.changed_at,
          changed_by = excluded.changed_by,
          previous_status = excluded.previous_status
      `).run(
        randomUUID(), hostId, row.meeting_id, row.target_attendee_id, row.target_name,
        row.reason, reviewedAt, changedBy, previous?.status || "absent",
      );
      db.prepare(`
        INSERT INTO attendance_audit
          (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
        VALUES (?, ?, ?, NULL, ?, ?, 'excused', ?, ?, ?)
      `).run(
        randomUUID(), hostId, row.meeting_id, row.target_attendee_id,
        previous?.status || "absent", row.reason, reviewedAt, changedBy,
      );
    }

    return {
      id,
      status,
      reviewedAt,
      reviewedBy: hostId,
      reviewNote: reviewNote.trim(),
    };
  });
  return review();
}

export function makeProjectorCode(sessionId: string, hostId: string) {
  const session = getCoreSessionForHost(sessionId, hostId);
  if (!session) return undefined;
  return computeRotatingCode(session);
}

export function getCoreUploadContext(sessionId: string, attendeeKey: string, fieldId: string) {
  const session = getCoreSessionForAttendee(sessionId);
  if (!session) return undefined;
  const field = session.formFields.find(item => item.id === fieldId && item.type !== "text" && item.type !== "number");
  if (!field) throw new Error("This field does not accept an upload.");
  if (!session.formFields.some(item => item.id === fieldId)) return undefined;
  const activeMeeting = db.prepare(`
    SELECT id FROM core_meetings WHERE session_id = ? AND status = 'active' LIMIT 1
  `).get(sessionId);
  if (!activeMeeting) throw new Error("Uploads are only accepted while check-in is open.");
  const keyHash = hashAttendeeKey(attendeeKey);
  return { session, field, keyHash };
}

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const allowedMimeTypes: Record<SessionFormField["type"], RegExp> = {
  text: /^$/,
  number: /^$/,
  image: /^image\/(jpeg|png|webp|gif)$/i,
  audio: /^audio\/(mpeg|mp3|wav|webm|ogg|mp4|aac)$/i,
  video: /^video\/(mp4|webm|quicktime|ogg)$/i,
};

export async function saveCoreUpload(input: {
  sessionId: string;
  fieldId: string;
  attendeeKey: string;
  originalName: string;
  mimeType: string;
  bytes: Buffer;
}) {
  const context = getCoreUploadContext(input.sessionId, input.attendeeKey, input.fieldId);
  if (!context) throw new Error("Session not found.");
  if (input.bytes.byteLength === 0 || input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("Each upload must be between 1 byte and 20 MB.");
  }
  if (!allowedMimeTypes[context.field.type].test(input.mimeType)) {
    throw new Error(`Choose a supported ${context.field.type} file.`);
  }
  await mkdir(uploadDirectory, { recursive: true });
  const id = randomUUID();
  const filePath = path.join(uploadDirectory, id);
  await writeFile(filePath, input.bytes, { flag: "wx" });
  try {
    db.prepare(`
      INSERT INTO core_uploads
        (id, session_id, attendee_key_hash, field_id, original_name, mime_type, size_bytes, file_path, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, input.sessionId, context.keyHash, input.fieldId,
      path.basename(input.originalName).slice(0, 180) || "upload",
      input.mimeType, input.bytes.byteLength, filePath, new Date().toISOString(),
    );
  } catch (error) {
    await unlink(filePath).catch(() => undefined);
    throw error;
  }
  return {
    uploadId: id,
    originalName: path.basename(input.originalName).slice(0, 180) || "upload",
    mimeType: input.mimeType,
    sizeBytes: input.bytes.byteLength,
  };
}

export async function readCoreUploadForAttendee(id: string, attendeeKey: string) {
  const row = db.prepare("SELECT * FROM core_uploads WHERE id = ?").get(id) as any;
  if (!row) return undefined;
  const keyHash = hashAttendeeKey(attendeeKey);
  const attendee = getAttendeeByKey(row.session_id, keyHash);
  if (!attendee) return undefined;
  const session = getCoreSessionForAttendee(row.session_id);
  if (!session) return undefined;
  const field = session.formFields.find(item => item.id === row.field_id);
  if (row.attendee_key_hash !== keyHash && field?.visibility !== "attendees") return undefined;
  const bytes = await readFile(row.file_path);
  return { bytes, mimeType: row.mime_type, originalName: row.original_name };
}

export async function readCoreUploadForHost(id: string, hostId: string) {
  const row = db.prepare("SELECT * FROM core_uploads WHERE id = ?").get(id) as any;
  if (!row || !getCoreSessionForHost(row.session_id, hostId)) return undefined;
  const bytes = await readFile(row.file_path);
  return { bytes, mimeType: row.mime_type, originalName: row.original_name };
}

export async function exportCoreSession(sessionId: string, hostId: string) {
  const session = getCoreSessionForHost(sessionId, hostId);
  if (!session) return undefined;
  const meetings = db.prepare(`
    SELECT * FROM core_meetings WHERE session_id = ? ORDER BY starts_at
  `).all(sessionId).map(meetingFromRow);
  const attendees = db.prepare(`
    SELECT * FROM core_attendees WHERE session_id = ? ORDER BY name COLLATE NOCASE
  `).all(sessionId).map(attendeeFromRow);
  const attendanceRows: any[] = [];
  for (const meeting of meetings) {
    const submissions = await storage.getSubmissions(meeting.id);
    const exceptions = db.prepare(`
      SELECT participant_id, status, reason FROM attendance_exceptions
      WHERE session_id = ? AND host_id = ?
    `).all(meeting.id, hostId) as Array<{ participant_id: string; status: string; reason: string }>;
    const exceptionMap = new Map(exceptions.map(row => [row.participant_id, row]));
    const checkinMap = new Map(submissions.map((row: any) => [String(row.participantId), row]));
    for (const attendee of attendees.filter(person => person.active)) {
      const checkin: any = checkinMap.get(attendee.id);
      const exception = exceptionMap.get(attendee.id);
      attendanceRows.push({
        Meeting: meeting.title || session.name,
        Date: new Date(meeting.startsAt).toISOString(),
        Attendee: attendee.name,
        Identifier: attendee.identifier,
        Status: checkin
          ? (checkin.manualOverride ? checkin.status : (Number(checkin.timestamp) > meeting.startsAt + meeting.lateThreshold * 60_000 ? "late" : "present"))
          : (exception?.status || (meeting.status === "completed" ? "absent" : "not checked in")),
        "Check-in time": checkin?.timestamp ? new Date(Number(checkin.timestamp)).toISOString() : "",
        "Absence reason": exception?.reason || "",
        ...Object.fromEntries(session.formFields.map(field => [
          field.label,
          field.frequency === "registration"
            ? (attendee.profileData[field.id] ?? "")
            : (checkin?.data?.meetingResponses?.[field.id] ?? ""),
        ])),
      });
    }
  }
  const reports = db.prepare(`
    SELECT r.*, target.name AS target_name
    FROM core_absence_reports r
    JOIN core_attendees target ON target.id = r.target_attendee_id
    WHERE r.session_id = ? ORDER BY r.submitted_at
  `).all(sessionId).map((row: any) => ({
    Meeting: meetings.find(item => item.id === row.meeting_id)?.title || session.name,
    Attendee: row.target_name,
    "Submitted by": row.submitted_by_name,
    Reason: row.reason,
    Status: row.status,
    "Submitted at": row.submitted_at,
  }));
  return { session, meetings, attendees, attendanceRows, reports };
}
