// SHIVAX background service worker.
// Automatic per-navigation URL scan, per-tab badge, 
// and validated message handling. Page scripts can never call these actions.
importScripts('engine/utils.js', 'engine/config.js', 'engine/scanner.js', 'engine/domain-intel.js');

importScripts('engine/cloud-config.js', 'engine/cloud-client.js', 'engine/navigation-guard.js');
const cloud = SHIVAXCloud.create(SHIVAXCloudConfig, chrome.storage.session);
const tabStates = {};        // tabId -> state
const notified = {};         // dedupe notifications
const MAX_PAGE_STRING = 200;
const ALLOWED_LEVELS = ['low', 'caution', 'high', 'critical'];
const ALLOWED_KINDS = ['scan', 'replay'];
const ALLOWED_INTENTS = [
  'receive_money', 'claim_cashback', 'login', 'make_payment', 'reset_password',
  'register_device', 'update_kyc', 'claim_prize', 'request_refund', 'buy_subscription', 'uncertain', 'other'
];

function isInternalUrl(url) {
  return !url || /^(chrome|chrome-extension|edge|about|brave|file|devtools|data|view-source|moz-extension):/i.test(url);
}

function isExtensionSender(sender) {
  return !!(sender && sender.id === chrome.runtime.id);
}

function isExtensionPage(sender) {
  if (!isExtensionSender(sender)) return false;
  if (!sender.tab) return true;
  // Our popup (or another SHIVAX page) opened in a normal tab is still our own UI.
  // Content scripts run in web pages, so their sender.url is never chrome-extension://.
  try { return !!sender.url && sender.url.indexOf(chrome.runtime.getURL('')) === 0; } catch (e) { return false; }
}

function getSettings() {
  return new Promise(function (resolve) {
    chrome.storage.local.get({
      autoProtect: true,
      showAlerts: true,
      voiceMuted: false,
      language: 'en',
      historyEnabled: false, learnSites: true, domainLookup: false
    }, resolve);
  });
}

function setBadge(tabId, text, color) {
  try {
    chrome.action.setBadgeText({ tabId: tabId, text: text });
    if (color) chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: color });
  } catch (e) {}
}

function updateBadgeForRisk(tabId, risk) {
  if (!risk) { setBadge(tabId, '', '#000000'); return; }
  const level = risk.level;
  if (level === 'low') setBadge(tabId, '', '#0f9d76');
  else if (level === 'caution') setBadge(tabId, '!', '#c8820f');
  else if (level === 'high') setBadge(tabId, '!!', '#e0621f');
  else setBadge(tabId, '\u2715', '#d9364a');
}

function pushTabState(tabId) {
  const state = tabStates[tabId];
  if (!state) return;
  try {
    const p = chrome.tabs.sendMessage(tabId, { type: 'TAB_STATE_UPDATE', payload: publicState(state) });
    if (p && p.catch) p.catch(function () {});
  } catch (e) { /* content script may not be ready */ }
}

function publicState(state) {
  return {
    tabId: state.tabId,
    url: state.url,
    domain: state.domain,
    risk: state.risk,
    scanning: state.scanning,
    familiar: !!state.familiar, registration: state.registration || null,
    updatedAt: state.updatedAt
  };
}

function notifyIfRisky(tabId, url, risk, domain, language) {
  if (!risk || (risk.level !== 'high' && risk.level !== 'critical')) return;
  const key = tabId + '|' + url + '|' + risk.level;
  if (notified[key]) return;
  notified[key] = true;
  try {
    const ne = language === 'ne';
    const title = 'SHIVAX · ' + (ne ? risk.band.labelNe : risk.band.label);
    const message = ne
      ? domain + ' — ' + risk.recommendedAction.ne
      : domain + ' — ' + risk.recommendedAction.en;
    chrome.notifications.create('shivax-risk-' + tabId + '-' + Date.now(), {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: title,
      message: message,
      priority: 2
    }, function () {});
  } catch (e) {}
}

