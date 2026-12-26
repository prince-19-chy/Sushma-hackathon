const strings = {
  en: {
    tagline:'Know before you trust.', website:'Current website', privacy:'Local checks only. No page data is uploaded.',
    disclaimer:'A risk-awareness tool, not a guarantee of safety.', identifying:'Identifying website…',
    ready:'Ready to scan', unsupported:'This page cannot be scanned.', scanning:'Analyzing website signals…',
    scan:'Scan Website', rescan:'Scan Again', checked:'Last scan complete', incompleteCheck:'Some checks were unavailable',
    error:'The scan could not finish. Please try again.', changed:'The page changed during the scan. Please reopen SHIVAX and scan again.',
    unavailable:'Open an ordinary HTTP or HTTPS website to scan it.', low:'Low concern', caution:'Caution', high:'High risk', incomplete:'Incomplete analysis',
    lowTitle:'No obvious warning signs detected.', cautionTitle:'Suspicious activity indicators found.',
    highTitle:'High-risk indicators detected.', incompleteTitle:'Unable to complete some checks.',
    lowDesc:'Stay alert, especially before entering personal information.', cautionDesc:'Verify the website independently before sharing information.',
    highDesc:'Pause. Avoid entering credentials or making payments until you verify this website.',
    incompleteDesc:'Page access was unavailable. URL checks alone cannot assess the whole website.',
    coverage:'URL and page signals checked. Domain registration is not checked in Phase 1.',
    partialCoverage:'URL checks only. Page inspection was unavailable; domain registration was not checked.',
    more:n=>`+${n} additional finding${n===1?'':'s'} (details planned for Phase 2)`,
    lookalike:'Domain resembles a known brand.', encodedDomain:'Domain uses encoded international characters.',
    subdomains:'Unusually long subdomain structure.', unusualAddress:'Unusual website address format.',
    unencrypted:'Connection is not encrypted (HTTP).', sensitivePath:'Address contains a sensitive account or prize action.',
    redirect:'URL includes a destination on another domain.', urgency:'Urgent account or offer-related language.',
    countdown:'Countdown-like text creates time pressure.', externalAction:'Urgent action links to another domain.',
    credentials:'Password or verification-code field alongside other warning signs.'
  },
  ne: {
    tagline:'विश्वास गर्नुअघि बुझ्नुहोस्।', website:'हालको वेबसाइट', privacy:'जाँच यही उपकरणमा हुन्छ। पेजको डेटा बाहिर पठाइँदैन।',
    disclaimer:'यो जोखिम बुझाउने उपकरण हो, सुरक्षाको ग्यारेन्टी होइन।', identifying:'वेबसाइट पहिचान हुँदैछ…',
    ready:'जाँच गर्न तयार', unsupported:'यो पेज जाँच गर्न सकिँदैन।', scanning:'वेबसाइटका संकेतहरू जाँच हुँदैछन्…',
    scan:'वेबसाइट जाँच्नुहोस्', rescan:'फेरि जाँच्नुहोस्', checked:'पछिल्लो जाँच पूरा भयो', incompleteCheck:'केही जाँच गर्न सकिएन',
    error:'जाँच पूरा भएन। फेरि प्रयास गर्नुहोस्।', changed:'जाँच गर्दा पेज बदलियो। SHIVAX फेरि खोलेर जाँच्नुहोस्।',
    unavailable:'जाँच गर्न सामान्य HTTP वा HTTPS वेबसाइट खोल्नुहोस्।', low:'कम जोखिमका संकेत', caution:'सावधानी', high:'उच्च जोखिम', incomplete:'अपूर्ण जाँच',
    lowTitle:'स्पष्ट चेतावनीका संकेत भेटिएनन्।', cautionTitle:'शंकास्पद गतिविधिका संकेत भेटिए।',
    highTitle:'उच्च जोखिमका संकेत भेटिए।', incompleteTitle:'केही जाँच पूरा गर्न सकिएन।',
    lowDesc:'विशेषगरी व्यक्तिगत जानकारी दिनुअघि सतर्क रहनुहोस्।', cautionDesc:'जानकारी दिनुअघि आधिकारिक माध्यमबाट वेबसाइट पुष्टि गर्नुहोस्।',
    highDesc:'रोक्नुहोस्। वेबसाइट पुष्टि नभएसम्म पासवर्ड, कोड वा पैसा नदिनुहोस्।',
    incompleteDesc:'पेज हेर्न सकिएन। ठेगाना मात्रै जाँचेर पूरै वेबसाइटबारे निष्कर्ष निकाल्न सकिँदैन।',
    coverage:'ठेगाना र पेजका संकेत जाँचिए। पहिलो चरणमा डोमेन दर्ता जाँचिएको छैन।',
    partialCoverage:'ठेगाना मात्रै जाँचियो। पेज र डोमेन दर्ता जानकारी जाँच्न सकिएन।',
    more:n=>`थप ${n} संकेत (विस्तृत जानकारी दोस्रो चरणमा)`,
    lookalike:'डोमेनको नाम परिचित ब्रान्डसँग मिल्दोजुल्दो छ।', encodedDomain:'डोमेनमा कोड गरिएका अन्तर्राष्ट्रिय अक्षर छन्।',
    subdomains:'असामान्य रूपमा लामो सबडोमेन छ।', unusualAddress:'वेबसाइटको ठेगाना असामान्य छ।',
    unencrypted:'जडान इन्क्रिप्ट गरिएको छैन (HTTP)।', sensitivePath:'ठेगानामा खाता वा पुरस्कारसम्बन्धी संवेदनशील काम उल्लेख छ।',
    redirect:'ठेगानामा अर्को डोमेनतर्फ जाने संकेत छ।', urgency:'खाता वा अफरबारे हतार गराउने भाषा छ।',
    countdown:'समय सकिन लागेको देखाएर दबाब दिइएको हुन सक्छ।', externalAction:'हतार गराउने लिंक अर्को डोमेनमा जान्छ।',
    credentials:'अन्य चेतावनीसँगै पासवर्ड वा प्रमाणीकरण कोड माग्ने फिल्ड छ।'
  }
};
const $ = id => document.getElementById(id);
let language = 'en', tab = null, state = 'identifying', result = null, feedback = '', scanning = false;
const t = key => strings[language][key];
function validResult(value) {
  return value && ['low','caution','high','incomplete'].includes(value.level) && typeof value.pageChecked === 'boolean' &&
    value.tabId === tab?.id && value.domain === new URL(tab.url).hostname &&
    Array.isArray(value.findings) && value.findings.every(id => ['lookalike','encodedDomain','subdomains','unusualAddress','unencrypted','sensitivePath','redirect','urgency','countdown','externalAction','credentials'].includes(id));
}
function render() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-i]')) element.textContent = t(element.dataset.i);
  for (const lang of ['en','ne']) $(lang).setAttribute('aria-pressed',String(lang===language));
  $('site-status').textContent = t(state);
  $('scan').disabled = !tab || scanning;
  $('scan-label').textContent = t(scanning?'scanning':result?'rescan':'scan');
  $('spinner').hidden = !scanning; $('scan-arrow').hidden = scanning;
  $('feedback').textContent = feedback ? t(feedback) : '';
  $('result').hidden = !result || scanning;
  if (!result || scanning) return;
  $('result').dataset.level = result.level;
  $('risk-label').textContent = t(result.level);
  $('result-title').textContent = t(result.level+'Title');
  $('result-description').textContent = t(result.level+'Desc');
  const list = $('findings'); list.replaceChildren();
  for (const finding of result.findings.slice(0,3)) {
    const item = document.createElement('li'); item.textContent = t(finding); list.append(item);
  }
  list.hidden = !result.findings.length;
  $('more').hidden = result.findings.length<=3;
  $('more').textContent = result.findings.length>3 ? t('more')(result.findings.length-3) : '';
  $('coverage').textContent = t(result.pageChecked?'coverage':'partialCoverage');
}
function setFavicon(active) {
  // Avoid third-party favicon network requests. Fall back to a local glyph.
  if (!active.favIconUrl) return;
  try {
    const icon = new URL(active.favIconUrl), page = new URL(active.url);
    if (icon.origin !== page.origin && !/^data:image\/(?:png|jpeg|webp|x-icon|gif);base64,/i.test(active.favIconUrl)) return;
    $('favicon').onload = () => { $('favicon').hidden=false; $('site-icon').hidden=true; };
    $('favicon').onerror = () => { $('favicon').hidden=true; $('site-icon').hidden=false; };
    $('favicon').src=active.favIconUrl;
  } catch {}
}
async function request(type) {
  const response = await chrome.runtime.sendMessage({type,tabId:tab.id});
  if (!response?.ok) throw Error(response?.error||'unavailable');
  return response.result;
}
async function init() {
  try {
    const saved = await chrome.storage.local.get('language');
    language = saved.language === 'ne' ? 'ne' : 'en';
  } catch {}
  try {
    const [active] = await chrome.tabs.query({active:true,currentWindow:true});
    const parsed = new URL(active?.url);
    if (!['http:','https:'].includes(parsed.protocol) || !Number.isInteger(active.id)) throw Error('unsupported');
    tab = active;
    $('domain').textContent=parsed.hostname;
    setFavicon(active);
    state='ready'; scanning=true; render();
    const latest = await request('latest');
    if (validResult(latest)) {
      result=latest; state=result.pageChecked?'checked':'incompleteCheck';
    }
  } catch (error) {
    if (!tab) {state='unsupported'; feedback='unavailable';}
    else {state='ready'; feedback='error';}
  } finally {scanning=false; render();}
}
$('scan').addEventListener('click',async () => {
  if (!tab || scanning) return;
  scanning=true; result=null; feedback=''; state='scanning'; render();
  try {
    const next = await request('scan');
    if (!validResult(next)) throw Error('invalid_result');
    result=next; state=result.pageChecked?'checked':'incompleteCheck';
  } catch (error) {
    state='ready';
    feedback=error.message === 'page_changed'?'changed':'error';
    if (error.message==='page_changed'||error.message==='unsupported') tab=null;
  } finally {scanning=false; render();}
});
for (const lang of ['en','ne']) $(lang).addEventListener('click', () => {
  language=lang; render(); chrome.storage.local.set({language:lang}).catch(()=>{});
});
render(); init();
