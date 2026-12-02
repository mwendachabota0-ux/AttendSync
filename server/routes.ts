import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { requireAuth, issueToken } from "./auth";
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import { networkInterfaces } from "os";
import { wss } from "./index";
import { readFileSync } from "fs";
import { join } from "path";
import { z } from "zod";
import * as XLSX from "xlsx";
import { registerCoreRoutes } from "./core-routes";

// Helper: Get Local IP Address
const getLocalIpAddress = () => {
  const interfaces = networkInterfaces();
  let localIp = "127.0.0.1";
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal && iface.address.startsWith("192.168")) {
        localIp = iface.address;
        break;
      }
      // Also allow 10.x.x.x and 172.16.x.x - 172.31.x.x
      if (iface.family === "IPv4" && !iface.internal &&
        (/^10\./.test(iface.address) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(iface.address))) {
        localIp = iface.address;
        break;
      }
    }
  }
  return localIp;
};

// In-memory session store (synced from client's localStorage)
const activeSession: { data: any | null; lastUpdate: number } = {
  data: null,
  lastUpdate: 0
};

// Cooldown duration constant
const COOLDOWN_DURATION_MS = 60000; // 60 seconds

const classInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional().default(""),
  location: z.string().max(160).optional().default(""),
  createdAt: z.string().datetime().optional(),
});
const participantInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  identifier: z.string().trim().max(120).optional().default(""),
  email: z.union([z.string().email(), z.literal("")]).optional(),
});
const sessionInputSchema = z.object({
  classId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(120),
  startTime: z.union([z.number(), z.string().min(1)]),
  lateThreshold: z.coerce.number().min(0).max(720),
});
const checkinInputSchema = z.object({
  sessionId: z.string().min(1),
  clientName: z.string().trim().min(1).max(120),
  participantId: z.string().optional(),
  data: z.record(z.unknown()).optional(),
});
const exceptionInputSchema = z.object({
  participantId: z.string().min(1),
  status: z.enum(["absent", "excused"]),
  reason: z.string().trim().min(1).max(500),
});
const correctionRequestInputSchema = z.object({
  sessionId: z.string().min(1),
  checkinId: z.string().min(1).optional(),
  participantName: z.string().trim().min(1).max(120).optional(),
  identifier: z.string().trim().max(120).optional().default(""),
  submittedByName: z.string().trim().max(120).optional().default(""),
  reason: z.string().trim().min(1).max(1000),
}).refine(data => Boolean(data.checkinId || data.participantName), {
  path: ["participantName"],
  message: "Choose a check-in or enter the participant's name.",
});

function parseTimestamp(value: number | string) {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (/^\d{10,}$/.test(value)) return Number(value);
  return Date.parse(value);
}

function computedCheckinStatus(checkin: any, session: any): "present" | "late" {
  if (checkin.manualOverride) return checkin.status === "late" ? "late" : "present";
  const checkedInAt = parseTimestamp(checkin.timestamp);
  const startsAt = parseTimestamp(session.startTime);
  const graceMinutes = Number(session.lateThreshold);
  return Number.isFinite(checkedInAt) && Number.isFinite(startsAt) &&
    checkedInAt > startsAt + Math.max(0, graceMinutes || 0) * 60_000 ? "late" : "present";
}

function requestUser(req: Request): { id: string; username: string } | undefined {
  const user = (req as any).user;
  return user?.id ? { id: String(user.id), username: String(user.username || "Organizer") } : undefined;
}

function publicSession(session: any) {
  if (!session) return null;
  return {
    id: session.id,
    classId: session.classId,
    className: session.className,
    title: session.title,
    startTime: session.startTime,
    lateThreshold: session.lateThreshold,
    status: session.status,
    announcement: session.announcement || "",
    createdAt: session.createdAt,
  };
}

