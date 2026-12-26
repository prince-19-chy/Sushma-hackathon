# SHIVAX 4.0.0 — Scam Replay

Browser security extension with a local, explainable pre-submit safety layer and optional threat-intelligence backend. Based on the code available on Godawari Hack's main branch at the time of this build.

## Install extension
1. Extract the extension ZIP.
2. Open Chrome or Chromium-based Edge, then chrome://extensions (or edge://extensions).
3. Enable Developer mode and choose Load unpacked.
4. Select the extracted folder containing manifest.json.
5. The Scam Replay interceptor operates locally by default. Settings → Form Interceptor controls it.

## Features
- Suspicious form submissions pause before normal submit handlers; metadata identifies OTP/password/payment/identity/contact fields.
- Replay highlights relevant fields and shows requested data categories, declared destination, method, weighted reasons, bilingual safety advice and explicit cancel/continue controls.
- Dynamic forms use delegated submit capture rather than polling. Supported HTTP(S) frames get the interceptor.
- Settings contains a clearable, bounded (50 entries) decision history. The replay history stores only time, destination origin, categories, score, and decision. It does not read input values.
- English and Nepali speech via device speech synthesis; Nepali needs an installed compatible voice.
- Page scanner detects possible brand lookalikes (including Nepal-relevant payment brands), and explains score changes.
- Optional backend includes RDAP, TLS certificate checks, bounded HEAD redirect chains, and existing Google Safe Browsing, PhishTank, URLhaus and VirusTotal integrations.

## Backend
Install Node 20+ and in the source root:
```sh
cp env.example .env
npm ci
npm start
```
Use localhost:3000 and turn on Backend Threat Intelligence in SHIVAX settings. For production deployment, configure a trusted HTTPS URL in config.js before building the extension. The backend is local-only by default. Set HOST=0.0.0.0 only for a properly secured deployment, with deployment rate limits and access controls. API keys are optional and must never be committed.

Backend checks receive a URL without credentials, query or fragment; the path remains for URL reputation checks. HEAD probes may differ from real navigation or JavaScript redirects. Private/unsupported destinations are rejected, and public IPs are pinned on redirect and TLS checks. No credentials/cookies are sent to target sites. Threat services may be unavailable or require keys: unavailable does not mean clean.

## Testing
```sh
npm test
# Optional end-to-end test: install Python Playwright and its Chromium browser first
python browser-test.py
```
The tests cover sensitive fields, benign versus risky forms, RDAP parsing, redirect chains/loops, private-host rejection, brand lookalikes, and manifest/popup resources. JavaScript syntax validation passed. End-to-end Chromium and live backend checks were not completed in the build environment (browser binary absent, npm offline cache incomplete).

## Boundaries
Scam Replay is a best-effort aid, not a security boundary. It watches normal form submit events; JavaScript-only requests, native form.submit(), hostile scripts, closed shadow roots, or submissions before the extension initializes can bypass it. Declared destinations may not match actual application requests. Browser UI can be spoofed by websites. Legitimate identity, payment and OTP flows can trigger warnings. The score is a heuristic, not a probability. The existing password and page-monitor features are retained. The extension is not certified or published to the Chrome Web Store.

## GitHub
GitHub returned only main, and the integration denied creation of trustlen (403). This local source archive is not a remote commit. Create trustlen from main, apply these files, test, and push it. Change the repository default branch to trustlen and confirm the backup before deleting main. The existing GitHub branch has not been removed.
