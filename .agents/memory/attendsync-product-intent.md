---
name: AttendSync product intent
description: The project owner's intended purpose and feature direction for AttendSync.
---

AttendSync is intended for lecturers and event organizers recording attendance across classes and recurring sessions. Participants register for a class, then may use a live face match on later visits; the system should reject a still photo or replay. Organizers need a detailed roster, check-in time, attendance and punctuality trends, and CSV/Word exports. A simple AI helper for questions about class attendance is a possible later feature. Two-way messaging is excluded from the current rebuild; existing message records are retained. Local-network and offline behavior are desired capabilities to test, not proven promises.

**Why:** The project owner clarified the intended product, wants to rebuild the interface before validating backend behavior, and approved removing messaging code during cleanup.

**How to apply:** Keep the class/session/participant/attendance flow central. Do not add messaging to the current rebuild or delete its saved records. Treat biometrics, liveness, offline networking, analytics, and AI as claims that require validation; preserve open questions about consent, roster eligibility, and data retention.
