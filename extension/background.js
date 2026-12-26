// SHIVAX Background Service Worker - v3.1
// Now with automatic, always-on per-navigation protection (ported from SecureBrowse):
// auto risk scoring on every page load, per-tab badges, system notifications for
// high-risk sites, dynamic tracker-blocking rules, and an IP/proxy check.

importScripts('config.js', 'utils.js', 'ai-features.js', 'ai-model.js', 'local-ai.js', 'scanner.js', 'api.js', 'voice-core.js', 'voice-guard.js');

// Create context menu on install
chrome.runtime.onInstalled.addListener(function() {
  chrome.contextMenus.create({ id: 'shivax-scan', title: 'Analyze with SHIVAX', contexts: ['link'] });
  installBlockingRules();
});
chrome.runtime.onStartup.addListener(installBlockingRules);
chrome.storage.onChanged.addListener(function(c) {
  if (c.blockTrackers || c.httpsUpgrade) installBlockingRules();
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (info.menuItemId === 'shivax-scan' && info.linkUrl) {
    chrome.storage.local.set({
      pendingScan: { url: info.linkUrl, timestamp: Date.now() }
    });
    var popupUrl = chrome.runtime.getURL('popup.html') + '?scan=' + encodeURIComponent(info.linkUrl);
    chrome.tabs.create({ url: popupUrl });
  }
});

// Badge management (tabId optional — omit for the legacy popup-driven global badge)
function setBadge(text, color, tabId) {
  var opts = { text: text };
  if (tabId) opts.tabId = tabId;
  chrome.action.setBadgeText(opts);
  var colorOpts = { color: color };
  if (tabId) colorOpts.tabId = tabId;
  chrome.action.setBadgeBackgroundColor(colorOpts);
}

function updateBadgeForScore(score, tabId) {
  if (score >= 75) {
    setBadge('\u2713', '#00ff88', tabId);
  } else if (score >= 50) {
    setBadge('!', '#ffb800', tabId);
  } else {
    setBadge('!', '#ff3b5c', tabId);
  }
}

// ---------------------------------------------------------------------------
// Automatic per-navigation risk analysis (mirrors SecureBrowse's analyzeTab)
// ---------------------------------------------------------------------------
var tabStates = {}; // tabId -> { url, riskResult, scanning, timestamp }

function isInternalUrl(url) {
  return !url || /^(chrome|chrome-extension|about|edge|brave|file|devtools):/.test(url);
}

function getAutoSettings() {
  return new Promise(function(resolve) {
    chrome.storage.local.get({ autoProtect: true, enableBackend: false }, resolve);
  });
}

async function fetchBackendAnalysis(url) {
  var data = await ShivaxAPI.analyzeURL(url);
  return data.available ? data : null;
}

var navSerial = {};
async function analyzeTabAuto(tabId,url,documentId){
  const serial=(navSerial[tabId]||0)+1;navSerial[tabId]=serial;
  if(isInternalUrl(url)){delete tabStates[tabId];chrome.action.setBadgeText({tabId,text:''});return;}
  const guardNav=ShivaxGuard.onNavigation(tabId,url,documentId);
  const settings=await getAutoSettings();
  await guardNav;
  if(navSerial[tabId]!==serial)return;
  if(!settings.autoProtect){delete tabStates[tabId];chrome.action.setBadgeText({tabId,text:''});return;}
  const urlAnalysis=ShivaxScanner.analyzeURL(url);
  const state={url,documentId,urlAnalysis,pageAnalysis:null,backend:null,riskResult:ShivaxScanner.getWeightedScore(urlAnalysis,null,null),scanning:false,timestamp:Date.now()};
  tabStates[tabId]=state;
  updateBadgeForScore(state.riskResult.score,tabId);pushTabState(tabId);
  await ShivaxGuard.verdict(tabId,url,documentId,state.riskResult,false);
  if(navSerial[tabId]!==serial||tabStates[tabId]!==state)return;
  if(settings.enableBackend){
    const backend=await fetchBackendAnalysis(url);
    if(navSerial[tabId]!==serial||tabStates[tabId]!==state||!backend)return;
    state.backend=backend;state.riskResult=ShivaxScanner.getWeightedScore(urlAnalysis,state.pageAnalysis,backend);
    updateBadgeForScore(state.riskResult.score,tabId);pushTabState(tabId);
    await ShivaxGuard.verdict(tabId,url,documentId,state.riskResult,true);
  }
}
chrome.tabs.onActivated.addListener(({tabId})=>{const s=tabStates[tabId];if(s)ShivaxGuard.verdict(tabId,s.url,s.documentId,s.riskResult,true).catch(()=>{});});
chrome.webNavigation.onCompleted.addListener(details=>{
  if(details.frameId!==0)return;
  const s=tabStates[details.tabId];
  if(s&&s.url===details.url&&(!s.documentId||s.documentId===details.documentId))ShivaxGuard.verdict(details.tabId,s.url,s.documentId,s.riskResult,true).catch(()=>{});
});
function pushTabState(tabId) {
  var state = tabStates[tabId];
  if (!state) return;
  try {
    chrome.tabs.sendMessage(tabId, { type: 'TAB_STATE_UPDATE', payload: state }).catch(function() {});
  } catch (e) { /* content script may not be ready yet */ }
}