function buildRiskForTab(state) {
  const pageSummary = state.pageSummary || null;
  const input = {
    url: state.url,
    registration: state.registration,
    urlAnalysis: state.urlAnalysis,
    pageAnalysis: pageSummary ? pageSummary.pageAnalysis : null,
    manipulation: pageSummary ? pageSummary.manipulation : null,
    intent: pageSummary ? pageSummary.intent : null,
    ai: pageSummary ? pageSummary.ai : null,
  };
  return SHIVAXScanner.getRiskScore(input);
}

let visitQueue = Promise.resolve();
let rdapQueue = Promise.resolve();
async function analyzeTab(tabId, url) {
  if (isInternalUrl(url)) {
    delete tabStates[tabId];
    setBadge(tabId, '', '#000000');
    return;
  }
  const settings = await getSettings();
  if (!settings.autoProtect) {
    delete tabStates[tabId];
    setBadge(tabId, '', '#000000');
    return;
  }

  const urlAnalysis = SHIVAXScanner.analyzeURL(url);
  const state = {
    tabId: tabId,
    url: url,
    domain: SHIVAXUtils.extractDomain(url) || '',
    urlAnalysis: urlAnalysis,
    pageSummary: null,
    registration: settings.domainLookup ? { status:'pending' } : null,
    risk: null,
    scanning: true,
    updatedAt: Date.now()
  };
  tabStates[tabId] = state;
  setBadge(tabId, '\u2026', '#3b6cf6');

  state.risk = buildRiskForTab(state);
  state.scanning = false;
  state.updatedAt = Date.now();
  updateBadgeForRisk(tabId, state.risk);
  pushTabState(tabId);
  notifyIfRisky(tabId, url, state.risk, state.domain, settings.language);
  if (settings.learnSites) {
    const host = new URL(url).hostname;
    const task = visitQueue.then(() => SHIVAXDomainIntel.remember(host));
    visitQueue = task.catch(()=>false);
    task.then(familiar => {
      if (tabStates[tabId] !== state) return;
      state.familiar = familiar;
      pushTabState(tabId);
    }).catch(()=>{});
  }
  if (settings.domainLookup && urlAnalysis.rootDomain) {
    state.registration = {status:'pending'};
    const lookup = rdapQueue.then(async () => {
      if (!(await getSettings()).domainLookup || tabStates[tabId] !== state) return {status:'unavailable'};
      return SHIVAXDomainIntel.lookup(urlAnalysis.rootDomain);
    });
    rdapQueue = lookup.catch(()=>{});
    lookup.then(registration => {
      if (tabStates[tabId] !== state) return;
      state.registration = registration;
      state.risk = buildRiskForTab(state);
      if (state.risk.level !== 'low' && speaking?.kind !== 'alert') stopReport(tabId);
      updateBadgeForRisk(tabId, state.risk);
      pushTabState(tabId);
      notifyIfRisky(tabId,url,state.risk,state.domain,settings.language);
    }).catch(()=>{});
  }


}

function clampStr(v, max) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function clampArr(v, max) {
  return Array.isArray(v) ? v.slice(0, max) : [];
}

