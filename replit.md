# AttendSync

AttendSync helps class organizers run check-in, review attendance and punctuality across sessions, and export records. The current work is an interface-first rebuild; backend and biometric behavior remain unverified.

## Run & Operate

- `pnpm run dev` — run the AttendSync preview.
- `pnpm run check` — run the TypeScript checker.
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
- Face matching is optional; keep a non-biometric check-in path.
- Two-way messaging is removed from the current rebuild. AI assistance is a later possibility.

## Gotchas

- Do not claim offline reliability, liveness detection, or security guarantees until tested.
- Preserve local attendance/face records, credentials, uploaded references, and face-model assets during interface cleanup.
