import express, { type Express, type Request, type Response } from "express";
import { z } from "zod";
import * as XLSX from "xlsx";
import { requireAuth } from "./auth";
import { storage } from "./storage";
import {
  createCoreAttendee,
  createCoreMeeting,
  createCoreSession,
  exportCoreSession,
  getCoreAttendeeForKey,
  getCoreMeetingWorkspace,
  getCoreSessionDetails,
  getCoreSessionForHost,
  getPublicCoreSession,
  getPublicCoreSessionByJoinCode,
  getPublicMeetingRoster,
  listCoreSessions,
  makeProjectorCode,
  readCoreUploadForAttendee,
  readCoreUploadForHost,
  registerAndCheckIn,
  reviewCoreAbsenceReport,
  saveCoreUpload,
  submitCoreAbsenceReport,
  updateCoreAttendee,
  updateCoreMeeting,
  updateCoreSession,
} from "./session-first-storage";

const formFieldSchema = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(140),
  type: z.enum(["text", "image", "audio", "video"]),
  required: z.boolean().default(false),
  visibility: z.enum(["private", "attendees"]).default("private"),
  frequency: z.enum(["registration", "each_meeting"]).default("registration"),
  identity: z.boolean().optional().default(false),
}).superRefine((field, context) => {
  if (field.type !== "text" && field.identity) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["identity"],
      message: "Only text fields can be used to identify a returning attendee.",
    });
  }
});

const sessionFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional().default(""),
  location: z.string().max(180).optional().default(""),
  lateThreshold: z.coerce.number().min(0).max(720).default(10),
  formFields: z.array(formFieldSchema).max(30).default([]),
  rotatingCodeEnabled: z.boolean().default(false),
  codeRefreshSeconds: z.coerce.number().min(5).max(300).default(30),
};

const createSessionSchema = z.object({
  ...sessionFields,
  firstMeetingAt: z.union([z.number().finite(), z.string().trim().min(1)]),
});

const updateSessionSchema = z.object({
  name: sessionFields.name.optional(),
  description: sessionFields.description,
  location: sessionFields.location,
  lateThreshold: z.coerce.number().min(0).max(720).optional(),
  formFields: z.array(formFieldSchema).max(30).optional(),
  rotatingCodeEnabled: z.boolean().optional(),
  codeRefreshSeconds: z.coerce.number().min(5).max(300).optional(),
}).partial();

const attendeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  identifier: z.string().trim().max(120).optional().default(""),
});

const updateAttendeeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  identifier: z.string().trim().max(120).optional(),
  active: z.boolean().optional(),
}).refine(data => Object.keys(data).length > 0, "Enter at least one attendee detail to update.");

const createMeetingSchema = z.object({
  title: z.string().trim().max(120).optional().default(""),
  startsAt: z.union([z.number().finite(), z.string().trim().min(1)]),
  lateThreshold: z.coerce.number().min(0).max(720).optional(),
});

const checkinSchema = z.object({
  meetingId: z.string().trim().min(1),
  attendeeKey: z.string().trim().min(16).max(160),
  name: z.string().trim().min(1).max(120),
  identifier: z.string().trim().max(120).optional(),
  responses: z.record(z.unknown()).optional(),
  meetingResponses: z.record(z.unknown()).optional(),
  roomCode: z.string().trim().max(20).optional(),
});

const absenceReportSchema = z.object({
  attendeeKey: z.string().trim().min(16).max(160),
  targetAttendeeId: z.string().trim().min(1),
  reason: z.string().trim().min(1).max(1000),
});

const reviewAbsenceSchema = z.object({
  status: z.enum(["acknowledged", "dismissed"]),
  reviewNote: z.string().trim().max(500).optional().default(""),
});

const attendanceExceptionSchema = z.object({
  attendeeId: z.string().trim().min(1),
  status: z.enum(["absent", "excused"]),
  reason: z.string().trim().min(1).max(1000),
});

const correctionSchema = z.object({
  status: z.enum(["present", "late"]),
  reason: z.string().trim().min(1).max(1000),
});

function hostForRequest(req: Request) {
  const user = (req as any).user;
  if (!user?.id) return undefined;
  return { id: String(user.id), username: String(user.username || "Host") };
}

function parseTimestamp(value: number | string) {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (/^\d{10,}$/.test(value)) return Number(value);
  return Date.parse(value);
}

function sendRouteError(res: Response, cause: unknown, fallback: string) {
  const message = cause instanceof Error ? cause.message : fallback;
  const status = /not found|could not be found|does not exist/i.test(message)
    ? 404
    : /already|not open|close the current|room code|no longer available/i.test(message)
      ? 409
      : 400;
  return res.status(status).json({ error: message || fallback });
}

