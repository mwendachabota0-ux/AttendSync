# AttendSync — Product and Interface Brief

---

Version: 0.2
Last updated: 2026-12-02  
Status: Updated with owner clarifications; a few policies remain open
Owner: Project owner  
Audience: The person rebuilding the AttendSync interface  

## 1. Product in one sentence

AttendSync helps lecturers and event organizers record who attended and who arrived on time across in-person classes or recurring sessions, then review and export those records.

## 2. The problem

Organizers often collect attendance on paper or in separate spreadsheets. That makes check-in slower, makes records harder to maintain across repeated meetings, and leaves organizers to calculate attendance and punctuality by hand.

AttendSync should make the process clear from the attendee's first check-in through the organizer's final report. It should reduce administration without making attendance harder for people who cannot or do not want to use face recognition.

## 3. Primary users and jobs

### Organizer: lecturer, teacher, or event host

- Use one organizer account to manage multiple classes, events, and their sessions.
- Set up a class, event, or recurring meeting series.
- Define when a session starts and what counts as late.
- Share a clear way for attendees to join the right session.
- See who has checked in, when they arrived, and who still needs attention.
- Correct mistakes transparently and export a usable record.
- Review attendance and punctuality across sessions.

### Attendee: student or participant

- Confirm they are checking into the correct class and session.
- Register the details the organizer actually needs.
- Register separately for each class or event; an attendee profile is not shared across classes.
- Check in quickly and receive confirmation.
- Choose a non-biometric check-in method if face matching is unavailable or unwanted.

## 4. Product promise

> **A clear, dependable record of attendance and punctuality for every session—easy for organizers to run and easy for attendees to use.**

The promise is about record-keeping and a straightforward check-in. Do not promise that the app is encrypted end-to-end, works without internet, uses secure local networking, or can always identify a person from their face until each claim has been implemented and tested.

## 5. Core product model

Use a structure that supports both one-off events and recurring classes:

**Class or event series → individual sessions → participant roster → attendance records**

- A class or series is the continuing group, such as a university course.
- A session is one meeting in that class. A one-time event can be a series with one session.
- An attendee registers separately for each class or event roster. Their enrollment belongs to that class and does not create a reusable, cross-class participant profile.
- Within that class, a participant has a separate attendance record for each eligible session.
- Each attendance record includes a status, check-in time, and any correction or exception. Every correction requires a reason and remains in the audit history.

This structure is important: an attendance percentage needs to know which sessions a participant was expected to attend, not just which sessions they checked into.

## 6. Main user journeys

### A. Organizer starts a class or event

1. Create a class or event series with a recognizable name.
2. Add or invite the expected participants to this class or event roster.
3. Create a session and set its date, start time, and late grace period.
4. Review optional registration and check-in settings.
5. Start check-in and display a QR code and short join code, with plain instructions.

### B. Participant checks in

1. Open the link or scan the QR code.
2. Confirm the class and session name before entering personal information.
3. Register or identify themselves using only the information required.
4. Choose the available check-in method. Face matching may be offered, but must not be the only path.
5. See an unambiguous confirmation with the session name and recorded check-in time.

### C. Organizer runs the session

1. View a live roster grouped by **Present**, **Late**, **Not checked in**, and, after the session closes, **Absent** or **Excused**.
2. Search for a participant and open their record for relevant details.
3. Make a correction only through a clear action that requires a reason and records the change.
4. Close the session and review its attendance summary.

### D. Organizer reviews and exports records

1. Open the class history.
2. See attendance and punctuality over a selected period, with the calculation explained.
3. Open an individual record to see its supporting sessions and check-in times.
4. Export the same information as CSV or a readable Word report.

## 7. Interface map

### Home

- State the core promise in ordinary language.
- Offer two clear actions: **Host a session** and **Join a session**.
- Avoid leading with biometrics, encryption, or offline guarantees.

### Class and session setup

- Separate the continuing class/event from an individual meeting.
- Put name, date, start time, and late threshold first.
- Move custom fields and optional face matching into clearly labeled settings.
- Explain what attendees will see before the organizer starts check-in.

### Share and check-in

- Show the QR code, short code, and instructions together.
- Tell the organizer whether the session is using a local network or an online connection.
- Identify the selected session on the attendee screen; do not make attendees guess what “NEW” means.

### Live attendance dashboard

