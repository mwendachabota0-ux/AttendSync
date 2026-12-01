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
  async createUser(user: any) {
    const id = user.id || randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare('INSERT INTO users (id, username, password, created_at) VALUES (?, ?, ?, ?)')
      .run(id, user.username, user.password, createdAt);
    return { id, username: user.username, faceEncoding: null, createdAt };
  }
  async insertSession(session: any) {
    const id = session.id || randomUUID();
    db.prepare('INSERT INTO sessions (id, user_id, timestamp, data) VALUES (?, ?, ?, ?)')
      .run(id, session.userId, session.timestamp || new Date().toISOString(), JSON.stringify(session));
    return { ...session, id };
  }
  async getSession(id: string) {
    const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as { data: string } | undefined;
    return row ? JSON.parse(row.data) : undefined;
  }
  async updateSession(id: string, updates: any) {
    const session = await this.getSession(id);
    if (!session) return undefined;
    const updated = { ...session, ...updates };
    db.prepare('UPDATE sessions SET data = ? WHERE id = ?').run(JSON.stringify(updated), id);
    return updated;
  }
  async getSessionsByHost(hostId: string) {
    const rows = db.prepare('SELECT * FROM sessions WHERE user_id = ?').all(hostId);
    return rows.map((r: any) => JSON.parse(r.data));
  }
  async insertSubmission(sub: any) {
    const id = sub.id || randomUUID();
    db.prepare('INSERT INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)')
      .run(id, sub.userId, sub.sessionId, sub.timestamp || new Date().toISOString(), JSON.stringify(sub));
    return { ...sub, id };
  }
  async getSubmissions(sessionId: string) {
    const rows = db.prepare('SELECT * FROM submissions WHERE session_id = ?').all(sessionId);
    return rows.map((r: any) => JSON.parse(r.data));
  }
  async updateSubmission(id: string, updates: any) {
    const row = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id) as { data: string } | undefined;
    if (!row) return undefined;
    const updated = { ...JSON.parse(row.data), ...updates };
    db.prepare('UPDATE submissions SET data = ? WHERE id = ?').run(JSON.stringify(updated), id);
    return updated;
  }
  async insertChatMessage(msg: any) {
    const id = msg.id || randomUUID();
    db.prepare('INSERT INTO chat_messages (id, session_id, sender_id, sender_name, content, timestamp) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, msg.sessionId, msg.senderId, msg.senderName, msg.content, msg.timestamp || new Date().toISOString());
    return { ...msg, id };
  }
  async getChatMessages(sessionId: string) {
    const rows = db.prepare('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY timestamp ASC').all(sessionId);
    return rows.map((r: any) => ({
      id: r.id,
      sessionId: r.session_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderPhoto: null,
      content: r.content,
      timestamp: r.timestamp
    }));
  }
  async updateUser(id: string, updates: any) {
    // Implement as needed
    return undefined;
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
    console.log("🔍 Searching for active session in database...");
    
    // Get all sessions and filter in memory for more reliable results
    const allRows = db.prepare('SELECT * FROM sessions ORDER BY timestamp DESC').all() as { id: string; data: string }[];
    console.log(`Found ${allRows.length} total sessions in database`);
    
    for (const row of allRows) {
      try {
        const session = JSON.parse(row.data);
        console.log(`Session ${session.id}: status=${session.status}`);
        
        // Return active, paused, or completed sessions (completed sessions are the most recently stopped)
        if (session.status === 'active' || session.status === 'paused' || session.status === 'completed') {
          console.log(`✅ Found ${session.status} session:`, session.id);
          return session;
        }
      } catch (err) {
        console.error(`Failed to parse session ${row.id}:`, err);
      }
    }
    
    console.log("❌ No active, paused, or completed session found");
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