// Validate the page summary sent by our own content script. Page data is untrusted input.
function sanitizePageSummary(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload.pageAnalysis && typeof payload.pageAnalysis === 'object' ? payload.pageAnalysis : {};
  const pageAnalysis = {
    supported: true,
    title: clampStr(p.title, 200),
    hasPasswordField: !!p.hasPasswordField,
    hasEmailField: !!p.hasEmailField,
    hasPaymentField: !!p.hasPaymentField,
    hasLoginForm: !!p.hasLoginForm,
    formCount: clampNum(p.formCount, 0, 500, 0),
    hiddenIframes: clampArr(p.hiddenIframes, 10).map(function (x) { return { src: clampStr(x && x.src, 200) }; }),
    obfuscatedJS: clampArr(p.obfuscatedJS, 10).map(function (x) { return clampStr(x, 80); }),
    externalFormActions: clampArr(p.externalFormActions, 10).map(function (x) { return { action: clampStr(x && x.action, 200), target: clampStr(x && x.target, 200), method: clampStr(x && x.method, 10) }; }),
    clipboardHijack: !!p.clipboardHijack,
    cryptoMiners: clampArr(p.cryptoMiners, 10).map(function (x) { return clampStr(x, 50); }),
    dataExfil: clampArr(p.dataExfil, 10).map(function (x) { return clampStr(x, 50); }),
    fakeSecurityBadges: clampArr(p.fakeSecurityBadges, 10).map(function (x) { return clampStr(x, 60); }),
    overlayElements: clampNum(p.overlayElements, 0, 1000, 0),
    baseTagHijack: !!p.baseTagHijack,
    suspiciousRedirects: clampArr(p.suspiciousRedirects, 10).map(function (x) { return { type: clampStr(x && x.type, 30), target: clampStr(x && x.target, 200), targetHost: clampStr(x && x.targetHost, 200) }; }),
    cryptoWalletRequests: clampArr(p.cryptoWalletRequests, 10).map(function (x) { return clampStr(x, 80); }),
    keypressLoggers: clampNum(p.keypressLoggers, 0, 10000, 0),
    brandMismatch: p.brandMismatch && typeof p.brandMismatch === 'object' ? {
      type: clampStr(p.brandMismatch.type, 40),
      brand: clampStr(p.brandMismatch.brand, 80),
      domain: clampStr(p.brandMismatch.domain, 200),
      severity: clampStr(p.brandMismatch.severity, 20),
      message: clampStr(p.brandMismatch.message, 300),
      messageNe: clampStr(p.brandMismatch.messageNe, 400)
    } : null
  };

  const m = payload.manipulation && typeof payload.manipulation === 'object' ? payload.manipulation : null;
  const manipulation = m ? {
    score: clampNum(m.score, 0, 30, 0),
    categories: clampArr(m.categories, 12).map(function (c) {
      return {
        id: clampStr(c && c.id, 50),
        label: clampStr(c && c.label, 80),
        labelNe: clampStr(c && c.labelNe, 120),
        weight: clampNum(c && c.weight, 0, 10, 0),
        explanationEn: clampStr(c && c.explanationEn, 300)
      };
    })
  } : null;

  const it = payload.intent && typeof payload.intent === 'object' ? payload.intent : null;
  const intent = it ? {
    riskIndicators: clampArr(it.riskIndicators, 10).map(function (r) {
      return {
        id: clampStr(r && r.id, 50),
        points: clampNum(r && r.points, 0, 50, 0),
        label: clampStr(r && r.label, 160),
        labelNe: clampStr(r && r.labelNe, 200),
        explanation: clampStr(r && r.explanation, 400)
      };
    }),
    authorization: it.authorization && typeof it.authorization === 'object' ? {
      verdict: ['ok', 'unclear', 'caution', 'high', 'critical'].indexOf(it.authorization.verdict) !== -1 ? it.authorization.verdict : 'unclear',
      serious: !!it.authorization.serious,
      established: !!it.authorization.established,
      otpEstablished: !!it.authorization.otpEstablished
    } : null
  } : null;

  const a = payload.ai && typeof payload.ai === 'object' ? payload.ai : null;
  const ai = a ? {
    available: !!a.available,
    probability: clampNum(a.probability, 0, 1, 0),
    label: clampStr(a.label, 30),
    modelVersion: clampStr(a.modelVersion, 20)
  } : null;

  return { pageAnalysis: pageAnalysis, manipulation: manipulation, intent: intent, ai: ai };
}

