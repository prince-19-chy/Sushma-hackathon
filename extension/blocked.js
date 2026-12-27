'use strict';
const domain=new URLSearchParams(location.search).get('domain')||'';
const $=id=>document.getElementById(id);
const display=/^[a-z0-9.-]{1,253}$/.test(domain)?domain:'—';
$('domain').textContent=display;
let verified=false,language='en';
const copy={
 en:{status:'NAVIGATION BLOCKED',headline:'This website has been blocked.',domain:'BLOCKED DOMAIN',policy:'Local blocklist',reason:'Why was it blocked?',confirmed:'The domain matches a rule in your local blocklist. This is a policy decision, not evidence that the website is malicious.',unconfirmed:'This warning page could not verify a current blocklist entry. Review the local policy before proceeding.',next:'RECOMMENDED NEXT STEP',advice:'Return to a trusted page. If you recognize this website, review the blocklist before proceeding.',back:'← Return to safety',manage:'Manage blocklist →',privacy:'On-device protection · No browsing details transmitted by this rule',toggle:'नेपाली'},
 ne:{status:'वेबसाइट रोकियो',headline:'यो वेबसाइट रोकिएको छ।',domain:'रोकिएको डोमेन',policy:'स्थानीय ब्लकलिस्ट',reason:'किन रोकिएको हो?',confirmed:'यो डोमेन तपाईंको स्थानीय ब्लकलिस्टसँग मेल खान्छ। यो नीतिगत निर्णय हो, वेबसाइट हानिकारक भएको प्रमाण होइन।',unconfirmed:'यो चेतावनीले हालको ब्लकलिस्ट प्रविष्टि पुष्टि गर्न सकेन। अघि बढ्नुअघि सूची जाँच्नुहोस्।',next:'सुझाइएको अर्को कदम',advice:'विश्वसनीय पेजमा फर्कनुहोस्। यो वेबसाइट चिन्नुहुन्छ भने अगाडि बढ्नुअघि ब्लकलिस्ट जाँच्नुहोस्।',back:'← सुरक्षित पेजमा फर्कनुहोस्',manage:'ब्लकलिस्ट व्यवस्थापन →',privacy:'स्थानीय सुरक्षा · यो नियमले ब्राउजिङ विवरण पठाउँदैन',toggle:'English'}
};
function render(){const c=copy[language];document.documentElement.lang=language;$('status-label').textContent=c.status;$('headline').textContent=c.headline;$('domain-label').textContent=c.domain;$('policy').textContent=c.policy;$('reason-label').textContent=c.reason;$('explanation').textContent=verified?c.confirmed:c.unconfirmed;$('next-label').textContent=c.next;$('advice').textContent=c.advice;$('back').textContent=c.back;$('manage').textContent=c.manage;$('privacy').textContent=c.privacy;$('lang').textContent=c.toggle;$('lang').setAttribute('aria-label',language==='en'?'Switch to Nepali':'Switch to English');if(!verified){$('status-label').textContent=language==='ne'?'SHIVAX चेतावनी':'SHIVAX POLICY WARNING';$('headline').textContent=language==='ne'?'वेबसाइटको सूची जाँच्नुहोस्।':'Review this website before continuing.';$('policy').textContent=language==='ne'?'पुष्टि भएको छैन':'Not verified';}}
chrome.storage.local.get({language:'en'},s=>{language=s.language==='ne'?'ne':'en';render();});
chrome.runtime.sendMessage({type:'BLOCK_LIST'},r=>{verified=!chrome.runtime.lastError&&!!r?.success&&r.domains.includes(domain);render();if(verified)chrome.runtime.sendMessage({type:"SPEAK_BLOCKED"}).catch(()=>{});});
$('lang').addEventListener('click',()=>{language=language==='en'?'ne':'en';render();});
$('back').addEventListener('click',()=>{if(history.length>1)history.back();else location.replace('about:blank');});
$('manage').addEventListener('click',()=>location.assign(chrome.runtime.getURL('blocklist.html')));
