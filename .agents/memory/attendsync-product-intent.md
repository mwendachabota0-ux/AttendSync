---
name: AttendSync product intent
description: The project owner's intended purpose and feature direction for AttendSync.
---

AttendSync is primarily for hosts managing class or event rosters and locally started sessions. Attendees should not need a general account; they register once per class roster and reuse that entry for later sessions. Face matching is optional, with a non-biometric fallback; an optional rotating in-room code may add a second check, but neither LAN access nor the code alone proves physical presence. Hosts review attendance disputes and decide whether to excuse absences; approved excused absences stay distinct from presence and do not lower the attendance-rate denominator. Reports should show understandable attendance, punctuality, absence, and positive trends without opaque character scores. Optional one-way session announcements are in scope; two-way chat and AI dependency are not. Facial-image retention after removal, reusable attendee identity across classes, and detailed correction/absence retention rules remain unresolved.

**Why:** The project owner clarified these product rules while answering the brief's open questions. The interface should make host-managed local attendance simple without overstating biometric or location verification.

**How to apply:** Keep the class/session/participant/attendance flow central. Treat face matching and rotating codes as optional, validated flows with fallbacks. Preserve auditability, explain report denominators, and keep excused absences distinct. Do not add two-way chat or make AI necessary for attendance. Resolve consent and image-retention rules before offering face matching.