function makeJoinCode() {
  return randomBytes(4).toString("hex").toUpperCase();
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${digest}`;
}

function safeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyPassword(stored: string, provided: string) {
  const [scheme, salt, digest] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !digest) return safeStringEqual(stored, provided);
  const expected = Buffer.from(digest, "hex");
  const actual = scryptSync(provided, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Broadcast to all connected WebSocket clients
export function broadcastToClients(event: string, data: any) {
  if (!wss) return;
  
  const message = JSON.stringify({ event, data });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) { // 1 = OPEN
      client.send(message);
    }
  });
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Keep biometric collection and matching unavailable until consent, retention,
  // and real-device validation policies are settled. Stored legacy records remain untouched.
  app.use("/api/face", (_req, res) => {
    res.status(410).json({ error: "Face matching is not available. Use the account-free check-in flow instead." });
  });
  app.post("/api/search-user", (_req, res) => {
    res.status(410).json({ error: "Face-based attendee search is not available. Use the class roster check-in flow instead." });
  });
  registerCoreRoutes(app);

  // Get server info (IP address and port) for generating correct share links
  app.get("/api/server-info", (req: Request, res: Response) => {
    const port = parseInt(process.env.PORT || "3001", 10);
    const serverIp = getLocalIpAddress();
    // Determine if using HTTPS (certificates exist)
    let protocol = "http";
    try {
      const certPath = join(process.cwd(), "cert.pem");
      const keyPath = join(process.cwd(), "key.pem");
      readFileSync(certPath);
      readFileSync(keyPath);
      protocol = "https";
    } catch {
      // Certificates don't exist, use HTTP
    }
    
    res.json({
      serverIp,
      serverPort: port,
      protocol
    });
  });

  app.get("/api/classes", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view your classes." });
      res.json(await storage.getClassesByHost(user.id, req.query.includeArchived === "true"));
    } catch {
      res.status(500).json({ error: "Classes could not be loaded." });
    }
  });

  app.post("/api/classes", requireAuth, async (req, res) => {
    const parsed = classInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a class or event name." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to create a class." });
      const created = await storage.createClass(user.id, parsed.data);
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "The class could not be saved." });
    }
  });

  app.patch("/api/classes/:id", requireAuth, async (req, res) => {
    const parsed = classInputSchema.partial().omit({ id: true, createdAt: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "The class details are not valid." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update a class." });
      const updated = await storage.updateClass(req.params.id, user.id, parsed.data);
      if (!updated) return res.status(404).json({ error: "Class not found." });
      res.json(updated);
    } catch {
      res.status(500).json({ error: "The class could not be updated." });
    }
  });

  app.delete("/api/classes/:id", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to remove a class." });
      const archived = await storage.archiveClass(req.params.id, user.id);
      if (!archived) return res.status(404).json({ error: "Class not found." });
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "The class could not be removed." });
    }
  });

  app.get("/api/classes/:classId/participants", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view this roster." });
      const classRecord = await storage.getClassById(req.params.classId, user.id);
      if (!classRecord) return res.status(404).json({ error: "Class not found." });
      res.json(await storage.getParticipants(req.params.classId, user.id, req.query.includeInactive === "true"));
    } catch {
      res.status(500).json({ error: "The roster could not be loaded." });
    }
  });

  app.post("/api/classes/:classId/participants", requireAuth, async (req, res) => {
    const parsed = participantInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter the participant's name and valid details." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update this roster." });
      const classRecord = await storage.getClassById(req.params.classId, user.id);
      if (!classRecord || classRecord.archived) return res.status(404).json({ error: "Class not found." });
      const current = await storage.getParticipants(req.params.classId, user.id);
      const identifier = parsed.data.identifier?.trim().toLocaleLowerCase();
      if (identifier && current.some(person => person.identifier?.trim().toLocaleLowerCase() === identifier)) {
        return res.status(409).json({ error: "That identifier is already on this class roster." });
      }
      const created = await storage.createParticipant(user.id, { ...parsed.data, classId: req.params.classId });
      res.status(201).json(created);
    } catch (error: any) {
      if (error?.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "That identifier is already on this class roster." });
      }
      res.status(500).json({ error: "The participant could not be added." });
    }
  });

  app.delete("/api/participants/:id", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update this roster." });
      const removed = await storage.deactivateParticipant(req.params.id, user.id);
      if (!removed) return res.status(404).json({ error: "Participant not found." });
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "The participant could not be removed." });
    }
  });
  app.post("/api/session/sync", (req: Request, res: Response) => {
    res.status(410).json({ error: "Session sync is no longer supported. Use the managed session endpoints." });
  });

  app.post("/api/host/session", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to restore your session." });
      const session = await storage.getActiveSessionByHost(user.id);
      const submissions = session ? await storage.getSubmissions(session.id) : [];
      res.json({ session: session || null, submissions });
    } catch {
      res.status(500).json({ error: "Your active session could not be restored." });
    }
  });

  // --- Get Current Active Session ---
  app.get("/api/session/active", async (req: Request, res: Response) => {
    // Do not disclose a host's active session to every visitor. Attendees use a
    // session link or short code, both of which are validated by dedicated routes.
    res.json({ session: null });
  });

  app.get("/api/host/session/active", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to restore your session." });
      const session = await storage.getActiveSessionByHost(user.id);
      const checkins = session ? await storage.getSubmissions(session.id) : [];
      res.json({ session: session || null, checkins });
    } catch {
      res.status(500).json({ error: "Your active session could not be restored." });
    }
  });

  app.get("/api/sessions/public/:id", async (req, res) => {
    try {
      const byId = await storage.getSession(req.params.id);
      const session = byId?.status === "completed"
        ? byId
        : await storage.getSessionByJoinCode(req.params.id);
      if (!session) return res.status(404).json({ error: "This session link is not active." });
      res.json({ session: publicSession(session) });
    } catch {
      res.status(500).json({ error: "The session could not be loaded." });
    }
  });

  app.post("/api/sessions/join", async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!code || code.length > 80) return res.status(400).json({ error: "Enter the session code from the host." });
    try {
      const session = await storage.getSessionByJoinCode(code);
      if (!session) return res.status(404).json({ error: "No open session matches that code. Check it with the host." });
      res.json({ session: publicSession(session) });
    } catch {
      res.status(500).json({ error: "The session code could not be checked." });
    }
  });

  // --- Get All Available Sessions (Network Scanning) ---
  app.get("/api/sessions/available", (req: Request, res: Response) => {
    // Public discovery is intentionally disabled; a host must share the link or code.
    res.json({ sessions: [] });
  });

  // --- Attendance Summary Report ---
  app.get("/api/summary/:sessionId", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.sessionId, user.id) : undefined;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const submissions = await storage.getSubmissions(session.id);
      const summary: Record<string, { present: number; late: number; total: number }> = {};
      for (const sub of submissions) {
        const name = sub.clientName || "Unknown";
        if (!summary[name]) summary[name] = { present: 0, late: 0, total: 0 };
        if (sub.status === "present") summary[name].present++;
        if (sub.status === "late") summary[name].late++;
        summary[name].total++;
      }
      res.json({ sessionId: session.id, summary });
    } catch {
      res.status(500).json({ error: "The attendance summary could not be loaded." });
    }
  });
  // --- Export Submissions as Excel ---
  app.get("/api/export/submissions/:sessionId", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.sessionId, user.id) : undefined;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const submissions = await storage.getSubmissions(session.id);
      if (!submissions.length) return res.status(404).json({ error: "No submissions found for this session." });
      const rows = submissions.map((submission: any) => ({
        ...submission,
        data: typeof submission.data === "string" ? submission.data : JSON.stringify(submission.data),
      }));
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Submissions");
      const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
      res.setHeader("Content-Disposition", `attachment; filename=submissions_${session.id}.xlsx`);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.send(buffer);
    } catch {
      res.status(500).json({ error: "The check-in export could not be created." });
    }
  });
  // --- Helper: Get Local IP Address ---
  app.get("/api/network/local-ip", (_req: Request, res: Response) => {
    const localIp = getLocalIpAddress();
    res.json({ localIp });
  });

  // --- Search User Endpoint ---
  app.post("/api/search-user", requireAuth, async (req: Request, res: Response) => {
    try {
      const { query } = req.body;

      console.log(`📋 Search request received: "${query}"`);

      if (!query || typeof query !== "string" || query.trim().length === 0) {
        return res.status(400).json({ error: "Search query required" });
      }

      const results = await storage.searchUsers(query);

      console.log(`📋 Search results: ${results.length} users found`);

      if (results.length === 0) {
        console.log(`   No users matched the query`);
        return res.status(404).json({ error: "User not found" });
      }

      // Return the first match or best match
      // In a real app, you might return all results for user selection
      const user = results[0];

      // Get face profile to check enrollment
      const faceProfile = await storage.getFaceProfileByUserId(user.id);
      const enrolledFaceCount = faceProfile?.faceDescriptors?.length || 0;

      // Check if user has enrolled faces
      if (enrolledFaceCount === 0) {
        console.log(`   User found but has no enrolled faces`);
        return res.status(400).json({ error: "User has no enrolled face data. Please enroll first." });
      }

      console.log(`   Returning user: ${user.username} (ID: ${user.id}, Faces: ${enrolledFaceCount})`);
      res.json({ ...user, name: user.username, enrolledFaceCount });
    } catch (err) {
      console.error("User search error:", err);
      res.status(500).json({ error: "Failed to search for user" });
    }
  });

  // --- KnoMiFACE API Endpoints ---
  app.get("/api/face/search", async (req: Request, res: Response) => {
    try {
      const query = String(req.query.query || "");
      const results = await storage.searchFaceProfiles(query);
      const safeResults = results.map((r: any) => ({
        userId: r.userId,
        userName: r.userName,
        participantId: r.participantId,
        formData: r.formData,
        photo: r.photo,
        enrollmentDate: r.enrollmentDate,
      }));
      res.json({ results: safeResults });
    } catch (err) {
      console.error("Face search error:", err);
      res.status(500).json({ error: "Failed to search face profiles" });
    }
  });

  // Face verification endpoint (server-side matching for cross-device)
  app.post("/api/face/verify", requireAuth, async (req: Request, res: Response) => {
    try {
      const { descriptor, expectedUserId, expectedParticipantId } = req.body;
      
      console.log("🔍 Face verification request:", {
        descriptorLength: Array.isArray(descriptor) ? descriptor.length : 'not array',
        expectedUserId,
        expectedParticipantId,
      });
      
      if (!Array.isArray(descriptor) || descriptor.length === 0) {
        console.log("❌ Invalid descriptor");
        return res.status(400).json({ error: "descriptor array required" });
      }

      const result = await storage.verifyFace(descriptor, { expectedUserId, expectedParticipantId });
      
      console.log("🎯 Verification result:", {
        verified: result.verified,
        confidence: result.confidence,
        distance: result.distance,
        message: result.message,
        userId: result.userId,
        userName: result.userName,
      });
      
      // Check cooldown only if verification succeeded
      if (result.verified && result.userId) {
        const cooldownStatus = await storage.getCooldown(result.userId);
        
        if (cooldownStatus && cooldownStatus.remainingMs > 0) {
          const waitSeconds = Math.ceil(cooldownStatus.remainingMs / 1000);
          console.log(`⏱️ Cooldown active for ${result.userId}. Wait ${waitSeconds}s before next attendance.`);
          return res.json({
            ...result,
            verified: false,
            cooldownActive: true,
            cooldownRemainingSeconds: waitSeconds,
            message: `Already marked present. Please wait ${waitSeconds} seconds.`
          });
        }
        
        // Set persistent cooldown
        await storage.setCooldown(result.userId);
        console.log(`✅ Persistent cooldown set for ${result.userId}`);
      }
      
      res.json(result);
    } catch (err) {
      console.error("❌ Face verification error:", err);
      res.status(500).json({ error: "Failed to verify face" });
    }
  });

  // Check if user has face enrolled
  app.get("/api/face/is-enrolled/:userId", requireAuth, async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      const profile = await storage.getFaceProfileByUserId(userId);
      const isEnrolled = !!profile && Array.isArray(profile.faceDescriptors) && profile.faceDescriptors.length > 0;

      res.json({
        enrolled: isEnrolled,
        userId,
        enrolledAt: isEnrolled ? (profile as any)?.enrollment_date : null
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to check face enrollment" });
    }
  });
  // Delete a user's face profile (GDPR/privacy)
  app.delete("/api/face/:userId", requireAuth, async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      const deleted = await storage.deleteFaceProfile(userId);
      if (!deleted) {
        return res.status(404).json({ error: "Face profile not found" });
      }
      res.json({ success: true, message: "Face profile deleted" });
    } catch (err) {
      console.error("Face profile deletion error:", err);
      res.status(500).json({ error: "Failed to delete face profile" });
    }
  });

  // --- Sessions ---
  app.post("/api/sessions", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to start a session." });
      const parsed = sessionInputSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Choose a class and enter a session title and start time." });
      const existing = await storage.getActiveSessionByHost(user.id);
      if (existing) return res.status(409).json({ error: "Close or pause your current session before starting another." });
      const classRecord = await storage.getClassById(parsed.data.classId, user.id);
      if (!classRecord || classRecord.archived) return res.status(404).json({ error: "Choose one of your active classes." });
      const startTime = parseTimestamp(parsed.data.startTime);
      if (!Number.isFinite(startTime)) return res.status(400).json({ error: "Enter a valid session start time." });
      const roster = await storage.getParticipants(classRecord.id, user.id);
      if (roster.length === 0) return res.status(400).json({ error: "Add at least one participant to the class roster before starting check-in." });
      const session = {
        id: randomUUID(),
        hostId: user.id,
        hostName: user.username,
        classId: classRecord.id,
        className: classRecord.name,
        title: parsed.data.title,
        startTime,
        lateThreshold: parsed.data.lateThreshold,
        status: "active",
        joinCode: makeJoinCode(),
        announcement: "",
        createdAt: Date.now(),
        expectedParticipants: roster.map((person: any) => ({
          id: person.id,
          name: person.name,
          identifier: person.identifier || "",
        })),
      };
      const created = await storage.insertSession(session);
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "The session could not be started." });
    }
  });

  app.get("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view this session." });
      const session = await storage.getSessionByHost(req.params.id, user.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      res.json(session);
    } catch {
      res.status(500).json({ error: "The session could not be loaded." });
    }
  });

  app.patch("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update this session." });
      const current = await storage.getSessionByHost(req.params.id, user.id);
      if (!current) return res.status(404).json({ error: "Session not found" });
      const updates: Record<string, unknown> = {};
      if (req.body?.status !== undefined) {
        if (!["active", "paused", "completed"].includes(req.body.status)) {
          return res.status(400).json({ error: "Choose a valid session status." });
        }
        updates.status = req.body.status;
        if (req.body.status === "completed") updates.stoppedAt = Date.now();
      }
      if (req.body?.announcement !== undefined) {
        if (typeof req.body.announcement !== "string" || req.body.announcement.length > 500) {
          return res.status(400).json({ error: "Announcements must be 500 characters or fewer." });
        }
        updates.announcement = req.body.announcement.trim();
      }
      if (!Object.keys(updates).length) return res.status(400).json({ error: "There are no valid session changes to save." });
      const updated = await storage.updateSession(req.params.id, updates);
      if (!updated) return res.status(404).json({ error: "Session not found" });
      if (activeSession.data?.id === updated.id) {
        activeSession.data = updated;
        activeSession.lastUpdate = Date.now();
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: "The session could not be updated." });
    }
  });

  app.delete("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    res.status(405).json({ error: "Session records are retained. Close the session instead." });
  });

  app.get("/api/sessions", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view session history." });
      const sessions = await storage.getSessionsByHost(user.id);
      res.json(sessions);
    } catch {
      res.status(500).json({ error: "Session history could not be loaded." });
    }
  });

  // --- Check-ins ---
  // Alias for Client.tsx compatibility (calls /api/submissions/list)
  app.get("/api/submissions/list", requireAuth, async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.query;
      if (!sessionId) return res.status(400).json({ error: "sessionId required" });
      const user = requestUser(req);
      if (!user || !(await storage.getSessionByHost(sessionId as string, user.id))) {
        return res.status(404).json({ error: "Session not found." });
      }
      const submissions = await storage.getSubmissions(sessionId as string);
      res.json(submissions);
    } catch {
      res.status(500).json({ error: "Check-ins could not be loaded." });
    }
  });

  app.post("/api/checkins", async (req: Request, res: Response) => {
    try {
      const parsed = checkinInputSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Enter the name and session information requested by the host." });
      const session = await storage.getSession(parsed.data.sessionId);
      if (!session || session.status !== "active") {
        return res.status(409).json({ error: "Check-in is not open for this session." });
      }
      const classRecord = await storage.getClassById(session.classId, session.hostId);
      if (!classRecord) return res.status(409).json({ error: "The host's class roster is unavailable." });
      const roster = await storage.getParticipants(session.classId, session.hostId);
      const identifier = String(parsed.data.data?.Identifier || "").trim();
      const attendeeName = parsed.data.clientName.trim();
      let participant = parsed.data.participantId
        ? roster.find((person: any) => person.id === parsed.data.participantId)
        : undefined;
      if (!participant && identifier) {
        const byIdentifier = roster.filter((person: any) => String(person.identifier || "").trim().toLocaleLowerCase() === identifier.toLocaleLowerCase());
        if (byIdentifier.length === 1) participant = byIdentifier[0];
      }
      if (!participant) {
        const byName = roster.filter((person: any) => normalizeName(person.name) === normalizeName(attendeeName));
        if (byName.length > 1) return res.status(409).json({ error: "More than one roster entry has that name. Enter the identifier the host uses." });
        if (byName.length === 1) participant = byName[0];
      }
      if (!participant) return res.status(403).json({ error: "The host could not match you to this class roster. Check your name or identifier with the host." });
      if (normalizeName(participant.name) !== normalizeName(attendeeName)) {
        return res.status(403).json({ error: "The name does not match the selected roster entry." });
      }
      if (participant.identifier && String(participant.identifier).trim().toLocaleLowerCase() !== identifier.toLocaleLowerCase()) {
        return res.status(403).json({ error: "Enter the identifier the host has on the roster." });
      }
      const existing = await storage.getSubmissions(session.id);
      if (existing.some((row: any) => row.participantId === participant.id)) {
        return res.status(409).json({ error: "You are already checked in for this session." });
      }
      const timestamp = Date.now();
      const checkinResult = await storage.insertUniqueCheckin({
        id: randomUUID(),
        sessionId: session.id,
        userId: session.hostId,
        clientId: randomUUID(),
        participantId: participant.id,
        clientName: participant.name,
        timestamp,
        status: computedCheckinStatus({ timestamp }, session),
        data: { Name: participant.name, Identifier: participant.identifier || "" },
      });
      if (checkinResult.duplicate) return res.status(409).json({ error: "You are already checked in for this session." });
      const created = checkinResult.record;
      broadcastToClients("checkin", { sessionId: session.id, submission: created });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Your check-in could not be recorded." });
    }
  });

  app.get("/api/checkins/:sessionId", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user || !(await storage.getSessionByHost(req.params.sessionId, user.id))) {
        return res.status(404).json({ error: "Session not found." });
      }
      const submissions = await storage.getSubmissions(req.params.sessionId);
      res.json(submissions);
    } catch {
      res.status(500).json({ error: "Check-ins could not be loaded." });
    }
  });

  app.patch("/api/checkins/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to correct a check-in." });
      const current = await storage.getSubmission(req.params.id);
      if (!current) return res.status(404).json({ error: "Check-in not found." });
      const session = await storage.getSessionByHost(current.sessionId, user.id);
      if (!session) return res.status(404).json({ error: "Check-in not found." });
      const status = req.body?.status;
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : String(req.body?.correction?.reason || "").trim();
      if (!["present", "late"].includes(status) || !reason || reason.length > 500) {
        return res.status(400).json({ error: "Choose present or late and enter a reason for the change." });
      }
      const previousStatus = computedCheckinStatus(current, session);
      const correction = {
        reason,
        changedAt: new Date().toISOString(),
        changedBy: user.username,
        previousStatus,
      };
      const updated = await storage.updateSubmission(req.params.id, { status, manualOverride: true, correction }, {
        hostId: user.id,
        sessionId: session.id,
        checkinId: current.id,
        participantId: current.participantId,
        previousStatus,
        status,
        reason,
        changedAt: correction.changedAt,
        changedBy: user.username,
      });
      if (!updated) return res.status(404).json({ error: "Check-in not found." });
      res.json(updated);
    } catch {
      res.status(500).json({ error: "The check-in could not be corrected." });
    }
  });

  app.get("/api/sessions/:id/details", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.id, user.id) : undefined;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const [checkins, exceptions, correctionAudits, correctionRequests] = await Promise.all([
        storage.getSubmissions(session.id),
        storage.getAttendanceExceptions(session.id, user!.id),
        storage.getAttendanceAudits(session.id, user!.id),
        storage.getCorrectionRequests(session.id, user!.id),
      ]);
      res.json({ session, checkins, exceptions, correctionAudits, correctionRequests });
    } catch {
      res.status(500).json({ error: "Session attendance details could not be loaded." });
    }
  });

  app.post("/api/sessions/:id/exceptions", requireAuth, async (req, res) => {
    const parsed = exceptionInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a status and enter a reason." });
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.id, user.id) : undefined;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const participant = (session.expectedParticipants || []).find((person: any) => person.id === parsed.data.participantId);
      if (!participant) return res.status(404).json({ error: "Participant is not on this session's roster." });
      const current = (await storage.getAttendanceExceptions(session.id, user!.id))
        .find((exception: any) => exception.participantId === participant.id);
      const changedAt = new Date().toISOString();
      const exception = await storage.saveAttendanceException(user!.id, {
        sessionId: session.id,
        participantId: participant.id,
        participantName: participant.name,
        status: parsed.data.status,
        reason: parsed.data.reason,
        changedAt,
        changedBy: user!.username,
        previousStatus: current?.status,
      }, {
        previousStatus: current?.status || "not_checked_in",
        changedAt,
        changedBy: user!.username,
      });
      res.json(exception);
    } catch {
      res.status(500).json({ error: "The attendance exception could not be saved." });
    }
  });

  app.post("/api/correction-requests", async (req, res) => {
    const parsed = correctionRequestInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a check-in or enter a participant name, then explain what should be reviewed." });
    try {
      const session = await storage.getSession(parsed.data.sessionId);
      if (!session) return res.status(404).json({ error: "Session not found." });
      const checkin = parsed.data.checkinId
        ? await storage.getSubmission(parsed.data.checkinId)
        : undefined;
      if (parsed.data.checkinId && (!checkin || checkin.sessionId !== session.id)) {
        return res.status(404).json({ error: "Check-in not found." });
      }

      let participantId = checkin?.participantId;
      let participantName = checkin?.clientName || parsed.data.participantName || "";
      if (!checkin) {
        const expected = Array.isArray(session.expectedParticipants)
          ? session.expectedParticipants
          : await storage.getParticipants(session.classId, session.hostId);
        const nameMatches = expected.filter((person: any) => normalizeName(person.name) === normalizeName(parsed.data.participantName));
        const identifier = parsed.data.identifier.trim().toLocaleLowerCase();
        const matches = identifier
          ? nameMatches.filter((person: any) => String(person.identifier || "").trim().toLocaleLowerCase() === identifier)
          : nameMatches;
        if (nameMatches.length > 1 && !identifier) {
          return res.status(409).json({ error: "More than one roster entry has that name. Enter the identifier the host uses." });
        }
        const participant = matches.length === 1 ? matches[0] : undefined;
        if (!participant) return res.status(404).json({ error: "The host could not match that person to this session's roster." });
        if (participant.identifier && !identifier) {
          return res.status(400).json({ error: "Enter the roster identifier the host uses for this participant." });
        }
        if (participant.identifier && String(participant.identifier).trim().toLocaleLowerCase() !== identifier) {
          return res.status(403).json({ error: "The identifier does not match this participant's roster entry." });
        }
        participantId = participant.id;
        participantName = participant.name;
        if ((await storage.getSubmissions(session.id)).some((row: any) => row.participantId === participantId)) {
          return res.status(409).json({ error: "This participant already has a check-in. Submit a check-in correction request instead." });
        }
      }

      const existing = await storage.getCorrectionRequests(session.id, session.hostId);
      const duplicate = checkin
        ? existing.some((item: any) => item.checkinId === checkin.id && item.status === "pending")
        : existing.some((item: any) => !item.checkinId && item.participantId === participantId && item.status === "pending");
      if (duplicate) {
        return res.status(409).json({ error: "A correction request for this check-in is already awaiting review." });
      }
      const created = await storage.createCorrectionRequest(session.hostId, {
        sessionId: session.id,
        checkinId: checkin?.id,
        participantId,
        participantName,
        submittedByName: parsed.data.submittedByName.trim() || parsed.data.participantName || participantName,
        reason: parsed.data.reason,
        submittedAt: new Date().toISOString(),
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "The correction request could not be sent." });
    }
  });

  app.patch("/api/correction-requests/:id", requireAuth, async (req, res) => {
    const parsed = z.object({
      status: z.enum(["approved", "rejected", "dismissed"]),
      reviewNote: z.string().max(500).optional().default(""),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a valid review decision." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to review requests." });
      const request = await storage.getCorrectionRequest(req.params.id, user.id);
      if (!request || request.status !== "pending") return res.status(404).json({ error: "Pending request not found." });
      const session = await storage.getSessionByHost(request.sessionId, user.id);
      if (!session) return res.status(404).json({ error: "Session not found." });
      let approvedException: { data: any; audit: any } | undefined;
      if (!request.checkinId && parsed.data.status === "approved") {
        if (session.status !== "completed") {
          return res.status(409).json({ error: "Close the session before approving an absence." });
        }
        const checkins = await storage.getSubmissions(session.id);
        if (checkins.some((row: any) => row.participantId === request.participantId)) {
          return res.status(409).json({ error: "This participant has a check-in. Review it as a check-in correction instead." });
        }
        const previousException = (await storage.getAttendanceExceptions(session.id, user.id))
          .find((item: any) => item.participantId === request.participantId);
        if (previousException?.status !== "excused") {
          const changedAt = new Date().toISOString();
          const previousStatus = previousException?.status || "absent";
          const exception = {
            sessionId: session.id,
            participantId: request.participantId,
            participantName: request.participantName,
            status: "excused",
            reason: request.reason,
            changedAt,
            changedBy: user.username,
            previousStatus,
          };
          approvedException = {
            data: exception,
            audit: {
              previousStatus,
              status: "excused",
              reason: request.reason,
              changedAt,
              changedBy: user.username,
            },
          };
        }
      }
      const reviewed = await storage.reviewCorrectionRequest(req.params.id, user.id, {
        ...parsed.data,
        reviewedAt: new Date().toISOString(),
        reviewedBy: user.username,
      }, approvedException);
      if (!reviewed) return res.status(404).json({ error: "Pending request not found." });
      res.json(reviewed);
    } catch {
      res.status(500).json({ error: "The correction request could not be reviewed." });
    }
  });

  // --- Auth ---
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const parsed = z.object({
        username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,40}$/),
        password: z.string().min(12).max(256),
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Use a 3–40 character username and a password with at least 12 characters." });
      const { username, password } = parsed.data;
      const existing = await storage.getUserByUsername(username);
      if (existing) return res.status(409).json({ error: "Username already exists." });
      const user = await storage.createUser({ username, password: hashPassword(password) });
      res.status(201).json({ id: user.id, username: user.username });
    } catch {
      res.status(500).json({ error: "The account could not be created." });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const parsed = z.object({
        username: z.string().trim().min(1).max(80),
        password: z.string().min(1).max(256),
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Enter your username and password." });
      const user = await storage.getUserByUsername(parsed.data.username);
      if (!user || !verifyPassword(String((user as any).password || ""), parsed.data.password)) {
        return res.status(401).json({ error: "Invalid username or password." });
      }
      const userWithPassword = user as any;
      if (!String(userWithPassword.password).startsWith("scrypt$")) {
        await storage.updateUser(user.id, { password: hashPassword(parsed.data.password) });
      }
      const token = issueToken({ id: user.id, username: user.username });
      res.json({ id: user.id, username: user.username, token });
    } catch {
      res.status(500).json({ error: "Sign-in is temporarily unavailable." });
    }
  });

  app.get("/api/auth/me", requireAuth, async (req: Request, res: Response) => {
    const user = requestUser(req);
    if (!user) return res.status(401).json({ error: "Sign in again to continue." });
    const record = await storage.getUser(user.id);
    if (!record) return res.status(404).json({ error: "User not found." });
    res.json({ id: record.id, username: record.username });
  });

  // --- KnoMiFACE API Endpoints ---
  
  // GET /api/face/status - Server health + count of enrolled people
  app.get("/api/face/status", async (req: Request, res: Response) => {
    try {
      const identities = await storage.getAllFaceIdentities();
      res.json({
        status: "ok",
        enrolledCount: identities.length,
        enrolledNames: identities.map(i => i.name)
      });
    } catch (err) {
      console.error("Face status error:", err);
      res.status(500).json({ error: "Failed to get face status" });
    }
  });

  // POST /api/face/enroll - Save a single face embedding
  app.post("/api/face/enroll", async (req: Request, res: Response) => {
    try {
      const { name, embedding, photo } = req.body;
      
      console.log("🔍 KnoMiFACE enrollment request:", {
        name,
        embeddingLength: Array.isArray(embedding) ? embedding.length : 'not array',
        hasPhoto: !!photo,
      });
      
      if (!name || !Array.isArray(embedding) || embedding.length === 0) {
        return res.status(400).json({ error: "name and embedding array required" });
      }

      const result = await storage.saveFaceEmbedding(name, embedding, photo);
      
      res.json({
        success: true,
        name,
        sampleCount: result.sampleCount,
        message: `Embedding ${result.sampleCount} saved for '${name}'.`,
        ready: result.ready
      });
    } catch (err) {
      console.error("Face enrollment error:", err);
      res.status(500).json({ error: "Failed to save face enrollment" });
    }
  });

  // POST /api/face/recognize - Match a single face
  app.post("/api/face/recognize", async (req: Request, res: Response) => {
    try {
      const { embedding, occluded } = req.body;
      
      console.log("🔍 KnoMiFACE recognition request:", {
        embeddingLength: Array.isArray(embedding) ? embedding.length : 'not array',
        occluded: !!occluded,
      });
      
      if (!Array.isArray(embedding) || embedding.length === 0) {
        return res.status(400).json({ error: "embedding array required" });
      }

      // Import the matcher
      const { matchFace } = await import('./face-matcher');
      
      // Get all enrolled identities
      const identities = await storage.getAllFaceIdentities();
      
      // Match the face
      const result = matchFace(embedding, identities, { occluded: !!occluded });
      
      res.json(result);
    } catch (err) {
      console.error("Face recognition error:", err);
      res.status(500).json({ error: "Failed to recognize face" });
    }
  });

  // POST /api/face/recognize/multiple - Match multiple faces
  app.post("/api/face/recognize/multiple", async (req: Request, res: Response) => {
    try {
      const { embeddings, occludedFlags } = req.body;
      
      console.log("🔍 KnoMiFACE multiple recognition request:", {
        faceCount: Array.isArray(embeddings) ? embeddings.length : 'not array',
      });
      
      if (!Array.isArray(embeddings) || embeddings.length === 0) {
        return res.status(400).json({ error: "embeddings array required" });
      }

      // Import the matcher
      const { matchMultipleFaces } = await import('./face-matcher');
      
      // Get all enrolled identities
      const identities = await storage.getAllFaceIdentities();
      
      // Match all faces
      const result = matchMultipleFaces(embeddings, identities, { occludedFlags });
      
      // Record attendance for recognized faces if sessionId provided
      const { sessionId } = req.query;
      if (sessionId) {
        for (const match of result.results) {
          if (match.match && match.name) {
            await storage.recordAttendance(sessionId as string, match.name, match.confidence, 'present');
          }
        }
      }
      
      res.json(result);
    } catch (err) {
      console.error("Face multiple recognition error:", err);
      res.status(500).json({ error: "Failed to recognize faces" });
    }
  });

  // GET /api/face/enrolled - List all enrolled people
  app.get("/api/face/enrolled", async (req: Request, res: Response) => {
    try {
      const identities = await storage.getAllFaceIdentities();
      
      // Get latest photo for each identity
      const identitiesWithPhotos = await Promise.all(
        identities.map(async (identity) => {
          const embeddings = await storage.getFaceEmbeddingsForIdentity(identity.name);
          const latestPhoto = embeddings
            .filter(e => e.photo)
            .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())[0];
          
          return {
            name: identity.name,
            photo: latestPhoto?.photo || null,
            sampleCount: identity.sampleCount,
            createdAt: identity.createdAt
          };
        })
      );
      
      res.json({
        count: identitiesWithPhotos.length,
        identities: identitiesWithPhotos
      });
    } catch (err) {
      console.error("Face enrolled list error:", err);
      res.status(500).json({ error: "Failed to list enrolled faces" });
    }
  });

  // DELETE /api/face/identity/:name - Delete a person's face data
  app.delete("/api/face/identity/:name", async (req: Request, res: Response) => {
    try {
      const { name } = req.params;
      
      console.log("🗑️ KnoMiFACE delete request:", { name });
      
      await storage.deleteFaceIdentity(name);
      
      res.json({
        success: true,
        message: `'${name}' removed from database.`
      });
    } catch (err) {
      console.error("Face identity deletion error:", err);
      res.status(500).json({ error: "Failed to delete face identity" });
    }
  });

  // GET /api/face/attendance/:sessionId - Get attendance for a session
  app.get("/api/face/attendance/:sessionId", async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.params;
      const attendance = await storage.getSessionAttendance(sessionId);
      
      res.json({
        sessionId,
        count: attendance.length,
        present: attendance.filter(a => a.status === 'present').map(a => a.identityName),
        attendance
      });
    } catch (err) {
      console.error("Face attendance error:", err);
      res.status(500).json({ error: "Failed to get attendance" });
    }
  });

  // --- WebSocket Connection Handler ---
  wss.on("connection", (ws) => {
    // Send current session state to newly connected client
    if (activeSession.data) {
      ws.send(JSON.stringify({
        event: "session-update",
        data: { session: activeSession.data }
      }));
    }

    ws.on("message", (message: string) => {
      try {
        const { event, data } = JSON.parse(message);
        
        // Handle activity broadcasts from host
        if (event === "activity") {
          // Broadcast activity to all other clients
          broadcastToClients("activity", data);
        } else if (event === "submission") {
          // Broadcast submission to all other clients
          broadcastToClients("submission", data);
        } else if (event === "message") {
          // Broadcast chat message to all other clients
          broadcastToClients("message", data);
        }
      } catch (err) {
        console.error("Error processing WebSocket message:", err);
      }
    });

    ws.on("error", (err) => {
      console.error("WebSocket error:", err);
    });
  });

  return httpServer;
}
