import { InsertUser, User } from "@shared/schema";
import { FileStorage } from "./file-storage";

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
  verifyFace(descriptor: number[], opts?: { expectedUserId?: string; expectedParticipantId?: string }): Promise<any>;
  deleteFaceProfile(userId: string): Promise<boolean>;
  // --- Face Verification Cooldown (persistent) ---
  getCooldown(userId: string): Promise<{ timestamp: number; remainingMs: number } | null>;
  setCooldown(userId: string): Promise<void>;
  clearCooldown(userId: string): Promise<void>;
}

// FileStorage implements IStorage for offline/local use
export const storage = new FileStorage();
