import type { SessionRecord } from "./attendsync-local";

export type CheckinLike = {
  clientName?: string;
  clientId?: string;
  participantId?: string;
  timestamp?: number | string;
  status?: string;
  manualOverride?: boolean;
  correction?: { reason?: string; status?: string };
  data?: Record<string, unknown>;
};

function timestampValue(value: number | string | undefined) {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return Number.NaN;
  if (/^\d{10,}$/.test(value)) return Number(value);
  return new Date(value).getTime();
}

export function getCheckinTimestamp(value: number | string | undefined) {
  const timestamp = timestampValue(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getCheckinStatus(
  checkin: CheckinLike,
  session: Pick<SessionRecord, "startTime" | "lateThreshold">,
): "present" | "late" {
  const savedStatus = checkin.status === "late" ? "late" : "present";
  if (checkin.manualOverride || checkin.correction?.reason) return savedStatus;

  const checkedInAt = timestampValue(checkin.timestamp);
  const startsAt = timestampValue(session.startTime);
  const threshold = Number(session.lateThreshold);
  if (!Number.isFinite(checkedInAt) || !Number.isFinite(startsAt) || !Number.isFinite(threshold)) {
    return savedStatus;
  }

  return checkedInAt > startsAt + Math.max(0, threshold) * 60_000 ? "late" : "present";
}

export function getCheckinName(checkin: CheckinLike) {
  return checkin.clientName
    || String(checkin.data?.Name || checkin.data?.["Full Name"] || "Attendee");
}

export function normalizeParticipantName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function checkinMatchesParticipant(
  checkin: CheckinLike,
  participant: { id: string; name: string },
) {
  if (checkin.participantId === participant.id || checkin.clientId === participant.id) return true;
  return normalizeParticipantName(getCheckinName(checkin)) === normalizeParticipantName(participant.name);
}
