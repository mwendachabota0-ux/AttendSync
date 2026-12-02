import { db } from './sqlite';
import { IStorage } from './storage';
import { randomUUID } from 'crypto';

export class SQLiteStorage implements IStorage {
  async getUser(id: string) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!row) return undefined;
    // Return with password for authentication (will be filtered in routes if needed)
    return { 
      id: row.id, 
      username: row.username, 
      faceEncoding: row.face_encoding || null, 
      password: row.password,
      createdAt: row.created_at || new Date().toISOString()
    };
  }
  async getUserByUsername(username: string) {
    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
    if (!row) return undefined;
    return { 
      id: row.id, 
      username: row.username, 
      faceEncoding: row.face_encoding || null, 
      password: row.password,
      createdAt: row.created_at || new Date().toISOString()
    };
  }
  async getClassesByHost(hostId: string, includeArchived = false) {
    const rows = db.prepare(
      `SELECT * FROM class_series WHERE host_id = ? ${includeArchived ? "" : "AND archived = 0"} ORDER BY created_at DESC`
    ).all(hostId) as any[];
    return rows.map(row => this.classFromRow(row));
  }
  async getClassById(id: string, hostId: string) {
    const row = db.prepare("SELECT * FROM class_series WHERE id = ? AND host_id = ?").get(id, hostId) as any;
    return row ? this.classFromRow(row) : undefined;
  }
  async createClass(hostId: string, data: any) {
    let id = typeof data.id === "string" && data.id ? data.id : randomUUID();
    const existing = db.prepare("SELECT id, host_id FROM class_series WHERE id = ?").get(id) as any;
    if (existing) {
      if (existing.host_id === hostId) return this.getClassById(id, hostId);
      id = randomUUID();
    }
    const createdAt = typeof data.createdAt === "string" ? data.createdAt : new Date().toISOString();
    db.prepare(
      "INSERT INTO class_series (id, host_id, name, description, location, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, hostId, String(data.name).trim(), String(data.description || ""), String(data.location || ""), createdAt);
    return this.getClassById(id, hostId);
  }
  async updateClass(id: string, hostId: string, updates: any) {
    const current = await this.getClassById(id, hostId);
    if (!current || current.archived) return undefined;
    db.prepare(
      "UPDATE class_series SET name = ?, description = ?, location = ? WHERE id = ? AND host_id = ?"
    ).run(
      updates.name === undefined ? current.name : String(updates.name).trim(),
      updates.description === undefined ? current.description : String(updates.description || ""),
      updates.location === undefined ? current.location : String(updates.location || ""),
      id,
      hostId,
    );
    return this.getClassById(id, hostId);
  }
  async archiveClass(id: string, hostId: string) {
    const archive = db.transaction(() => {
      const result = db.prepare("UPDATE class_series SET archived = 1 WHERE id = ? AND host_id = ?").run(id, hostId);
      if (!result.changes) return false;
      db.prepare("UPDATE participants SET active = 0 WHERE class_id = ? AND host_id = ?").run(id, hostId);
      return true;
    });
    return archive();
  }
  async getParticipants(classId: string, hostId: string, includeInactive = false) {
    const rows = db.prepare(
      `SELECT * FROM participants WHERE class_id = ? AND host_id = ? ${includeInactive ? "" : "AND active = 1"} ORDER BY name COLLATE NOCASE`
    ).all(classId, hostId) as any[];
    return rows.map(row => ({
      id: row.id,
      classId: row.class_id,
      name: row.name,
      identifier: row.identifier || "",
      email: row.email || undefined,
      active: Boolean(row.active),
      createdAt: row.created_at,
    }));
  }
  async createParticipant(hostId: string, data: any) {
    let id = typeof data.id === "string" && data.id ? data.id : randomUUID();
    const existing = db.prepare("SELECT id, host_id FROM participants WHERE id = ?").get(id) as any;
    if (existing) {
      if (existing.host_id === hostId) {
        return (await this.getParticipants(data.classId, hostId, true)).find((person: any) => person.id === id);
      }
      id = randomUUID();
    }
    db.prepare(
      "INSERT INTO participants (id, host_id, class_id, name, identifier, email, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
    ).run(id, hostId, data.classId, String(data.name).trim(), String(data.identifier || "").trim(), data.email || null, new Date().toISOString());
    return (await this.getParticipants(data.classId, hostId, true)).find((person: any) => person.id === id);
  }
  async deactivateParticipant(id: string, hostId: string) {
    const result = db.prepare("UPDATE participants SET active = 0 WHERE id = ? AND host_id = ?").run(id, hostId);
    return result.changes > 0;
  }
  async createUser(user: any) {
    const id = user.id || randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare('INSERT INTO users (id, username, password, created_at) VALUES (?, ?, ?, ?)')
      .run(id, user.username, user.password, createdAt);
    return { id, username: user.username, faceEncoding: null, createdAt };
  }
  async insertSession(session: any) {
    const id = session.id || randomUUID();
    const hostId = session.hostId || session.userId;
    db.prepare('INSERT INTO sessions (id, user_id, timestamp, data) VALUES (?, ?, ?, ?)')
      .run(id, hostId, session.timestamp || new Date().toISOString(), JSON.stringify({ ...session, hostId }));
    return { ...session, id, hostId };
  }
  async getSession(id: string) {
    const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as { data: string; user_id: string } | undefined;
    if (!row) return undefined;
    const session = JSON.parse(row.data);
    return { ...session, hostId: session.hostId || session.userId || row.user_id };
  }
  async updateSession(id: string, updates: any) {
    const session = await this.getSession(id);
    if (!session) return undefined;
    const updated = { ...session, ...updates };
    db.prepare('UPDATE sessions SET data = ? WHERE id = ?').run(JSON.stringify(updated), id);
    return updated;
  }
  async getSessionsByHost(hostId: string) {
    const rows = db.prepare('SELECT * FROM sessions').all() as any[];
    return rows.flatMap((row) => {
      try {
        const session = JSON.parse(row.data);
        const ownerId = session.hostId || session.userId || row.user_id;
        return ownerId === hostId ? [{ ...session, hostId: ownerId }] : [];
      } catch {
        return [];
      }
    });
  }
  async getActiveSessionByHost(hostId: string) {
    const timeValue = (value: any) => typeof value === "number"
      ? value
      : /^\d{10,}$/.test(String(value || "")) ? Number(value) : Date.parse(String(value || ""));
    return (await this.getSessionsByHost(hostId))
      .filter((session: any) => session.status === "active" || session.status === "paused")
      .sort((left: any, right: any) => timeValue(right.createdAt || right.startTime) - timeValue(left.createdAt || left.startTime))[0];
  }
  async getSessionByJoinCode(code: string) {
    const normalized = String(code).trim().toLocaleLowerCase();
    const rows = db.prepare("SELECT * FROM sessions").all() as any[];
    for (const row of rows) {
      try {
        const session = JSON.parse(row.data);
        const open = session.status === "active" || session.status === "paused";
        if (open && (String(session.joinCode || "").toLocaleLowerCase() === normalized || session.id === code)) {
          return { ...session, hostId: session.hostId || session.userId || row.user_id };
        }
      } catch {
        continue;
      }
    }
    return undefined;
  }
  async getSessionByHost(id: string, hostId: string) {
    const session = await this.getSession(id);
    return session && (session.hostId === hostId || session.userId === hostId) ? session : undefined;
  }
  async insertSubmission(sub: any) {
    const id = sub.id || randomUUID();
    db.prepare('INSERT INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)')
      .run(id, sub.userId, sub.sessionId, sub.timestamp || new Date().toISOString(), JSON.stringify(sub));
    return { ...sub, id };
  }
  async insertUniqueCheckin(sub: any) {
    const insert = db.transaction(() => {
      const existingRows = db.prepare("SELECT data FROM submissions WHERE session_id = ?").all(sub.sessionId) as Array<{ data: string }>;
      const duplicate = existingRows.map(row => JSON.parse(row.data)).find(row => row.participantId === sub.participantId);
      if (duplicate) return { duplicate: true, record: duplicate };
      const id = sub.id || randomUUID();
      const record = { ...sub, id };
      db.prepare("INSERT INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)")
        .run(id, sub.userId, sub.sessionId, sub.timestamp || new Date().toISOString(), JSON.stringify(record));
      return { duplicate: false, record };
    });
    return insert();
  }
  async getSubmissions(sessionId: string) {
    const rows = db.prepare('SELECT * FROM submissions WHERE session_id = ?').all(sessionId);
    return rows.map((r: any) => JSON.parse(r.data));
  }
  async getSubmission(id: string) {
    const row = db.prepare("SELECT data FROM submissions WHERE id = ?").get(id) as { data: string } | undefined;
    return row ? JSON.parse(row.data) : undefined;
  }
  async getAttendanceExceptions(sessionId: string, hostId: string) {
    const rows = db.prepare(
      "SELECT * FROM attendance_exceptions WHERE session_id = ? AND host_id = ? ORDER BY changed_at DESC"
    ).all(sessionId, hostId) as any[];
    return rows.map(row => ({
      id: row.id,
      sessionId: row.session_id,
      participantId: row.participant_id,
      participantName: row.participant_name,
      status: row.status,
      reason: row.reason,
      changedAt: row.changed_at,
      changedBy: row.changed_by,
      previousStatus: row.previous_status || undefined,
    }));
  }
  async saveAttendanceException(hostId: string, data: any, audit: any) {
    const save = db.transaction(() => {
      db.prepare(`
        INSERT INTO attendance_exceptions
          (id, host_id, session_id, participant_id, participant_name, status, reason, changed_at, changed_by, previous_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id, participant_id) DO UPDATE SET
          host_id = excluded.host_id,
          participant_name = excluded.participant_name,
          status = excluded.status,
          reason = excluded.reason,
          changed_at = excluded.changed_at,
          changed_by = excluded.changed_by,
          previous_status = excluded.previous_status
      `).run(
        data.id || randomUUID(), hostId, data.sessionId, data.participantId, data.participantName,
        data.status, data.reason, data.changedAt, data.changedBy, data.previousStatus || null,
      );
      db.prepare(`
        INSERT INTO attendance_audit
          (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
      `).run(
        audit.id || randomUUID(), hostId, data.sessionId, data.participantId,
        audit.previousStatus || "not_checked_in", data.status, data.reason, data.changedAt, data.changedBy,
      );
    });
    save();
    return (await this.getAttendanceExceptions(data.sessionId, hostId))
      .find((exception: any) => exception.participantId === data.participantId);
  }
  async getCorrectionRequests(sessionId: string, hostId: string) {
    const rows = db.prepare(
      "SELECT * FROM correction_requests WHERE session_id = ? AND host_id = ? ORDER BY submitted_at DESC"
    ).all(sessionId, hostId) as any[];
    return rows.map(row => ({
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || undefined,
      participantId: row.participant_id,
      participantName: row.participant_name,
      submittedByName: row.submitted_by_name || undefined,
      reason: row.reason,
      status: row.status,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at || undefined,
      reviewedBy: row.reviewed_by || undefined,
      reviewNote: row.review_note || undefined,
    }));
  }
  async getCorrectionRequest(id: string, hostId: string) {
    const row = db.prepare("SELECT * FROM correction_requests WHERE id = ? AND host_id = ?").get(id, hostId) as any;
    if (!row) return undefined;
    return {
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || undefined,
      participantId: row.participant_id,
      participantName: row.participant_name,
      submittedByName: row.submitted_by_name || undefined,
      reason: row.reason,
      status: row.status,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at || undefined,
      reviewedBy: row.reviewed_by || undefined,
      reviewNote: row.review_note || undefined,
    };
  }
  async createCorrectionRequest(hostId: string, data: any) {
    const id = data.id || randomUUID();
    db.prepare(`
      INSERT INTO correction_requests
        (id, host_id, session_id, checkin_id, participant_id, participant_name, submitted_by_name, reason, status, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(
      id,
      hostId,
      data.sessionId,
      data.checkinId || null,
      data.participantId,
      data.participantName,
      data.submittedByName || null,
      data.reason,
      data.submittedAt,
    );
    return (await this.getCorrectionRequests(data.sessionId, hostId)).find((request: any) => request.id === id);
  }
  async reviewCorrectionRequest(id: string, hostId: string, data: any, approvedException?: { data: any; audit: any }) {
    const review = db.transaction(() => {
      const result = db.prepare(`
        UPDATE correction_requests SET status = ?, reviewed_at = ?, reviewed_by = ?, review_note = ?
        WHERE id = ? AND host_id = ? AND status = 'pending'
      `).run(data.status, data.reviewedAt, data.reviewedBy, data.reviewNote || null, id, hostId);
      if (!result.changes) return undefined;

      if (approvedException) {
        const { data: exception, audit } = approvedException;
        db.prepare(`
          INSERT INTO attendance_exceptions
            (id, host_id, session_id, participant_id, participant_name, status, reason, changed_at, changed_by, previous_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(session_id, participant_id) DO UPDATE SET
            host_id = excluded.host_id,
            participant_name = excluded.participant_name,
            status = excluded.status,
            reason = excluded.reason,
            changed_at = excluded.changed_at,
            changed_by = excluded.changed_by,
            previous_status = excluded.previous_status
        `).run(
          exception.id || randomUUID(),
          hostId,
          exception.sessionId,
          exception.participantId,
          exception.participantName,
          exception.status,
          exception.reason,
          exception.changedAt,
          exception.changedBy,
          exception.previousStatus || null,
        );
        db.prepare(`
          INSERT INTO attendance_audit
            (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
          VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
        `).run(
          audit.id || randomUUID(),
          hostId,
          exception.sessionId,
          exception.participantId,
          audit.previousStatus,
          audit.status,
          audit.reason,
          audit.changedAt,
          audit.changedBy,
        );
      }

      const row = db.prepare("SELECT * FROM correction_requests WHERE id = ? AND host_id = ?").get(id, hostId) as any;
      return {
        id: row.id,
        sessionId: row.session_id,
        checkinId: row.checkin_id || undefined,
        participantId: row.participant_id,
        participantName: row.participant_name,
        submittedByName: row.submitted_by_name || undefined,
        reason: row.reason,
        status: row.status,
        submittedAt: row.submitted_at,
        reviewedAt: row.reviewed_at || undefined,
        reviewedBy: row.reviewed_by || undefined,
        reviewNote: row.review_note || undefined,
      };
    });
    return review();
  }
  async getAttendanceAudits(sessionId: string, hostId: string) {
    const rows = db.prepare(
      "SELECT * FROM attendance_audit WHERE session_id = ? AND host_id = ? ORDER BY changed_at DESC"
    ).all(sessionId, hostId) as any[];
    return rows.map(row => ({
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || "",
      participantId: row.participant_id || undefined,
      previousStatus: row.previous_status,
      status: row.status,
      reason: row.reason,
      changedAt: row.changed_at,
      changedBy: row.changed_by,
    }));
  }
  async createAttendanceAudit(hostId: string, data: any) {
    const id = data.id || randomUUID();
    db.prepare(`
      INSERT INTO attendance_audit
        (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, hostId, data.sessionId, data.checkinId || null, data.participantId || null,
      data.previousStatus, data.status, data.reason, data.changedAt, data.changedBy,
    );
    return { ...data, id };
  }
  async updateSubmission(id: string, updates: any, audit?: any) {
    const update = db.transaction(() => {
      const row = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id) as { data: string } | undefined;
      if (!row) return undefined;
      const updated = { ...JSON.parse(row.data), ...updates };
      db.prepare('UPDATE submissions SET data = ? WHERE id = ?').run(JSON.stringify(updated), id);
      if (audit) {
        db.prepare(`
          INSERT INTO attendance_audit
            (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          audit.id || randomUUID(),
          audit.hostId,
          audit.sessionId,
          audit.checkinId || id,
          audit.participantId || updated.participantId || null,
          audit.previousStatus,
          audit.status,
          audit.reason,
          audit.changedAt,
          audit.changedBy,
        );
      }
      return updated;
    });
    return update();
  }
  async updateUser(id: string, updates: any) {
    const user = await this.getUser(id);
    if (!user) return undefined;
    if (updates.password !== undefined) {
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(updates.password, id);
    }
    return { ...user, ...updates };
  }
  async upsertFaceProfile(profile: any) {
    const id = profile.id || profile.userId || randomUUID();
    db.prepare('INSERT OR REPLACE INTO faces (id, user_id, name, descriptors, enrollment_date, enrollment_count) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, profile.userId, profile.userName, JSON.stringify(profile.faceDescriptors), profile.enrollmentDate, profile.enrollmentCount);
    return { ...profile, id };
  }
  async getFaceProfileByUserId(userId: string) {
    const row = db.prepare('SELECT * FROM faces WHERE user_id = ?').get(userId) as { descriptors: string } | undefined;
    return row ? { ...row, faceDescriptors: JSON.parse(row.descriptors) } : undefined;
  }
  async searchFaceProfiles(query: string): Promise<any[]> {
    // Use KnoMiFACE face_identities table
    const rows = db.prepare('SELECT name, sample_count, created_at FROM face_identities WHERE name LIKE ?').all(`%${query}%`) as Array<{
      name: string;
      sample_count: string;
      created_at: string;
    }>;
    
    // Get the latest photo for each identity
    return rows.map(r => {
      const photoRow = db.prepare('SELECT photo FROM face_embeddings WHERE identity_name = ? AND photo IS NOT NULL ORDER BY captured_at DESC LIMIT 1').get(r.name) as { photo: string | null } | undefined;
      
      return {
        userId: r.name, // Use name as userId for KnoMiFACE
        userName: r.name,
        participantId: r.name,
        formData: { "Full Name": r.name },
        photo: photoRow?.photo || null,
        enrollmentDate: r.created_at,
        sampleCount: parseInt(r.sample_count, 10)
      };
    });
  }
  async searchUsers(query: string) {
    const rows = db.prepare('SELECT * FROM users WHERE username LIKE ?').all(`%${query}%`);
    return rows.map((r: any) => ({ id: r.id, username: r.username }));
  }
  async verifyFace(descriptor: number[], opts?: { expectedUserId?: string; expectedParticipantId?: string }) {
    // Implement as needed (face matching logic)
    // This is a stub implementation - real face verification would use face-api.js or similar
    return { 
      verified: false,
      confidence: 0,
      distance: 1,
      message: 'Face verification not implemented',
      userId: undefined,
      userName: undefined
    };
  }
  async deleteFaceProfile(userId: string) {
    db.prepare('DELETE FROM faces WHERE user_id = ?').run(userId);
    return true;
  }
  async getCooldown(userId: string) {
    const COOLDOWN_DURATION_MS = 60000; // 60 seconds
    const row = db.prepare('SELECT timestamp FROM cooldowns WHERE user_id = ?').get(userId) as { timestamp: number } | undefined;
    
    if (!row) {
      return null;
    }
    
    const elapsed = Date.now() - row.timestamp;
    const remainingMs = COOLDOWN_DURATION_MS - elapsed;
    
    if (remainingMs <= 0) {
      // Cooldown expired, clean it up
      db.prepare('DELETE FROM cooldowns WHERE user_id = ?').run(userId);
      return null;
    }
    
    return {
      timestamp: row.timestamp,
      remainingMs
    };
  }
  async setCooldown(userId: string) {
    const timestamp = Date.now();
    db.prepare('INSERT OR REPLACE INTO cooldowns (user_id, timestamp) VALUES (?, ?)').run(userId, timestamp);
  }
  async clearCooldown(userId: string) {
    db.prepare('DELETE FROM cooldowns WHERE user_id = ?').run(userId);
  }
  async getActiveSession() {
    const allRows = db.prepare('SELECT * FROM sessions ORDER BY timestamp DESC').all() as Array<{ id: string; user_id: string; data: string }>;
    
    for (const row of allRows) {
      try {
        const session = JSON.parse(row.data);
        if (session.status === 'active' || session.status === 'paused') {
          return { ...session, hostId: session.hostId || session.userId || row.user_id };
        }
      } catch {
        continue;
      }
    }
    return undefined;
  }
  async setActiveSession(session: any) {
    if (session) {
      const existing = await this.getSession(session.id);
      if (existing) {
        await this.updateSession(session.id, session);
      } else {
        await this.insertSession({ ...session, userId: session.hostId, timestamp: new Date().toISOString() });
      }
    }
  }

  private classFromRow(row: any) {
    return {
      id: row.id,
      hostId: row.host_id,
      name: row.name,
      description: row.description || "",
      location: row.location || "",
      createdAt: row.created_at,
      archived: Boolean(row.archived),
    };
  }
  async clearActiveSession(sessionId: string) {
    const session = await this.getSession(sessionId);
    if (session) {
      await this.updateSession(sessionId, { ...session, status: 'completed', stoppedAt: Date.now() });
    }
  }

  async deleteSession(sessionId: string) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
  }

  // --- KnoMiFACE Identity Management ---
  async saveFaceEmbedding(name: string, embedding: number[], photo?: string): Promise<{ success: boolean; sampleCount: number; ready: boolean }> {
    const capturedAt = new Date().toISOString();
    const embeddingId = randomUUID();
    
    // Save individual embedding
    db.prepare('INSERT INTO face_embeddings (id, identity_name, embedding, photo, captured_at) VALUES (?, ?, ?, ?, ?)')
      .run(embeddingId, name, JSON.stringify(embedding), photo || null, capturedAt);
    
    // Get all embeddings for this identity to calculate centroid
    const rows = db.prepare('SELECT embedding FROM face_embeddings WHERE identity_name = ?').all(name) as Array<{ embedding: string }>;
    const embeddings = rows.map(r => JSON.parse(r.embedding));
    
    // Calculate centroid (average of all embeddings)
    const centroid = this.calculateCentroid(embeddings);
    const sampleCount = embeddings.length;
    const updatedAt = new Date().toISOString();
    
    // Update or insert identity with centroid
    db.prepare(`INSERT OR REPLACE INTO face_identities 
      (name, centroid, sample_count, created_at, updated_at) 
      VALUES (?, ?, ?, COALESCE((SELECT created_at FROM face_identities WHERE name = ?), ?), ?)`)
      .run(name, JSON.stringify(centroid), String(sampleCount), name, capturedAt, updatedAt);
    
    return {
      success: true,
      sampleCount,
      ready: sampleCount >= 3 // Ready if 3+ samples
    };
  }

  async getAllFaceIdentities(): Promise<Array<{ name: string; centroid: number[]; sampleCount: number; createdAt: string }>> {
    const rows = db.prepare('SELECT name, centroid, sample_count, created_at FROM face_identities').all() as Array<{
      name: string;
      centroid: string;
      sample_count: string;
      created_at: string;
    }>;
    return rows.map(r => ({
      name: r.name,
      centroid: JSON.parse(r.centroid),
      sampleCount: parseInt(r.sample_count, 10),
      createdAt: r.created_at
    }));
  }

  async getFaceEmbeddingsForIdentity(name: string): Promise<Array<{ embedding: number[]; capturedAt: string; photo?: string }>> {
    const rows = db.prepare('SELECT embedding, captured_at, photo FROM face_embeddings WHERE identity_name = ?').all(name) as Array<{
      embedding: string;
      captured_at: string;
      photo: string | null;
    }>;
    return rows.map(r => ({
      embedding: JSON.parse(r.embedding),
      capturedAt: r.captured_at,
      photo: r.photo || undefined
    }));
  }

  async deleteFaceIdentity(name: string): Promise<boolean> {
    // Delete all embeddings for this identity
    db.prepare('DELETE FROM face_embeddings WHERE identity_name = ?').run(name);
    // Delete the identity
    db.prepare('DELETE FROM face_identities WHERE name = ?').run(name);
    return true;
  }

  // --- Session Attendance (Face-based) ---
  async recordAttendance(sessionId: string, identityName: string, confidence: number, status: string = 'present'): Promise<void> {
    const detectedAt = new Date().toISOString();
    const id = randomUUID();
    
    // Check if we already have an entry for this session+identity
    const existing = db.prepare('SELECT id, detection_count FROM session_attendance WHERE session_id = ? AND identity_name = ?').get(sessionId, identityName) as { id: string; detection_count: string } | undefined;
    
    if (existing) {
      // Update existing entry
      const newCount = parseInt(existing.detection_count, 10) + 1;
      db.prepare('UPDATE session_attendance SET detection_count = ?, confidence = ?, detected_at = ?, status = ? WHERE id = ?')
        .run(String(newCount), String(confidence), detectedAt, status, existing.id);
    } else {
      // Create new entry
      db.prepare('INSERT INTO session_attendance (id, session_id, identity_name, confidence, detected_at, detection_count, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(id, sessionId, identityName, String(confidence), detectedAt, '1', status);
    }
  }

  async getSessionAttendance(sessionId: string): Promise<Array<{ identityName: string; confidence: number; detectedAt: string; detectionCount: number; status: string }>> {
    const rows = db.prepare('SELECT identity_name, confidence, detected_at, detection_count, status FROM session_attendance WHERE session_id = ? ORDER BY detected_at DESC').all(sessionId) as Array<{
      identity_name: string;
      confidence: string;
      detected_at: string;
      detection_count: string;
      status: string;
    }>;
    return rows.map(r => ({
      identityName: r.identity_name,
      confidence: parseFloat(r.confidence),
      detectedAt: r.detected_at,
      detectionCount: parseInt(r.detection_count, 10),
      status: r.status
    }));
  }

  async clearSessionAttendance(sessionId: string): Promise<void> {
    db.prepare('DELETE FROM session_attendance WHERE session_id = ?').run(sessionId);
  }

  // Helper: Calculate centroid (average of embeddings)
  private calculateCentroid(embeddings: number[][]): number[] {
    if (embeddings.length === 0) {
      throw new Error('Cannot calculate centroid of empty embeddings array');
    }

    const dimension = embeddings[0].length;
    const centroid: number[] = new Array(dimension).fill(0);

    for (const embedding of embeddings) {
      for (let i = 0; i < dimension; i++) {
        centroid[i] += embedding[i];
      }
    }

    for (let i = 0; i < dimension; i++) {
      centroid[i] /= embeddings.length;
    }

    return centroid;
  }
}
