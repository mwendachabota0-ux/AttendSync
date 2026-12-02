var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/face-matcher.ts
var face_matcher_exports = {};
__export(face_matcher_exports, {
  THRESHOLD_MATCH: () => THRESHOLD_MATCH,
  THRESHOLD_UNCERTAIN: () => THRESHOLD_UNCERTAIN,
  calculateCentroid: () => calculateCentroid,
  cosineSimilarity: () => cosineSimilarity,
  euclideanDistance: () => euclideanDistance,
  matchFace: () => matchFace,
  matchMultipleFaces: () => matchMultipleFaces,
  smoothResults: () => smoothResults
});
function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }
  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }
  magnitudeA = Math.sqrt(magnitudeA);
  magnitudeB = Math.sqrt(magnitudeB);
  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }
  return dotProduct / (magnitudeA * magnitudeB);
}
function euclideanDistance(a, b) {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}
function matchFace(embedding, identities, options) {
  if (identities.length === 0) {
    return {
      match: false,
      uncertain: false,
      name: null,
      confidence: 0,
      confidencePct: 0,
      allScores: []
    };
  }
  const scores = identities.map((identity) => {
    const score = cosineSimilarity(embedding, identity.centroid);
    return {
      name: identity.name,
      score,
      sampleCount: identity.sampleCount
    };
  });
  scores.sort((a, b) => b.score - a.score);
  const bestMatch = scores[0];
  let adjustedThreshold = THRESHOLD_MATCH;
  if (options?.occluded) {
    adjustedThreshold -= 0.05;
  }
  const isMatch = bestMatch.score >= adjustedThreshold;
  const isUncertain = !isMatch && bestMatch.score >= THRESHOLD_UNCERTAIN;
  return {
    match: isMatch,
    uncertain: isUncertain,
    name: isMatch || isUncertain ? bestMatch.name : null,
    confidence: bestMatch.score,
    confidencePct: Math.round(bestMatch.score * 100),
    allScores: scores
  };
}
function matchMultipleFaces(embeddings, identities, options) {
  const results = embeddings.map((embedding, index) => {
    const occluded = options?.occludedFlags?.[index] ?? false;
    return matchFace(embedding, identities, { occluded });
  });
  return {
    results,
    faceCount: embeddings.length
  };
}
function calculateCentroid(embeddings) {
  if (embeddings.length === 0) {
    throw new Error("Cannot calculate centroid of empty embeddings array");
  }
  if (embeddings.length === 1) {
    return [...embeddings[0]];
  }
  const dimension = embeddings[0].length;
  const centroid = new Array(dimension).fill(0);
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
function smoothResults(history, currentResult, windowSize = 5) {
  const updatedHistory = [...history, currentResult].slice(-windowSize);
  const counts = /* @__PURE__ */ new Map();
  for (const name of updatedHistory) {
    if (name) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  let bestName = null;
  let bestCount = 0;
  for (const [name, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      bestName = name;
    }
  }
  return bestCount >= 3 ? bestName : null;
}
var THRESHOLD_MATCH, THRESHOLD_UNCERTAIN;
var init_face_matcher = __esm({
  "server/face-matcher.ts"() {
    "use strict";
    THRESHOLD_MATCH = 0.45;
    THRESHOLD_UNCERTAIN = 0.33;
  }
});

// vite-plugin-meta-images.ts
import fs2 from "fs";
import path3 from "path";
function metaImagesPlugin() {
  return {
    name: "vite-plugin-meta-images",
    transformIndexHtml(html) {
      const baseUrl = getDeploymentUrl();
      if (!baseUrl) {
        log("[meta-images] no Replit deployment domain found, skipping meta tag updates");
        return html;
      }
      const publicDir = path3.resolve(process.cwd(), "client", "public");
      const opengraphPngPath = path3.join(publicDir, "opengraph.png");
      const opengraphJpgPath = path3.join(publicDir, "opengraph.jpg");
      const opengraphJpegPath = path3.join(publicDir, "opengraph.jpeg");
      let imageExt = null;
      if (fs2.existsSync(opengraphPngPath)) {
        imageExt = "png";
      } else if (fs2.existsSync(opengraphJpgPath)) {
        imageExt = "jpg";
      } else if (fs2.existsSync(opengraphJpegPath)) {
        imageExt = "jpeg";
      }
      if (!imageExt) {
        log("[meta-images] OpenGraph image not found, skipping meta tag updates");
        return html;
      }
      const imageUrl = `${baseUrl}/opengraph.${imageExt}`;
      log("[meta-images] updating meta image tags to:", imageUrl);
      html = html.replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/g,
        `<meta property="og:image" content="${imageUrl}" />`
      );
      html = html.replace(
        /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/g,
        `<meta name="twitter:image" content="${imageUrl}" />`
      );
      return html;
    }
  };
}
function getDeploymentUrl() {
  if (process.env.REPLIT_INTERNAL_APP_DOMAIN) {
    const url = `https://${process.env.REPLIT_INTERNAL_APP_DOMAIN}`;
    log("[meta-images] using internal app domain:", url);
    return url;
  }
  if (process.env.REPLIT_DEV_DOMAIN) {
    const url = `https://${process.env.REPLIT_DEV_DOMAIN}`;
    log("[meta-images] using dev domain:", url);
    return url;
  }
  return null;
}
function log(...args) {
  if (process.env.NODE_ENV === "production") {
    console.log(...args);
  }
}
var init_vite_plugin_meta_images = __esm({
  "vite-plugin-meta-images.ts"() {
    "use strict";
  }
});

// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path4 from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
var vite_config_default;
var init_vite_config = __esm({
  async "vite.config.ts"() {
    "use strict";
    init_vite_plugin_meta_images();
    vite_config_default = defineConfig({
      plugins: [
        react(),
        runtimeErrorOverlay(),
        tailwindcss(),
        metaImagesPlugin(),
        ...process.env.NODE_ENV !== "production" && process.env.REPL_ID !== void 0 ? [
          await import("@replit/vite-plugin-cartographer").then(
            (m) => m.cartographer()
          ),
          await import("@replit/vite-plugin-dev-banner").then(
            (m) => m.devBanner()
          )
        ] : []
      ],
      resolve: {
        alias: {
          "@": path4.resolve(import.meta.dirname, "client", "src"),
          "@shared": path4.resolve(import.meta.dirname, "shared"),
          "@assets": path4.resolve(import.meta.dirname, "attached_assets")
        }
      },
      css: {
        postcss: {
          plugins: []
        }
      },
      root: path4.resolve(import.meta.dirname, "client"),
      build: {
        outDir: path4.resolve(import.meta.dirname, "dist/public"),
        emptyOutDir: true
      },
      server: {
        host: "0.0.0.0",
        allowedHosts: true,
        fs: {
          strict: false,
          allow: [".."]
        },
        proxy: {
          "/api": {
            target: `http://localhost:${process.env.SERVER_PORT || 5e3}`,
            changeOrigin: true
          },
          "/ws": {
            target: `ws://localhost:${process.env.SERVER_PORT || 5e3}`,
            ws: true,
            changeOrigin: true
          }
        }
      }
    });
  }
});

// server/vite.ts
var vite_exports = {};
__export(vite_exports, {
  setupVite: () => setupVite
});
import { createServer as createViteServer, createLogger } from "vite";
import fs3 from "fs";
import path5 from "path";
import { nanoid } from "nanoid";
async function setupVite(server, app2) {
  const replitDevDomain = process.env.REPLIT_DEV_DOMAIN;
  const serverOptions = {
    middlewareMode: true,
    hmr: {
      server,
      path: "/vite-hmr",
      ...replitDevDomain ? {
        host: replitDevDomain,
        protocol: "wss",
        clientPort: 443
      } : {}
    },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path5.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html"
      );
      let template = await fs3.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
var viteLogger;
var init_vite = __esm({
  async "server/vite.ts"() {
    "use strict";
    await init_vite_config();
    viteLogger = createLogger();
  }
});

// server/index.ts
import express2 from "express";
import cors from "cors";

// server/sqlite.ts
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var DB_PATH = process.env.ATTENDSYNC_DB_PATH || path.join(__dirname, "../data/attend_sync.db");
var db = new Database(DB_PATH);
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT,
      password TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS faces (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      descriptors TEXT,
      enrollment_date TEXT,
      enrollment_count INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      timestamp TEXT,
      data TEXT
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      session_id TEXT,
      timestamp TEXT,
      data TEXT
    );
    CREATE TABLE IF NOT EXISTS cooldowns (
      user_id TEXT PRIMARY KEY,
      timestamp INTEGER
    );
    
    -- KnoMiFACE Identity Table (Centroids)
    CREATE TABLE IF NOT EXISTS face_identities (
      name TEXT PRIMARY KEY,
      centroid TEXT NOT NULL,
      sample_count INTEGER DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
    
    -- KnoMiFACE Embeddings Table (Individual Face Photos)
    CREATE TABLE IF NOT EXISTS face_embeddings (
      id TEXT PRIMARY KEY,
      identity_name TEXT NOT NULL,
      embedding TEXT NOT NULL,
      photo TEXT,
      captured_at TEXT
    );
    
    -- Session Attendance Tracking (Face-based)
    CREATE TABLE IF NOT EXISTS session_attendance (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      identity_name TEXT NOT NULL,
      confidence REAL,
      detected_at TEXT,
      detection_count INTEGER DEFAULT 1,
      status TEXT DEFAULT 'present'
    );
    CREATE TABLE IF NOT EXISTS class_series (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS class_series_by_host ON class_series(host_id, archived, created_at);
    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      class_id TEXT NOT NULL,
      name TEXT NOT NULL,
      identifier TEXT NOT NULL DEFAULT '',
      email TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS participants_by_class ON participants(host_id, class_id, active);
    CREATE UNIQUE INDEX IF NOT EXISTS participants_unique_identifier
      ON participants(host_id, class_id, lower(identifier)) WHERE identifier <> '';
    CREATE TABLE IF NOT EXISTS attendance_exceptions (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      participant_name TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      changed_at TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      previous_status TEXT,
      UNIQUE(session_id, participant_id)
    );
    CREATE INDEX IF NOT EXISTS attendance_exceptions_by_session ON attendance_exceptions(host_id, session_id);
    CREATE TABLE IF NOT EXISTS correction_requests (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      checkin_id TEXT,
      participant_id TEXT NOT NULL,
      participant_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_at TEXT NOT NULL,
      reviewed_at TEXT,
      reviewed_by TEXT,
      review_note TEXT
    );
    CREATE INDEX IF NOT EXISTS correction_requests_by_session ON correction_requests(host_id, session_id, status, submitted_at);
    CREATE TABLE IF NOT EXISTS attendance_audit (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      checkin_id TEXT,
      participant_id TEXT,
      previous_status TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      changed_at TEXT NOT NULL,
      changed_by TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS attendance_audit_by_session ON attendance_audit(host_id, session_id, changed_at);
  `);
  const correctionRequestColumns = db.pragma("table_info(correction_requests)");
  if (!correctionRequestColumns.some((column) => column.name === "submitted_by_name")) {
    db.exec("ALTER TABLE correction_requests ADD COLUMN submitted_by_name TEXT");
  }
}

// server/sqlite-storage.ts
import { randomUUID } from "crypto";
var SQLiteStorage = class {
  async getUser(id) {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!row) return void 0;
    return {
      id: row.id,
      username: row.username,
      faceEncoding: row.face_encoding || null,
      password: row.password,
      createdAt: row.created_at || (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  async getUserByUsername(username) {
    const row = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (!row) return void 0;
    return {
      id: row.id,
      username: row.username,
      faceEncoding: row.face_encoding || null,
      password: row.password,
      createdAt: row.created_at || (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  async getClassesByHost(hostId, includeArchived = false) {
    const rows = db.prepare(
      `SELECT * FROM class_series WHERE host_id = ? ${includeArchived ? "" : "AND archived = 0"} ORDER BY created_at DESC`
    ).all(hostId);
    return rows.map((row) => this.classFromRow(row));
  }
  async getClassById(id, hostId) {
    const row = db.prepare("SELECT * FROM class_series WHERE id = ? AND host_id = ?").get(id, hostId);
    return row ? this.classFromRow(row) : void 0;
  }
  async createClass(hostId, data) {
    let id = typeof data.id === "string" && data.id ? data.id : randomUUID();
    const existing = db.prepare("SELECT id, host_id FROM class_series WHERE id = ?").get(id);
    if (existing) {
      if (existing.host_id === hostId) return this.getClassById(id, hostId);
      id = randomUUID();
    }
    const createdAt = typeof data.createdAt === "string" ? data.createdAt : (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      "INSERT INTO class_series (id, host_id, name, description, location, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, hostId, String(data.name).trim(), String(data.description || ""), String(data.location || ""), createdAt);
    return this.getClassById(id, hostId);
  }
  async updateClass(id, hostId, updates) {
    const current = await this.getClassById(id, hostId);
    if (!current || current.archived) return void 0;
    db.prepare(
      "UPDATE class_series SET name = ?, description = ?, location = ? WHERE id = ? AND host_id = ?"
    ).run(
      updates.name === void 0 ? current.name : String(updates.name).trim(),
      updates.description === void 0 ? current.description : String(updates.description || ""),
      updates.location === void 0 ? current.location : String(updates.location || ""),
      id,
      hostId
    );
    return this.getClassById(id, hostId);
  }
  async archiveClass(id, hostId) {
    const archive = db.transaction(() => {
      const result = db.prepare("UPDATE class_series SET archived = 1 WHERE id = ? AND host_id = ?").run(id, hostId);
      if (!result.changes) return false;
      db.prepare("UPDATE participants SET active = 0 WHERE class_id = ? AND host_id = ?").run(id, hostId);
      return true;
    });
    return archive();
  }
  async getParticipants(classId, hostId, includeInactive = false) {
    const rows = db.prepare(
      `SELECT * FROM participants WHERE class_id = ? AND host_id = ? ${includeInactive ? "" : "AND active = 1"} ORDER BY name COLLATE NOCASE`
    ).all(classId, hostId);
    return rows.map((row) => ({
      id: row.id,
      classId: row.class_id,
      name: row.name,
      identifier: row.identifier || "",
      email: row.email || void 0,
      active: Boolean(row.active),
      createdAt: row.created_at
    }));
  }
  async createParticipant(hostId, data) {
    let id = typeof data.id === "string" && data.id ? data.id : randomUUID();
    const existing = db.prepare("SELECT id, host_id FROM participants WHERE id = ?").get(id);
    if (existing) {
      if (existing.host_id === hostId) {
        return (await this.getParticipants(data.classId, hostId, true)).find((person) => person.id === id);
      }
      id = randomUUID();
    }
    db.prepare(
      "INSERT INTO participants (id, host_id, class_id, name, identifier, email, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
    ).run(id, hostId, data.classId, String(data.name).trim(), String(data.identifier || "").trim(), data.email || null, (/* @__PURE__ */ new Date()).toISOString());
    return (await this.getParticipants(data.classId, hostId, true)).find((person) => person.id === id);
  }
  async deactivateParticipant(id, hostId) {
    const result = db.prepare("UPDATE participants SET active = 0 WHERE id = ? AND host_id = ?").run(id, hostId);
    return result.changes > 0;
  }
  async createUser(user) {
    const id = user.id || randomUUID();
    const createdAt = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare("INSERT INTO users (id, username, password, created_at) VALUES (?, ?, ?, ?)").run(id, user.username, user.password, createdAt);
    return { id, username: user.username, faceEncoding: null, createdAt };
  }
  async insertSession(session) {
    const id = session.id || randomUUID();
    const hostId = session.hostId || session.userId;
    db.prepare("INSERT INTO sessions (id, user_id, timestamp, data) VALUES (?, ?, ?, ?)").run(id, hostId, session.timestamp || (/* @__PURE__ */ new Date()).toISOString(), JSON.stringify({ ...session, hostId }));
    return { ...session, id, hostId };
  }
  async getSession(id) {
    const row = db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
    if (!row) return void 0;
    const session = JSON.parse(row.data);
    return { ...session, hostId: session.hostId || session.userId || row.user_id };
  }
  async updateSession(id, updates) {
    const session = await this.getSession(id);
    if (!session) return void 0;
    const updated = { ...session, ...updates };
    db.prepare("UPDATE sessions SET data = ? WHERE id = ?").run(JSON.stringify(updated), id);
    return updated;
  }
  async getSessionsByHost(hostId) {
    const rows = db.prepare("SELECT * FROM sessions").all();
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
  async getActiveSessionByHost(hostId) {
    const timeValue = (value) => typeof value === "number" ? value : /^\d{10,}$/.test(String(value || "")) ? Number(value) : Date.parse(String(value || ""));
    return (await this.getSessionsByHost(hostId)).filter((session) => session.status === "active" || session.status === "paused").sort((left, right) => timeValue(right.createdAt || right.startTime) - timeValue(left.createdAt || left.startTime))[0];
  }
  async getSessionByJoinCode(code) {
    const normalized = String(code).trim().toLocaleLowerCase();
    const rows = db.prepare("SELECT * FROM sessions").all();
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
    return void 0;
  }
  async getSessionByHost(id, hostId) {
    const session = await this.getSession(id);
    return session && (session.hostId === hostId || session.userId === hostId) ? session : void 0;
  }
  async insertSubmission(sub) {
    const id = sub.id || randomUUID();
    db.prepare("INSERT INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)").run(id, sub.userId, sub.sessionId, sub.timestamp || (/* @__PURE__ */ new Date()).toISOString(), JSON.stringify(sub));
    return { ...sub, id };
  }
  async insertUniqueCheckin(sub) {
    const insert = db.transaction(() => {
      const existingRows = db.prepare("SELECT data FROM submissions WHERE session_id = ?").all(sub.sessionId);
      const duplicate = existingRows.map((row) => JSON.parse(row.data)).find((row) => row.participantId === sub.participantId);
      if (duplicate) return { duplicate: true, record: duplicate };
      const id = sub.id || randomUUID();
      const record = { ...sub, id };
      db.prepare("INSERT INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)").run(id, sub.userId, sub.sessionId, sub.timestamp || (/* @__PURE__ */ new Date()).toISOString(), JSON.stringify(record));
      return { duplicate: false, record };
    });
    return insert();
  }
  async getSubmissions(sessionId) {
    const rows = db.prepare("SELECT * FROM submissions WHERE session_id = ?").all(sessionId);
    return rows.map((r) => JSON.parse(r.data));
  }
  async getSubmission(id) {
    const row = db.prepare("SELECT data FROM submissions WHERE id = ?").get(id);
    return row ? JSON.parse(row.data) : void 0;
  }
  async getAttendanceExceptions(sessionId, hostId) {
    const rows = db.prepare(
      "SELECT * FROM attendance_exceptions WHERE session_id = ? AND host_id = ? ORDER BY changed_at DESC"
    ).all(sessionId, hostId);
    return rows.map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      participantId: row.participant_id,
      participantName: row.participant_name,
      status: row.status,
      reason: row.reason,
      changedAt: row.changed_at,
      changedBy: row.changed_by,
      previousStatus: row.previous_status || void 0
    }));
  }
  async saveAttendanceException(hostId, data, audit) {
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
        data.id || randomUUID(),
        hostId,
        data.sessionId,
        data.participantId,
        data.participantName,
        data.status,
        data.reason,
        data.changedAt,
        data.changedBy,
        data.previousStatus || null
      );
      db.prepare(`
        INSERT INTO attendance_audit
          (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
      `).run(
        audit.id || randomUUID(),
        hostId,
        data.sessionId,
        data.participantId,
        audit.previousStatus || "not_checked_in",
        data.status,
        data.reason,
        data.changedAt,
        data.changedBy
      );
    });
    save();
    return (await this.getAttendanceExceptions(data.sessionId, hostId)).find((exception) => exception.participantId === data.participantId);
  }
  async getCorrectionRequests(sessionId, hostId) {
    const rows = db.prepare(
      "SELECT * FROM correction_requests WHERE session_id = ? AND host_id = ? ORDER BY submitted_at DESC"
    ).all(sessionId, hostId);
    return rows.map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || void 0,
      participantId: row.participant_id,
      participantName: row.participant_name,
      submittedByName: row.submitted_by_name || void 0,
      reason: row.reason,
      status: row.status,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at || void 0,
      reviewedBy: row.reviewed_by || void 0,
      reviewNote: row.review_note || void 0
    }));
  }
  async getCorrectionRequest(id, hostId) {
    const row = db.prepare("SELECT * FROM correction_requests WHERE id = ? AND host_id = ?").get(id, hostId);
    if (!row) return void 0;
    return {
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || void 0,
      participantId: row.participant_id,
      participantName: row.participant_name,
      submittedByName: row.submitted_by_name || void 0,
      reason: row.reason,
      status: row.status,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at || void 0,
      reviewedBy: row.reviewed_by || void 0,
      reviewNote: row.review_note || void 0
    };
  }
  async createCorrectionRequest(hostId, data) {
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
      data.submittedAt
    );
    return (await this.getCorrectionRequests(data.sessionId, hostId)).find((request) => request.id === id);
  }
  async reviewCorrectionRequest(id, hostId, data, approvedException) {
    const review = db.transaction(() => {
      const result = db.prepare(`
        UPDATE correction_requests SET status = ?, reviewed_at = ?, reviewed_by = ?, review_note = ?
        WHERE id = ? AND host_id = ? AND status = 'pending'
      `).run(data.status, data.reviewedAt, data.reviewedBy, data.reviewNote || null, id, hostId);
      if (!result.changes) return void 0;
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
          exception.previousStatus || null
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
          audit.changedBy
        );
      }
      const row = db.prepare("SELECT * FROM correction_requests WHERE id = ? AND host_id = ?").get(id, hostId);
      return {
        id: row.id,
        sessionId: row.session_id,
        checkinId: row.checkin_id || void 0,
        participantId: row.participant_id,
        participantName: row.participant_name,
        submittedByName: row.submitted_by_name || void 0,
        reason: row.reason,
        status: row.status,
        submittedAt: row.submitted_at,
        reviewedAt: row.reviewed_at || void 0,
        reviewedBy: row.reviewed_by || void 0,
        reviewNote: row.review_note || void 0
      };
    });
    return review();
  }
  async getAttendanceAudits(sessionId, hostId) {
    const rows = db.prepare(
      "SELECT * FROM attendance_audit WHERE session_id = ? AND host_id = ? ORDER BY changed_at DESC"
    ).all(sessionId, hostId);
    return rows.map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      checkinId: row.checkin_id || "",
      participantId: row.participant_id || void 0,
      previousStatus: row.previous_status,
      status: row.status,
      reason: row.reason,
      changedAt: row.changed_at,
      changedBy: row.changed_by
    }));
  }
  async createAttendanceAudit(hostId, data) {
    const id = data.id || randomUUID();
    db.prepare(`
      INSERT INTO attendance_audit
        (id, host_id, session_id, checkin_id, participant_id, previous_status, status, reason, changed_at, changed_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      hostId,
      data.sessionId,
      data.checkinId || null,
      data.participantId || null,
      data.previousStatus,
      data.status,
      data.reason,
      data.changedAt,
      data.changedBy
    );
    return { ...data, id };
  }
  async updateSubmission(id, updates, audit) {
    const update = db.transaction(() => {
      const row = db.prepare("SELECT * FROM submissions WHERE id = ?").get(id);
      if (!row) return void 0;
      const updated = { ...JSON.parse(row.data), ...updates };
      db.prepare("UPDATE submissions SET data = ? WHERE id = ?").run(JSON.stringify(updated), id);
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
          audit.changedBy
        );
      }
      return updated;
    });
    return update();
  }
  async updateUser(id, updates) {
    const user = await this.getUser(id);
    if (!user) return void 0;
    if (updates.password !== void 0) {
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(updates.password, id);
    }
    return { ...user, ...updates };
  }
  async upsertFaceProfile(profile) {
    const id = profile.id || profile.userId || randomUUID();
    db.prepare("INSERT OR REPLACE INTO faces (id, user_id, name, descriptors, enrollment_date, enrollment_count) VALUES (?, ?, ?, ?, ?, ?)").run(id, profile.userId, profile.userName, JSON.stringify(profile.faceDescriptors), profile.enrollmentDate, profile.enrollmentCount);
    return { ...profile, id };
  }
  async getFaceProfileByUserId(userId) {
    const row = db.prepare("SELECT * FROM faces WHERE user_id = ?").get(userId);
    return row ? { ...row, faceDescriptors: JSON.parse(row.descriptors) } : void 0;
  }
  async searchFaceProfiles(query) {
    const rows = db.prepare("SELECT name, sample_count, created_at FROM face_identities WHERE name LIKE ?").all(`%${query}%`);
    return rows.map((r) => {
      const photoRow = db.prepare("SELECT photo FROM face_embeddings WHERE identity_name = ? AND photo IS NOT NULL ORDER BY captured_at DESC LIMIT 1").get(r.name);
      return {
        userId: r.name,
        // Use name as userId for KnoMiFACE
        userName: r.name,
        participantId: r.name,
        formData: { "Full Name": r.name },
        photo: photoRow?.photo || null,
        enrollmentDate: r.created_at,
        sampleCount: parseInt(r.sample_count, 10)
      };
    });
  }
  async searchUsers(query) {
    const rows = db.prepare("SELECT * FROM users WHERE username LIKE ?").all(`%${query}%`);
    return rows.map((r) => ({ id: r.id, username: r.username }));
  }
  async verifyFace(descriptor, opts) {
    return {
      verified: false,
      confidence: 0,
      distance: 1,
      message: "Face verification not implemented",
      userId: void 0,
      userName: void 0
    };
  }
  async deleteFaceProfile(userId) {
    db.prepare("DELETE FROM faces WHERE user_id = ?").run(userId);
    return true;
  }
  async getCooldown(userId) {
    const COOLDOWN_DURATION_MS = 6e4;
    const row = db.prepare("SELECT timestamp FROM cooldowns WHERE user_id = ?").get(userId);
    if (!row) {
      return null;
    }
    const elapsed = Date.now() - row.timestamp;
    const remainingMs = COOLDOWN_DURATION_MS - elapsed;
    if (remainingMs <= 0) {
      db.prepare("DELETE FROM cooldowns WHERE user_id = ?").run(userId);
      return null;
    }
    return {
      timestamp: row.timestamp,
      remainingMs
    };
  }
  async setCooldown(userId) {
    const timestamp = Date.now();
    db.prepare("INSERT OR REPLACE INTO cooldowns (user_id, timestamp) VALUES (?, ?)").run(userId, timestamp);
  }
  async clearCooldown(userId) {
    db.prepare("DELETE FROM cooldowns WHERE user_id = ?").run(userId);
  }
  async getActiveSession() {
    const allRows = db.prepare("SELECT * FROM sessions ORDER BY timestamp DESC").all();
    for (const row of allRows) {
      try {
        const session = JSON.parse(row.data);
        if (session.status === "active" || session.status === "paused") {
          return { ...session, hostId: session.hostId || session.userId || row.user_id };
        }
      } catch {
        continue;
      }
    }
    return void 0;
  }
  async setActiveSession(session) {
    if (session) {
      const existing = await this.getSession(session.id);
      if (existing) {
        await this.updateSession(session.id, session);
      } else {
        await this.insertSession({ ...session, userId: session.hostId, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
      }
    }
  }
  classFromRow(row) {
    return {
      id: row.id,
      hostId: row.host_id,
      name: row.name,
      description: row.description || "",
      location: row.location || "",
      createdAt: row.created_at,
      archived: Boolean(row.archived)
    };
  }
  async clearActiveSession(sessionId) {
    const session = await this.getSession(sessionId);
    if (session) {
      await this.updateSession(sessionId, { ...session, status: "completed", stoppedAt: Date.now() });
    }
  }
  async deleteSession(sessionId) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  }
  // --- KnoMiFACE Identity Management ---
  async saveFaceEmbedding(name, embedding, photo) {
    const capturedAt = (/* @__PURE__ */ new Date()).toISOString();
    const embeddingId = randomUUID();
    db.prepare("INSERT INTO face_embeddings (id, identity_name, embedding, photo, captured_at) VALUES (?, ?, ?, ?, ?)").run(embeddingId, name, JSON.stringify(embedding), photo || null, capturedAt);
    const rows = db.prepare("SELECT embedding FROM face_embeddings WHERE identity_name = ?").all(name);
    const embeddings = rows.map((r) => JSON.parse(r.embedding));
    const centroid = this.calculateCentroid(embeddings);
    const sampleCount = embeddings.length;
    const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(`INSERT OR REPLACE INTO face_identities 
      (name, centroid, sample_count, created_at, updated_at) 
      VALUES (?, ?, ?, COALESCE((SELECT created_at FROM face_identities WHERE name = ?), ?), ?)`).run(name, JSON.stringify(centroid), String(sampleCount), name, capturedAt, updatedAt);
    return {
      success: true,
      sampleCount,
      ready: sampleCount >= 3
      // Ready if 3+ samples
    };
  }
  async getAllFaceIdentities() {
    const rows = db.prepare("SELECT name, centroid, sample_count, created_at FROM face_identities").all();
    return rows.map((r) => ({
      name: r.name,
      centroid: JSON.parse(r.centroid),
      sampleCount: parseInt(r.sample_count, 10),
      createdAt: r.created_at
    }));
  }
  async getFaceEmbeddingsForIdentity(name) {
    const rows = db.prepare("SELECT embedding, captured_at, photo FROM face_embeddings WHERE identity_name = ?").all(name);
    return rows.map((r) => ({
      embedding: JSON.parse(r.embedding),
      capturedAt: r.captured_at,
      photo: r.photo || void 0
    }));
  }
  async deleteFaceIdentity(name) {
    db.prepare("DELETE FROM face_embeddings WHERE identity_name = ?").run(name);
    db.prepare("DELETE FROM face_identities WHERE name = ?").run(name);
    return true;
  }
  // --- Session Attendance (Face-based) ---
  async recordAttendance(sessionId, identityName, confidence, status = "present") {
    const detectedAt = (/* @__PURE__ */ new Date()).toISOString();
    const id = randomUUID();
    const existing = db.prepare("SELECT id, detection_count FROM session_attendance WHERE session_id = ? AND identity_name = ?").get(sessionId, identityName);
    if (existing) {
      const newCount = parseInt(existing.detection_count, 10) + 1;
      db.prepare("UPDATE session_attendance SET detection_count = ?, confidence = ?, detected_at = ?, status = ? WHERE id = ?").run(String(newCount), String(confidence), detectedAt, status, existing.id);
    } else {
      db.prepare("INSERT INTO session_attendance (id, session_id, identity_name, confidence, detected_at, detection_count, status) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, sessionId, identityName, String(confidence), detectedAt, "1", status);
    }
  }
  async getSessionAttendance(sessionId) {
    const rows = db.prepare("SELECT identity_name, confidence, detected_at, detection_count, status FROM session_attendance WHERE session_id = ? ORDER BY detected_at DESC").all(sessionId);
    return rows.map((r) => ({
      identityName: r.identity_name,
      confidence: parseFloat(r.confidence),
      detectedAt: r.detected_at,
      detectionCount: parseInt(r.detection_count, 10),
      status: r.status
    }));
  }
  async clearSessionAttendance(sessionId) {
    db.prepare("DELETE FROM session_attendance WHERE session_id = ?").run(sessionId);
  }
  // Helper: Calculate centroid (average of embeddings)
  calculateCentroid(embeddings) {
    if (embeddings.length === 0) {
      throw new Error("Cannot calculate centroid of empty embeddings array");
    }
    const dimension = embeddings[0].length;
    const centroid = new Array(dimension).fill(0);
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
};

// server/supabase-storage.ts
import { createClient } from "@supabase/supabase-js";
var SupabaseStorage = class {
  supabase;
  constructor() {
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Supabase credentials are required for SupabaseStorage");
    }
    this.supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  // --- Users ---
  async createUser(data) {
    const { data: user, error } = await this.supabase.from("users").insert({ username: data.username, password: data.password }).select().single();
    if (error) throw error;
    return user;
  }
  async getUserByUsername(username) {
    const { data, error } = await this.supabase.from("users").select("*").eq("username", username).single();
    if (error && error.code !== "PGRST116") throw error;
    return data;
  }
  async getUser(id) {
    const { data, error } = await this.supabase.from("users").select("*").eq("id", id).single();
    if (error && error.code !== "PGRST116") throw error;
    return data;
  }
  async searchUsers(query) {
    const { data, error } = await this.supabase.from("users").select("*").ilike("username", `%${query}%`).limit(10);
    if (error) throw error;
    return data || [];
  }
  // --- Sessions ---
  async insertSession(session) {
    const { data, error } = await this.supabase.from("sessions").insert({
      id: session.id,
      host_id: session.hostId,
      host_name: session.hostName,
      status: session.status,
      form_schema: session.formSchema || "{}",
      connected_clients: session.connectedClients || "[]",
      start_time: session.startTime,
      late_threshold: session.lateThreshold,
      require_profile_picture: session.requireProfilePicture,
      allow_avatars: session.allowAvatars
    }).select().single();
    if (error) throw error;
    return data;
  }
  async getSession(id) {
    const { data, error } = await this.supabase.from("sessions").select("*").eq("id", id).single();
    if (error && error.code !== "PGRST116") throw error;
    return data;
  }
  async updateSession(id, updates) {
    const { data, error } = await this.supabase.from("sessions").update({
      status: updates.status,
      form_schema: updates.formSchema,
      connected_clients: updates.connectedClients,
      start_time: updates.startTime,
      late_threshold: updates.lateThreshold,
      require_profile_picture: updates.requireProfilePicture,
      allow_avatars: updates.allowAvatars
    }).eq("id", id).select().single();
    if (error) throw error;
    return data;
  }
  async getSessionsByHost(hostId) {
    const { data, error } = await this.supabase.from("sessions").select("*").eq("host_id", hostId).order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  }
  async getActiveSession() {
    const { data, error } = await this.supabase.from("sessions").select("*").in("status", ["active", "paused"]).order("created_at", { ascending: false }).limit(1).single();
    if (error && error.code !== "PGRST116") throw error;
    return data;
  }
  async setActiveSession(session) {
    const { error } = await this.supabase.from("sessions").upsert({
      id: session.id,
      host_id: session.hostId,
      host_name: session.hostName,
      status: session.status,
      form_schema: session.formSchema || "{}",
      connected_clients: session.connectedClients || "[]",
      start_time: session.startTime,
      late_threshold: session.lateThreshold,
      require_profile_picture: session.requireProfilePicture,
      allow_avatars: session.allowAvatars
    });
    if (error) throw error;
  }
  async clearActiveSession(sessionId) {
    const { error } = await this.supabase.from("sessions").update({ status: "closed" }).eq("id", sessionId);
    if (error) throw error;
  }
  // --- Submissions ---
  async insertSubmission(submission) {
    const { data, error } = await this.supabase.from("submissions").insert({
      id: submission.id,
      session_id: submission.sessionId,
      client_id: submission.clientId,
      client_name: submission.clientName,
      timestamp: submission.timestamp,
      data: submission.data || "{}",
      photo: submission.photo,
      face_verified: submission.faceVerified,
      status: submission.status,
      manual_override: submission.manualOverride
    }).select().single();
    if (error) throw error;
    return data;
  }
  async getSubmissions(sessionId) {
    const { data, error } = await this.supabase.from("submissions").select("*").eq("session_id", sessionId).order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  }
  async updateSubmission(id, updates) {
    const { data, error } = await this.supabase.from("submissions").update({
      status: updates.status,
      manual_override: updates.manualOverride,
      face_verified: updates.faceVerified
    }).eq("id", id).select().single();
    if (error) throw error;
    return data;
  }
  // --- Face Recognition ---
  async upsertFaceProfile(profile) {
    const { data, error } = await this.supabase.from("registered_faces").upsert({
      user_id: profile.userId,
      user_name: profile.userName,
      participant_id: profile.participantId,
      form_data: profile.formData,
      photo: profile.photo,
      face_encodings: JSON.stringify(profile.faceDescriptors),
      enrollment_date: profile.enrollmentDate,
      enrollment_count: profile.enrollmentCount || 0
    }).select().single();
    if (error) throw error;
    return {
      userId: data.user_id,
      userName: data.user_name,
      participantId: data.participant_id,
      formData: data.form_data,
      photo: data.photo,
      faceDescriptors: JSON.parse(data.face_encodings),
      enrollmentDate: data.enrollment_date,
      enrollmentCount: data.enrollment_count
    };
  }
  async getFaceProfileByUserId(userId) {
    const { data, error } = await this.supabase.from("registered_faces").select("*").eq("user_id", userId).single();
    if (error && error.code !== "PGRST116") throw error;
    if (!data) return null;
    return {
      userId: data.user_id,
      userName: data.user_name,
      participantId: data.participant_id,
      formData: data.form_data,
      photo: data.photo,
      faceDescriptors: JSON.parse(data.face_encodings),
      enrollmentDate: data.enrollment_date,
      enrollmentCount: data.enrollment_count
    };
  }
  async searchFaceProfiles(query) {
    const { data, error } = await this.supabase.from("registered_faces").select("*").or(`user_name.ilike.%${query}%,user_id.ilike.%${query}%`).limit(10);
    if (error) throw error;
    return (data || []).map((d) => ({
      userId: d.user_id,
      userName: d.user_name,
      participantId: d.participant_id,
      formData: d.form_data,
      photo: d.photo,
      faceDescriptors: JSON.parse(d.face_encodings),
      enrollmentDate: d.enrollment_date,
      enrollmentCount: d.enrollment_count
    }));
  }
  async deleteFaceProfile(userId) {
    const { error } = await this.supabase.from("registered_faces").delete().eq("user_id", userId);
    if (error) throw error;
    return true;
  }
  async verifyFace(descriptor, options) {
    const { data: faces, error } = await this.supabase.from("registered_faces").select("*");
    if (error) throw error;
    let bestMatch = null;
    let bestDistance = Infinity;
    for (const face of faces || []) {
      const storedDescriptors = JSON.parse(face.face_encodings);
      for (const storedDescriptor of storedDescriptors) {
        const distance = this.euclideanDistance(descriptor, storedDescriptor);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestMatch = face;
        }
      }
    }
    const threshold = 0.6;
    const verified = bestDistance < threshold;
    if (verified && bestMatch) {
      return {
        verified: true,
        userId: bestMatch.user_id,
        userName: bestMatch.user_name,
        confidence: 1 - bestDistance,
        distance: bestDistance,
        message: "Face verified successfully"
      };
    }
    return {
      verified: false,
      userId: null,
      userName: null,
      confidence: 0,
      distance: bestDistance,
      message: "Face not recognized"
    };
  }
  euclideanDistance(a, b) {
    if (a.length !== b.length) return Infinity;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += Math.pow(a[i] - b[i], 2);
    }
    return Math.sqrt(sum);
  }
  // --- Cooldowns ---
  async setCooldown(userId) {
    const timestamp = Date.now();
    const { error } = await this.supabase.from("cooldowns").upsert({ user_id: userId, timestamp });
    if (error) throw error;
  }
  async getCooldown(userId) {
    const { data, error } = await this.supabase.from("cooldowns").select("*").eq("user_id", userId).single();
    if (error && error.code !== "PGRST116") return null;
    if (!data) return null;
    const cooldownDuration = 6e4;
    const elapsed = Date.now() - data.timestamp;
    const remainingMs = Math.max(0, cooldownDuration - elapsed);
    return {
      active: remainingMs > 0,
      remainingMs
    };
  }
};

// server/storage.ts
var useSupabase = process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY;
var storage;
if (useSupabase) {
  console.log("\u2705 Using Supabase cloud storage");
  storage = new SupabaseStorage();
} else {
  console.log("\u2139\uFE0F  Using SQLite local storage (set Supabase credentials to use cloud)");
  storage = new SQLiteStorage();
}

// server/auth.ts
import jwt from "jsonwebtoken";
var JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET;
var JWT_EXPIRES_IN = "2h";
function issueToken(payload) {
  if (!JWT_SECRET) throw new Error("Set SESSION_SECRET or JWT_SECRET before issuing login tokens.");
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}
function verifyToken(token) {
  if (!JWT_SECRET) throw new Error("Set SESSION_SECRET or JWT_SECRET before verifying login tokens.");
  return jwt.verify(token, JWT_SECRET);
}
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  try {
    const token = authHeader.split(" ")[1];
    req.user = verifyToken(token);
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// server/routes.ts
import { randomBytes, randomUUID as randomUUID2, scryptSync, timingSafeEqual } from "crypto";
import { networkInterfaces } from "os";
import { readFileSync } from "fs";
import { join } from "path";
import { z } from "zod";
import * as XLSX from "xlsx";
var getLocalIpAddress = () => {
  const interfaces = networkInterfaces();
  let localIp = "127.0.0.1";
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal && iface.address.startsWith("192.168")) {
        localIp = iface.address;
        break;
      }
      if (iface.family === "IPv4" && !iface.internal && (/^10\./.test(iface.address) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(iface.address))) {
        localIp = iface.address;
        break;
      }
    }
  }
  return localIp;
};
var activeSession = {
  data: null,
  lastUpdate: 0
};
var classInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1e3).optional().default(""),
  location: z.string().max(160).optional().default(""),
  createdAt: z.string().datetime().optional()
});
var participantInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  identifier: z.string().trim().max(120).optional().default(""),
  email: z.union([z.string().email(), z.literal("")]).optional()
});
var sessionInputSchema = z.object({
  classId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(120),
  startTime: z.union([z.number(), z.string().min(1)]),
  lateThreshold: z.coerce.number().min(0).max(720)
});
var checkinInputSchema = z.object({
  sessionId: z.string().min(1),
  clientName: z.string().trim().min(1).max(120),
  participantId: z.string().optional(),
  data: z.record(z.unknown()).optional()
});
var exceptionInputSchema = z.object({
  participantId: z.string().min(1),
  status: z.enum(["absent", "excused"]),
  reason: z.string().trim().min(1).max(500)
});
var correctionRequestInputSchema = z.object({
  sessionId: z.string().min(1),
  checkinId: z.string().min(1).optional(),
  participantName: z.string().trim().min(1).max(120).optional(),
  identifier: z.string().trim().max(120).optional().default(""),
  submittedByName: z.string().trim().max(120).optional().default(""),
  reason: z.string().trim().min(1).max(1e3)
}).refine((data) => Boolean(data.checkinId || data.participantName), {
  path: ["participantName"],
  message: "Choose a check-in or enter the participant's name."
});
function parseTimestamp(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (/^\d{10,}$/.test(value)) return Number(value);
  return Date.parse(value);
}
function computedCheckinStatus(checkin, session) {
  if (checkin.manualOverride) return checkin.status === "late" ? "late" : "present";
  const checkedInAt = parseTimestamp(checkin.timestamp);
  const startsAt = parseTimestamp(session.startTime);
  const graceMinutes = Number(session.lateThreshold);
  return Number.isFinite(checkedInAt) && Number.isFinite(startsAt) && checkedInAt > startsAt + Math.max(0, graceMinutes || 0) * 6e4 ? "late" : "present";
}
function requestUser(req) {
  const user = req.user;
  return user?.id ? { id: String(user.id), username: String(user.username || "Organizer") } : void 0;
}
function publicSession(session) {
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
    createdAt: session.createdAt
  };
}
function makeJoinCode() {
  return randomBytes(4).toString("hex").toUpperCase();
}
function normalizeName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const digest = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${digest}`;
}
function safeStringEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
function verifyPassword(stored, provided) {
  const [scheme, salt, digest] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !digest) return safeStringEqual(stored, provided);
  const expected = Buffer.from(digest, "hex");
  const actual = scryptSync(provided, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function broadcastToClients(event, data) {
  if (!wss) return;
  const message = JSON.stringify({ event, data });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}
async function registerRoutes(httpServer2, app2) {
  app2.use("/api/face", (_req, res) => {
    res.status(410).json({ error: "Face matching is not available. Use the account-free check-in flow instead." });
  });
  app2.post("/api/search-user", (_req, res) => {
    res.status(410).json({ error: "Face-based attendee search is not available. Use the class roster check-in flow instead." });
  });
  app2.get("/api/server-info", (req, res) => {
    const port = parseInt(process.env.PORT || "3001", 10);
    const serverIp = getLocalIpAddress();
    let protocol = "http";
    try {
      const certPath2 = join(process.cwd(), "cert.pem");
      const keyPath2 = join(process.cwd(), "key.pem");
      readFileSync(certPath2);
      readFileSync(keyPath2);
      protocol = "https";
    } catch {
    }
    res.json({
      serverIp,
      serverPort: port,
      protocol
    });
  });
  app2.get("/api/classes", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view your classes." });
      res.json(await storage.getClassesByHost(user.id, req.query.includeArchived === "true"));
    } catch {
      res.status(500).json({ error: "Classes could not be loaded." });
    }
  });
  app2.post("/api/classes", requireAuth, async (req, res) => {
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
  app2.patch("/api/classes/:id", requireAuth, async (req, res) => {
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
  app2.delete("/api/classes/:id", requireAuth, async (req, res) => {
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
  app2.get("/api/classes/:classId/participants", requireAuth, async (req, res) => {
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
  app2.post("/api/classes/:classId/participants", requireAuth, async (req, res) => {
    const parsed = participantInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter the participant's name and valid details." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update this roster." });
      const classRecord = await storage.getClassById(req.params.classId, user.id);
      if (!classRecord || classRecord.archived) return res.status(404).json({ error: "Class not found." });
      const current = await storage.getParticipants(req.params.classId, user.id);
      const identifier = parsed.data.identifier?.trim().toLocaleLowerCase();
      if (identifier && current.some((person) => person.identifier?.trim().toLocaleLowerCase() === identifier)) {
        return res.status(409).json({ error: "That identifier is already on this class roster." });
      }
      const created = await storage.createParticipant(user.id, { ...parsed.data, classId: req.params.classId });
      res.status(201).json(created);
    } catch (error) {
      if (error?.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "That identifier is already on this class roster." });
      }
      res.status(500).json({ error: "The participant could not be added." });
    }
  });
  app2.delete("/api/participants/:id", requireAuth, async (req, res) => {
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
  app2.post("/api/session/sync", (req, res) => {
    res.status(410).json({ error: "Session sync is no longer supported. Use the managed session endpoints." });
  });
  app2.post("/api/host/session", requireAuth, async (req, res) => {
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
  app2.get("/api/session/active", async (req, res) => {
    res.json({ session: null });
  });
  app2.get("/api/host/session/active", requireAuth, async (req, res) => {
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
  app2.get("/api/sessions/public/:id", async (req, res) => {
    try {
      const byId = await storage.getSession(req.params.id);
      const session = byId?.status === "completed" ? byId : await storage.getSessionByJoinCode(req.params.id);
      if (!session) return res.status(404).json({ error: "This session link is not active." });
      res.json({ session: publicSession(session) });
    } catch {
      res.status(500).json({ error: "The session could not be loaded." });
    }
  });
  app2.post("/api/sessions/join", async (req, res) => {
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
  app2.get("/api/sessions/available", (req, res) => {
    res.json({ sessions: [] });
  });
  app2.get("/api/summary/:sessionId", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.sessionId, user.id) : void 0;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const submissions = await storage.getSubmissions(session.id);
      const summary = {};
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
  app2.get("/api/export/submissions/:sessionId", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.sessionId, user.id) : void 0;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const submissions = await storage.getSubmissions(session.id);
      if (!submissions.length) return res.status(404).json({ error: "No submissions found for this session." });
      const rows = submissions.map((submission) => ({
        ...submission,
        data: typeof submission.data === "string" ? submission.data : JSON.stringify(submission.data)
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
  app2.get("/api/network/local-ip", (_req, res) => {
    const localIp = getLocalIpAddress();
    res.json({ localIp });
  });
  app2.post("/api/search-user", requireAuth, async (req, res) => {
    try {
      const { query } = req.body;
      console.log(`\u{1F4CB} Search request received: "${query}"`);
      if (!query || typeof query !== "string" || query.trim().length === 0) {
        return res.status(400).json({ error: "Search query required" });
      }
      const results = await storage.searchUsers(query);
      console.log(`\u{1F4CB} Search results: ${results.length} users found`);
      if (results.length === 0) {
        console.log(`   No users matched the query`);
        return res.status(404).json({ error: "User not found" });
      }
      const user = results[0];
      const faceProfile = await storage.getFaceProfileByUserId(user.id);
      const enrolledFaceCount = faceProfile?.faceDescriptors?.length || 0;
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
  app2.get("/api/face/search", async (req, res) => {
    try {
      const query = String(req.query.query || "");
      const results = await storage.searchFaceProfiles(query);
      const safeResults = results.map((r) => ({
        userId: r.userId,
        userName: r.userName,
        participantId: r.participantId,
        formData: r.formData,
        photo: r.photo,
        enrollmentDate: r.enrollmentDate
      }));
      res.json({ results: safeResults });
    } catch (err) {
      console.error("Face search error:", err);
      res.status(500).json({ error: "Failed to search face profiles" });
    }
  });
  app2.post("/api/face/verify", requireAuth, async (req, res) => {
    try {
      const { descriptor, expectedUserId, expectedParticipantId } = req.body;
      console.log("\u{1F50D} Face verification request:", {
        descriptorLength: Array.isArray(descriptor) ? descriptor.length : "not array",
        expectedUserId,
        expectedParticipantId
      });
      if (!Array.isArray(descriptor) || descriptor.length === 0) {
        console.log("\u274C Invalid descriptor");
        return res.status(400).json({ error: "descriptor array required" });
      }
      const result = await storage.verifyFace(descriptor, { expectedUserId, expectedParticipantId });
      console.log("\u{1F3AF} Verification result:", {
        verified: result.verified,
        confidence: result.confidence,
        distance: result.distance,
        message: result.message,
        userId: result.userId,
        userName: result.userName
      });
      if (result.verified && result.userId) {
        const cooldownStatus = await storage.getCooldown(result.userId);
        if (cooldownStatus && cooldownStatus.remainingMs > 0) {
          const waitSeconds = Math.ceil(cooldownStatus.remainingMs / 1e3);
          console.log(`\u23F1\uFE0F Cooldown active for ${result.userId}. Wait ${waitSeconds}s before next attendance.`);
          return res.json({
            ...result,
            verified: false,
            cooldownActive: true,
            cooldownRemainingSeconds: waitSeconds,
            message: `Already marked present. Please wait ${waitSeconds} seconds.`
          });
        }
        await storage.setCooldown(result.userId);
        console.log(`\u2705 Persistent cooldown set for ${result.userId}`);
      }
      res.json(result);
    } catch (err) {
      console.error("\u274C Face verification error:", err);
      res.status(500).json({ error: "Failed to verify face" });
    }
  });
  app2.get("/api/face/is-enrolled/:userId", requireAuth, async (req, res) => {
    try {
      const { userId } = req.params;
      const profile = await storage.getFaceProfileByUserId(userId);
      const isEnrolled = !!profile && Array.isArray(profile.faceDescriptors) && profile.faceDescriptors.length > 0;
      res.json({
        enrolled: isEnrolled,
        userId,
        enrolledAt: isEnrolled ? profile?.enrollment_date : null
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to check face enrollment" });
    }
  });
  app2.delete("/api/face/:userId", requireAuth, async (req, res) => {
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
  app2.post("/api/sessions", requireAuth, async (req, res) => {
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
        id: randomUUID2(),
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
        expectedParticipants: roster.map((person) => ({
          id: person.id,
          name: person.name,
          identifier: person.identifier || ""
        }))
      };
      const created = await storage.insertSession(session);
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "The session could not be started." });
    }
  });
  app2.get("/api/sessions/:id", requireAuth, async (req, res) => {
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
  app2.patch("/api/sessions/:id", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to update this session." });
      const current = await storage.getSessionByHost(req.params.id, user.id);
      if (!current) return res.status(404).json({ error: "Session not found" });
      const updates = {};
      if (req.body?.status !== void 0) {
        if (!["active", "paused", "completed"].includes(req.body.status)) {
          return res.status(400).json({ error: "Choose a valid session status." });
        }
        updates.status = req.body.status;
        if (req.body.status === "completed") updates.stoppedAt = Date.now();
      }
      if (req.body?.announcement !== void 0) {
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
  app2.delete("/api/sessions/:id", requireAuth, async (req, res) => {
    res.status(405).json({ error: "Session records are retained. Close the session instead." });
  });
  app2.get("/api/sessions", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to view session history." });
      const sessions = await storage.getSessionsByHost(user.id);
      res.json(sessions);
    } catch {
      res.status(500).json({ error: "Session history could not be loaded." });
    }
  });
  app2.get("/api/submissions/list", requireAuth, async (req, res) => {
    try {
      const { sessionId } = req.query;
      if (!sessionId) return res.status(400).json({ error: "sessionId required" });
      const user = requestUser(req);
      if (!user || !await storage.getSessionByHost(sessionId, user.id)) {
        return res.status(404).json({ error: "Session not found." });
      }
      const submissions = await storage.getSubmissions(sessionId);
      res.json(submissions);
    } catch {
      res.status(500).json({ error: "Check-ins could not be loaded." });
    }
  });
  app2.post("/api/checkins", async (req, res) => {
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
      let participant = parsed.data.participantId ? roster.find((person) => person.id === parsed.data.participantId) : void 0;
      if (!participant && identifier) {
        const byIdentifier = roster.filter((person) => String(person.identifier || "").trim().toLocaleLowerCase() === identifier.toLocaleLowerCase());
        if (byIdentifier.length === 1) participant = byIdentifier[0];
      }
      if (!participant) {
        const byName = roster.filter((person) => normalizeName(person.name) === normalizeName(attendeeName));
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
      if (existing.some((row) => row.participantId === participant.id)) {
        return res.status(409).json({ error: "You are already checked in for this session." });
      }
      const timestamp = Date.now();
      const checkinResult = await storage.insertUniqueCheckin({
        id: randomUUID2(),
        sessionId: session.id,
        userId: session.hostId,
        clientId: randomUUID2(),
        participantId: participant.id,
        clientName: participant.name,
        timestamp,
        status: computedCheckinStatus({ timestamp }, session),
        data: { Name: participant.name, Identifier: participant.identifier || "" }
      });
      if (checkinResult.duplicate) return res.status(409).json({ error: "You are already checked in for this session." });
      const created = checkinResult.record;
      broadcastToClients("checkin", { sessionId: session.id, submission: created });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Your check-in could not be recorded." });
    }
  });
  app2.get("/api/checkins/:sessionId", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      if (!user || !await storage.getSessionByHost(req.params.sessionId, user.id)) {
        return res.status(404).json({ error: "Session not found." });
      }
      const submissions = await storage.getSubmissions(req.params.sessionId);
      res.json(submissions);
    } catch {
      res.status(500).json({ error: "Check-ins could not be loaded." });
    }
  });
  app2.patch("/api/checkins/:id", requireAuth, async (req, res) => {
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
        changedAt: (/* @__PURE__ */ new Date()).toISOString(),
        changedBy: user.username,
        previousStatus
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
        changedBy: user.username
      });
      if (!updated) return res.status(404).json({ error: "Check-in not found." });
      res.json(updated);
    } catch {
      res.status(500).json({ error: "The check-in could not be corrected." });
    }
  });
  app2.get("/api/sessions/:id/details", requireAuth, async (req, res) => {
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.id, user.id) : void 0;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const [checkins, exceptions, correctionAudits, correctionRequests] = await Promise.all([
        storage.getSubmissions(session.id),
        storage.getAttendanceExceptions(session.id, user.id),
        storage.getAttendanceAudits(session.id, user.id),
        storage.getCorrectionRequests(session.id, user.id)
      ]);
      res.json({ session, checkins, exceptions, correctionAudits, correctionRequests });
    } catch {
      res.status(500).json({ error: "Session attendance details could not be loaded." });
    }
  });
  app2.post("/api/sessions/:id/exceptions", requireAuth, async (req, res) => {
    const parsed = exceptionInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a status and enter a reason." });
    try {
      const user = requestUser(req);
      const session = user ? await storage.getSessionByHost(req.params.id, user.id) : void 0;
      if (!session) return res.status(404).json({ error: "Session not found." });
      const participant = (session.expectedParticipants || []).find((person) => person.id === parsed.data.participantId);
      if (!participant) return res.status(404).json({ error: "Participant is not on this session's roster." });
      const current = (await storage.getAttendanceExceptions(session.id, user.id)).find((exception2) => exception2.participantId === participant.id);
      const changedAt = (/* @__PURE__ */ new Date()).toISOString();
      const exception = await storage.saveAttendanceException(user.id, {
        sessionId: session.id,
        participantId: participant.id,
        participantName: participant.name,
        status: parsed.data.status,
        reason: parsed.data.reason,
        changedAt,
        changedBy: user.username,
        previousStatus: current?.status
      }, {
        previousStatus: current?.status || "not_checked_in",
        changedAt,
        changedBy: user.username
      });
      res.json(exception);
    } catch {
      res.status(500).json({ error: "The attendance exception could not be saved." });
    }
  });
  app2.post("/api/correction-requests", async (req, res) => {
    const parsed = correctionRequestInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a check-in or enter a participant name, then explain what should be reviewed." });
    try {
      const session = await storage.getSession(parsed.data.sessionId);
      if (!session) return res.status(404).json({ error: "Session not found." });
      const checkin = parsed.data.checkinId ? await storage.getSubmission(parsed.data.checkinId) : void 0;
      if (parsed.data.checkinId && (!checkin || checkin.sessionId !== session.id)) {
        return res.status(404).json({ error: "Check-in not found." });
      }
      let participantId = checkin?.participantId;
      let participantName = checkin?.clientName || parsed.data.participantName || "";
      if (!checkin) {
        const expected = Array.isArray(session.expectedParticipants) ? session.expectedParticipants : await storage.getParticipants(session.classId, session.hostId);
        const nameMatches = expected.filter((person) => normalizeName(person.name) === normalizeName(parsed.data.participantName));
        const identifier = parsed.data.identifier.trim().toLocaleLowerCase();
        const matches = identifier ? nameMatches.filter((person) => String(person.identifier || "").trim().toLocaleLowerCase() === identifier) : nameMatches;
        if (nameMatches.length > 1 && !identifier) {
          return res.status(409).json({ error: "More than one roster entry has that name. Enter the identifier the host uses." });
        }
        const participant = matches.length === 1 ? matches[0] : void 0;
        if (!participant) return res.status(404).json({ error: "The host could not match that person to this session's roster." });
        if (participant.identifier && !identifier) {
          return res.status(400).json({ error: "Enter the roster identifier the host uses for this participant." });
        }
        if (participant.identifier && String(participant.identifier).trim().toLocaleLowerCase() !== identifier) {
          return res.status(403).json({ error: "The identifier does not match this participant's roster entry." });
        }
        participantId = participant.id;
        participantName = participant.name;
        if ((await storage.getSubmissions(session.id)).some((row) => row.participantId === participantId)) {
          return res.status(409).json({ error: "This participant already has a check-in. Submit a check-in correction request instead." });
        }
      }
      const existing = await storage.getCorrectionRequests(session.id, session.hostId);
      const duplicate = checkin ? existing.some((item) => item.checkinId === checkin.id && item.status === "pending") : existing.some((item) => !item.checkinId && item.participantId === participantId && item.status === "pending");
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
        submittedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "The correction request could not be sent." });
    }
  });
  app2.patch("/api/correction-requests/:id", requireAuth, async (req, res) => {
    const parsed = z.object({
      status: z.enum(["approved", "rejected", "dismissed"]),
      reviewNote: z.string().max(500).optional().default("")
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a valid review decision." });
    try {
      const user = requestUser(req);
      if (!user) return res.status(401).json({ error: "Sign in to review requests." });
      const request = await storage.getCorrectionRequest(req.params.id, user.id);
      if (!request || request.status !== "pending") return res.status(404).json({ error: "Pending request not found." });
      const session = await storage.getSessionByHost(request.sessionId, user.id);
      if (!session) return res.status(404).json({ error: "Session not found." });
      let approvedException;
      if (!request.checkinId && parsed.data.status === "approved") {
        if (session.status !== "completed") {
          return res.status(409).json({ error: "Close the session before approving an absence." });
        }
        const checkins = await storage.getSubmissions(session.id);
        if (checkins.some((row) => row.participantId === request.participantId)) {
          return res.status(409).json({ error: "This participant has a check-in. Review it as a check-in correction instead." });
        }
        const previousException = (await storage.getAttendanceExceptions(session.id, user.id)).find((item) => item.participantId === request.participantId);
        if (previousException?.status !== "excused") {
          const changedAt = (/* @__PURE__ */ new Date()).toISOString();
          const previousStatus = previousException?.status || "absent";
          const exception = {
            sessionId: session.id,
            participantId: request.participantId,
            participantName: request.participantName,
            status: "excused",
            reason: request.reason,
            changedAt,
            changedBy: user.username,
            previousStatus
          };
          approvedException = {
            data: exception,
            audit: {
              previousStatus,
              status: "excused",
              reason: request.reason,
              changedAt,
              changedBy: user.username
            }
          };
        }
      }
      const reviewed = await storage.reviewCorrectionRequest(req.params.id, user.id, {
        ...parsed.data,
        reviewedAt: (/* @__PURE__ */ new Date()).toISOString(),
        reviewedBy: user.username
      }, approvedException);
      if (!reviewed) return res.status(404).json({ error: "Pending request not found." });
      res.json(reviewed);
    } catch {
      res.status(500).json({ error: "The correction request could not be reviewed." });
    }
  });
  app2.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = z.object({
        username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,40}$/),
        password: z.string().min(12).max(256)
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Use a 3\u201340 character username and a password with at least 12 characters." });
      const { username, password } = parsed.data;
      const existing = await storage.getUserByUsername(username);
      if (existing) return res.status(409).json({ error: "Username already exists." });
      const user = await storage.createUser({ username, password: hashPassword(password) });
      res.status(201).json({ id: user.id, username: user.username });
    } catch {
      res.status(500).json({ error: "The account could not be created." });
    }
  });
  app2.post("/api/auth/login", async (req, res) => {
    try {
      const parsed = z.object({
        username: z.string().trim().min(1).max(80),
        password: z.string().min(1).max(256)
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Enter your username and password." });
      const user = await storage.getUserByUsername(parsed.data.username);
      if (!user || !verifyPassword(String(user.password || ""), parsed.data.password)) {
        return res.status(401).json({ error: "Invalid username or password." });
      }
      const userWithPassword = user;
      if (!String(userWithPassword.password).startsWith("scrypt$")) {
        await storage.updateUser(user.id, { password: hashPassword(parsed.data.password) });
      }
      const token = issueToken({ id: user.id, username: user.username });
      res.json({ id: user.id, username: user.username, token });
    } catch {
      res.status(500).json({ error: "Sign-in is temporarily unavailable." });
    }
  });
  app2.get("/api/auth/me", requireAuth, async (req, res) => {
    const user = requestUser(req);
    if (!user) return res.status(401).json({ error: "Sign in again to continue." });
    const record = await storage.getUser(user.id);
    if (!record) return res.status(404).json({ error: "User not found." });
    res.json({ id: record.id, username: record.username });
  });
  app2.get("/api/face/status", async (req, res) => {
    try {
      const identities = await storage.getAllFaceIdentities();
      res.json({
        status: "ok",
        enrolledCount: identities.length,
        enrolledNames: identities.map((i) => i.name)
      });
    } catch (err) {
      console.error("Face status error:", err);
      res.status(500).json({ error: "Failed to get face status" });
    }
  });
  app2.post("/api/face/enroll", async (req, res) => {
    try {
      const { name, embedding, photo } = req.body;
      console.log("\u{1F50D} KnoMiFACE enrollment request:", {
        name,
        embeddingLength: Array.isArray(embedding) ? embedding.length : "not array",
        hasPhoto: !!photo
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
  app2.post("/api/face/recognize", async (req, res) => {
    try {
      const { embedding, occluded } = req.body;
      console.log("\u{1F50D} KnoMiFACE recognition request:", {
        embeddingLength: Array.isArray(embedding) ? embedding.length : "not array",
        occluded: !!occluded
      });
      if (!Array.isArray(embedding) || embedding.length === 0) {
        return res.status(400).json({ error: "embedding array required" });
      }
      const { matchFace: matchFace2 } = await Promise.resolve().then(() => (init_face_matcher(), face_matcher_exports));
      const identities = await storage.getAllFaceIdentities();
      const result = matchFace2(embedding, identities, { occluded: !!occluded });
      res.json(result);
    } catch (err) {
      console.error("Face recognition error:", err);
      res.status(500).json({ error: "Failed to recognize face" });
    }
  });
  app2.post("/api/face/recognize/multiple", async (req, res) => {
    try {
      const { embeddings, occludedFlags } = req.body;
      console.log("\u{1F50D} KnoMiFACE multiple recognition request:", {
        faceCount: Array.isArray(embeddings) ? embeddings.length : "not array"
      });
      if (!Array.isArray(embeddings) || embeddings.length === 0) {
        return res.status(400).json({ error: "embeddings array required" });
      }
      const { matchMultipleFaces: matchMultipleFaces2 } = await Promise.resolve().then(() => (init_face_matcher(), face_matcher_exports));
      const identities = await storage.getAllFaceIdentities();
      const result = matchMultipleFaces2(embeddings, identities, { occludedFlags });
      const { sessionId } = req.query;
      if (sessionId) {
        for (const match of result.results) {
          if (match.match && match.name) {
            await storage.recordAttendance(sessionId, match.name, match.confidence, "present");
          }
        }
      }
      res.json(result);
    } catch (err) {
      console.error("Face multiple recognition error:", err);
      res.status(500).json({ error: "Failed to recognize faces" });
    }
  });
  app2.get("/api/face/enrolled", async (req, res) => {
    try {
      const identities = await storage.getAllFaceIdentities();
      const identitiesWithPhotos = await Promise.all(
        identities.map(async (identity) => {
          const embeddings = await storage.getFaceEmbeddingsForIdentity(identity.name);
          const latestPhoto = embeddings.filter((e) => e.photo).sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())[0];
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
  app2.delete("/api/face/identity/:name", async (req, res) => {
    try {
      const { name } = req.params;
      console.log("\u{1F5D1}\uFE0F KnoMiFACE delete request:", { name });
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
  app2.get("/api/face/attendance/:sessionId", async (req, res) => {
    try {
      const { sessionId } = req.params;
      const attendance = await storage.getSessionAttendance(sessionId);
      res.json({
        sessionId,
        count: attendance.length,
        present: attendance.filter((a) => a.status === "present").map((a) => a.identityName),
        attendance
      });
    } catch (err) {
      console.error("Face attendance error:", err);
      res.status(500).json({ error: "Failed to get attendance" });
    }
  });
  wss.on("connection", (ws) => {
    if (activeSession.data) {
      ws.send(JSON.stringify({
        event: "session-update",
        data: { session: activeSession.data }
      }));
    }
    ws.on("message", (message) => {
      try {
        const { event, data } = JSON.parse(message);
        if (event === "activity") {
          broadcastToClients("activity", data);
        } else if (event === "submission") {
          broadcastToClients("submission", data);
        } else if (event === "message") {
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
  return httpServer2;
}

// server/static.ts
import express from "express";
import fs from "fs";
import path2 from "path";
function serveStatic(app2) {
  const distPath = path2.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app2.use(express.static(distPath));
  app2.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/index.ts
import { createServer } from "http";
import https from "https";
import { readFileSync as readFileSync2, existsSync } from "fs";
import { join as join2 } from "path";
import { networkInterfaces as networkInterfaces2 } from "os";
import { WebSocketServer } from "ws";
function getLocalIpAddress2() {
  const interfaces = networkInterfaces2();
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (!iface) continue;
    for (const addr of iface) {
      if (addr.family === "IPv4" && !addr.address.startsWith("127.")) {
        if (addr.address.startsWith("192.168.") || addr.address.startsWith("10.") || addr.address.startsWith("172.")) {
          return addr.address;
        }
      }
    }
  }
  return "127.0.0.1";
}
var app = express2();
var replitPreviewOrigin = process.env.NODE_ENV !== "production" && process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : void 0;
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin === replitPreviewOrigin || origin.startsWith("http://localhost") || origin.startsWith("https://localhost") || origin.startsWith("http://127.0.0.1") || origin.startsWith("https://127.0.0.1") || /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)\d+\.\d+/.test(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true
}));
var httpServer;
var certDir = join2(process.cwd(), "certs");
var keyPath = join2(certDir, "server.key");
var certPath = join2(certDir, "server.crt");
if (process.env.ATTENDSYNC_ENABLE_LOCAL_HTTPS === "true" && existsSync(keyPath) && existsSync(certPath)) {
  try {
    const key = readFileSync2(keyPath, "utf-8");
    const cert = readFileSync2(certPath, "utf-8");
    httpServer = https.createServer({ key, cert }, app);
    console.log("Local HTTPS server enabled by explicit configuration.");
  } catch (err) {
    console.warn("Local HTTPS could not be enabled; falling back to HTTP:", err);
    httpServer = createServer(app);
  }
} else {
  httpServer = createServer(app);
  if (process.env.ATTENDSYNC_ENABLE_LOCAL_HTTPS === "true") {
    console.warn("Local HTTPS was requested but certificate files are missing; using HTTP.");
  }
}
initDb();
var wss = new WebSocketServer({ server: httpServer, path: "/ws" });
app.use(
  express2.json({
    limit: "50mb",
    // Increase limit for base64-encoded images
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(express2.urlencoded({ extended: false, limit: "50mb" }));
function log2(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
app.use((req, res, next) => {
  const start = Date.now();
  const path6 = req.path;
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path6.startsWith("/api")) {
      log2(`${req.method} ${path6} ${res.statusCode} in ${duration}ms`);
    }
  });
  next();
});
app.get("/api/server-info", (req, res) => {
  const port = parseInt(process.env.PORT || "5000", 10);
  const serverIp = getLocalIpAddress2();
  const certDir2 = join2(process.cwd(), "certs");
  const keyPath2 = join2(certDir2, "server.key");
  const certPath2 = join2(certDir2, "server.crt");
  const isHttps = existsSync(keyPath2) && existsSync(certPath2);
  const protocol = isHttps ? "https" : "http";
  res.json({ serverIp, serverPort: port, protocol });
});
(async () => {
  await registerRoutes(httpServer, app);
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    res.status(status).json({ message });
    throw err;
  });
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite: setupVite2 } = await init_vite().then(() => vite_exports);
    await setupVite2(httpServer, app);
  }
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0"
    },
    () => {
      log2(`serving on port ${port}`);
    }
  );
})();
export {
  log2 as log,
  wss
};