// Only the extension determines what can be spoken. Never accept page text.
let speaking = null;
let creatingPlayer = null;
async function ensureAudioPlayer(){
      if (!creatingPlayer) {
        creatingPlayer = (async () => {
          const url = chrome.runtime.getURL('player.html');
          const existing = chrome.runtime.getContexts
            ? (await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]})).length
            : (await clients.matchAll({includeUncontrolled:true})).some(c=>c.url===url);
          if (!existing) await chrome.offscreen.createDocument({
            url:'player.html', reasons:['AUDIO_PLAYBACK'],
            justification:'Play the bundled local protection alert when no device voice is available.'
          });
        })().finally(()=>{ creatingPlayer = null; });
      }
      await creatingPlayer;
}
function stopReport(tabId) {
  if (!speaking || speaking.id !== tabId) return;
  const job = speaking;
  speaking = null;
  clearTimeout(job.timer);
  if (job.tts) chrome.tts.stop();
  if (job.audio) chrome.runtime.sendMessage({type:'STOP_CHECKED_AUDIO'}).catch(()=>{});
}
async function playReport(sender) {
  const id = sender.tab.id;
  const state = tabStates[id];
  if (!state?.pageSummary || state.risk?.level !== 'low' || state.url !== sender.url ||
      !sender.tab.active || state.reported) return;
  if (speaking?.kind === 'alert') return;
  if (speaking) stopReport(speaking.id);
  const job = speaking = {id};
  state.reported = true;
  function current() {
    return speaking === job && state === tabStates[id] && state.risk?.level === 'low';
  }
  const s = await getSettings();
  if (!current() || !s.autoProtect || !s.showAlerts || s.voiceMuted) return;
  async function fallback() {
    if (!current() || job.audio) return;
    job.audio = true;
    job.tts = false;
    try {
      await ensureAudioPlayer();
      if (current()) await chrome.runtime.sendMessage({type:'PLAY_CHECKED_AUDIO'});
    } catch (_) { /* The visible result remains available. */ }
  }
  try {
    const lang = s.language === 'ne' ? 'ne' : 'en';
    const voices = await chrome.tts.getVoices();
    const voice = voices.find(v=>!v.remote && v.voiceName && v.lang?.split('-')[0]===lang);
    if (!current()) return;
    if (!voice) return fallback();
    job.tts = true;
    await chrome.tts.speak(lang==='ne' ? 'सुरक्षित ब्राउजिङ सक्रिय छ। स्पष्ट जोखिम देखिएन।'
      : 'Safe browsing is active. No obvious threats detected.', {
      voiceName:voice.voiceName, lang:voice.lang, rate:1.03,
      onEvent(event) {
        if (!current()) return;
        if (event.type==='error') fallback();
        if (['end','cancelled','interrupted'].includes(event.type)) speaking=null;
      }
    });
  } catch (_) { await fallback(); }
}

