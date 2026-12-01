import { z } from "zod";

// SQLite Schema Definitions
export interface User {
  id: string;
  username: string;
  password?: string;
  faceEncoding?: string | null;
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  timestamp: string;
  data: string; // JSON stringified session data
}

export interface Submission {
  id: string;
  userId: string;
  sessionId: string;
  timestamp: string;
  data: string; // JSON stringified submission data
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  senderId: string;
  senderName: string;
  content: string;
  timestamp: string;
}

export interface FaceProfile {
  id: string;
  userId: string;
  name: string;
  descriptors: string; // JSON stringified face descriptors
  enrollmentDate: string;
  enrollmentCount: number;
}

// Zod schemas for validation
export const insertUserSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const insertSessionSchema = z.object({
  userId: z.string(),
  data: z.any(),
});

export const insertSubmissionSchema = z.object({
  userId: z.string(),
  sessionId: z.string(),
  data: z.any(),
});

export const insertChatMessageSchema = z.object({
  sessionId: z.string(),
  senderId: z.string(),
  senderName: z.string(),
  content: z.string(),
});

export const insertFaceProfileSchema = z.object({
  userId: z.string(),
  name: z.string(),
  descriptors: z.array(z.number()),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type InsertSubmission = z.infer<typeof insertSubmissionSchema>;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type InsertFaceProfile = z.infer<typeof insertFaceProfileSchema>;