function normalizedCheckin(record: any, meeting: any) {
  const checkedInAt = Number(record.timestamp);
  const status = record.manualOverride
    ? (record.status === "late" ? "late" : "present")
    : (checkedInAt > meeting.startsAt + meeting.lateThreshold * 60_000 ? "late" : "present");
  return {
    id: record.id,
    meetingId: meeting.id,
    attendeeId: record.participantId,
    name: record.clientName || record.data?.Name || "Attendee",
    status,
    checkedInAt,
    meetingResponses: record.data?.meetingResponses || {},
    correction: record.correction,
  };
}

export function registerCoreRoutes(app: Express) {
  app.get("/api/core/sessions", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to view your sessions." });
    return res.json({ sessions: listCoreSessions(host.id) });
  });

  app.post("/api/core/sessions", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to create a session." });
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a session name and a valid first meeting date." });
    const firstMeetingAt = parseTimestamp(parsed.data.firstMeetingAt);
    if (!Number.isFinite(firstMeetingAt)) return res.status(400).json({ error: "Enter a valid first meeting date." });
    try {
      const created = createCoreSession(host.id, { ...parsed.data, firstMeetingAt });
      return res.status(201).json(created);
    } catch {
      return res.status(500).json({ error: "The session could not be created." });
    }
  });

  app.get("/api/core/sessions/:id", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to view this session." });
    const details = getCoreSessionDetails(req.params.id, host.id);
    if (!details) return res.status(404).json({ error: "Session not found." });
    return res.json(details);
  });

  app.patch("/api/core/sessions/:id", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to update this session." });
    const parsed = updateSessionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter valid session details." });
    const session = updateCoreSession(req.params.id, host.id, parsed.data);
    if (!session) return res.status(404).json({ error: "Session not found." });
    return res.json({ session });
  });

  app.post("/api/core/sessions/:id/attendees", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to update this roster." });
    const parsed = attendeeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid attendee name and identifier." });
    try {
      const attendee = createCoreAttendee(req.params.id, host.id, parsed.data);
      if (!attendee) return res.status(404).json({ error: "Session not found." });
      return res.status(201).json({ attendee });
    } catch (cause: any) {
      if (cause?.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "That identifier is already on this session roster." });
      }
      return res.status(500).json({ error: "The attendee could not be added." });
    }
  });

  app.patch("/api/core/attendees/:id", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to update this roster." });
    const parsed = updateAttendeeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter valid attendee details." });
    try {
      const attendee = updateCoreAttendee(req.params.id, host.id, parsed.data);
      if (!attendee) return res.status(404).json({ error: "Attendee not found." });
      return res.json({ attendee });
    } catch (cause: any) {
      if (cause?.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "That identifier is already on this session roster." });
      }
      return res.status(500).json({ error: "The attendee could not be updated." });
    }
  });

  app.post("/api/core/sessions/:id/meetings", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to add a meeting date." });
    const parsed = createMeetingSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid meeting date." });
    const startsAt = parseTimestamp(parsed.data.startsAt);
    if (!Number.isFinite(startsAt)) return res.status(400).json({ error: "Enter a valid meeting date." });
    try {
      const meeting = createCoreMeeting(req.params.id, host.id, { ...parsed.data, startsAt });
      if (!meeting) return res.status(404).json({ error: "Session not found." });
      return res.status(201).json({ meeting });
    } catch (cause) {
      return sendRouteError(res, cause, "The meeting date could not be added.");
    }
  });

  app.patch("/api/core/meetings/:id", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to update this meeting." });
    const parsed = z.object({ status: z.enum(["active", "paused", "completed"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a valid meeting status." });
    try {
      const meeting = updateCoreMeeting(req.params.id, host.id, parsed.data.status);
      if (!meeting) return res.status(404).json({ error: "Meeting not found." });
      return res.json({ meeting });
    } catch (cause) {
      return sendRouteError(res, cause, "The meeting status could not be changed.");
    }
  });

  app.get("/api/core/meetings/:id/workspace", requireAuth, async (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to view attendance." });
    const workspace = await getCoreMeetingWorkspace(req.params.id, host.id);
    if (!workspace) return res.status(404).json({ error: "Meeting not found." });
    const [correctionAudits, correctionRequests] = await Promise.all([
      storage.getAttendanceAudits(workspace.meeting.id, host.id),
      storage.getCorrectionRequests(workspace.meeting.id, host.id),
    ]);
    const checkinById = new Map(workspace.checkins.map(checkin => [checkin.id, checkin]));
    const attendeeById = new Map(workspace.attendees.map(attendee => [attendee.id, attendee]));
    const normalizedExceptions = workspace.attendanceExceptions.map(exception => ({
      ...exception,
      meetingId: workspace.meeting.id,
      attendeeId: exception.participantId,
      attendeeName: exception.participantName,
      createdAt: exception.changedAt,
    }));
    const normalizedAudits = correctionAudits
      .filter(audit => Boolean(audit.checkinId))
      .map(audit => ({
        id: audit.id,
        meetingId: workspace.meeting.id,
        attendeeName: checkinById.get(audit.checkinId)?.name
          || attendeeById.get(audit.participantId || "")?.name
          || "Attendee",
        previousStatus: audit.previousStatus,
        status: audit.status,
        reason: audit.reason,
        recordedAt: audit.changedAt,
      }));
    return res.json({
      ...workspace,
      attendanceExceptions: normalizedExceptions,
      correctionAudits: normalizedAudits,
      correctionRequests,
    });
  });

  app.post("/api/core/meetings/:id/exceptions", requireAuth, async (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to correct attendance." });
    const parsed = attendanceExceptionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose an attendee, status, and reason." });
    const workspace = await getCoreMeetingWorkspace(req.params.id, host.id);
    if (!workspace) return res.status(404).json({ error: "Meeting not found." });
    const attendee = workspace.attendees.find(person => person.id === parsed.data.attendeeId);
    if (!attendee) return res.status(404).json({ error: "Attendee is not on this session roster." });
    if (workspace.checkins.some(checkin => checkin.attendeeId === attendee.id)) {
      return res.status(409).json({ error: "This attendee already checked in. Correct the check-in record instead." });
    }
    try {
      const previous = (await storage.getAttendanceExceptions(workspace.meeting.id, host.id))
        .find(exception => exception.participantId === attendee.id);
      const changedAt = new Date().toISOString();
      const exception = await storage.saveAttendanceException(host.id, {
        sessionId: workspace.meeting.id,
        participantId: attendee.id,
        participantName: attendee.name,
        status: parsed.data.status,
        reason: parsed.data.reason,
        changedAt,
        changedBy: host.username,
        previousStatus: previous?.status || "absent",
      }, {
        previousStatus: previous?.status || "absent",
        changedAt,
        changedBy: host.username,
      });
      return res.json({
        exception: {
          ...exception,
          meetingId: workspace.meeting.id,
          attendeeId: attendee.id,
          attendeeName: attendee.name,
          createdAt: exception?.changedAt,
        },
      });
    } catch {
      return res.status(500).json({ error: "The attendance correction could not be saved." });
    }
  });

  app.patch("/api/core/checkins/:id", requireAuth, async (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to correct a check-in." });
    const parsed = correctionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a status and enter a reason for the correction." });
    const current = await storage.getSubmission(req.params.id);
    if (!current) return res.status(404).json({ error: "Check-in not found." });
    const workspace = await getCoreMeetingWorkspace(current.sessionId, host.id);
    if (!workspace) return res.status(404).json({ error: "Check-in not found." });
    const previous = normalizedCheckin(current, workspace.meeting).status;
    const changedAt = new Date().toISOString();
    const correction = {
      reason: parsed.data.reason,
      changedAt,
      changedBy: host.username,
      previousStatus: previous,
    };
    const updated = await storage.updateSubmission(req.params.id, {
      status: parsed.data.status,
      manualOverride: true,
      correction,
    }, {
      hostId: host.id,
      sessionId: workspace.meeting.id,
      checkinId: req.params.id,
      participantId: current.participantId,
      previousStatus: previous,
      status: parsed.data.status,
      reason: parsed.data.reason,
      changedAt,
      changedBy: host.username,
    });
    if (!updated) return res.status(404).json({ error: "Check-in not found." });
    return res.json({ checkin: normalizedCheckin(updated, workspace.meeting) });
  });

  app.get("/api/core/sessions/:id/export.xlsx", requireAuth, async (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to export attendance." });
    const exported = await exportCoreSession(req.params.id, host.id);
    if (!exported) return res.status(404).json({ error: "Session not found." });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(exported.attendanceRows), "Attendance");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(exported.reports), "Absence reports");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    const safeName = exported.session.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session";
    res.setHeader("Content-Disposition", `attachment; filename="attendsync-${safeName}.xlsx"`);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return res.send(buffer);
  });

  app.get("/api/core/sessions/:id/room-code", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to display the room code." });
    const session = getCoreSessionForHost(req.params.id, host.id);
    if (!session) return res.status(404).json({ error: "Session not found." });
    if (!session.rotatingCodeEnabled) return res.json({ enabled: false });
    try {
      const code = makeProjectorCode(req.params.id, host.id);
      if (!code) return res.status(404).json({ error: "Session not found." });
      return res.json({ enabled: true, ...code });
    } catch {
      return res.status(503).json({ error: "Room codes are unavailable because the signing secret is not configured." });
    }
  });

  app.get("/api/core/public/sessions/:id", (req, res) => {
    const result = getPublicCoreSession(req.params.id) || getPublicCoreSessionByJoinCode(req.params.id);
    if (!result) return res.status(404).json({ error: "This session link or code is not active." });
    const attendeeKey = req.get("X-Attendee-Key") || "";
    const attendee = attendeeKey ? getCoreAttendeeForKey(result.session.id, attendeeKey) : undefined;
    return res.json({ ...result, attendee: attendee ? { id: attendee.id, name: attendee.name } : null });
  });

  app.post("/api/core/public/sessions/:id/checkin", async (req, res) => {
    const parsed = checkinSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter the details requested for this session." });
    try {
      const result = await registerAndCheckIn(req.params.id, parsed.data);
      return res.status(201).json(result);
    } catch (cause) {
      return sendRouteError(res, cause, "Check-in could not be recorded.");
    }
  });

  app.get("/api/core/public/meetings/:id/roster", async (req, res) => {
    const attendeeKey = req.get("X-Attendee-Key") || "";
    if (!attendeeKey) return res.status(404).json({ error: "Session attendee not found." });
    const result = await getPublicMeetingRoster(req.params.id, attendeeKey);
    if (!result) return res.status(404).json({ error: "Session attendee not found." });
    return res.json(result);
  });

  app.post("/api/core/public/meetings/:id/absence-reports", (req, res) => {
    const parsed = absenceReportSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose an attendee and enter an explanation." });
    try {
      const report = submitCoreAbsenceReport(req.params.id, parsed.data.attendeeKey, parsed.data.targetAttendeeId, parsed.data.reason);
      if (!report) return res.status(404).json({ error: "Meeting or session attendee not found." });
      return res.status(201).json({ report });
    } catch (cause) {
      return sendRouteError(res, cause, "The absence report could not be sent.");
    }
  });

  app.patch("/api/core/absence-reports/:id", requireAuth, (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to review absence reports." });
    const parsed = reviewAbsenceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a review decision." });
    try {
      const result = reviewCoreAbsenceReport(req.params.id, host.id, parsed.data.status, parsed.data.reviewNote, host.username);
      if (!result) return res.status(404).json({ error: "Absence report not found or already reviewed." });
      return res.json({ report: result });
    } catch (cause) {
      return sendRouteError(res, cause, "The absence report could not be reviewed.");
    }
  });

  app.post(
    "/api/core/public/sessions/:sessionId/uploads/:fieldId",
    express.raw({ type: "*/*", limit: "20mb" }),
    async (req, res) => {
      const attendeeKey = req.get("X-Attendee-Key") || "";
      if (!attendeeKey) return res.status(400).json({ error: "Refresh the session page and try again." });
      if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Choose a file to upload." });
      let originalName = req.get("X-File-Name") || "upload";
      try { originalName = decodeURIComponent(originalName); } catch { /* keep the safe raw header */ }
      try {
        const upload = await saveCoreUpload({
          sessionId: req.params.sessionId,
          fieldId: req.params.fieldId,
          attendeeKey,
          originalName,
          mimeType: req.get("Content-Type") || "application/octet-stream",
          bytes: req.body,
        });
        return res.status(201).json({ upload });
      } catch (cause) {
        return sendRouteError(res, cause, "The file could not be uploaded.");
      }
    },
  );

  app.get("/api/core/public/uploads/:id", async (req, res) => {
    const attendeeKey = typeof req.query.attendeeKey === "string" ? req.query.attendeeKey : "";
    if (!attendeeKey) return res.status(404).json({ error: "File not found." });
    try {
      const file = await readCoreUploadForAttendee(req.params.id, attendeeKey);
      if (!file) return res.status(404).json({ error: "File not found." });
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("Content-Type", file.mimeType);
      return res.send(file.bytes);
    } catch {
      return res.status(404).json({ error: "File not found." });
    }
  });

  app.get("/api/core/uploads/:id", requireAuth, async (req, res) => {
    const host = hostForRequest(req);
    if (!host) return res.status(401).json({ error: "Sign in to view this file." });
    try {
      const file = await readCoreUploadForHost(req.params.id, host.id);
      if (!file) return res.status(404).json({ error: "File not found." });
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("Content-Type", file.mimeType);
      return res.send(file.bytes);
    } catch {
      return res.status(404).json({ error: "File not found." });
    }
  });
}
