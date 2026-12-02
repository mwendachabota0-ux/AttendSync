---
name: AttendSync preview CORS
description: CORS requirements for loading the AttendSync Vite app in Replit's development preview.
---

The Express CORS callback must allow only `https://${REPLIT_DEV_DOMAIN}` and its exact `${PORT}` origin during development. Replit preview URLs can include `:5000`; Vite module requests include that port in `Origin`, so omitting it returns HTTP 500 for the JavaScript entry point and leaves the preview blank.

**Why:** Replit serves the preview from a development-domain host and may expose the app on an explicit port.

**How to apply:** Keep both development origins exact and disabled in production. When debugging a blank preview, test browser-loaded Vite module URLs with the actual preview origin as well as the HTML route.
