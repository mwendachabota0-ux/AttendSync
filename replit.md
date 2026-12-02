# AttendSync

AttendSync helps class organizers manage rosters, run account-free attendee check-in, review attendance and punctuality across sessions, and export records. Core class, session, absence-review, audit, and report flows use account-scoped SQLite storage and have been verified against an isolated database.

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
- `docs/attendsync-product-brief.md` — source of truth for the product and interface direction.

## Product

- Core flow: class or event → session → participant roster → attendance records.
- Focus on check-in, clear attendance/punctuality status, history, and exports.
- Face matching is unavailable until consent, retention, and real-device validation requirements are settled; preserve existing biometric records during interface changes.
- Two-way messaging is removed from the current rebuild. AI assistance is a later possibility.

## Gotchas

- Do not enable face endpoints or claim offline reliability, liveness detection, local-network presence, or security guarantees until their requirements are settled and tested.
- Hosted production should use the platform's HTTPS proxy; local HTTPS is opt-in with `ATTENDSYNC_ENABLE_LOCAL_HTTPS=true`.
- Preserve local attendance/face records, credentials, uploaded references, and face-model assets during interface cleanup.
