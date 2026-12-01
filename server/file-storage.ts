import { randomUUID } from "crypto";
import { IStorage } from "./storage";
import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");
const CHAT_FILE = path.join(DATA_DIR, "chat.json");
const FACES_FILE = path.join(DATA_DIR, "faces.json");
const COOLDOWN_FILE = path.join(DATA_DIR, "cooldowns.json");

async function ensureDataFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  for (const file of [USERS_FILE, SESSIONS_FILE, SUBMISSIONS_FILE, CHAT_FILE, FACES_FILE, COOLDOWN_FILE]) {
    try { await fs.access(file); } catch { await fs.writeFile(file, file === COOLDOWN_FILE ? "{}" : "[]"); }
  }
}

async function readJson(file: string) {
  await ensureDataFiles();
  try {
    const data = await fs.readFile(file, "utf-8");
    if (!data || data.trim() === "") {
      return file === COOLDOWN_FILE ? {} : [];
    }
    return JSON.parse(data);
  } catch (error: any) {
    console.error(`Error reading ${file}:`, error.message);
    // If file is corrupted, reset it
    if (error instanceof SyntaxError) {
      console.log(`Resetting corrupted file: ${file}`);
      const defaultContent = file === COOLDOWN_FILE ? "{}" : "[]";
      await fs.writeFile(file, defaultContent, "utf-8");
      return file === COOLDOWN_FILE ? {} : [];
    }
    throw error;
  }
}
async function writeJson(file: string, data: any) {
  try {
    const jsonStr = JSON.stringify(data, null, 2);
    await fs.writeFile(file, jsonStr, "utf-8");
    console.log(`✅ Successfully wrote ${data.length || Object.keys(data).length} items to ${file}`);
  } catch (error) {
    console.error(`❌ Failed to write to ${file}:`, error);
    throw error;
  }
}

export class FileStorage implements IStorage {
  async createUser(user: any) {
    const users = await readJson(USERS_FILE);
    const newUser = { ...user, id: randomUUID() };
    users.push(newUser);
    await writeJson(USERS_FILE, users);
    return newUser;
  }
  async getUser(id: string) {
    const users = await readJson(USERS_FILE);
    return users.find((u: any) => u.id === id);
  }
  async getUserByUsername(username: string) {
    const users = await readJson(USERS_FILE);
    return users.find((u: any) => u.username === username);
  }
  
  async searchUsers(query: string) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    
    const faces = await readJson(FACES_FILE);
    console.log(`🔍 Searching faces database for "${q}". Total faces: ${faces.length}`);
    
    const results = faces
      .filter((p: any) => {
        const name = String(p.userName || p.name || "").toLowerCase();
        const registrationId = String(p.registrationId || p.participantId || "").toLowerCase();
        const email = String(p.email || "").toLowerCase();
        
        // Debug logging
        if (name || registrationId || email) {
          console.log(`  Checking: name="${name}", regId="${registrationId}", email="${email}"`);
        }
        
        if (name && name.includes(q)) {
          console.log(`  ✓ Matched by name: ${name}`);
          return true;
        }
        if (registrationId && registrationId.includes(q)) {
          console.log(`  ✓ Matched by regId: ${registrationId}`);
          return true;
        }
        if (email && email.includes(q)) {
          console.log(`  ✓ Matched by email: ${email}`);
          return true;
        }
        
        // Also search in form data if available
        if (p.formData && typeof p.formData === "object") {
          const formDataMatch = Object.values(p.formData).some((val: any) => 
            String(val).toLowerCase().includes(q)
          );
          if (formDataMatch) {
            console.log(`  ✓ Matched in formData`);
            return true;
          }
        }
        return false;
      })
      .map((p: any) => ({
        id: p.userId,
        name: p.userName || p.name,
        email: p.email,
        registrationId: p.registrationId || p.participantId,
        enrolledFaceCount: Array.isArray(p.faceDescriptors) 
          ? p.faceDescriptors.length 
          : Array.isArray(p.faceEncodings) 
          ? p.faceEncodings.length 
          : 0,
      }));
    
