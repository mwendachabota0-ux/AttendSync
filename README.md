# AttendSync

AttendSync helps class and event organizers run check-in, review attendance and punctuality across sessions, and export records. This project is being rebuilt interface-first; backend, face matching, syncing, and reporting behavior still need validation.

## Run the preview

```sh
pnpm run dev
```

## Product reference

See [the product and interface brief](docs/attendsync-product-brief.md) for the intended class → session → roster → attendance-record flow, first-version scope, reporting rules, and privacy requirements.

## Current direction

- Prioritize the interface and its core attendance journeys before backend work.
- Keep face matching optional and provide a non-biometric check-in path.
- Do not promise reliable offline operation, liveness detection, or security properties until they have been implemented and tested.
- Two-way messaging is not part of the current rebuild.
