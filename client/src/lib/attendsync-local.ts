export type ClassSeries = {
  id: string;
  name: string;
  description: string;
  location: string;
  createdAt: string;
};

export type Participant = {
  id: string;
  classId: string;
  name: string;
  identifier: string;
  email?: string;
  active: boolean;
};

export type AttendeeRegistration = {
  id: string;
  classId: string;
  name: string;
  identifier: string;
  registeredAt: string;
};

export type SessionRecord = {
  id: string;
  classId: string;
  title: string;
  startTime: number | string;
  lateThreshold: number | string;
  status: "active" | "paused" | "completed";
  joinCode: string;
  announcement?: string;
  hostId?: string;
  hostName?: string;
  className?: string;
  createdAt?: number | string;
  stoppedAt?: number | string;
  [key: string]: unknown;
};

export type Session = SessionRecord;
export type AttendanceStatus = "present" | "late" | "not_checked_in" | "absent" | "excused";
export type AttendanceRecord = {
  id: string;
  sessionId: string;
  participantId: string;
  status: AttendanceStatus;
  checkedInAt?: string;
  correction?: CorrectionAudit;
};

export type CorrectionRequest = {
  id: string;
  sessionId: string;
  checkinId?: string;
  participantId: string;
  participantName: string;
  submittedByName?: string;
  reason: string;
  status: "pending" | "approved" | "rejected" | "dismissed";
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
};

export type CorrectionAudit = {
  id: string;
  sessionId: string;
  checkinId: string;
  participantId?: string;
  previousStatus: string;
  status: AttendanceStatus;
  reason: string;
  changedAt: string;
  changedBy: string;
};

export type LocalException = {
  id: string;
  sessionId: string;
  participantId: string;
  participantName: string;
  status: "absent" | "excused";
  reason: string;
  changedAt: string;
  previousStatus?: "absent" | "excused";
  changedBy?: string;
};

const SERIES_KEY = "attendsync:class-series";
const PARTICIPANTS_KEY = "attendsync:participants";
const ATTENDEE_REGISTRATIONS_KEY = "attendsync:attendee-registrations";
const CORRECTIONS_KEY = "attendsync:correction-requests";
const CORRECTION_AUDITS_KEY = "attendsync:correction-audits";
const EXCEPTIONS_KEY = "attendsync:local-exceptions";

function read<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, value: T[]) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export const readSeries = () => read<ClassSeries>(SERIES_KEY);
export const saveSeries = (items: ClassSeries[]) => write(SERIES_KEY, items);
export const readParticipants = () => read<Participant>(PARTICIPANTS_KEY);
export const saveParticipants = (items: Participant[]) => write(PARTICIPANTS_KEY, items);
export const readAttendeeRegistrations = () => read<AttendeeRegistration>(ATTENDEE_REGISTRATIONS_KEY);
export const readAttendeeRegistration = (classId: string) => readAttendeeRegistrations().find(item => item.classId === classId);
export const saveAttendeeRegistration = (item: AttendeeRegistration) => {
  const registrations = readAttendeeRegistrations().filter(existing => existing.classId !== item.classId);
  write(ATTENDEE_REGISTRATIONS_KEY, [item, ...registrations]);
};
export const readCorrections = () => read<CorrectionRequest>(CORRECTIONS_KEY);
export const saveCorrections = (items: CorrectionRequest[]) => write(CORRECTIONS_KEY, items);
export const readCorrectionAudits = () => read<CorrectionAudit>(CORRECTION_AUDITS_KEY);
export const saveCorrectionAudits = (items: CorrectionAudit[]) => write(CORRECTION_AUDITS_KEY, items);
export const readExceptions = () => read<LocalException>(EXCEPTIONS_KEY);
export const saveExceptions = (items: LocalException[]) => write(EXCEPTIONS_KEY, items);

export function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
