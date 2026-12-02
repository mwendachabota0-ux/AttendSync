---
name: AttendSync preview CORS
description: CORS requirements for loading the AttendSync Vite app in Replit's development preview.
---

The Express CORS callback must allow the exact HTTPS origin represented by `REPLIT_DEV_DOMAIN` during development. Vite module requests include an origin; rejecting the Replit preview host returns HTTP 500 for the JavaScript entry point and leaves the preview blank.

**Why:** Replit serves the preview from a development-domain host rather than localhost or a private LAN address.

**How to apply:** Keep the development-domain exception exact and disabled in production. When debugging a blank preview, test the browser-loaded Vite module URLs as well as the HTML route.
