# AttendSync

AttendSync helps class organizers manage rosters, run account-free attendee check-in, review attendance and punctuality across sessions, and export records. Core class, session, absence-review, audit, and report flows use account-scoped SQLite storage.

The core organizer and attendee journeys have been verified against an isolated database. Face matching, liveness detection, and offline or local-network presence claims remain unavailable until their privacy and reliability requirements are settled.

## Run the preview

```sh
pnpm run dev
```

## Production build

```sh
pnpm run build
pnpm run start
```

## Product reference

See [the product and interface brief](docs/attendsync-product-brief.md) for the intended class → session → roster → attendance-record flow, first-version scope, reporting rules, and privacy requirements.

## Current direction

- Prioritize the interface and its core attendance journeys before backend work.
- Face matching is currently unavailable; do not enable it until consent, retention, and real-device validation requirements are settled.
- Do not promise reliable offline operation, liveness detection, or security properties until they have been implemented and tested.
- Two-way messaging is not part of the current rebuild.
