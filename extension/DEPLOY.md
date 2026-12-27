# SHIVAX hosted supplemental intelligence
Run `npm ci && npm test && npm start` in backend/. Render uses Node, rootDir backend, the free plan, `npm ci --omit=dev && npm test` and `npm start`, health path /health. No database, external threat-list API key, account access or secret required. Local AI and OTP purpose comparison remain in the extension, and do not need the hosted service.
- GET /health: liveness
- POST /api/analyze: JSON {"url":"https://example.com/"}; returns RDAP, TLS and declared server redirect observations as available. Unknown means unverified.
- Explicit user opt-in is required before sharing a URL from the extension. Never send private paths, query tokens, OTPs, passwords or page data. The server has no access to SMS or actual OTP verification.
- Public IPv4 only, standard HTTP/HTTPS ports, revalidate and pin IP at each connection, bounded requests/redirects, 4 KB JSON, rate and concurrency limits, cache in RAM. IPv6-only sites, registry/API errors and failed probes are unavailable. Redirect observations are from server, not the user's browser.
- Free Render instances can sleep; local extension protection is independent.
