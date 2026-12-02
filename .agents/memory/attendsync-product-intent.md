---
name: AttendSync product intent
description: The project owner's intended purpose and feature direction for AttendSync.
---

AttendSync is session-first. A host account leads to a simple dashboard for creating and managing sessions; a class, meeting, or other gathering is a session type, not a separate class/series workflow. Each session owns its participant membership, attendance, custom form and answers, privacy settings, and export. Attendees reach that session through its QR/link, use a live camera flow to identify themselves, register if unknown, complete host-defined fields, and finish check-in. Session participants can see the current session's attendee/presence list; custom answers stay private unless the host explicitly marks a field visible. Forms need text, number, image, audio, and video fields with required/optional, sharing, and collection-frequency controls. Hosts need a quick Excel export and may enable a rotating short room code. Keep the UI plain, minimal, and task-focused, without decorative marketing panels. Whether attendee identities are reusable across sessions and what “first meeting only” means for form answers still need a decision; session membership and attendance must never leak across sessions. Face matching/liveness needs consent, a fallback, and real validation before claiming it proves a person or physical presence.

**Why:** The project owner replaced the earlier class-first model and said the current interface is too complex; each meeting should be managed as one session with simple host and attendee flows.

**How to apply:** Treat `Session` as the core product object and scope roster visibility, check-ins, form answers, and export to it. Do not rebuild the class/series hierarchy or expose other sessions' attendees. Keep optional biometric and rotating-code features honest and validated; resolve identity reuse, form frequency, consent, and media retention before backend/data-model work.
