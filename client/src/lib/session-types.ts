export type SessionField = {
  id: string;
  label: string;
  type: "text" | "number" | "image" | "audio" | "video";
  required: boolean;
  visibility: "private" | "attendees";
  frequency: "registration" | "each_meeting";
  identity?: boolean;
};

export type SessionSummary = {
  id: string;
  name: string;
  description: string;
  location: string;
  joinCode: string;
  lateThreshold: number;
  rotatingCodeEnabled: boolean;
  codeRefreshSeconds: number;
  createdAt: string;
  attendeeCount: number;
  meetingCount: number;
  activeMeetingId?: string;
};

export type Meeting = {
  id: string;
  sessionId: string;
  title: string;
  startsAt: string;
  lateThreshold: number;
  status: "active" | "paused" | "completed";
  createdAt: string;
};

export type Attendee = {
  id: string;
  sessionId: string;
  name: string;
  identifier?: string;
  active: boolean;
  profileData?: Record<string, unknown>;
};

export type Checkin = {
  id: string;
  meetingId: string;
  attendeeId: string;
  name: string;
  status: "present" | "late";
  checkedInAt: string;
  meetingResponses?: Record<string, unknown>;
};

export type AbsenceReport = {
  id: string;
  meetingId: string;
  targetAttendeeId: string;
  targetName: string;
  submittedByName: string;
  reason: string;
  status: "pending" | "acknowledged" | "dismissed";
  submittedAt: string;
};
