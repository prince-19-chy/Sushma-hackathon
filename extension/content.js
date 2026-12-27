// SHIVAX content script.
// Automatic page-level scanning, shared runtime state, automatic page warnings,
// voice alerts, and the ANALYZE_PAGE responder for the popup.
// It never reads input values and never sends sensitive content to the background.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof chrome === 'undefined' || !chrome.runtime) return;

  const runtime = (typeof globalThis !== 'undefined' ? globalThis : window).SHIVAXRuntime = {
    settings: {
      autoProtect: true,
      showAlerts: true,
      intentFirewallEnabled: true,
      language: 'en',
      voiceMuted: false,
      historyEnabled: false,
      learnSites: true, domainLookup: false
    },
    lastAnalysis: null,
    lastRisk: null,
    lastContext: null,
    tabRisk: null,
    tabUrl: location.href,
    lastScanAt: 0
  };

  let scanTimer = null;
  let rescanCount = 0;
  let observer = null;
  let observerStopTimer = null;
  let observerStopped = false;
  let lastBackgroundRisk = null;

  // Presentation only. Never use this list to bypass analysis or warnings.
  const quietDomains = ['facebook.com', 'google.com', 'google.com.np', 'youtube.com',
    'youtu.be', 'tiktok.com', 'snapchat.com'];
  let scanCard = null;
  let cardTimeout = null;
  let scanSerial = 0;
  const SCAN_DURATION = 3000;
  function cancelSpeech() {
    try { chrome.runtime.sendMessage({type: 'STOP_SCAN_REPORT'}, () => void chrome.runtime.lastError); } catch (_) {}
  }

  function removeScanCard() {
    clearTimeout(cardTimeout);
    if (scanCard) {
      if (scanCard.report) cancelSpeech();
      scanCard.host.remove();
    }
    scanCard = null;
  }

  function showScanCard() {
    const settings = runtime.settings;
    const name = location.hostname.toLowerCase().replace(/\.$/, '');
    if (!settings.autoProtect || !settings.showAlerts || document.hidden || lastBackgroundRisk && lastBackgroundRisk.level !== 'low' ||
        runtime.familiar ||
        typeof SHIVAXIntentEngine === 'undefined' ||
        quietDomains.some(domain => name === domain || name.endsWith('.' + domain)) ||
        document.getElementById('shivax-ui-host') || document.getElementById('shivax-page-warning-host')) return;

    const host = document.createElement('div');
    host.id = 'shivax-scan-host';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all:initial!important; position:fixed!important; right:16px!important;
        bottom:16px!important; z-index:2147483645!important; pointer-events:none!important; }
      section{position:relative;display:flex;align-items:center;gap:11px;overflow:hidden;
        box-sizing:border-box;width:234px;max-width:calc(100vw - 32px);padding:10px 14px 11px 10px;
        color:white;font:600 13px/1.5 system-ui,sans-serif;overflow-wrap:anywhere;direction:ltr;
        background:radial-gradient(ellipse at 8% 100%,#463a94,transparent 68%),linear-gradient(115deg,#272447,#071126);
        border:1px solid #ffffff38;border-radius:19px;box-shadow:0 8px 28px #15123838;
        user-select:none;animation:enter .16s ease-out}
      section:after{content:"";position:absolute;inset:auto 0 0;height:3px;
        background:linear-gradient(90deg,#b39cff,#86f5ff);
        transform-origin:left;animation:trace 3s linear both}
      b{display:block;font:800 10px/1.75 system-ui,sans-serif;letter-spacing:2px;color:#c7bcff}
      
.scan-orbit{position:relative;display:grid;place-items:center;flex:none;width:52px;height:52px;color:#bfaaff;border-radius:50%;background:radial-gradient(circle,#9580ff50,transparent 72%)}
.scan-orbit:before,.scan-orbit:after{content:"";position:absolute;inset:2px;border-radius:50%;border:1px dashed currentColor;opacity:.45}
.scan-orbit:after{inset:0;border:2px solid transparent;border-top-color:currentColor;opacity:1;transform:rotate(-55deg);animation:orbit 1s linear infinite}
.scan-orbit i{position:relative;width:31px;height:35px;background:linear-gradient(130deg,#fff,currentColor 48%,#8674ff);clip-path:polygon(50% 0,96% 15%,94% 54%,88% 68%,74% 85%,50% 100%,26% 85%,12% 68%,6% 54%,4% 15%)}
.scan-orbit i:before{content:"";position:absolute;inset:2px;clip-path:inherit;background:linear-gradient(90deg,#493e8e 50%,#352d72 50%)}
.scan-orbit i:after{content:"";position:absolute;top:4px;left:0;right:0;height:2px;background:#e3ffff;box-shadow:0 -4px 7px 2px #60f5ff;animation:beam .42s ease-in-out infinite alternate}
@keyframes orbit{to{transform:rotate(305deg)}}
@keyframes beam{to{transform:translateY(25px)}}
@media (prefers-reduced-motion: reduce){.scan-orbit:after,.scan-orbit i:after{animation:none}}

      .done{animation:exit .22s 3s both}
      .done b,.done .scan-orbit{color:#70f1cb}
      .done:after{animation:none;background:#70f1cb}
      .done .scan-orbit:after{animation:none;border-color:currentColor;opacity:.35}
      .done i{background:linear-gradient(135deg,#ebfff9,#70f1cb 55%,#26ab9c)}
      .done i:before{display:none}
      .done i:after{inset:8px auto auto 12px;width:6px;height:12px;background:none;border:solid #171932;
        border-width:0 3px 3px 0;transform:rotate(45deg);animation:none;box-shadow:none}
      @keyframes trace{from{transform:scaleX(0)}to{transform:scaleX(1)}}
      @keyframes enter{from{opacity:0;transform:translateY(7px)}}
      @keyframes exit{to{opacity:0;transform:translateY(4px)}}
      @media (prefers-reduced-motion:reduce){section,.done,section:after{animation:none}}
    `;
    const panel = document.createElement('section');
    const label = document.createElement('div');
    const brand = document.createElement('b');
    const status = document.createElement('span');
    panel.lang = settings.language === 'ne' ? 'ne' : 'en';
    panel.setAttribute('role', 'status');
    brand.textContent = 'SHIVAX';
    status.textContent = panel.lang === 'ne' ? 'जाँच हुँदैछ…' : 'Scanning page…';
    label.append(brand, status);
    const orbit = document.createElement('div');
    orbit.className = 'scan-orbit';
    orbit.setAttribute('aria-hidden', 'true');
    orbit.append(document.createElement('i'));
    panel.append(orbit, label);
    root.append(style, panel);
    document.documentElement.appendChild(host);
    const card = scanCard = { host, panel, status, url: location.href };
    cardTimeout = setTimeout(() => {
      if (scanCard !== card) return;
      if (document.hidden || location.href !== card.url) return removeScanCard();
      // Recheck late-loading forms before the completion message.
      clearTimeout(scanTimer);
      scanTimer = null;
      cardTimeout = setTimeout(removeScanCard, 1800);
      runAutoScan(card);
    }, SCAN_DURATION);
  }

  function finishScanCard(card) {
    if (!card || card !== scanCard || card.report) return;
    if (document.hidden || card.url !== location.href || !runtime.settings.autoProtect ||
        !runtime.settings.showAlerts || runtime.lastRisk?.level !== 'low' ||
        lastBackgroundRisk?.level !== 'low' || runtime.lastAnalysis?.authorization?.serious ||
        runtime.registration?.status === 'pending' || SHIVAXInterventionUI.isOpen()) return removeScanCard();
    clearTimeout(cardTimeout);
    card.panel.lang = runtime.settings.language === 'ne' ? 'ne' : 'en';
    card.status.textContent = card.panel.lang === 'ne'
      ? 'सुरक्षित ब्राउजिङ सक्रिय छ। स्पष्ट जोखिम देखिएन।'
      : 'Safe browsing is active. No obvious threats detected.';
    card.panel.className = 'done';
    card.report = true;
    if (!runtime.settings.voiceMuted) {
      try { chrome.runtime.sendMessage({type:'SPEAK_SCAN_REPORT'}, () => void chrome.runtime.lastError); } catch (_) {}
    }
    cardTimeout = setTimeout(() => {
      if (scanCard === card) { card.report = false; removeScanCard(); }
    }, 3250);
  }

  function abandonReport() {
    removeScanCard();
    cancelSpeech();
  }
  window.addEventListener('pagehide', abandonReport);
  document.addEventListener('visibilitychange', () => { if (document.hidden) abandonReport(); });

  function loadSettings(cb) {
    try {
      chrome.storage.local.get({
        autoProtect: true,
        showAlerts: true,
        intentFirewallEnabled: true,
        language: 'en',
        voiceMuted: false,
        historyEnabled: false,
      learnSites: true, domainLookup: false
      }, function (r) {
        runtime.settings = r;
        if (typeof SHIVAXVoice !== 'undefined') {
          SHIVAXVoice.configure({
            muted: !!r.voiceMuted,
            language: r.language,
            audioBase: ''
          });
        }
        if (cb) cb(r);
      });
    } catch (e) { if (cb) cb(runtime.settings); }
  }

  chrome.storage.onChanged.addListener(function (changes) {
    const keys = Object.keys(changes);
    let relevant = false;
    keys.forEach(function (k) { if (k in runtime.settings) relevant = true; });
    if (!relevant) return;
    loadSettings(function (s) {
      if (s.voiceMuted) cancelSpeech();
      if (!s.showAlerts || !s.autoProtect) removeScanCard();
      if (changes.showAlerts && !s.showAlerts && typeof SHIVAXInterventionUI !== 'undefined') SHIVAXInterventionUI.hidePageWarning();
      if (changes.autoProtect && !s.autoProtect && typeof SHIVAXInterventionUI !== 'undefined') SHIVAXInterventionUI.hidePageWarning();
      if (changes.language) {
        // Re-render an open warning is not required; new messages use the new language.
      }
    });
  });

  function isOwnHost(node) {
    if (!node || node.nodeType !== 1) return false;
    return node.id === 'shivax-scan-host' || node.id === 'shivax-ui-host' || node.id === 'shivax-page-warning-host';
  }

  function getRiskForDisplay() {
    if (runtime.lastRisk && runtime.lastRisk.level !== 'low' && lastBackgroundRisk?.level === 'low') return runtime.lastRisk;
    if (lastBackgroundRisk && runtime.tabUrl === location.href) return lastBackgroundRisk;
    return runtime.lastRisk;
  }

  function pageLabel() {
    return document.title ? SHIVAXUtils.truncate(document.title, 80) : location.hostname;
  }

  function showWarningForCurrentRisk() {
    if (typeof SHIVAXInterventionUI === 'undefined') return;
    const settings = runtime.settings;
    if (!settings.autoProtect || !settings.showAlerts) return;
    const risk = getRiskForDisplay();
    if (!risk || risk.level === 'low') return;
    removeScanCard();
    if (SHIVAXInterventionUI.isOpen()) return;
    SHIVAXInterventionUI.showPageWarning({
      risk: risk,
      analysis: runtime.lastAnalysis,
      lang: settings.language,
      onReview: function () {
        openReview('review');
      },
      onLeave: function () {
        try {
          if (history.length > 1) history.back();
          else location.href = 'about:blank';
        } catch (e) {}
      }
    });
  }

  function getActiveAnalysis(selection) {
    selection = selection || {};
    const context = SHIVAXContextAnalyzer.collectContext({ doc: document, loc: window.location });
    const analysis = SHIVAXIntentEngine.analyzeContext(context, {
      userIntentId: selection.intentId || null,
      otpPurposeId: selection.otpPurposeId || null,
      includeDemoBrands: false, registration: runtime.registration
    });
    runtime.lastContext = context;
    runtime.lastAnalysis = analysis;
    runtime.lastRisk = analysis.risk;
    runtime.lastScanAt = Date.now();
    return analysis;
  }

  function summarizeForBackground(analysis) {
    return {
      pageAnalysis: analysis.pageAnalysis,
      manipulation: {
        score: analysis.manipulation.score,
        categories: analysis.manipulation.categories.map(function (c) {
          return { id: c.id, label: c.label, labelNe: c.labelNe, weight: c.weight, explanationEn: c.explanationEn };
        })
      },
      intent: {
        riskIndicators: analysis.intentAnalysis.riskIndicators,
        authorization: {
          verdict: analysis.authorization.verdict,
          serious: analysis.authorization.serious,
          established: analysis.authorization.established,
          otpEstablished: analysis.authorization.otpEstablished
        }
      },
      ai: analysis.ai && analysis.ai.available ? {
        available: true,
        probability: analysis.ai.probability,
        label: analysis.ai.label,
        modelVersion: analysis.ai.modelVersion
      } : (analysis.ai ? { available: false, label: '', modelVersion: '' } : null)
    };
  }

  function saveHistory(kind) {
    if (!runtime.settings.historyEnabled || !runtime.lastAnalysis) return;
    const ia = runtime.lastAnalysis.intentAnalysis;
    try {
      chrome.runtime.sendMessage({
        type: 'SAVE_HISTORY',
        data: {
          domain: location.hostname,
          score: runtime.lastAnalysis.risk.score,
          level: runtime.lastAnalysis.risk.level,
          intentId: (ia.intent && ia.intent.expectedId) || 'uncertain',
          kind: kind
        }
      }, function () { void chrome.runtime.lastError; });
    } catch (e) {}
  }

  function openReview(mode) {
    if (typeof SHIVAXInterventionUI === 'undefined') return;
    const analysis = runtime.lastAnalysis || getActiveAnalysis();
    SHIVAXInterventionUI.open({
      mode: mode || 'review',
      analysis: analysis,
      risk: getRiskForDisplay() && getRiskForDisplay().level !== undefined ? getRiskForDisplay() : analysis.risk,
      destination: analysis.destination,
      lang: runtime.settings.language,
      recompute: function (sel) {
        const updated = getActiveAnalysis(sel);
        return { analysis: updated, risk: updated.risk, destination: updated.destination };
      },
      callbacks: {
        onClose: function () { showWarningForCurrentRisk(); },
        onCancel: function (reason) {
          if (reason === 'return-to-safety') {
            try {
              if (history.length > 1) history.back();
              else location.href = 'about:blank';
            } catch (e) {}
          }
        }
      }
    });
  }

  function autoSpeak(analysis) {
    if (typeof SHIVAXVoice === 'undefined') return;
    const settings = runtime.settings;
    const risk = analysis.risk;
    const ia = analysis.intentAnalysis;
    const host = location.hostname;
    if (analysis.authorization.serious && analysis.authorization.voice) {
      SHIVAXVoice.speak({
        key: 'auto:' + host + ':' + risk.level + ':' + (ia.intent.expectedId || '') + ':mismatch',
        en: analysis.authorization.voice.en,
        ne: analysis.authorization.voice.ne,
        type: 'mismatch',
        lang: settings.language
      });
      return;
    }
    if (risk.level === 'high' || risk.level === 'critical') {
      const voice = ia.voice || {
        en: risk.band.label + '. ' + risk.recommendedAction.en,
        ne: risk.band.labelNe + '। ' + risk.recommendedAction.ne
      };
      SHIVAXVoice.speak({
        key: 'auto:' + host + ':' + risk.level + ':' + (ia.intent.expectedId || ''),
        en: voice.en,
        ne: voice.ne,
        type: 'warning',
        lang: settings.language
      });
    }
  }

  function runAutoScan(finalCard) {
    const serial = ++scanSerial;
    if (!runtime.settings.autoProtect) return;
    if (typeof SHIVAXIntentEngine === 'undefined') return;
    try {
      const analysis = getActiveAnalysis();
      const summary = summarizeForBackground(analysis);
      try {
        chrome.runtime.sendMessage({ type: 'PAGE_CONTEXT_SCAN', payload: summary }, function (resp) {
          void chrome.runtime.lastError;
          if (serial !== scanSerial) return;
          if (resp && resp.success && resp.risk) {
            lastBackgroundRisk = resp.risk;
            runtime.tabRisk = resp.risk;
            showWarningForCurrentRisk();
            if (finalCard && analysis.risk.level === 'low') finishScanCard(finalCard);
          } else if (finalCard) removeScanCard();
        });
      } catch (e) {}
      if (analysis.risk.level !== 'low' || analysis.authorization.serious) removeScanCard();
      autoSpeak(analysis);
      showWarningForCurrentRisk();
    } catch (e) { removeScanCard(); }
  }

  function scheduleAutoScan(delay) {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(function () {
      scanTimer = null;
      runAutoScan();
    }, delay === undefined ? 450 : delay);
  }

  // Bounded DOM observation for dynamically generated forms.
  function startObserver() {
    if (observerStopped || typeof MutationObserver === 'undefined' || !document.documentElement) return;
    observer = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type !== 'childList') continue;
        for (let j = 0; j < m.addedNodes.length; j++) {
          const node = m.addedNodes[j];
          if (!node || node.nodeType !== 1) continue;
          if (isOwnHost(node)) {
            if (node.id !== 'shivax-scan-host') removeScanCard();
            continue;
          }
          if (node.tagName === 'FORM' || node.tagName === 'INPUT' || node.tagName === 'BUTTON' || node.tagName === 'SELECT' || node.querySelector && node.querySelector('form, input, button, select')) {
            if (rescanCount < 8 && !SHIVAXInterventionUI.isOpen()) {
              rescanCount++;
              scheduleAutoScan(700);
            }
            return;
          }
        }
      }
    });
    try {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    observerStopTimer = setTimeout(function () {
      if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
      observerStopped = true;
    }, 60000);
  }

  // Background pushes merged URL and page risk.
  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'TAB_STATE_UPDATE' && message.payload) {
      const payload = message.payload;
      if (payload.url === location.href && payload.risk) {
        runtime.familiar = !!payload.familiar;
        runtime.registration = payload.registration;
        if (runtime.familiar) removeScanCard();
        lastBackgroundRisk = payload.risk;
        runtime.tabRisk = payload.risk;
        showWarningForCurrentRisk();
      }
      return;
    }
    if (message.type === 'ANALYZE_PAGE') {
      try {
        const context = SHIVAXContextAnalyzer.collectContext({ doc: document, loc: window.location });
        const analysis = SHIVAXIntentEngine.analyzeContext(context, { includeDemoBrands: false, registration: runtime.registration });
        runtime.lastContext = context;
        runtime.lastAnalysis = analysis;
        runtime.lastRisk = analysis.risk;
        runtime.lastScanAt = Date.now();
        sendResponse({ success: true, context: context, analysis: analysis });
      } catch (err) {
        sendResponse({ success: false, error: err && err.message ? err.message : 'Analysis failed' });
      }
      return true;
    }
    if (message.type === 'SHIVAX_OPEN_REPLAY') {
      try {
        if (typeof SHIVAXInterventionUI === 'undefined') { sendResponse({ success: false, error: 'UI not ready' }); return true; }
        const analysis = runtime.lastAnalysis || getActiveAnalysis();
        saveHistory('replay');
        SHIVAXInterventionUI.hidePageWarning();
        SHIVAXInterventionUI.open({
          mode: 'replay',
          analysis: analysis,
          risk: analysis.risk,
          destination: analysis.destination,
          lang: runtime.settings.language,
          recompute: function (sel) {
            const updated = getActiveAnalysis(sel);
            return { analysis: updated, risk: updated.risk, destination: updated.destination };
          },
          callbacks: {
            onClose: function () { showWarningForCurrentRisk(); },
            onCancel: function () {
              if (history.length > 1) history.back();
            }
          }
        });
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: err && err.message ? err.message : 'Could not open replay' });
      }
      return true;
    }
  });

  // Ask for current tab state (covers a race where the push arrives before this script loads).
  try {
    chrome.runtime.sendMessage({ type: 'GET_TAB_STATE' }, function (state) {
      void chrome.runtime.lastError;
      if (state && state.risk && state.url === location.href) {
        runtime.familiar = !!state.familiar;
        runtime.registration = state.registration;
        if (runtime.familiar) removeScanCard();
        lastBackgroundRisk = state.risk;
        runtime.tabRisk = state.risk;
        showWarningForCurrentRisk();
      }
    });
  } catch (e) {}

  function boot() {
    loadSettings(function () {
      try { showScanCard(); } catch (e) { /* Cosmetic only. */ }
      scheduleAutoScan(450);
      startObserver();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  runtime.reanalyze = function () { return getActiveAnalysis(); };
})();
