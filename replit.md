# AttendSync

AttendSync helps hosts manage recurring sessions, take account-free attendee check-in for each meeting date, review attendance, and export records.

## Run & Operate

- `pnpm run dev` — run the AttendSync preview.
- `pnpm run check` — run the TypeScript checker.
- `pnpm run build` — build the production client and server.
- `pnpm run start` — serve the production build.
- Use pnpm and `pnpm-lock.yaml`; the npm lockfile is obsolete.

## Stack

- React and Vite client in `client/`.
- Express server in `server/`.
- SQLite is the default storage; a Supabase implementation also exists.

## Where things live

- `client/src/` — current interface and browser-side logic.
- `server/` — routes, session handling, and storage.
- `shared/` — shared schemas.
- `docs/attendsync-product-brief.md` — source of truth for the session-first product model and privacy defaults.

## Product

- Core object: one session owns its roster, attendee form, meeting dates, join link, privacy settings, and attendance.
- Attendees do not need accounts; their identity and answers remain scoped to the session they joined.
- Form answers are private unless the host explicitly shares a field with attendees.
- Face matching remains disabled until consent, retention, deletion, security, and real-device validation requirements are settled.
- Optional rotating room codes are not proof of identity or physical presence.
- Preserve existing attendance, biometric records, credentials, uploads, and model assets during changes.

## Gotchas

- Do not enable face endpoints or claim liveness detection, physical presence, or security guarantees until the requirements are settled and tested.
- Hosted production should use the platform's HTTPS proxy; local HTTPS is opt-in with `ATTENDSYNC_ENABLE_LOCAL_HTTPS=true`.
- Preserve local attendance/face records, credentials, uploaded references, and face-model assets during interface cleanup.
