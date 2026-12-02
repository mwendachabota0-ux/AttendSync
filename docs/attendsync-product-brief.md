# AttendSync — Session-first Product Brief

**Status:** Current product direction  
**Replaces:** The earlier class/event-series-first brief

## Product purpose

AttendSync helps lecturers, meeting hosts, and group organizers create a recurring session, check people in for each meeting date, review attendance, and export records. Hosts manage sessions from an account; attendees join a specific session by QR code, link, or short code without creating an account.

The interface should keep the next task obvious. Avoid extra setup destinations, decorative marketing panels, unrelated features, and claims the product has not validated.

## Product model

- **Session:** the persistent group, class, meeting, or event. It owns its details, attendee form, roster, join link, privacy settings, and attendance history.
- **Meeting date:** one occurrence inside a session. Hosts open or review attendance for a particular date.
- **Attendee:** a person registered to one session. Their profile and answers are scoped to that session and are not searchable across sessions.
- **Attendance:** one attendee's status for one meeting date. A roster member who has not checked in can be shown as not checked in or absent, depending on the meeting state.

Do not add a second user-facing class, event-series, and session hierarchy.

## Host experience

1. A host signs in and lands on a short list of their sessions.
2. The host creates a session with a name and first meeting date; location and description are optional.
3. The host may define attendee fields: text, image, audio, or video; required or optional; private or visible to attendees; collected once at registration or at each meeting.
4. Fields are private by default. Make attendee visibility an explicit host choice and show what will be shared.
5. Session creation provides a QR code and short join code for the correct attendee flow.
6. The session workspace keeps the roster, selected meeting date, attendance, corrections, absence reports, share options, and Excel export together.
7. A projector view may show a QR code and an optional rotating room code. It must say when the code refreshes and handle expired codes clearly.
8. Every host correction requires a reason and remains in the audit history. An attendee's absence explanation is a report for the host to review, not a direct attendance change.

## Attendee experience

1. Scanning the QR code opens the correct session directly. The short code is a fallback; do not ask attendees to re-enter information already supplied by the link.
2. Attendees identify themselves and register into that session's roster using the host's configured fields.
3. Returning attendees are recognized only within the same session. Registration fields are collected once by default; fields explicitly configured for each meeting are requested again.
4. A successful check-in shows a clear confirmation with the session and recorded time.
5. After check-in, attendees can view the current meeting's expected people and present/absent status. Only values the host explicitly chose to share may appear.
6. An attendee may submit an explanation for an absent person. The host decides whether to acknowledge or dismiss it.
7. Attendees never need an AttendSync account or a separate sign-in step.

## Privacy and safety defaults

- Scope attendee identity, form answers, media, and attendance to one session. Do not expose a cross-session attendee directory.
- Keep every form field private unless the host opts in to sharing it.
- Keep face matching disabled until consent, collection, retention, deletion, security, and real-device validation requirements are settled.
- Do not call face matching liveness detection or proof of physical presence unless that capability is separately validated.
- Keep the non-biometric check-in path usable regardless of future biometric work.
- Rotating codes are optional and off by default. They are a deterrent, not proof that someone is physically in the room.
- Preserve existing attendance, biometric records, credentials, uploads, and model assets. Any schema transition must be non-destructive and verified against existing data.

## Existing behavior to retain where it fits

- Session-scoped roster and meeting-date attendance
- Host review of absence explanations
- Reasoned attendance corrections and audit history
- Excel export for a session
- Optional projector display and rotating room code

Do not rebuild separate class management or a standalone history destination as prerequisites for these tasks.

## Out of scope

- A class/event-series parent entity separate from the session
- Attendee accounts or cross-session attendee lookup
- Biometric check-in before its privacy and validation gates are met
- Guaranteed identity, liveness, or physical-presence claims without tested support
- Destructive removal of existing records or broad storage-provider replacement
- Two-way chat, AI assistance, or unrelated event-management features

## Completion criteria

- A host can reach a session dashboard and create a recurring session without first creating another class or series.
- The session's QR code and short code open the correct account-free attendee flow.
- Hosts can define required/optional text and media fields, choose once-per-session or per-meeting collection, and control attendee visibility.
- Attendees can register, check in, see a clear confirmation, and view only the current session's permitted presence information.
- Attendees can submit absence explanations without changing anyone's attendance.
- Hosts can review explanations, correct attendance with a reason, inspect the audit history, and export an Excel workbook.
- Optional projector mode refreshes its code at the configured interval and does not claim to prove physical presence.
- Existing records and uploaded assets remain intact.
