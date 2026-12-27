// SHIVAX popup logic.
(() => {
  const DEFAULTS = {
    autoProtect: true,
    showAlerts: true,
    intentFirewallEnabled: true,
    language: 'en',
    voiceMuted: false,
    historyEnabled: false, learnSites: true, domainLookup: false
  };

  const I18N = {
    en: {
      intentFirewall: 'INTENT FIREWALL', analyzing: 'Checking this page locally…', errorHint: 'Open a normal website and try again.',
      currentDomain: 'CURRENT DOMAIN', scanned: 'Local scan', intentFirewallTitle: 'What the page asks for', keyFindings: 'Scan findings',
      recommendedAction: 'What to do next', scanAgain: 'Scan again', 
      scamReplay: 'Scam Replay', historyTitle: 'History', clearHistory: 'Clear history',
      historyPolicy: 'History is off by default. When you turn it on, SHIVAX stores only the domain, risk score, inferred action, kind and time. It never stores page text, passwords, codes or payment data.',
      settingsTitle: 'Settings', voiceTitle: 'VOICE ASSISTANT',
      muteVoice: 'Mute automatic voice', 
      voiceDesc: "Uses your browser's speech voices and bundled offline audio. It never opens the microphone and never accepts a voice command as approval.",
      testVoice: 'Test voice', protectionTitle: 'PROTECTION', autoProtect: 'Automatic site scan', pageAlerts: 'Show on-page warnings',
      intentFirewallSetting: 'Intent Firewall', 
      beforeTypeDesc: 'Normal logins on low-risk pages are not interrupted. SHIVAX reads field metadata only, never what you type.',
      learnSites: 'Remember frequent sites locally', domainLookup: 'Public domain registration lookup', lookupPrivacy: 'Optional lookup sends only the estimated registered domain to a public registry. Used on future navigations.',
      privacyTitle: 'PRIVACY AND LEARNING', historyOptIn: 'Save high-risk incidents',
      privacyDesc: 'Everything runs locally by default. SHIVAX never stores passwords, OTPs, card numbers, private messages or field values. History is limited to 50 entries and can be cleared at any time.',
      clearAllData: 'Clear history and settings', aboutTitle: 'ABOUT SHIVAX',
      aboutText: 'SHIVAX Intent Firewall helps you see when a website asks you to authorize something different from what you intended. It works fully offline after installation.',
      aboutDisclaimer: 'The local AI model is advisory. SHIVAX does not guarantee that a site is safe.',
      cloudTitle: 'RENDER BACKEND', cloudPrivacy: 'Optional check sends only the public site origin, never codes or form data. Your local scan is independent.', cloudScan: 'Check site with Render', navOverview: 'Home', navReplay: 'Scam Replay', navSettings: 'Settings'
    },
    ne: {
      intentFirewall: 'इन्टेन्ट फायरवाल', analyzing: 'यो पेज स्थानीय रूपमा जाँच हुँदैछ…', errorHint: 'सामान्य वेबसाइट खोलेर फेरि प्रयास गर्नुहोस्।',
      currentDomain: 'हालको डोमेन', scanned: 'स्क्यान पूरा', intentFirewallTitle: 'इन्टेन्ट फायरवाल', keyFindings: 'मुख्य संकेत',
      recommendedAction: 'सुझाइएको कदम', scanAgain: 'फेरि जाँच्नुहोस्', 
      scamReplay: 'स्क्याम रिप्ले', historyTitle: 'इतिहास', clearHistory: 'इतिहास मेट्नुहोस्',
      historyPolicy: 'इतिहास सुरुमा बन्द हुन्छ। सक्रिय गर्दा SHIVAX ले डोमेन, जोखिम स्कोर, अनुमानित काम, प्रकार र समय मात्र राख्छ। पेजको पाठ, पासवर्ड, कोड वा भुक्तानी विवरण कदापि राख्दैन।',
      settingsTitle: 'सेटिङ', voiceTitle: 'आवाज सहायक',
      muteVoice: 'स्वचालित आवाज बन्द गर्नुहोस्', 
      voiceDesc: 'ब्राउजरको आवाज र बन्डल गरिएको अफलाइन अडियो प्रयोग गर्छ। माइक्रोफोन कहिल्यै खोल्दैन र आवाज आदेशलाई स्वीकृति मान्दैन।',
      testVoice: 'आवाज परीक्षण', protectionTitle: 'सुरक्षा', autoProtect: 'स्वचालित साइट स्क्यान', pageAlerts: 'पेजमा चेतावनी देखाउनुहोस्',
      intentFirewallSetting: 'इन्टेन्ट फायरवाल', 
      beforeTypeDesc: 'कम जोखिम भएका पेजमा सामान्य लगइन रोकिँदैन। SHIVAX ले फाँटको मेटाडाटा मात्र पढ्छ, तपाईंले लेखेको कदापि पढ्दैन।',
      learnSites: 'बारम्बार जाने साइट स्थानीय रूपमा सम्झनुहोस्', domainLookup: 'सार्वजनिक डोमेन दर्ता जाँच', lookupPrivacy: 'वैकल्पिक जाँचले अनुमानित दर्ता डोमेन मात्र सार्वजनिक रजिस्ट्रीमा पठाउँछ। अर्को भ्रमणमा लागू हुन्छ।',
      privacyTitle: 'गोपनीयता र सिकाइ', historyOptIn: 'उच्च जोखिमका घटना सुरक्षित गर्नुहोस्',
      privacyDesc: 'सबै काम सुरुमा स्थानीय रूपमा चल्छ। SHIVAX ले पासवर्ड, OTP, कार्ड नम्बर, निजी सन्देश वा फाँटको मान कदापि राख्दैन। इतिहास ५० प्रविष्टिमा सीमित हुन्छ र जहिले पनि मेटाउन सकिन्छ।',
      clearAllData: 'इतिहास र सेटिङ मेट्नुहोस्', aboutTitle: 'SHIVAX बारे',
      aboutText: 'SHIVAX इन्टेन्ट फायरवालले वेबसाइटले तपाईंले चाहेको कामभन्दा फरक कुरा अधिकृत गर्न मागिरहेको छ कि छैन देखाउन मद्दत गर्छ। इन्स्टल गरेपछि पूरा अफलाइन चल्छ।',
      aboutDisclaimer: 'जोखिम स्कोर अनुमानित संकेत हुन्, नापिएको सम्भावना होइनन्। स्थानीय AI मोडेल सल्लाह मात्र हो। SHIVAX ले साइट सुरक्षित छ भन्ने ग्यारेन्टी गर्दैन।',
      cloudTitle: 'रेन्डर ब्याकेन्ड', cloudPrivacy: 'वैकल्पिक जाँचमा सार्वजनिक साइटको ठेगाना मात्र पठाइन्छ, कोड वा फारम डाटा होइन। स्थानीय जाँच स्वतन्त्र छ।', cloudScan: 'रेन्डरबाट साइट जाँच्नुहोस्', navOverview: 'गृह', navReplay: 'रिप्ले', navSettings: 'सेटिङ'
    }
  };

  const state = {
    tab: null,
    analysis: null,
    context: null,
    lang: 'en',
    replay: null,
    replayIndex: 0,
    historyEnabled: false,
    history: [],
    clearArmed: false,
    activeScreen: 'overview',
    running: false
  };
  let settings = Object.assign({}, DEFAULTS);
  let cloudHealth = null, cloudResult = null, cloudRunning = false;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => SHIVAXUtils.escapeHtml(String(s == null ? '' : s));
  const t = (key) => (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
  const ne = () => state.lang === 'ne';
  const pick = (obj, lang) => (lang === 'ne' ? (obj.ne || obj.en || '') : (obj.en || obj.ne || ''));

  function sendMessage(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (resp) {
          if (chrome.runtime.lastError) resolve({ success: false, error: chrome.runtime.lastError.message });
          else resolve(resp);
        });
      } catch (e) {
        resolve({ success: false, error: e && e.message ? e.message : 'Message failed' });
      }
    });
  }

  // ------------------------------------------------------------------ language
  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    $('lang-toggle').textContent = ne() ? 'English' : 'नेपाली';
    $('lang-toggle').setAttribute('aria-label', ne() ? 'Switch to English' : 'नेपालीमा हेर्नुहोस्');
    $('version-text').textContent = (ne() ? 'संस्करण ' : 'Version ') + (SHIVAXConfig.VERSION || '0.1.6');
    renderCloud();
    if (state.analysis) {
      renderOverview();
      renderReplay();
    }
  }

  function renderCloud() {
    const lang = (en, np) => ne() ? np : en;
    const health = $('cloud-health'), button = $('btn-cloud-scan'), out = $('cloud-result');
    if (!health || !button || !out) return;
    health.dataset.state = cloudHealth === null ? 'checking' : cloudHealth.reachable ? 'online' : 'offline';
    health.textContent = cloudHealth === null ? lang('Checking…','जाँच हुँदैछ…') : cloudHealth.reachable ? lang('Server reachable','सर्भर उपलब्ध') : lang('Server unavailable','सर्भर अनुपलब्ध');
    button.disabled = cloudRunning || !state.tab?.url || !SHIVAXHosted.originOnly(state.tab.url);
    if (cloudRunning) { out.textContent = lang('Requesting optional observations…','वैकल्पिक जाँच हुँदैछ…'); return; }
    const r = cloudResult;
    if (!r) {out.textContent = ''; return;}
    if (r.status !== 'available') {
      out.textContent = r.status === 'endpoint-unavailable' ? lang('Server is online, but the analysis API is not deployed. Local protection continues.','सर्भर उपलब्ध छ तर विश्लेषण API डिप्लोय भएको छैन। स्थानीय सुरक्षा जारी छ।') : lang('Cloud observations unavailable. Local protection continues.','क्लाउड जाँच अनुपलब्ध छ। स्थानीय सुरक्षा जारी छ।');
      return;
    }
    const unknown=lang('Not verified','पुष्टि भएको छैन');
    out.textContent = r.url + '\n' + lang('Domain age: ','डोमेनको उमेर: ') + (r.rdap?.ageDays == null ? unknown : r.rdap.ageDays + lang(' days',' दिन')) + '\nTLS: ' + (r.tls ? (r.tls.valid ? lang('Certificate valid','प्रमाणपत्र वैध') : lang('Certificate issue','प्रमाणपत्र समस्या')) : unknown) + '\n' + lang('Server redirects: ','सर्भर रिडाइरेक्ट: ') + (r.redirects?.hops == null ? unknown : r.redirects.hops + (r.redirects.incomplete ? lang(' (incomplete)',' (अपूर्ण)') : '')) + '\n' + lang('This is supplemental evidence, not proof of safety.','यो थप जानकारी मात्र हो, सुरक्षाको प्रमाण होइन।');
  }
  async function checkCloud() {
    if (cloudRunning || !state.tab?.url) return;
    cloudRunning = true; renderCloud();
    try { cloudResult = await SHIVAXHosted.analyze(state.tab.url); } catch (_) { cloudResult={status:'unavailable'}; }
    cloudRunning = false; renderCloud();
  }

  // ------------------------------------------------------------------ screens
  function showScreen(name) {
    state.activeScreen = name;
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    const screen = $('screen-' + name);
    if (screen) screen.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      const active = b.getAttribute('data-screen') === name;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.setAttribute('tabindex', active ? '0' : '-1');
    });
    if (name === 'settings') loadHistory();
    const main = $('main-content');
    if (main) main.scrollTop = 0;
  }

  function showLoading() {
    $('loading-state').classList.remove('hidden');
    $('error-state').classList.add('hidden');
    $('result-state').classList.add('hidden');
  }
  function showError(msg) {
    $('loading-state').classList.add('hidden');
    $('result-state').classList.add('hidden');
    $('error-state').classList.remove('hidden');
    if (msg) $('error-message').textContent = msg;
  }
  function showResult() {
    $('loading-state').classList.add('hidden');
    $('error-state').classList.add('hidden');
    $('result-state').classList.remove('hidden');
  }

  // ------------------------------------------------------------------ overview
  function intentActionLabel(ia) {
    const intent = ia.intent || {};
    if (!intent.expectedLabel && !intent.expectedLabelNe) return ne() ? 'काम स्पष्ट छैन' : 'Action not clear yet';
    return ne() ? intent.expectedLabelNe : intent.expectedLabel;
  }

  function renderAuthAlert(auth, compact) {
    if (!auth || !auth.headline) return '';
    const verdict = auth.verdict || 'ok';
    let cls = 'alert-info';
    if (verdict === 'critical' || verdict === 'high') cls = 'alert-critical';
    else if (verdict === 'caution') cls = 'alert-warn';
    else if (verdict === 'ok' && auth.established) cls = 'alert-ok';
    const parts = [];
    parts.push('<div class="alert-title">' + esc(pick(auth.headline, state.lang)) + '</div>');
    const expl = pick(auth.explanation || {}, state.lang);
    if (expl) parts.push('<p>' + esc(expl) + '</p>');
    if (!compact) {
      const cons = pick(auth.consequence || {}, state.lang);
      if (cons) parts.push('<p><strong>' + (ne() ? 'सम्भावित परिणाम: ' : 'Potential consequence: ') + '</strong>' + esc(cons) + '</p>');
      const rec = pick(auth.recommendation || {}, state.lang);
      if (rec) parts.push('<p><strong>' + (ne() ? 'सुझाव: ' : 'Recommended: ') + '</strong>' + esc(rec) + '</p>');
    }
    if (auth.serious) parts.push('<p class="muted">' + (ne() ? 'यो सम्भावित परिणाम हो, निश्चित भविष्यवाणी होइन।' : 'This is a potential outcome, not a certain prediction.') + '</p>');
    return '<div class="alert ' + cls + '">' + parts.join('') + '</div>';
  }

  function renderOverview() {
    const a = state.analysis;
    if (!a) return;
    const risk = a.risk;
    const ia = a.intentAnalysis;
    const auth = a.authorization;

    $('domain-display').textContent = (state.tab && SHIVAXUtils.extractDomain(state.tab.url)) || a.context.hostname || '-';
    $('scan-status').textContent = state.urlOnly ? (ne() ? 'ठेगाना मात्र' : 'URL only') : t('scanned');

    const badge = $('risk-level');
    $('verdict').setAttribute('data-risk', risk.level);
    badge.className = 'risk-badge badge-' + risk.level;
    badge.textContent = ne() ? risk.band.labelNe : risk.band.label;
    $('risk-summary').textContent = state.urlOnly && risk.level === 'low' ? (ne() ? 'ठेगाना मात्र जाँचिएको छ।' : 'Only the address was checked.') :
      (risk.awardedIndicators.length ? pick(risk.summary, state.lang) : (ne() ? 'स्पष्ट जोखिम देखिएन।' : 'No obvious warning signs found.'));

    const externalOtp = (a.context.forms || []).find(form =>
      form.fieldCategories?.includes('otp') && form.destination?.isExternal && form.destination.hostname);
    if (externalOtp) {
      const recipient = externalOtp.destination.hostname;
      $('risk-summary').textContent = ne() ? 'यो फारमको कोड ' + recipient + ' मा जाने देखिन्छ।'
        : 'The OTP form points to ' + recipient;
    }

    // Intent Firewall summary
    let ib = '';
    ib += '<p class="body-text"><strong>' + (ne() ? 'काम: ' : 'Action: ') + esc(intentActionLabel(ia)) + '</strong></p>';
    if (ia.asksFor && ia.asksFor.length) {
      ib += '<div class="chips">' + ia.asksFor.map(function (c) {
        return '<span class="chip chip-' + esc(c.risk) + '">' + esc(ne() ? c.labelNe : c.label) + '</span>';
      }).join('') + '</div>';
    } else {
      ib += '<p class="body-text muted">' + (ne() ? 'पहिचान भएको संवेदनशील फाँट भेटिएन।' : 'No supported sensitive field found.') + '</p>';
    }
    if (ia.promises && ia.promises.length) {
      ib += '<p class="body-text" style="margin-top:6px"><span class="muted">' + (ne() ? 'पेजको दाबा: ' : 'Page claim: ') + '</span>' + ia.promises.slice(0, 2).map(function (p) { return '“' + esc(p.text) + '”'; }).join(' · ') + '</p>';
    }
    if (ia.manipulation && ia.manipulation.categories && ia.manipulation.categories.length) {
      ib += '<div class="chips">' + ia.manipulation.categories.slice(0, 3).map(function (c) {
        return '<span class="chip chip-medium">' + esc(ne() ? c.labelNe : c.label) + '</span>';
      }).join('') + '</div>';
    }
    if (ia.asksForOtp) {
      const q = (ia.prompts && ia.prompts.otpQuestion) || { en: 'What does your verification message say this code is for?', ne: 'तपाईंको सत्यापन सन्देशले यो कोड कसका लागि हो भन्छ?' };
      const note = (ia.prompts && ia.prompts.otpPrivacyNote) || { en: 'Never type the code here.', ne: 'यहाँ कोड नलेख्नुहोस्।' };
      ib += '<div class="alert alert-info"><div class="alert-title">' + esc(pick(q, state.lang)) + '</div><p>' + (ne()
        ? 'SHIVAX ले यो प्रश्न पेजको चेतावनी वा समीक्षामा सोध्छ। '
        : 'SHIVAX asks this question in the on-page warning or review. ') + esc(pick(note, state.lang)) + '</p></div>';
    }
    if (auth && (auth.established || auth.serious)) ib += renderAuthAlert(auth, true);

    $('intent-body').innerHTML = state.urlOnly ? (ne() ? 'पेजका फारम जाँच्न सकिएन। पेज फेरि खोल्नुहोस्।' : 'Page content unavailable. Reload the tab to check its forms.') : ib;

    // Key findings
    const findings = (risk.awardedIndicators || []).slice(0, 3);
    if (!findings.length) {
      $('findings-list').innerHTML = '<div class="empty-note">' + (ne() ? 'चलेका जाँचमा जोखिमका संकेत भेटिएनन्।' : 'No additional warnings.') + '</div>';
    } else {
      $('findings-list').innerHTML = findings.map(function (ind) {
        return '<div class="finding"><span class="dot dot-warn"></span><div>' + esc(ne() ? ind.labelNe : ind.label) + '</div></div>';
      }).join('');
    }

    const registration = state.registration;
    $('registration-detail').textContent = registration?.status === 'available'
      ? (ne() ? 'डोमेन दर्ता: ' : 'Domain registration: ') +
        (registration.registration?.slice(0,10) || '—') + ' · ' +
        (registration.ageDays ?? '—') + (ne() ? ' दिन' : ' days') + ' · ' +
        (ne() ? 'म्याद: ' : 'Expires: ') + (registration.expiration?.slice(0,10) || '—') +
        ' · ' + (registration.registrar || (ne() ? 'रजिस्ट्रार अज्ञात' : 'Registrar unknown'))
      : (ne() ? 'डोमेन दर्ता जानकारी उपलब्ध छैन।' : 'Domain registration data unavailable or disabled.');
    $('recommendation-text').textContent = risk.level === 'low' && !auth?.serious
      ? (ne() ? 'व्यक्तिगत विवरण दिनुअघि वेबसाइटको ठेगाना जाँच्नुहोस्।' : 'Check the web address before sharing personal details.')
      : pick(risk.recommendedAction, state.lang);
  }

  // ------------------------------------------------------------------ replay
  function ensureReplay() {
    if (!state.analysis) return null;
    if (!state.replay || state.replay.language !== state.lang) {
      state.replay = SHIVAXReplay.build({
        intentAnalysis: state.analysis.intentAnalysis,
        risk: state.analysis.risk,
        destination: state.analysis.destination
      }, state.lang);
    }
    return state.replay;
  }

  function renderReplay() {
    const box = $('popup-replay');
    if (!state.analysis) {
      box.innerHTML = '<div class="empty-note">' + (ne() ? 'रिप्ले देखाउन पहिले कुनै पेज जाँच्नुहोस्।' : 'Open a website first. Scam Replay uses the live analysis of the current page.') + '</div>';
      return;
    }
    const replay = ensureReplay();
    state.replayIndex = Math.max(0, Math.min(state.replayIndex, replay.stages.length - 1));
    const idx = state.replayIndex;
    const stage = replay.stages[idx];
    const c = replay.controls;
    const isLast = idx === replay.stages.length - 1;
    let html = '<div class="replay-stepper" role="group" aria-label="' + esc(replay.title) + '">' + replay.stages.map(function (s, i) {
      const cls = i === idx ? 'active' : (i < idx ? 'done' : '');
      return '<button type="button" class="replay-step ' + cls + '" data-replay="step" data-step="' + i + '" aria-current="' + (i === idx ? 'step' : 'false') + '">' + (i + 1) + ' · ' + esc(ne() ? 'चरण' : 'Step') + '</button>';
    }).join('') + '</div>';
    html += '<div class="replay-card">';
    html += '<h3 class="replay-title" tabindex="-1">' + esc((ne() ? 'चरण ' : 'Stage ') + stage.step + ' · ' + stage.title) + '</h3>';
    html += '<p class="replay-body">' + esc(stage.body) + '</p>';
    html += '<ul class="bullet-list">' + stage.bullets.map(function (b) {
      const cls = stage.tone === 'bad' ? 'bad' : (stage.tone === 'ok' ? 'ok' : '');
      return '<li class="' + cls + '">' + esc(ne() ? b.ne : b.en) + '</li>';
    }).join('') + '</ul>';
    html += '</div>';
    html += '<div class="replay-disclaimer">' + esc(stage.disclaimer || replay.disclaimer) + '</div>';
    html += '<div class="replay-actions">';
    html += '<button type="button" class="btn btn-secondary" data-replay="prev"' + (idx === 0 ? ' disabled' : '') + '>' + esc(c.previous) + '</button>';
    html += '<button type="button" class="btn btn-secondary" data-replay="restart">' + esc(c.replay) + '</button>';
    html += '<button type="button" class="btn btn-primary" data-replay="listen">' + esc(c.listen) + '</button>';
    html += '<button type="button" class="btn btn-secondary" data-replay="open-page">' + (ne() ? 'पेजमा रिप्ले खोल्नुहोस्' : 'Open on page') + '</button>';
    if (!isLast) html += '<button type="button" class="btn btn-primary" data-replay="next">' + esc(c.next) + '</button>';
    html += '</div>';
    html += '<p class="replay-note">' + (ne()
      ? 'यो शैक्षिक अनुकरण हो। वास्तविक कारोबार हुँदैन। प्रत्यक्ष अनुरोध रोक्न पेजको SHIVAX चेतावनी प्रयोग गर्नुहोस्।'
      : 'This is an educational simulation. No real transaction happens. To cancel a live request, use the SHIVAX warning on the page.') + '</p>';
    box.innerHTML = html;
  }

  function onReplayClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('[data-replay]') : null;
    if (!btn || btn.disabled) return;
    const action = btn.getAttribute('data-replay');
    const replay = ensureReplay();
    if (!replay) return;
    if (action === 'step') { state.replayIndex = Number(btn.getAttribute('data-step')) || 0; renderReplay(); document.querySelector('.replay-title')?.focus(); return; }
    if (action === 'next') { state.replayIndex = Math.min(replay.stages.length - 1, state.replayIndex + 1); renderReplay(); document.querySelector('.replay-title')?.focus(); return; }
    if (action === 'prev') { state.replayIndex = Math.max(0, state.replayIndex - 1); renderReplay(); document.querySelector('.replay-title')?.focus(); return; }
    if (action === 'restart') { state.replayIndex = 0; renderReplay(); document.querySelector('.replay-title')?.focus(); return; }
    if (action === 'listen') {
      const stage = replay.stages[state.replayIndex];
      SHIVAXVoice.speak({
        key: 'popup-replay:' + state.replayIndex + ':' + state.lang,
        en: stage.title + '. ' + stage.body + ' ' + stage.bullets.map(function (b) { return b.en; }).join(' '),
        ne: stage.title + '। ' + stage.body + ' ' + stage.bullets.map(function (b) { return b.ne; }).join(' '),
        type: state.replayIndex === 3 ? 'mismatch' : 'warning',
        lang: state.lang,
        force: true
      });
      return;
    }
    if (action === 'open-page') {
      if (!state.tab || !state.tab.id) return;
      sendMessage({ type: 'REQUEST_OPEN_REPLAY', tabId: state.tab.id }).then(function (resp) {
        if (!resp || !resp.success) {
          const note = document.querySelector('#popup-replay .replay-note');
          if (note) note.textContent = ne() ? 'यो पेजमा रिप्ले खोल्न सकिएन (पेज स्क्रिप्ट उपलब्ध छैन)।' : 'Could not open the replay on this page (page script not available).';
        }
      });
    }
  }

  // ------------------------------------------------------------------ history
  function loadHistory() {
    sendMessage({ type: 'GET_HISTORY' }).then(function (resp) {
      if (!resp || !resp.success) return;
      state.history = resp.history || [];
      state.historyEnabled = !!resp.enabled;
      renderHistory();
    });
  }

  function renderHistory() {
    $('toggle-history').checked = !!settings.historyEnabled;
    $('toggle-learn').checked = !!settings.learnSites;
    $('toggle-rdap').checked = !!settings.domainLookup;
    const list = $('history-list');
    if (!settings.historyEnabled) {
      list.innerHTML = '<div class="empty-note">' + (ne()
        ? 'इतिहास बन्द छ (वैकल्पिक)। सेटिङमा सक्रिय गर्नुहोस्।'
        : 'History is off (opt-in). Turn it on in Settings to save high-risk incidents on this device.') + '</div>';
      return;
    }
    if (!state.history.length) {
      list.innerHTML = '<div class="empty-note">' + (ne() ? 'अहिलेसम्म कुनै प्रविष्टि छैन।' : 'No history entries yet.') + '</div>';
      return;
    }
    list.innerHTML = state.history.map(function (entry) {
      const band = SHIVAXScanner.getBand(entry.score);
      const intent = SHIVAXIntentRules.getIntent(entry.intentId);
      const intentLabel = intent ? (ne() ? intent.labelNe : intent.label) : (entry.intentId === 'uncertain' ? (ne() ? 'अनिश्चित' : 'uncertain') : entry.intentId);
      return '<div class="history-item"><div style="min-width:0;flex:1"><span class="history-domain">' + esc(entry.domain) + '</span><span class="history-intent">' + esc(intentLabel) + '</span></div><div class="history-meta"><span class="history-kind">' + esc(entry.kind) + '</span><span class="history-score" style="color:' + esc(band.color) + '">' + esc(ne() ? band.labelNe : band.label) + '</span><span class="history-time">' + esc(SHIVAXUtils.formatTimeAgo(entry.timestamp)) + '</span></div></div>';
    }).join('');
  }

  // ------------------------------------------------------------------ analysis flow
  function emptyContext(url) {
    let hostname = '';
    let protocol = '';
    try { const u = new URL(url); hostname = u.hostname.toLowerCase(); protocol = u.protocol; } catch (e) {}
    return {
      url: url, hostname: hostname, protocol: protocol, title: '', headings: [], buttons: [], labels: [],
      textSample: '', sensitiveFields: [], sensitiveCategories: [], forms: [], declaredDestinations: [],
      metaRefresh: [], signals: {}
    };
  }

  function applySettingsToControls() {
    $('toggle-voice-muted').checked = !!settings.voiceMuted;
    $('toggle-autoprotect').checked = !!settings.autoProtect;
    $('toggle-alerts').checked = !!settings.showAlerts;
    $('toggle-firewall').checked = !!settings.intentFirewallEnabled;
    $('toggle-history').checked = !!settings.historyEnabled;
    $('toggle-learn').checked = !!settings.learnSites;
    $('toggle-rdap').checked = !!settings.domainLookup;
  }

  function configureVoice() {
    SHIVAXVoice.configure({
      muted: !!settings.voiceMuted,
      language: state.lang,
      audioBase: ''
    });
  }

  async function refreshAnalysis() {
    if (state.running) return;
    state.running = true;
    $('btn-rescan').disabled = true;
    showLoading();
    setLoadingDetail(ne() ? 'पेज सामग्री पढ्दै…' : 'Reading page structure and labels…');
    try {
      if (!state.tab || !state.tab.url) { showError(ne() ? 'सक्रिय ट्याब फेला परेन।' : 'Could not find the active tab.'); return; }
      let context = null;
      if (state.tab.id) {
        const resp = await sendMessage({ type: 'ANALYZE_PAGE_IN_TAB', tabId: state.tab.id });
        if (resp && resp.success && resp.context) context = resp.context;
      }
      state.urlOnly = !context;
      if (!context) context = emptyContext(state.tab.url);


      setLoadingDetail(ne() ? 'स्थानीय रूपमा जोखिम गणना गर्दै…' : 'Comparing intent locally…');
      const tabState = await sendMessage({type:'GET_TAB_STATE',tabId:state.tab.id});
      state.registration = tabState?.url === state.tab.url ? tabState.registration : null;
      const analysis = SHIVAXIntentEngine.analyzeContext(context, { includeDemoBrands: false, registration:state.registration });
      state.context = context;
      state.analysis = analysis;
      state.replay = SHIVAXReplay.build({ intentAnalysis: analysis.intentAnalysis, risk: analysis.risk, destination: analysis.destination }, state.lang);
      state.replayIndex = 0;

      renderOverview();
      renderReplay();
      showResult();

      if (settings.historyEnabled && ['high', 'critical'].includes(analysis.risk.level)) {
        sendMessage({
          type: 'SAVE_HISTORY',
          data: {
            domain: context.hostname || SHIVAXUtils.extractDomain(state.tab.url) || '',
            score: analysis.risk.score,
            level: analysis.risk.level,
            intentId: (analysis.intentAnalysis.intent && analysis.intentAnalysis.intent.expectedId) || 'uncertain',
            kind: 'scan'
          }
        });
      }
    } catch (err) {
      showError((ne() ? 'विश्लेषण असफल: ' : 'Analysis failed: ') + (err && err.message ? err.message : 'unknown error'));
    } finally {
      state.running = false;
      $('btn-rescan').disabled = false;
    }
  }

  function setLoadingDetail(text) {
    $('loading-detail').textContent = text || '';
  }

  // ------------------------------------------------------------------ events
  function bindEvents() {
    // nav
    document.querySelectorAll('.nav-btn').forEach(function (btn, i, all) {
      btn.addEventListener('click', function () { showScreen(btn.getAttribute('data-screen')); });
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const nextIndex = (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
          all[nextIndex].focus();
          showScreen(all[nextIndex].getAttribute('data-screen'));
        }
      });
    });

    $('btn-replay').addEventListener('click', function () { showScreen('replay'); });
    $('btn-rescan').addEventListener('click', function () { refreshAnalysis(); });
    $('popup-replay').addEventListener('click', onReplayClick);
    $('btn-clear-history').addEventListener('click', function () {
      sendMessage({ type: 'CLEAR_HISTORY' }).then(function () { state.history = []; renderHistory(); });
    });

    // language toggle
    $('lang-toggle').addEventListener('click', function () {
      state.lang = state.lang === 'ne' ? 'en' : 'ne';
      settings.language = state.lang;
      chrome.storage.local.set({ language: state.lang });
      configureVoice();
      state.replay = null;
      applyLanguage();
      renderHistory();
    });


    const toggleMap = {
      'toggle-voice-muted': 'voiceMuted',
      'toggle-autoprotect': 'autoProtect',
      'toggle-alerts': 'showAlerts',
      'toggle-firewall': 'intentFirewallEnabled',
      'toggle-history': 'historyEnabled', 'toggle-learn': 'learnSites', 'toggle-rdap': 'domainLookup'
    };
    Object.keys(toggleMap).forEach(function (id) {
      const key = toggleMap[id];
      $(id).addEventListener('change', function () {
        settings[key] = $(id).checked;
        const obj = {}; obj[key] = settings[key];
        chrome.storage.local.set(obj);
        if (key === 'learnSites' && !settings.learnSites) chrome.storage.local.remove('siteVisits');
        if (key === 'domainLookup' && !settings.domainLookup) chrome.storage.local.remove('rdapCache');
        if (key === 'voiceMuted') configureVoice();
        if (key === 'historyEnabled') {
          if (!settings.historyEnabled) { state.history = []; }
          renderHistory();
        }
      });
    });

    $('btn-test-voice').addEventListener('click', function () {
      configureVoice();
      SHIVAXVoice.speak({
        key: 'test:' + Date.now(),
        en: 'SHIVAX voice test. You are receiving cashback, but the verification code you described is for resetting your password. I recommend cancelling this request.',
        ne: 'SHIVAX आवाज परीक्षण। तपाईं क्यासब्याक पाउन खोज्दै हुनुहुन्छ, तर तपाईंले बताउनुभएको सत्यापन कोड पासवर्ड रिसेट गर्नको लागि हो। म यो अनुरोध रद्द गर्न सिफारिस गर्छु।',
        type: 'mismatch',
        lang: state.lang,
        force: true
      });
    });

    $('btn-clear-all').addEventListener('click', function () {
      if (!state.clearArmed) {
        state.clearArmed = true;
        $('btn-clear-all').textContent = ne() ? 'पक्का हो? फेरि थिच्नुहोस्' : 'Confirm: click again to clear';
        return;
      }
      state.clearArmed = false;
      try {
        chrome.runtime.sendMessage({type:'CLOUD_SIGNOUT'},()=>{void chrome.runtime.lastError;});
        chrome.storage.local.get(null, function (stored) {
          const clearKeys = Object.keys(stored || {}).filter(key => key !== 'directBlocklistInitialized');
          chrome.storage.local.remove(clearKeys, function () {
          settings = Object.assign({}, DEFAULTS);
          state.lang = settings.language;
          state.history = [];
          state.replay = null;
          applySettingsToControls();
          configureVoice();
          applyLanguage();
          renderHistory();
          });
        });
      } catch (e) {}
    });
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    try {
      if (typeof SHIVAXAI !== 'undefined') SHIVAXAI.load();
    } catch (e) {}
    bindEvents();
    $('btn-cloud-scan').addEventListener('click', checkCloud);
    SHIVAXHosted.health().then(result => {cloudHealth=result;renderCloud();}).catch(()=>{cloudHealth={reachable:false};renderCloud();});
    chrome.storage.local.get(DEFAULTS, function (stored) {
      settings = Object.assign({}, DEFAULTS, stored || {});
      state.lang = settings.language === 'ne' ? 'ne' : 'en';
      applySettingsToControls();
      configureVoice();
      applyLanguage();
      sendMessage({ type: 'GET_TAB_INFO' }).then(function (response) {
        if (!response || !response.success || !response.tab || !response.tab.url) {
          showError(ne() ? 'सक्रिय ट्याब पत्ता लगाउन सकिएन।' : 'Could not detect the current tab.');
          return;
        }
        const url = response.tab.url;
        if (!/^https?:\/\//i.test(url)) {
          showError(ne() ? 'यो पेज विश्लेषण गर्न मिल्दैन।' : 'This page cannot be analyzed.');
          return;
        }
        state.tab = response.tab;
        renderCloud();
        refreshAnalysis();
      });
      loadHistory();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
