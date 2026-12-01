import { sql } from "drizzle-orm";
import { pgTable, text, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  faceEncoding: text("face_encoding"), // JSON stringified array of face encodings
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// --- Sessions Table ---
export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  hostId: varchar("host_id").notNull(),
  hostName: text("host_name").notNull(),
  status: text("status").notNull(), // active | closed | paused
  formSchema: text("form_schema").notNull(), // JSON stringified
  connectedClients: text("connected_clients").notNull().default(sql`'[]'`), // JSON stringified array
  startTime: text("start_time"),
  lateThreshold: text("late_threshold"),
  requireProfilePicture: text("require_profile_picture"),
  allowAvatars: text("allow_avatars"),
});

// --- Submissions Table ---
export const submissions = pgTable("submissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull(),
  clientId: varchar("client_id").notNull(),
  clientName: text("client_name").notNull(),
  timestamp: text("timestamp").notNull(),
  data: text("data").notNull(), // JSON stringified
  photo: text("photo"),
  faceVerified: text("face_verified"),
  status: text("status"), // present | late
  manualOverride: text("manual_override"),
});

// --- Chat Messages Table ---
export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull(),
  senderId: varchar("sender_id").notNull(),
  senderName: text("sender_name").notNull(),
  senderPhoto: text("sender_photo"),
  content: text("content").notNull(),
  timestamp: text("timestamp").notNull(),
});


// --- Registered Faces Table (Face Encodings for Privacy) ---
export const registeredFaces = pgTable("registered_faces", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().unique(),
  faceEncodings: text("face_encodings").notNull(), // JSON stringified array of face encodings
  enrollmentDate: text("enrollment_date").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// --- KnoMiFACE Identity Table (Centroids) ---
export const faceIdentities = pgTable("face_identities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(), // Person's name
  centroid: text("centroid").notNull(), // 128-number vector JSON (average of all embeddings)
  sampleCount: text("sample_count").notNull().default("0"), // How many photos used
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// --- KnoMiFACE Embeddings Table (Individual Face Photos) ---
export const faceEmbeddings = pgTable("face_embeddings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  identityName: text("identity_name").notNull(), // Links to face_identities.name
  embedding: text("embedding").notNull(), // Single 128-number fingerprint JSON
  photo: text("photo"), // Base64 image data (optional)
  capturedAt: text("captured_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// --- Session Attendance Tracking (Face-based presence) ---
export const sessionAttendance = pgTable("session_attendance", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull(),
  identityName: text("identity_name").notNull(), // Who was detected
  confidence: text("confidence").notNull(), // Match confidence score
  detectedAt: text("detected_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  detectionCount: text("detection_count").notNull().default("1"), // How many times seen
  status: text("status").notNull().default("present"), // present | absent | uncertain
});
