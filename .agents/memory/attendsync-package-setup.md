---
name: AttendSync package setup
description: Dependency-install guidance for the imported AttendSync app in Replit.
---

Use pnpm as the source of truth for installing and running AttendSync in this Replit workspace. The uploaded npm lockfile is stale and its locked package versions are blocked by the package firewall.

**Why:** The app is hosted in a pnpm workspace, and the original npm lockfile could not install the required packages here. Replit's package firewall can also block transitive dependencies of otherwise useful direct packages.

**How to apply:** Use pnpm commands and keep `pnpm-lock.yaml` in sync when changing app dependencies. If the firewall blocks a transitive package, identify its direct parent from the install error and try a compatible parent release that no longer includes it before changing package managers.