// Media flags are ephemeral, contain no device IDs or media content, and never enter history.
const mediaFrames = new Map();
const recentAlert = new Map();
const alertText = {
  camera: ['Your camera is on. This website has an active camera stream.', 'तपाईंको क्यामेरा सक्रिय छ।'],
  mic: ['Your microphone is on. This website has an active microphone stream.', 'तपाईंको माइक्रोफोन सक्रिय छ।'],
  both: ['Your camera and microphone are on.', 'तपाईंको क्यामेरा र माइक्रोफोन सक्रिय छन्।'],
  blocked: ['SHIVAX has blocked this website. It is on your blocklist. Return to a trusted page.', 'शिवाक्सले यो वेबसाइट रोकेको छ। विश्वसनीय वेबसाइटमा फर्कनुहोस्।']
};
async function playPrivacyAlert(sender,kind,settings) {
  if (!Object.hasOwn(alertText,kind) || !sender.tab?.active || !settings.autoProtect || !settings.showAlerts || settings.voiceMuted) return;
  const id=sender.tab.id;
  const recent=recentAlert.get(id);
  if(recent?.kind===kind && Date.now()-recent.time<1800)return;
  recentAlert.set(id,{kind,time:Date.now()});
  if(speaking)stopReport(speaking.id);
  const job=speaking={id,kind:'alert'};
  const current=()=>speaking===job;
  const finish=()=>{if(current()){clearTimeout(job.timer);speaking=null;}};
  job.timer=setTimeout(()=>{if(current())stopReport(id);},12000);
  async function fallback(){
    if(!current()||job.audio)return;
    job.tts=false;job.audio=true;
    try{await ensureAudioPlayer();if(current())await chrome.runtime.sendMessage({type:'PLAY_ALERT_AUDIO',kind});}catch(_){finish();}
  }
  try{
    const ne=settings.language==='ne';
    const voices=await chrome.tts.getVoices();
    if(!current())return;
    const voice=voices.find(v=>!v.remote&&v.voiceName&&v.lang?.split('-')[0]===(ne?'ne':'en'));
    if(!voice)return fallback();
    job.tts=true;
    await chrome.tts.speak(alertText[kind][ne?1:0],{voiceName:voice.voiceName,lang:voice.lang,rate:1.03,onEvent(event){
      if(!current())return;
      if(event.type==='error')fallback();
      else if(['end','cancelled','interrupted'].includes(event.type))finish();
    }});
  }catch(_){await fallback();}
}
function aggregateMedia(id){
  const values=[...(mediaFrames.get(id)?.values()||[])];
  return {camera:values.some(v=>v.camera),mic:values.some(v=>v.mic)};
}
async function mediaActivity(message,sender){
  if(!sender.tab||!/^https?:/i.test(sender.url||'')||!Number.isInteger(sender.frameId)
    ||typeof message.camera!=='boolean'||typeof message.mic!=='boolean')return;
  const id=sender.tab.id;
  const before=aggregateMedia(id);
  if(!mediaFrames.has(id))mediaFrames.set(id,new Map());
  const frames=mediaFrames.get(id);
  if(message.camera||message.mic)frames.set(sender.frameId,{camera:message.camera,mic:message.mic});
  else frames.delete(sender.frameId);
  if(!frames.size)mediaFrames.delete(id);
  const after=aggregateMedia(id);
  if(before.camera===after.camera&&before.mic===after.mic)return;
  const settings=await getSettings();
  if(!settings.autoProtect||!settings.showAlerts)return;
  try{await chrome.tabs.sendMessage(id,{type:'MEDIA_TOAST',...after,language:settings.language},{frameId:0});}catch(_){}
  if((after.camera&&!before.camera)||(after.mic&&!before.mic)){
    await playPrivacyAlert(sender,after.camera&&after.mic?'both':after.camera?'camera':'mic',settings);
  }
}
async function blockedAlert(sender){
  if(!sender.tab||sender.frameId!==0||!sender.url?.startsWith(chrome.runtime.getURL('blocked.html')+'?'))return;
  const rules=await chrome.declarativeNetRequest.getDynamicRules();
  if(!rules.some(r=>r.id>=31000&&r.id<31200&&r.action?.redirect?.url===sender.url))return;
  await playPrivacyAlert(sender,'blocked',await getSettings());
}

chrome.tabs.onActivated.addListener(({tabId})=>{
  if (speaking && speaking.id!==tabId) stopReport(speaking.id);
});

