import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { requireAuth, issueToken } from "./auth";
import { randomUUID } from "crypto";
import { wss } from "./index";
import { readFileSync } from "fs";
import { join } from "path";

// Helper: Get Local IP Address
const getLocalIpAddress = () => {
  const os = require("os");
  const interfaces = os.networkInterfaces();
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
  // --- Sync Session from Client ---
  app.post("/api/session/sync", async (req: Request, res: Response) => {
    try {
      const { session } = req.body;
      const previousStatus = activeSession.data?.status;
      
      if (session) {
        activeSession.data = session;
        activeSession.lastUpdate = Date.now();
        
        // Persist to database
        await storage.setActiveSession(session);
        
        // Broadcast session update to all connected clients
        broadcastToClients("session-update", {
          session: session,
          previousStatus: previousStatus,
          changedStatus: previousStatus !== session?.status
        });
      } else {
        // Session cleared (stopped)
        if (activeSession.data?.id) {
          await storage.deleteSession(activeSession.data.id);
        }
        activeSession.data = null;
        broadcastToClients("session-cleared", { previousStatus });
      }
      res.json({ success: true });
    } catch (err) {
      console.error("Error syncing session:", err);
      res.status(500).json({ error: "Failed to sync session" });
    }
  });

  // --- Get Host Session (for page refresh recovery) ---
  app.post("/api/host/session", requireAuth, async (req: Request, res: Response) => {
    try {
      console.log("📥 Host session request received");
      
      // First check memory, then database
      let session = activeSession.data;
      console.log("Memory session:", session ? `${session.id} (${session.status})` : "none");
      
      if (!session || (session.status !== 'active' && session.status !== 'paused')) {
        console.log("Checking database for active session...");
        session = await storage.getActiveSession();
        if (session) {
          console.log("✅ Found session in database:", session.id, "Status:", session.status);
          activeSession.data = session;
          activeSession.lastUpdate = Date.now();
        } else {
          console.log("❌ No active session found in database");
        }
      }
      
      // Get submissions and messages if session exists
      let submissions: any[] = [];
      let messages: any[] = [];
      if (session?.id) {
        console.log("Loading submissions and messages for session:", session.id);
        submissions = await storage.getSubmissions(session.id);
        messages = await storage.getChatMessages(session.id);
        console.log(`Found ${submissions.length} submissions and ${messages.length} messages`);
      }
      
      res.json({ 
        session,
        submissions,
        messages
      });
    } catch (err) {
      console.error("Error fetching host session:", err);
      res.status(500).json({ error: "Failed to fetch host session" });
    }
  });

  // --- Get Current Active Session ---
  app.get("/api/session/active", async (req: Request, res: Response) => {
    try {
      // Check memory first
      if (activeSession.data && (activeSession.data.status === "active" || activeSession.data.status === "paused")) {
        return res.json({ session: activeSession.data });
      }
      
      // Check database if not in memory
      const session = await storage.getActiveSession();
      if (session) {
        activeSession.data = session;
        activeSession.lastUpdate = Date.now();
        return res.json({ session });
      }
      
      res.json({ session: null });
    } catch (err) {
      console.error("Error fetching active session:", err);
      res.json({ session: null });
    }
  });

  // --- Get All Available Sessions (Network Scanning) ---
  app.get("/api/sessions/available", (req: Request, res: Response) => {
    try {
      const sessions = [];
      
      // Only return sessions that are active or paused (not completed/stopped)
      if (activeSession.data && (activeSession.data.status === "active" || activeSession.data.status === "paused")) {
        sessions.push({
          id: activeSession.data.id,
          hostName: activeSession.data.hostName,
          status: activeSession.data.status,
          startTime: activeSession.data.startTime,
          createdAt: activeSession.data.createdAt,
          useBiometrics: activeSession.data.useBiometrics,
          requireProfilePicture: activeSession.data.requireProfilePicture
        });
      }
      
      res.json({ sessions });
    } catch (err) {
      console.error("Error fetching available sessions:", err);
      res.json({ sessions: [] });
    }
  });

  // --- Attendance Summary Report ---
  app.get("/api/summary/:sessionId", requireAuth, async (req: Request, res: Response) => {
    const submissions = await storage.getSubmissions(req.params.sessionId);
    if (!submissions || submissions.length === 0) {
      return res.status(404).json({ error: "No submissions found for this session" });
    }
    // Group by clientName and summarize attendance
    const summary: Record<string, { present: number; late: number; total: number }> = {};
    for (const sub of submissions) {
      const name = sub.clientName || "Unknown";
      if (!summary[name]) summary[name] = { present: 0, late: 0, total: 0 };
      if (sub.status === "present") summary[name].present++;
      if (sub.status === "late") summary[name].late++;
      summary[name].total++;
    }
    res.json({ sessionId: req.params.sessionId, summary });
  });
  // --- Export Submissions as Excel ---
  app.get("/api/export/submissions/:sessionId", requireAuth, async (req: Request, res: Response) => {
    const XLSX = require("xlsx");
    const submissions = await storage.getSubmissions(req.params.sessionId);
    if (!submissions || submissions.length === 0) {
      return res.status(404).json({ error: "No submissions found for this session" });
    }
    // Flatten data for export
    const rows = submissions.map((s: any) => ({
      ...s,
      data: typeof s.data === "string" ? s.data : JSON.stringify(s.data),
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Submissions");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Disposition", `attachment; filename=submissions_${req.params.sessionId}.xlsx`);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.send(buffer);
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
      const session = req.body;
      const created = await storage.insertSession(session);
      res.status(201).json(created);
    } catch (e) {
      res.status(500).json({ error: "Failed to create session" });
    }
  });

  app.get("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      res.json(session);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  app.patch("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const updated = await storage.updateSession(req.params.id, req.body);
      if (!updated) return res.status(404).json({ error: "Session not found" });
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to update session" });
    }
  });

  app.delete("/api/sessions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.deleteSession(id);
      res.json({ success: true, message: "Session deleted" });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete session" });
    }
  });

  app.get("/api/sessions", requireAuth, async (req: Request, res: Response) => {
    try {
      const { hostId } = req.query;
      if (!hostId) return res.status(400).json({ error: "hostId required" });
      const sessions = await storage.getSessionsByHost(hostId as string);
      res.json(sessions);
    } catch (e) {
      res.status(500).json({ error: "Failed to list sessions" });
    }
  });

  // --- Check-ins ---
  // Alias for Client.tsx compatibility (calls /api/submissions/list)
  app.get("/api/submissions/list", async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.query;
      if (!sessionId) return res.status(400).json({ error: "sessionId required" });
      const submissions = await storage.getSubmissions(sessionId as string);
      res.json(submissions);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch submissions" });
    }
  });

  app.post("/api/checkins", async (req: Request, res: Response) => {
    try {
      const sub = req.body;
      const created = await storage.insertSubmission(sub);
      res.status(201).json(created);
    } catch (e) {
      res.status(500).json({ error: "Failed to submit check-in" });
    }
  });

  app.get("/api/checkins/:sessionId", requireAuth, async (req: Request, res: Response) => {
    try {
      const submissions = await storage.getSubmissions(req.params.sessionId);
      res.json(submissions);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch submissions" });
    }
  });

  app.patch("/api/checkins/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const updated = await storage.updateSubmission(req.params.id, req.body);
      if (!updated) return res.status(404).json({ error: "Submission not found" });
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to update submission" });
    }
  });

  // --- Chat ---
  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const msg = req.body;
      const created = await storage.insertChatMessage(msg);
      res.status(201).json(created);
    } catch (e) {
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  app.get("/api/chat/:sessionId", async (req: Request, res: Response) => {
    try {
      const messages = await storage.getChatMessages(req.params.sessionId);
      res.json(messages);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch chat messages" });
    }
  });

  // --- Auth ---
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ error: "username and password required" });
      const existing = await storage.getUserByUsername(username);
      if (existing) return res.status(409).json({ error: "Username already exists" });
      const user = await storage.createUser({ username, password });
      res.status(201).json({ id: user.id, username: user.username });
    } catch (e) {
      res.status(500).json({ error: "Failed to register" });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ error: "username and password required" });
      const user = await storage.getUserByUsername(username);
      if (!user) return res.status(401).json({ error: "Invalid credentials" });
      
      // Verify password
      const userWithPassword = user as any;
      if (userWithPassword.password !== password) {
        return res.status(401).json({ error: "Invalid credentials" });
      }
      
      // Issue JWT on successful login
      const token = issueToken({ id: user.id, username: user.username });
      res.json({ id: user.id, username: user.username, token });
    } catch (e) {
      res.status(500).json({ error: "Failed to login" });
    }
  });

  app.get("/api/auth/me", async (req: Request, res: Response) => {
    // For demo: no real session, just echo userId param
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "userId required" });
    const user = await storage.getUser(userId as string);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ id: user.id, username: user.username });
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
      const { matchFace, Identity } = await import('./face-matcher');
      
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