- Make the session name, date, attendance counts, and connection/sync state visible.
- Show each participant's status and check-in time.
- Let the organizer correct a record without hiding that it was changed.
- Keep messaging and secondary tools out of the main attendance view.

### Class history and reports

- Show session history and trends for attendance and punctuality.
- Let an organizer switch between a class summary and an individual participant's record.
- Keep each percentage connected to its date range, denominator, and rule.

## 8. First-version scope

### Essential

- Organizer creates a class or one-off event and starts a session.
- Organizer account can manage multiple classes or events and invite attendees to each one.
- Attendees register separately for each class or event; registration is not shared across classes.
- Participant joins the correct session using a link, QR code, or short code.
- Participant can check in without being forced to use face recognition.
- Organizer sees a live roster with check-in times and on-time/late status.
- Organizer can correct an error only with a reason and review who changed it.
- Organizer can close a session and export CSV and a readable Word report.
- Class history supports transparent attendance and punctuality calculations.

### Optional, only when it is safe and reliable

- Face matching: an attendee voluntarily creates a reference image for a class, then uses a live camera capture for later check-ins.
- Liveness checks intended to reject a printed photo or replayed image.
- Offline or same-Wi-Fi operation, with a visible queued/syncing state and recovery path.
- Group summaries and trends across sessions.

These features need real device and network testing. The interface should include loading, permission-denied, no-camera, no-match, suspected-spoof, offline, and manual-fallback states—not just the successful scan.

### Later, not required to establish the product

- Two-way organizer/attendee chat.
- An AI assistant.
- Advanced behavioral or “reliability” scores.
- Broad event-management features unrelated to attendance.

## 9. Metrics and reporting rules

Prefer understandable measures over an opaque rating.

- **Attendance rate:** attended eligible sessions ÷ eligible sessions × 100.
- **On-time rate:** on-time attendances ÷ attended sessions × 100.
- **Late arrivals:** show the count and the session details, not only a score.
- **Excused absences and canceled sessions:** keep separate from unexcused absences; do not silently lower a participant's rate.

An eligible session is one the participant was expected to attend. The organizer's configured grace period determines whether an arrival is on time or late. Every report should show the date range and the rules used. Do not rank people or imply that attendance data is a complete measure of a student's performance.

## 10. Biometrics, privacy, and trust

Face matching is a sensitive check-in option, not a substitute for consent or a complete identity system.

- Call it **face matching** or **face verification**, not “Face ID.”
- Explain what image or template is collected, why it is needed, and how long it is retained.
- Ask for clear consent before enrollment.
- Provide a practical non-biometric check-in and a way to recover from a false rejection.
- Let people request correction or deletion according to the organizer's retention policy.
- Do not describe the process as “end-to-end encrypted” until that property is implemented and independently verified.
- Treat liveness detection as a requirement to validate against real attempts to fool the camera, not as a marketing claim.

## 11. Local network, offline use, and synchronization

“On the same Wi-Fi” and “works without internet” are different promises. The interface should say which connection mode is active and what attendees should do if it fails.

For any offline mode, make the following visible:

- whether the device is connected to the host/session;
- whether a check-in is saved locally or confirmed by the session;
- how many records are waiting to sync;
- when the last successful sync occurred;
- what happens if the same attendee checks in more than once.

Do not show a success state that implies the organizer has received a record when it is still only stored on the attendee's device.

## 12. Messaging and AI

### Messaging recommendation

Do not make two-way chat part of the first version. It adds moderation, privacy, and notification work without improving the core attendance record. If organizers need to communicate a schedule change, consider a one-way session announcement later.

### AI recommendation

Treat an AI helper as a later, read-only way to ask questions about already-validated reports, for example: “Who had the most late arrivals this month?” First make the attendance and punctuality calculations correct and explainable.

If added, the assistant should:

- state the class and date range it used;
- show the calculation and records behind its answer;
- respect the organizer's access permissions;
- never make disciplinary decisions or invent missing attendance data;
- avoid sending face images or identifiable attendance records to an outside model unless privacy, consent, and data-handling terms have been reviewed.

Choosing a model provider is a later implementation decision, not part of the interface promise.

## 13. Success criteria for the interface