var notifiedTabs = {};
function notifyIfHighRisk(tabId, url, riskResult) {
  if (riskResult.score >= 40) return;
  var key = tabId + '|' + url;
  if (notifiedTabs[key]) return;
  notifiedTabs[key] = true;
  try {
    var hostname = ShivaxUtils.extractDomain(url) || url;
    chrome.notifications.create('tl-risk-' + tabId + '-' + Date.now(), {
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: '\u26A0 SHIVAX: Potential Risk',
      message: hostname + ' has a local safety index of ' + riskResult.score + '/100. Use caution.',
      priority: 2
    });
  } catch (e) { /* notifications may be unavailable */ }
}

chrome.webNavigation.onCommitted.addListener(function(details) {
  if (details.frameId !== 0) return; // main frame only
  if (details.transitionQualifiers && details.transitionQualifiers.indexOf('server_redirect') !== -1) {
    chrome.storage.local.get({ tlEventLog: [] }, function(r) {
      var log = r.tlEventLog;
      log.unshift({ id: 'redir-' + Date.now(), timestamp: Date.now(), type: 'redirect', severity: 'low', action: 'warned', message: 'Server redirect detected on ' + details.url });
      if (log.length > 100) log.length = 100;
      chrome.storage.local.set({ tlEventLog: log });
    });
  }
  analyzeTabAuto(details.tabId, details.url,details.documentId).catch(()=>{});
});

chrome.webNavigation.onErrorOccurred.addListener(function(details) {
  if (details.frameId !== 0) return;
  delete tabStates[details.tabId];
  chrome.action.setBadgeText({ tabId: details.tabId, text: '' });
});

chrome.tabs.onRemoved.addListener(function(tabId) {
  delete tabStates[tabId];
  delete navSerial[tabId];
  for(const k of Object.keys(notifiedTabs))if(k.startsWith(tabId+"|"))delete notifiedTabs[k];
});

// ---------------------------------------------------------------------------
// Dynamic tracker-blocking + HTTP\u2192HTTPS upgrade rules (SecureBrowse parity)
// ---------------------------------------------------------------------------
var TL_BLOCKED_TRACKER_DOMAINS = [
  'malicious-test.shivax.demo',
  'malware-test.shivax.demo',
  'evil-phishing.shivax.demo',
  'google-analytics.com',
  'doubleclick.net',
  'scorecardresearch.com',
  'quantserve.com',
  'criteo.com',
  'taboola.com',
  'outbrain.com',
  'hotjar.com'
];

