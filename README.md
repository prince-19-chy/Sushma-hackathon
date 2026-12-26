# SHIVAX — Know before you trust.

**Phase 1: popup MVP (v0.1.0)**

SHIVAX is a digital security and scam-awareness Chrome extension for everyday internet users in Nepal. It describes observable website signals in plain English or Nepali. It is not a guaranteed phishing, malware, or fraud detector.

## What is implemented

- Manifest V3 action popup with custom green shield/trident branding, active-domain display, optional same-origin favicon, and one prominent scan button.
- Local URL rules and on-demand inspection of the active page's visible text, input metadata, and urgent action links. No page data or form values are sent anywhere.
- Four risk states, actual findings (up to three with a remaining count), scan progress, errors, unsupported-page handling and rescans.
- English (default) and Nepali, immediate switching with the preference saved locally.
- Background worker deduplicates scans, rejects untrusted messages, checks for tab navigation, and stores only the most recent result in session storage. Session storage is cleared by Chrome when a browser session ends. No browsing-history log.
- No backend, host permissions, third-party libraries, network lookups, or external AI.

## Structure

```
SHIVAX/
├── extension/
│   ├── manifest.json
│   ├── background.js
│   ├── engine.js
│   ├── content.js
│   ├── popup.html
│   ├── popup.css
│   ├── popup.js
│   └── assets/icons/
│       ├── icon16.png
│       ├── icon32.png
│       ├── icon48.png
│       └── icon128.png
├── tests/phase1.test.cjs
├── README.md
└── .gitignore
```

No build step, npm packages, API credentials or server are required for the extension.

## Install in Chrome

1. Extract the ZIP. Keep the entire project folder intact.
2. Open Google Chrome (a current desktop version).
3. Visit `chrome://extensions/`.
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the extracted `SHIVAX/extension` folder itself (the folder with `manifest.json`).
6. Pin SHIVAX from the Extensions toolbar menu.
7. Open an ordinary HTTP(S) website such as `https://example.com/`. Click the SHIVAX toolbar icon and then **Scan Website**.
8. To load source changes, click Reload on the extension card and reopen the popup. No website permissions need to be granted globally.

## Browser acceptance checklist (manual, still required)

The automated suite is not a substitute for loading an unpacked extension in Chrome. The execution environment did not have a usable local Chromium binary; the managed browser blocks extension-manager URLs, so real browser installation and pixel-level visual checks remain unverified.

| Check | Expected |
|---|---|
| Load unpacked | Extension card appears, no manifest/service worker errors |
| Toolbar popup | SHIVAX icon, current hostname, enabled scan button |
| Scan example.com | Local checks finish; low concern if no additional signals exist |
| Scan ordinary login page | Password input alone does not cause caution/high risk; never enter credentials just for testing |
| Close and reopen popup on same page | Most recent result for current tab is reused while session lasts |
| Navigate to a new page, reopen popup | Old result is not displayed |
| Switch EN / नेपाली | All popup labels and existing findings change immediately; preference persists |
| Chrome internal settings / new tab | Scan disabled; understandable unsupported-page notice |
| Chrome Web Store (if URL available) | Script injection refusal returns URL-only/incomplete analysis, not fabricated page data |
| Inspect error logs | Open the popup, right-click Inspect, review console; also inspect the service worker from the extension manager |
| UI layout | No clipping at normal Chrome zoom; keyboard focus visibly indicated |

Do not visit malicious pages to test. Detection cases are simulated by the automated suite.

## Automated testing

Requires Node.js 18+ (tested with Node v24.24.0); no third-party test dependencies.

```bash
node --test tests/phase1.test.cjs
```

Runs rule, content-script, Chrome API/message/storage mock, and popup DOM/state mock tests. All 14 tests passed on the development runner, including ordinary login, normal external links, URL redirects, lookalikes, urgency/countdown, combined high-risk signals, unsupported pages, missing page-access fallback, duplicate scans, stale-result prevention, language switching and result limits. Syntax and manifest-referenced file checks also ran. Tests use synthetic data, not real credentials or scam sites.

## Risk model

- **Low concern:** no strong warning signs in inspected evidence; not a safety guarantee.
- **Caution:** score at least 2, based on actual indicators.
- **High risk:** score at least 5, at least three independent signal groups and at least two strong indicators (brand lookalike, explicit external redirect, urgent language). Multiple signals in one group do not accumulate extra weight.
- **Incomplete:** page inspection unavailable and evidence below caution threshold. If URL evidence reaches caution, display that warning with explicit limited coverage.

Password/OTP fields, ordinary external links and missing RDAP information do not alone indicate fraud. Countdown detection detects text patterns, not whether a timer is genuinely fake. Brand checks are approximate and not an allowlist; HTTPS is not proof of trust.

## Privacy

Permissions: `activeTab` (temporary access initiated by the user), `scripting` (inject the local content script on demand), `storage` (language preference and latest result). No broad website permissions. The service worker accepts only messages from this extension's popup. Only boolean page flags leave the injected script for the extension worker. No raw page text, form values, full URLs or credentials are persisted, and no browsing data is transmitted to a backend. A same-origin favicon may be loaded by the popup; otherwise a local fallback is shown. The local storage preference contains only the selected language.

## Phase boundaries and team interface

Phase 1 intentionally has no side panel or **View Detailed Analysis** action, no RDAP/backend, no Render setup, no educational demo page, no navigation interception, and no Read Aloud. Those are future phases, and a nonfunctional button would be misleading.

The future side panel should read the session key `latestScan`, with this actual Phase 1 contract:

```json
{
  "level": "caution",
  "findings": ["lookalike", "urgency"],
  "pageChecked": true,
  "domain": "example.com",
  "tabId": 9,
  "scannedAt": 1798272000000
}
```

Example schema only; it is not a real scan of example.com. Finding IDs are enumerated in engine.js and localized by the popup.

Proposed backend contract for team alignment (not implemented in Phase 1):
`GET /api/rdap/:domain` returns JSON with `domain`, `status` (`available`, `not_found`, `unsupported`, or `unavailable`), nullable ISO dates `createdAt` and `expiresAt`, nullable `registrar`, and `registrationRedacted` (boolean or null if unknown). Proposed errors use `{ "status": "error", "code": "invalid_domain" }` with appropriate HTTP status. RDAP is never required for local scanning. Do not send URLs, query strings or page text to the future server. Agree on the full contract and deployment URL before implementing Phase 3.

## Known limitations

- No actual Chrome load or visual verification yet; perform the manual acceptance checklist before Phase 2.
- Local rules are bounded heuristics, limited to the main frame, a small brand set, approximate domain-suffix rules, the first 80,000 characters of rendered text and the first 300 input/link elements. Dynamic changes after scanning, hidden content and unfamiliar scams can be missed.
- English and selected Nepali phrases are recognized; mixed language and synonyms may be missed. Translation quality should be checked by a native speaker during testing.
- External redirect detection is limited to common URL parameters and urgent external action links. Does not monitor live redirects, block navigation, or guarantee destination safety.
- RDAP/domain age, registrar, and backend fallback have not been implemented. The popup clearly marks domain registration as unchecked.
- No production deployment, store submission, or third-party security audit.

## Team credits

Two-person hackathon team (names to be filled in by the team):

- Member 1 — frontend, Chrome integration, UI/UX and localization.
- Member 2 — security rules, backend/RDAP contract, testing and future deployment.

Phase 1 must pass its manual Chrome acceptance checklist before Phase 2 begins.