- A first-time organizer can understand the difference between a class and one session.
- An organizer can find the share code and explain how attendees join.
- An attendee can tell which session they are joining before sharing details.
- A participant who declines face matching can still complete check-in.
- The host can distinguish present, late, not-yet-checked-in, absent, and excused states.
- The organizer can understand how attendance and punctuality percentages were calculated.
- The exported report agrees with the values shown in the interface.
- Error and recovery states are designed alongside the successful flow.

## 14. Working assumptions and open questions

The following answers record the owner's current direction. Items explicitly called open still need a product or privacy decision.

1. **Is a participant enrolled once in a class, or once for the whole AttendSync account?**

   **Decision:** An attendee registers separately for each class or event roster. Their enrollment belongs to that class and is not reused in another class. Within one recurring class or event series, that roster entry applies to its individual sessions; attendees do not re-register for each session. Hosts use one general organizer account to create and manage many classes or events.

2. **Can attendees check in without creating a general account?**

   **Decision:** Yes. Attendees are not required to create a general AttendSync account. The host is the primary user and needs a general organizer account; an attendee identifies themselves through the specific class or event registration and check-in flow.

3. **Who supplies the expected class roster, and how are additions or removals handled?**

   **Decision:** The host owns and manages the roster, including additions and removals. Attendees mainly check in or submit a request when something is wrong. Keep the host's work simple and automate routine steps where reliable; do not make AI a dependency for core attendance.

4. **Does a lecturer start each session locally on a computer, or should sessions also work through an online host?**

   **Decision:** The host starts sessions locally; online-hosted sessions are out of the current direction. Attendees connect through the local session network. A host may optionally require an in-room verification code: a short code or QR displayed in the room and rotated frequently (about five seconds was suggested). Face matching may also be offered, but must not be the only check-in path. Local-network access and rotating codes are not proof of physical presence by themselves; the flow and its limits need real-world validation.

5. **What should happen to a participant's reference face image when they leave a class?**

   **Clarification:** “Leaving” means being removed from the class roster, not walking out of the room. AttendSync does not need to track whether someone remains physically present after check-in. The host can remove a participant from the roster. How and when the reference face image is deleted or retained after removal remains open and must be defined before face matching is offered.

6. **Who can correct attendance, and should a correction require a reason?**

   **Decision:** An attendee can report a suspected check-in or face-matching error, explain what went wrong, and request review. The host should receive a prominent item to review and may confirm or reject the claim, dismiss it, or take an appropriate follow-up action. Every correction requires a reason, including organizer-initiated changes, and any resulting change remains visible in the record. The exact evidence and retention rules for a submitted face image remain open.

7. **Should an organizer be able to mark an absence excused, and what information is retained?**

   **Decision:** Yes. An attendee may explain their own absence, or another person may submit a reason on their behalf. The host decides whether to acknowledge it; the host may also excuse an absence without a report from someone else. Until acknowledged, an absence remains unexcused. Store it as **Excused**, not as **Present**, and exclude it from the attendance-rate denominator so an approved absence does not lower the rate. Record who submitted and who acknowledged the explanation; the retention period and exact supporting details remain open.

8. **Which report columns and summary charts are actually useful to lecturers?**

   **Current direction:** Prioritize attendance rate, punctuality rate, late-arrival details, and excused/unexcused absence counts. Show individual and group trends over a stated date range, and recognize positive patterns as well as issues. A frequent-excuse indicator may help a host notice patterns, but it should show transparent counts and context—not label someone as dishonest, create an opaque “reliability” score, or decide whether an excuse is valid. The exact report columns, charts, and indicator threshold remain to be validated with hosts.

9. **Is an announcement feature needed, or is communication handled elsewhere?**

   **Decision:** An optional, one-way host announcement for a session is useful. After an attendee is confirmed as present, show the announcement and a quiet cue if one is available. Attendees who check in later should see it too. This does not add two-way chat to the first version.

## 15. Alternatives to validate

This is a starting hypothesis, not a competitor study.

| Alternative | Typical approach | Potential gap to validate |
|---|---|---|
| Paper register | Take names or signatures, then total them later | Slow to summarize across repeated sessions |
| Spreadsheet | Update a roster and attendance columns manually | Requires ongoing data entry and careful formulas |
| Generic form | Collect a check-in response for each meeting | May not maintain a dependable class roster or punctuality history |

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-12-02 | Initial product and interface brief based on the project owner's clarification |
| 0.2 | 2026-12-02 | Added the project owner's answers to the Section 14 questions |