    console.log(`  Found ${results.length} matching users`);
    return results;
  }
  
  async updateUser(id: string, updates: any) {
    const users = await readJson(USERS_FILE);
    const idx = users.findIndex((u: any) => u.id === id);
    if (idx === -1) return undefined;
    users[idx] = { ...users[idx], ...updates };
    await writeJson(USERS_FILE, users);
    return users[idx];
  }
  async insertSession(session: any) {
    const sessions = await readJson(SESSIONS_FILE);
    const newSession = { ...session, id: randomUUID() };
    sessions.push(newSession);
    await writeJson(SESSIONS_FILE, sessions);
    return newSession;
  }
  async getSession(id: string) {
    const sessions = await readJson(SESSIONS_FILE);
    return sessions.find((s: any) => s.id === id);
  }
  async updateSession(id: string, updates: any) {
    const sessions = await readJson(SESSIONS_FILE);
    const idx = sessions.findIndex((s: any) => s.id === id);
    if (idx === -1) return undefined;
    sessions[idx] = { ...sessions[idx], ...updates };
    await writeJson(SESSIONS_FILE, sessions);
    return sessions[idx];
  }
  async getSessionsByHost(hostId: string) {
    const sessions = await readJson(SESSIONS_FILE);
    return sessions.filter((s: any) => s.hostId === hostId);
  }
  async insertSubmission(sub: any) {
    const submissions = await readJson(SUBMISSIONS_FILE);
    const newSub = { ...sub, id: randomUUID() };
    submissions.push(newSub);
    await writeJson(SUBMISSIONS_FILE, submissions);
    return newSub;
  }
  async getSubmissions(sessionId: string) {
    const submissions = await readJson(SUBMISSIONS_FILE);
    return submissions.filter((s: any) => s.sessionId === sessionId);
  }
  async updateSubmission(id: string, updates: any) {
    const submissions = await readJson(SUBMISSIONS_FILE);
    const idx = submissions.findIndex((s: any) => s.id === id);
    if (idx === -1) return undefined;
    submissions[idx] = { ...submissions[idx], ...updates };
    await writeJson(SUBMISSIONS_FILE, submissions);
    return submissions[idx];
  }
  async insertChatMessage(msg: any) {
    const chat = await readJson(CHAT_FILE);
    const newMsg = { ...msg, id: randomUUID() };
    chat.push(newMsg);
    await writeJson(CHAT_FILE, chat);
    return newMsg;
  }
  async getChatMessages(sessionId: string) {
    const chat = await readJson(CHAT_FILE);
    return chat.filter((m: any) => m.sessionId === sessionId);
  }

  async upsertFaceProfile(profile: any) {
    const faces = await readJson(FACES_FILE);
    const idx = faces.findIndex((p: any) => p.userId === profile.userId);
    const now = new Date().toISOString();

    const normalized = {
      ...profile,
      updatedAt: now,
      createdAt: profile.createdAt || now,
    };

    if (idx === -1) {
      faces.push(normalized);
    } else {
      faces[idx] = { ...faces[idx], ...normalized };
    }

    await writeJson(FACES_FILE, faces);
    return normalized;
  }

  async getFaceProfileByUserId(userId: string) {
    const faces = await readJson(FACES_FILE);
    return faces.find((p: any) => p.userId === userId);
  }

  async searchFaceProfiles(query: string) {
    const q = String(query || "").trim().toLowerCase();
    const faces = await readJson(FACES_FILE);
    if (!q) return [];
    return faces.filter((p: any) => {
      const name = String(p.userName || p.name || "").toLowerCase();
      const participantId = String(p.participantId || "").toLowerCase();
      if (participantId && participantId.includes(q)) return true;
      if (name && name.includes(q)) return true;
      if (p.formData && typeof p.formData === "object") {
        return Object.values(p.formData).some((val: any) => String(val).toLowerCase().includes(q));
      }
      return false;
    });
  }

  async deleteFaceProfile(userId: string): Promise<boolean> {
    const faces = await readJson(FACES_FILE);
    const idx = faces.findIndex((p: any) => p.userId === userId);
    if (idx === -1) return false;
    faces.splice(idx, 1);
    await writeJson(FACES_FILE, faces);
    return true;
  }

  async verifyFace(descriptor: number[], opts?: { expectedUserId?: string; expectedParticipantId?: string }) {
    const threshold = 0.6; // Threshold for face recognition accuracy (lower distance = better match)
    const faces = await readJson(FACES_FILE);
    const expectedUserId = opts?.expectedUserId;
    const expectedParticipantId = opts?.expectedParticipantId;

    const candidates = faces.filter((p: any) => {
      if (expectedUserId && p.userId !== expectedUserId) return false;
      if (expectedParticipantId && p.participantId !== expectedParticipantId) return false;
      return true;
    });

    if (!descriptor || !Array.isArray(descriptor) || descriptor.length === 0) {
      return { verified: false, confidence: 0, message: "Invalid descriptor" };
    }

    if (!candidates.length) {
      return { verified: false, confidence: 0, message: "No enrolled faces found" };
    }

    const euclideanDistance = (a: number[], b: number[]) => {
      const len = Math.min(a.length, b.length);
      let sum = 0;
      for (let i = 0; i < len; i++) {
        const d = a[i] - b[i];
        sum += d * d;
      }
      return Math.sqrt(sum);
    };

    let best: any = null;
    let bestDistance = Infinity;

    for (const p of candidates) {
      const encodings: any[] = Array.isArray(p.faceDescriptors)
        ? p.faceDescriptors
        : Array.isArray(p.faceEncodings)
        ? p.faceEncodings
        : [];

      console.log(`Checking profile ${p.userId} with ${encodings.length} encodings`);

      for (const enc of encodings) {
        if (!Array.isArray(enc)) continue;
        const dist = euclideanDistance(descriptor, enc);
        console.log(`  - Distance to encoding: ${dist.toFixed(4)}`);
        if (dist < bestDistance) {
          bestDistance = dist;
          best = p;
        }
      }
    }

    if (!best || bestDistance === Infinity) {
      return { verified: false, confidence: 0, message: "No match" };
    }

    const confidence = Math.max(0, 1 - bestDistance);
    const verified = bestDistance <= threshold;

    console.log(`Final verification: distance=${bestDistance.toFixed(4)}, confidence=${confidence.toFixed(4)}, verified=${verified}, threshold=${threshold}`);

    return {
      verified,
      distance: bestDistance,
      confidence,
      userId: best.userId,
      userName: best.userName || best.name,
      participantId: best.participantId,
      formData: best.formData,
      photo: best.photo,
    };
  }

  // Cooldown management for face verification
  async getCooldown(userId: string): Promise<{ timestamp: number; remainingMs: number } | null> {
    const cooldowns = await readJson(COOLDOWN_FILE);
    const lastVerified = cooldowns[userId];
    
    if (!lastVerified) return null;
    
    const now = Date.now();
    const COOLDOWN_DURATION_MS = 60000; // 60 seconds
    const elapsedMs = now - lastVerified;
    const remainingMs = COOLDOWN_DURATION_MS - elapsedMs;
    
    if (remainingMs > 0) {
      return { timestamp: lastVerified, remainingMs };
    }
    
    // Cooldown expired, clean it up
    delete cooldowns[userId];
    await writeJson(COOLDOWN_FILE, cooldowns);
    return null;
  }

  async setCooldown(userId: string): Promise<void> {
    const cooldowns = await readJson(COOLDOWN_FILE);
    cooldowns[userId] = Date.now();
    
    // Clean up expired cooldowns (older than 2 hours)
    const now = Date.now();
    const MAX_COOLDOWN_AGE_MS = 2 * 60 * 60 * 1000;
    for (const [id, timestamp] of Object.entries(cooldowns)) {
      if (now - (timestamp as number) > MAX_COOLDOWN_AGE_MS) {
        delete cooldowns[id];
      }
    }
    
    await writeJson(COOLDOWN_FILE, cooldowns);
  }

  async clearCooldown(userId: string): Promise<void> {
    const cooldowns = await readJson(COOLDOWN_FILE);
    delete cooldowns[userId];
    await writeJson(COOLDOWN_FILE, cooldowns);
  }
}