// ---- Message router ----
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') return false;
  if (!isExtensionSender(sender)) {
    sendResponse({ success: false, error: 'Unauthorized sender' });
    return false;
  }

  if (['CLOUD_STATUS','CLOUD_SIGNUP','CLOUD_SIGNIN','CLOUD_SIGNOUT','CLOUD_AUTO','CLOUD_UPLOAD','CLOUD_LIST','CLOUD_DELETE'].includes(message.type)) {
    if (!isExtensionPage(sender)) { sendResponse({success:false,error:'Forbidden'}); return false; }
    const run = async () => {
      if(message.type==='CLOUD_UPLOAD'){
        const r=await chrome.storage.local.get({historyEnabled:false,history:[]});
        if(!r.historyEnabled) throw Error('Enable local incident history first.');
        return cloud.handle(message.type,{entries:r.history});
      }
      const result=await cloud.handle(message.type,message);
      if(message.type==='CLOUD_AUTO' && message.enabled===true){
        await chrome.storage.local.set({historyEnabled:true});
      }
      return result;
    };
    run().then(r=>sendResponse({success:true,...r}),e=>sendResponse({success:false,error:String(e.message||'Cloud unavailable')}));
    return true;
  }

  switch (message.type) {
    case 'MEDIA_ACTIVITY':
      mediaActivity(message,sender).then(()=>sendResponse({ok:true}),()=>sendResponse({ok:false}));
      return true;
    case 'SPEAK_BLOCKED':
      blockedAlert(sender).then(()=>sendResponse({ok:true}),()=>sendResponse({ok:false}));
      return true;
    case 'STOP_SCAN_REPORT':
      if (sender.tab && sender.frameId === 0 && speaking?.kind !== 'alert') stopReport(sender.tab.id);
      return false;
    case 'SPEAK_SCAN_REPORT':
      if (!sender.tab || sender.frameId !== 0) return false;
      playReport(sender).then(()=>sendResponse({ok:true}),()=>sendResponse({ok:false}));
      return true;
    case 'GET_TAB_INFO': {
      if (!isExtensionPage(sender)) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      const reply = function (tab) {
        if (tab && tab.url) {
          sendResponse({ success: true, tab: { url: tab.url, title: tab.title, id: tab.id } });
        } else {
          sendResponse({ success: false, error: 'No active tab' });
        }
      };
      // Toolbar popup: sender.tab is undefined, so use the active tab of the current window.
      // Host permissions make the URL available for http(s) tabs; restricted pages arrive without a URL.
      if (!sender.tab) {
        chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
          reply(tabs && tabs[0] ? tabs[0] : null);
        });
        return true;
      }
      // SHIVAX page opened in a normal tab: the active tab is that extension page, and its URL
      // is hidden without the "tabs" permission. Use the most recently used web page instead.
      chrome.tabs.query({ currentWindow: true }, function (all) {
        const pages = (all || []).filter(function (t) { return /^https?:/i.test(t.url || ''); });
        pages.sort(function (a, b) { return (b.lastAccessed || 0) - (a.lastAccessed || 0); });
        reply(pages[0] || null);
      });
      return true;
    }

    case 'ANALYZE_PAGE_IN_TAB': {
      if (!isExtensionPage(sender)) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      const tabId = Number(message.tabId);
      if (!Number.isInteger(tabId)) { sendResponse({ success: false, error: 'Invalid tab' }); return false; }
      chrome.tabs.sendMessage(tabId, { type: 'ANALYZE_PAGE' }, function (response) {
        if (chrome.runtime.lastError) sendResponse({ success: false, error: chrome.runtime.lastError.message });
        else sendResponse(response || { success: false, error: 'No response' });
      });
      return true;
    }

    case 'REQUEST_OPEN_REPLAY': {
      if (!isExtensionPage(sender)) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      const tabId = Number(message.tabId);
      if (!Number.isInteger(tabId)) { sendResponse({ success: false, error: 'Invalid tab' }); return false; }
      chrome.tabs.sendMessage(tabId, { type: 'SHIVAX_OPEN_REPLAY' }, function (response) {
        if (chrome.runtime.lastError) sendResponse({ success: false, error: chrome.runtime.lastError.message });
        else sendResponse(response || { success: true });
      });
      return true;
    }

    case 'GET_TAB_STATE': {
      let tabId;
      if (sender.tab) tabId = sender.tab.id;
      else if (isExtensionPage(sender)) tabId = Number(message.tabId);
      if (!Number.isInteger(tabId)) { sendResponse(null); return false; }
      const st = tabStates[tabId];
      sendResponse(st ? publicState(st) : null);
      return false;
    }

    case 'PAGE_CONTEXT_SCAN': {
      if (!sender.tab) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      const tabId = sender.tab.id;
      const state = tabStates[tabId];
      if (!state || (sender.url && state.url !== sender.url)) { sendResponse({ success: false, error: 'Tab not tracked' }); return false; }
      const summary = sanitizePageSummary(message.payload);
      if (!summary) { sendResponse({ success: false, error: 'Invalid payload' }); return false; }
      state.pageSummary = summary;
      state.risk = buildRiskForTab(state);
      if (state.risk.level !== 'low' && speaking?.kind !== 'alert') stopReport(tabId);
      state.updatedAt = Date.now();
      updateBadgeForRisk(tabId, state.risk);
      pushTabState(tabId);
      getSettings().then(function (settings) {
        notifyIfRisky(tabId, state.url, state.risk, state.domain, settings.language);
      });
      sendResponse({ success: true, risk: state.risk });
      return false;
    }

    case 'SAVE_HISTORY': {
      const d = message.data && typeof message.data === 'object' ? message.data : null;
      if (!d) { sendResponse({ success: false, error: 'Invalid entry' }); return false; }
      if (!['high','critical'].includes(d.level)) { sendResponse({ success: true }); return false; }
      const entry = {
        domain: clampStr(d.domain, 200).replace(/[^a-z0-9.\-:\[\]]/gi, ''),
        score: clampNum(d.score, 0, 100, 0),
        level: ALLOWED_LEVELS.indexOf(d.level) !== -1 ? d.level : 'low',
        intentId: ALLOWED_INTENTS.indexOf(d.intentId) !== -1 ? d.intentId : 'uncertain',
        kind: ALLOWED_KINDS.indexOf(d.kind) !== -1 ? d.kind : 'scan',
        timestamp: Date.now()
      };
      if (sender.tab && sender.tab.url) {
        const senderDomain = SHIVAXUtils.extractDomain(sender.tab.url);
        if (senderDomain && entry.domain !== senderDomain) entry.domain = senderDomain;
      }
      chrome.storage.local.get({ historyEnabled: false, history: [] }, function (r) {
        if (!r.historyEnabled) { sendResponse({ success: true, saved: false, reason: 'History is off (opt-in)' }); return; }
        const history = Array.isArray(r.history) ? r.history : [];
        history.unshift(entry);
        if (history.length > SHIVAXConfig.LIMITS.maxHistory) history.length = SHIVAXConfig.LIMITS.maxHistory;
        chrome.storage.local.set({ history: history }, function () { cloud.handle('CLOUD_EVENT',{entry}).then(()=>sendResponse({success:true,saved:true}),()=>sendResponse({success:true,saved:true,cloudSyncFailed:true})); });
      });
      return true;
    }

    case 'GET_HISTORY': {
      if (!isExtensionPage(sender)) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      chrome.storage.local.get({ history: [], historyEnabled: false }, function (r) {
        sendResponse({ success: true, history: Array.isArray(r.history) ? r.history : [], enabled: !!r.historyEnabled });
      });
      return true;
    }

    case 'CLEAR_HISTORY': {
      if (!isExtensionPage(sender)) { sendResponse({ success: false, error: 'Forbidden' }); return false; }
      chrome.storage.local.set({ history: [] }, function () { sendResponse({ success: true }); });
      return true;
    }

    default:
      return false;
  }
});

// ---- Automatic navigation scan ----
chrome.webNavigation.onCommitted.addListener(function (details) {
  if (details.frameId !== 0) {mediaFrames.get(details.tabId)?.delete(details.frameId);return;}
  mediaFrames.delete(details.tabId);recentAlert.delete(details.tabId);
  stopReport(details.tabId);
  analyzeTab(details.tabId, details.url);
});

chrome.webNavigation.onErrorOccurred.addListener(function (details) {
  if (details.frameId !== 0) return;
  delete tabStates[details.tabId];
  setBadge(details.tabId, '', '#000000');
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  stopReport(tabId);
  mediaFrames.delete(tabId);recentAlert.delete(tabId);
  delete tabStates[tabId];
});

chrome.storage.onChanged.addListener(function (changes) {
  if (speaking && (changes.voiceMuted?.newValue || changes.autoProtect?.newValue === false || changes.showAlerts?.newValue === false)) stopReport(speaking.id);
  if (changes.autoProtect) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (tabs && tabs[0] && !isInternalUrl(tabs[0].url)) analyzeTab(tabs[0].id, tabs[0].url);
    });
  }
});

chrome.runtime.onInstalled.addListener(function () {
  // Defaults are read lazily; nothing to install.
});
