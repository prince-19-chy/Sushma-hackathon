# SHIVAX 4.2.0 — Voice Guard Edition

A self-contained Chromium Manifest V3 extension, built on the SHIVAX 4.0 Scam Replay architecture. No subscriptions, API keys, remote AI endpoint, or third-party reputation API are needed. The model is an experimental locally trained predictor, not a real-world validated classifier.

## Install
Extract the extension ZIP, open chrome://extensions or edge://extensions, enable Developer mode, and Load unpacked from the folder containing manifest.json. The default mode needs no backend and works when disconnected from the network.

## Voice Guard
Default voice mode is Every visited site (change to Risk alerts only or Muted in Settings). The assistant speaks the hostname, HTTPS address status, heuristic local safety index, and important risk indicators. Manual "Speak website summary" is available in the popup. Audio uses installed browser/OS voices reported as local, with English and Nepali language options; no remote speech service is selected.

When Auto Protect and Show Alerts are enabled, a local safety index below 60 triggers navigation to an extension-owned interstitial. This is an access pause after navigation detection, not a guarantee that no network request or page script has run. An inexpensive, bounded main-frame metadata scan also checks forms, brand title, urgent language and suspicious download prompts once on page load. Scam Replay separately protects conventional form submissions.

On the warning page, press Listen to my command and say "continue anyway", "go back" or "why blocked" (or type a command / use the buttons). Recognition only runs when explicitly started and the browser supports on-device processLocally recognition. It stops on command, cancellation, page close, or timeout. If needed, a supported browser can install a speech language pack only with user approval. Nepali recognition or local voice availability depends on the device. There is no automatic microphone activation or remote recognition fallback. Chrome's built-in speech interfaces are used, not an external AI provider. Typed commands remain usable without any microphone capability.

A one-time permit is tied to the exact target URL and tab, expires after 30 seconds if unused, and allows that committed document only. Reloading or navigating elsewhere rechecks risk. The privileged interstitial has a random expiring token; page scripts cannot grant the override. Go to safety reopens the last locally low-risk website in that tab, if available, otherwise opens a blank page; any reopened website is checked again. This is not a network firewall or browser-wide security boundary.

## What replaces third-party APIs?
| Previously | Local replacement |
| --- | --- |
| Google Safe Browsing | Phishing-pattern classifier + preexisting rules |
| PhishTank | Brand lookalike / sensitive form / urgency signals |
| VirusTotal | Local script and suspicious download pattern analysis (no binary scanning) |
| URLhaus | URL, download and redirect indicators (not a remote blocklist) |
| Pwned Passwords | Offline password strength analysis; breach status unknown |

Model predictions run in the service worker for URL analysis, in the popup for detailed page analysis, and in Scam Replay for sensitive form actions. Two small logistic regression classifiers use 20 boolean URL, page and form metadata features. They do not read entered values for threat predictions or call remote inference servers. The package includes the model, original illustrative training material, and reproducible trainer. See MODEL_CARD.md.

## Optional network observations
The SHIVAX helper uses only built-in Node.js modules. No npm dependencies or API keys. Install Node 20+ if you want this optional local helper and run:
```sh
npm start
```
Then enable **Optional RDAP / TLS / Redirect checks** in the extension settings. It uses your local machine at http://127.0.0.1:3000. It is deliberately bound only to loopback (not a public cloud service). RDAP contacts public domain registration services; TLS connects to the public site; HEAD redirect probes contact public sites. These checks need internet access and are independent of the AI. Paths (but not query, fragment or credentials) are sent to the local helper. Public-IP pinning, bounded response sizes, rate/concurrency limits and no cookies are used. For strict offline mode keep the optional helper off.

## Train our own model
```sh
npm run train
npm test
```
To replace illustrative training material, use `node training/train.js your-reviewed-scenarios.json` with the same schema as training/scenarios.json, for a manually reviewed labeled feature dataset. Labels: benign, phishing, download, both. Features must be from ai-features.js. Re-test and rebuild/reload the extension after training. Replay decisions are never treated as automatic ground truth or fed into training.

## Validation and limitations
Automated tests check deterministic training, offline inference, suspicious vs. benign example behavior, provider code removal, manifest references, separate RDAP/redirect parsing, a real loopback HTTP helper with stubbed network observations, exact voice commands, privacy-limited speech construction, simulated token authorization and one-navigation overrides. A live Chromium installation, live microphone/TTS playback, or remote registry/certificate check has not been validated in the build environment. Model training is synthetic, not a validated real-world threat benchmark. Scores are pattern indexes, not probabilities or verified site verdicts. The model cannot replace live reputation databases, scan malware binaries, or determine if your password has been exposed. Normal form capture can be bypassed by JavaScript-only requests, native form.submit(), hostile scripts or closed shadow roots. Users should verify destinations independently.