async function installBlockingRules() {
  var rules = TL_BLOCKED_TRACKER_DOMAINS.map(function(domain, i) {
    return {
      id: i + 100,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: '||' + domain + '^',
        resourceTypes: ['sub_frame', 'script', 'xmlhttprequest', 'image', 'other'],
        domainType: 'thirdParty'
      }
    };
  });

  var opts = await chrome.storage.local.get({ blockTrackers: false, httpsUpgrade: false });
  if (!opts.blockTrackers) rules = [];
  if (opts.httpsUpgrade) {
    rules.push({ id: 99, priority: 2, action: { type: 'upgradeScheme' },
      condition: { regexFilter: '^http://', resourceTypes: ['main_frame', 'sub_frame'] } });
    // local network devices and single-label hosts stay on HTTP
    rules.push({ id: 98, priority: 3, action: { type: 'allow' },
      condition: { regexFilter: '^http://(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|[^/.:]+[:/])', resourceTypes: ['main_frame', 'sub_frame'] } });
  }

  try {
    var existing = await chrome.declarativeNetRequest.getDynamicRules();
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existing.map(function(r) { return r.id; }),
      addRules: rules
    });
  } catch (e) {
    console.warn('[SHIVAX] Could not install blocking rules:', e);
  }
}

// Handle messages
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  if (message.type === 'GET_TAB_INFO') {
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      if (tabs && tabs[0]) {
        sendResponse({
          success: true,
          tab: { url: tabs[0].url, title: tabs[0].title, id: tabs[0].id }
        });
      } else {
        sendResponse({ success: false, error: 'No active tab' });
      }
    });
    return true;
  }

  if (message.type === 'ANALYZE_PAGE_IN_TAB') {
    chrome.tabs.sendMessage(message.tabId, { type: 'ANALYZE_PAGE' }, function(response) {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse(response);
      }
    });
    return true;
  }

  if (message.type === 'UPDATE_BADGE') {
    updateBadgeForScore(message.score);
    sendResponse({ success: true });
    return true;
  }

  if(message.type==='INJECT_WARNING'){
    if(sender.url!==chrome.runtime.getURL('popup.html')&&!sender.url?.startsWith(chrome.runtime.getURL('popup.html')+'?')){sendResponse({success:false});return;}
    const state=tabStates[message.tabId];
    if(!state||state.url!==message.url){sendResponse({success:false});return;}
    ShivaxGuard.verdict(message.tabId,state.url,state.documentId,{score:Number(message.score),reasons:message.reasons||[]},false).then(()=>sendResponse({success:true})).catch(()=>sendResponse({success:false}));
    return true;
  }

  if(message.type==='SHIVAX_VOICE_PAGE'){
    const state=sender.tab&&tabStates[sender.tab.id];
    if(!state||sender.frameId!==0||state.url!==sender.url||state.documentId&&state.documentId!==sender.documentId){sendResponse({ok:false});return;}
    const p=message.signals||{};
    // Accept only bounded metadata and never trust arbitrary page strings for speech.
    state.pageAnalysis={hasPasswordField:!!p.hasPasswordField,hasPaymentField:!!p.hasPaymentField,
      sensitiveFieldTypes:(Array.isArray(p.sensitiveFieldTypes)?p.sensitiveFieldTypes:[]).filter(x=>['otp','password','payment','identity','contact','address'].includes(x)),
      externalFormActions:Array.isArray(p.externalFormActions)?p.externalFormActions.slice(0,24).map(()=>({external:true})):[],
      urgencyLanguage:Array.isArray(p.urgencyLanguage)?p.urgencyLanguage.slice(0,6).map(()=>true):[],
      downloadPrompts:Array.isArray(p.downloadPrompts)?p.downloadPrompts.slice(0,4).map(()=>true):[],
      brandMismatch:p.brandMismatch?{brand:'possible lookalike'}:null};
    state.riskResult=ShivaxScanner.getWeightedScore(state.urlAnalysis,state.pageAnalysis,state.backend);
    updateBadgeForScore(state.riskResult.score,sender.tab.id);pushTabState(sender.tab.id);
    ShivaxGuard.verdict(sender.tab.id,state.url,state.documentId,state.riskResult,true).then(()=>sendResponse({ok:true})).catch(()=>sendResponse({ok:false}));
    return true;
  }

  if(message.type==='SHIVAX_VOICE_SUMMARY'){
    if(!sender.url?.startsWith(chrome.runtime.getURL('popup.html'))){sendResponse({ok:false});return;}
    chrome.tabs.query({active:true,currentWindow:true}).then(async tabs=>{
      const tab=tabs[0];if(!tab||!ShivaxVoice.safeUrl(tab.url))return sendResponse({ok:false});
      const state=tabStates[tab.id]||{url:tab.url,riskResult:ShivaxScanner.getWeightedScore(ShivaxScanner.analyzeURL(tab.url),null,null)};
      const settings=await ShivaxGuard.settings();
      const spoken=await ShivaxGuard.speak(tab.id,ShivaxVoice.summary(state.url,state.riskResult,settings.voiceLanguage),settings.voiceLanguage,true);
      sendResponse({ok:true,spoken});
    }).catch(()=>sendResponse({ok:false}));return true;
  }

  if (message.type === 'SAVE_SCAN_RESULT') {
    chrome.storage.local.get({ scanHistory: [] }, function(result) {
      var history = result.scanHistory;
      history.unshift(message.data);
      if (history.length > 50) history.length = 50;
      chrome.storage.local.set({ scanHistory: history });
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.type === 'GET_SCAN_HISTORY') {
    chrome.storage.local.get({ scanHistory: [] }, function(result) {
      sendResponse({ success: true, history: result.scanHistory });
    });
    return true;
  }

  if (message.type === 'CLEAR_HISTORY') {
    chrome.storage.local.set({ scanHistory: [] });
    sendResponse({ success: true });
    return true;
  }

  // ---- Deepfake scan forwarding ----
  if (message.type === 'SCAN_DEEPFAKE_IN_TAB') {
    chrome.tabs.sendMessage(message.tabId, { type: 'SCAN_DEEPFAKE' }, function(response) {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse(response);
      }
    });
    return true;
  }

  // ---- Password analysis forwarding ----
  if (message.type === 'ANALYZE_PASSWORDS_IN_TAB') {
    chrome.tabs.sendMessage(message.tabId, { type: 'ANALYZE_PASSWORDS' }, function(response) {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse(response);
      }
    });
    return true;
  }

  // ---- Automatic per-tab risk state (requested by monitors.js and popup.js) ----
  if (message.type === 'GET_TAB_STATE') {
    var reqTabId = message.tabId || (sender.tab && sender.tab.id);
    sendResponse(reqTabId ? (tabStates[reqTabId] || null) : null);
    return true;
  }

  // ---- Security events reported by monitors.js (clipboard, permission, script, etc.) ----
  if (message.type === 'CONTENT_SECURITY_EVENT') {
    var evt = message.payload && message.payload.event;
    if (evt) {
      chrome.storage.local.get({ tlEventLog: [] }, function(r) {
        var log = r.tlEventLog;
        log.unshift(evt);
        if (log.length > 100) log.length = 100;
        chrome.storage.local.set({ tlEventLog: log });
      });
          }
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'GET_EVENT_LOG') {
    chrome.storage.local.get({ tlEventLog: [] }, function(r) { sendResponse(r.tlEventLog); });
    return true;
  }

  if (message.type === 'CLEAR_EVENT_LOG') {
    chrome.storage.local.set({ tlEventLog: [] }, function() { sendResponse({ success: true }); });
    return true;
  }


});

// Bounded, metadata-only learning log serialized in the service worker.
let replayQueue=Promise.resolve();
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message.type!=='SHIVAX_REPLAY_LOG'||!sender.tab)return;
  const r=message.record||{};
  replayQueue=replayQueue.catch(()=>{}).then(async()=>{
    let destination='Unknown';try{destination=new URL(r.destination).origin;}catch{}
    const types=(Array.isArray(r.types)?r.types:[]).filter(t=>['otp','password','payment','identity','contact','address'].includes(t));
    const {shivaxReplayHistory=[]}=await chrome.storage.local.get('shivaxReplayHistory');
    await chrome.storage.local.set({shivaxReplayHistory:[{timestamp:Date.now(),destination,types,score:Math.max(0,Math.min(100,Number(r.score)||0)),decision:r.decision==='continued'?'continued':'cancelled'},...shivaxReplayHistory].slice(0,50)});
    reply({ok:true});
  }).catch(()=>reply({ok:false}));
  return true;
});
