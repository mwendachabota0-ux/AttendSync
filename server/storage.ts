import { InsertUser, User } from "@shared/schema-sqlite";
import { SQLiteStorage } from "./sqlite-storage";
import { SupabaseStorage } from "./supabase-storage";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  // --- Sessions ---
  insertSession(session: any): Promise<any>;
  getSession(id: string): Promise<any>;
  updateSession(id: string, updates: any): Promise<any>;
  getSessionsByHost(hostId: string): Promise<any[]>;
  // --- Submissions ---
  insertSubmission(sub: any): Promise<any>;
  getSubmissions(sessionId: string): Promise<any[]>;
  updateSubmission(id: string, updates: any): Promise<any>;
  // --- Chat ---
  insertChatMessage(msg: any): Promise<any>;
  getChatMessages(sessionId: string): Promise<any[]>;
  // --- User Face Encodings (for face recognition) ---
  updateUser(id: string, updates: any): Promise<User | undefined>;

  upsertFaceProfile(profile: any): Promise<any>;
  getFaceProfileByUserId(userId: string): Promise<any | undefined>;
  searchFaceProfiles(query: string): Promise<any[]>;
  searchUsers(query: string): Promise<any[]>;
  verifyFace(descriptor: number[], opts?: { expectedUserId?: string; expectedParticipantId?: string }): Promise<{
    verified: boolean;
    confidence?: number;
    distance?: number;
    message?: string;
    userId?: string;
    userName?: string;
  }>;
  deleteFaceProfile(userId: string): Promise<boolean>;
  // --- Face Verification Cooldown (persistent) ---
  getCooldown(userId: string): Promise<{ timestamp: number; remainingMs: number } | null>;
  setCooldown(userId: string): Promise<void>;
  clearCooldown(userId: string): Promise<void>;
  // --- Active Session Management ---
  getActiveSession(): Promise<any | undefined>;
  setActiveSession(session: any): Promise<void>;
  clearActiveSession(sessionId: string): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
  // --- KnoMiFACE Identity Management ---
  saveFaceEmbedding(name: string, embedding: number[], photo?: string): Promise<{ success: boolean; sampleCount: number; ready: boolean }>;
  getAllFaceIdentities(): Promise<Array<{ name: string; centroid: number[]; sampleCount: number; createdAt: string }>>;
  getFaceEmbeddingsForIdentity(name: string): Promise<Array<{ embedding: number[]; capturedAt: string; photo?: string }>>;
  deleteFaceIdentity(name: string): Promise<boolean>;
  
  // --- Session Attendance (Face-based) ---
  recordAttendance(sessionId: string, identityName: string, confidence: number, status?: string): Promise<void>;
  getSessionAttendance(sessionId: string): Promise<Array<{ identityName: string; confidence: number; detectedAt: string; detectionCount: number; status: string }>>;
  clearSessionAttendance(sessionId: string): Promise<void>;
}

// Use Supabase if credentials are available, otherwise fallback to SQLite
const useSupabase = process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY;

let storage: IStorage;

if (useSupabase) {
  console.log('✅ Using Supabase cloud storage');
  storage = new SupabaseStorage() as any;
} else {
  console.log('ℹ️  Using SQLite local storage (set Supabase credentials to use cloud)');
  storage = new SQLiteStorage();
}

export { storage };
