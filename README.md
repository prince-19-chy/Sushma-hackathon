# SHIVAX 0.2.0 — download website + optional cloud history

This source release includes the existing local Intent Firewall extension, an Express download website and optional domain-intelligence backend, and a Supabase authentication/history implementation.

## Install the extension
Download or build the ZIP, extract it, open chrome://extensions, enable Developer mode, and select Load unpacked. Select the folder with manifest.json. Pin SHIVAX. Existing Chrome Web Store publishing is not part of this build.

## Run locally
Node 20+ recommended.
```sh
npm ci --prefix backend
node scripts/build.js
npm test --prefix extension
npm test --prefix backend
node backend/server.js
```
Open localhost:3000. The website serves the direct ZIP at /downloads/SHIVAX-0.2.0.zip and /health provides service health. Install the ZIP locally for offline protection; the popup does not contact the hosted intelligence endpoint. Optional backend code is retained for future use.

## Supabase setup
1. Create or choose a Supabase project; use the free plan if available.
2. In SQL Editor execute supabase/schema.sql. Review RLS policies. Only authenticated accounts may select, insert and delete rows where user_id equals their own authenticated identity. No anonymous access.
3. Enable Email authentication and email confirmations. Set Auth Site URL to the actual Render website HTTPS origin. Confirm links will land on the download page; return to the extension to sign in. For an actual production rollout configure SMTP and evaluate account-recovery UX.
4. Copy the project URL and **publishable** key (sb_publishable_...). Do NOT use a secret or service-role key.
5. Configure Render environment variables SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. The build embeds only these public values into the extension ZIP; without them, the account page explicitly reports that online history is unavailable.
6. In extension Settings, select Manage account & sync. Create an account, confirm email, sign in, then opt into saving future high-risk incidents online. To upload previous local records, first enable local history and use the explicit Sync existing local history button. Sign-in uses session storage; browser restart requires signing in again. Online history can be deleted independently. Local protection works without account or network.

## Render deployment
Upload this source to a new branch of your own GitHub repository (preserve existing branches). In Render choose New Web Service, select the branch, set root directory to this folder if nested, and configure:
- Free plan, Node runtime.
- Build: npm ci --prefix backend --omit=dev && node scripts/build.js && npm test --prefix extension && npm test --prefix backend
- Start: node backend/server.js
- Health: /health
- NODE_ENV=production, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.
- Render provides RENDER_EXTERNAL_URL; optionally set PUBLIC_BASE_URL to the actual public HTTPS origin to direct the extension's hosted query to it.
Alternatively use render.yaml as a Blueprint after pushing it; if nested adjust rootDir and build/start paths. The Render build creates the ZIP; users can download from the published website without accessing GitHub.

## Privacy and test scope
No OTPs, passwords from websites, raw URLs, page text or payment field values are uploaded in incident history. Auth credentials go only to Supabase during sign-in/registration. Optional history includes domain, risk level, risk score, incident type, time. Incidents remain local until explicit consent. Automatic sync is session-specific; failures leave local history available for manual retry. Recent online history shows up to 50 entries. Existing local AI cannot prove server-side OTP intent, and risk classifications are advisory.

Verified: 87 extension tests (including mock auth, history sync, duplicate removal and sign-out), 4 backend tests, ZIP integrity, local /health, homepage, and direct-download bytes. Live Supabase RLS/user-to-user isolation and authenticated sync require a configured project and two test accounts; actual deployed Render endpoint and interactive Chrome require post-deploy verification. No live project credentials are included.

## Direct website blocking
Version 0.2.0 adds local, persistent Chrome declarativeNetRequest redirect rules for explicitly blocked domains and their subdomains. Default policy: hack.com (user-requested), shivax-scam-demo.test and shivax-otp-demo.test (reserved demonstration names). These are local policy decisions, not verified threat intelligence. Open Settings → Manage blocked websites to add or remove domains. Blocked navigations display a bilingual warning in an extension-owned page. No URLs, paths, or OTPs are uploaded by this feature. Chrome DNR does not intercept service-worker-only responses; the rules apply to main-frame requests reaching the network stack. Reload the unpacked extension after replacing its files. Real Chrome verification remains required.

## Version 0.2.0 redesign — original light theme
New responsive white/emerald website with interactive, clearly labeled fictional examples, one-click download, and 3-step installation guide. Popup has Home, Scam Replay, History, Settings. Removed Render backend card and automatic health check. The direct block page includes English/Nepali toggle, local-policy reason and safe navigation. Website interaction tests: node --test tests/website.test.js. Offline protection remains separate from optional cloud account setup.

### Device privacy and blocked-page voice alerts (0.2.0 white update)
- Detects website-initiated standard camera/microphone streams and their observed end, including supported web frames. No device permission is requested by SHIVAX; no audio, video, device identifiers or media history are collected.
- Displays a small white toast and speaks distinct camera, microphone, combined or verified blocklist alerts in the active tab. Respects auto-protection, show-alerts and voice-mute settings. Local Nepali voices are used when available; English offline synthesis clips are bundled as fallback.
- Detection is best-effort at the webpage API level; a page can interfere with its own scripts, and it cannot inspect OS-level capture, pre-existing streams or all capture methods. Browser camera/microphone indicators are authoritative.
- To demonstrate, reload Chrome after loading the extension, then open a trusted video-meeting page and choose to enable or disable your microphone/camera. To demonstrate a blocklist warning, visit a configured blocked domain. Verify audio is unmuted.
