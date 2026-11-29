# 0007: Local server security model

**Status:** Accepted (2026-11-29)

## Context

The API runs on your Mac and will hold personal data: your search profile, resume text and application log. The realistic threats come from **web pages open in your browser**, not from the network:

- **DNS rebinding:** a hostile domain re-resolves to 127.0.0.1 and reads API responses.
- **CSRF:** a cross-site form POST triggers state changes.
- **XSS:** malicious HTML inside an ingested job description runs in the UI.

Other local processes are already inside the trust boundary on a single-user Mac, because they can read the database files.

## Decision

1. **Bind to `127.0.0.1` only.** No other interface.
2. **Allow-list the `Host` header:** only `127.0.0.1:<port>` and `localhost:<port>`. Anything else gets a 421. This defeats DNS rebinding.
3. **Check state-changing requests** (POST, PUT, PATCH, DELETE):
   - They must carry an `Origin` that matches an allowed origin (403 otherwise).
   - Their bodies must be `application/json` (415 otherwise). Cross-site pages can only send "simple" requests without a CORS preflight, and we never grant CORS.
4. **No CORS headers, ever.** In development, the Vite dev server proxies `/api`, so the UI and API share an origin.
5. **Job HTML** (Phase 1):
   - Sanitize with an allow-list when it's ingested.
   - Render only sanitized HTML.
   - Serve the built UI with a strict Content Security Policy that allows no inline scripts.
6. **No API token for now.** Rules 2–4 cover the browser threats. If the app is ever reachable from another machine, for example on a VPS, add authentication first; that would get its own ADR.

## Consequences

- The UI must send `Content-Type: application/json` with every mutating request. The shared fetch helper does this.
- Tests cover each rejection path.
