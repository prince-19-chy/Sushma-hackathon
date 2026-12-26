// SHIVAX Voice Guard: pure policy, localization and exact command parsing.
const ShivaxVoice = (() => {
  const text={
    en:{blocked:'I paused access to',visit:'You are visiting',https:'The address uses H T T P S.',http:'The address is not encrypted.',unknown:'H T T P S alone does not prove safety. No live threat database was consulted.',low:'I found few local risk indicators. This is not a guarantee of safety.',medium:'I found some suspicious indicators. Be careful with sensitive information.',why:'Reason:',instruction:'For your safety, access is paused. To proceed, press the microphone and say continue anyway, or use the Continue button. You can also go to safety.',continuing:'Continuing once. Please do not share passwords, payment information or one time codes unless you independently verify the site.',back:'Going to safety.',unavailable:'No specific local risk reason was available.'},
    ne:{blocked:'मैले यो वेबसाइटमा पहुँच रोकेको छु',visit:'तपाईं यो वेबसाइट खोल्दै हुनुहुन्छ',https:'यो ठेगानाले एच टी टी पी एस प्रयोग गर्छ।',http:'यो ठेगाना सुरक्षित जडानमा छैन।',unknown:'एच टी टी पी एस मात्रै पूर्ण सुरक्षाको प्रमाण होइन। प्रत्यक्ष खतरा डेटाबेस प्रयोग गरिएको छैन।',low:'स्थानीय परीक्षणमा कम जोखिमका संकेत भेटिए। यो पूर्ण सुरक्षाको ग्यारेन्टी होइन।',medium:'केही शंकास्पद संकेत भेटिए। संवेदनशील विवरण नदिनुहोस्।',why:'कारण:',instruction:'सुरक्षाका लागि पहुँच रोकिएको छ। जारी राख्न माइक्रोफोन थिचेर जारी राख्नुहोस् भन्नुहोस् वा बटन थिच्नुहोस्। सुरक्षित ठाउँमा फर्कन पनि सक्नुहुन्छ।',continuing:'एक पटकका लागि पहुँच खुलाउँदैछु। आधिकारिक वेबसाइट पुष्टि नगरी संवेदनशील विवरण नदिनुहोस्।',back:'सुरक्षित ठाउँमा फर्कँदैछु।',unavailable:'ठोस स्थानीय जोखिम कारण उपलब्ध भएन।'}
  };
  const pairs=[
    [/lookalike|impersonat|brand mismatch|brand\/domain/i,'The domain may imitate a recognized brand.','यो डोमेन परिचित ब्रान्डजस्तो देखिन सक्छ।'],
    [/phishing|social engineering|fake login/i,'Possible phishing or deceptive login pattern.','फिसिङ वा भ्रामक लगइनको सम्भावना छ।'],
    [/download|malware|unwanted/i,'Suspicious download or script behavior may be present.','असामान्य डाउनलोड वा स्क्रिप्ट व्यवहार हुन सक्छ।'],
    [/https|unencrypted|http password/i,'Unencrypted connection or transport concern.','जडानको सुरक्षा कमजोर हुन सक्छ।'],
    [/certificate|ssl|tls/i,'A certificate or encryption problem was reported.','प्रमाणपत्र वा गुप्तिकरणमा समस्या देखियो।'],
    [/external domain|external form|form submits|exfiltration/i,'The page may send information to another destination.','पृष्ठले विवरण अर्को गन्तव्यमा पठाउन सक्छ।'],
    [/punycode|encoded|suspicious characters/i,'The address contains unusual characters.','ठेगानामा असामान्य अक्षर छन्।'],
    [/ip address/i,'The address uses a numeric IP instead of a domain.','डोमेनको साटो आईपी ठेगाना प्रयोग भएको छ।'],
    [/blocklist|known malicious/i,'The address matches a built-in alert list.','ठेगाना स्थानीय चेतावनी सूचीसँग मिल्छ।'],
    [/domain registered|domain age|registration|rdap/i,'The domain appears recently registered.','डोमेन हालै दर्ता भएको देखिन्छ।'],
    [/redirect|shortener/i,'The destination may be obscured by redirects.','रिडाइरेक्टले गन्तव्य लुकाउन सक्छ।'],
    [/urgency|pressure/i,'The page shows pressure or urgency wording.','पृष्ठले हतार वा दबाब दिएको देखिन्छ।'],
    [/iframe|obfuscated|script|clipboard|miner|base tag/i,'Unusual page or script indicators were found.','पृष्ठ वा स्क्रिप्टमा असामान्य संकेत भेटिए।'],
    [/subdomain|keyword|path|url|tld/i,'The address has unusual structural indicators.','ठेगानाको संरचनामा असामान्य संकेत छन्।']
  ];
  function normalize(s){return String(s||'').normalize('NFKC').toLowerCase().trim().replace(/[.!?,।]+$/g,'').replace(/\s+/g,' ');}
  function command(input){
    const s=normalize(input);
    if(['continue anyway','unblock this site','continue once','continue','जारी राख्नुहोस्','जारी राख','खोल्नुहोस्','वेबसाइट खोल्नुहोस्'].includes(s))return 'continue';
    if(['go back','go to safety','cancel','leave this site','फर्कनुहोस्','सुरक्षित ठाउँमा फर्कनुहोस्','रद्द गर्नुहोस्'].includes(s))return 'back';
    if(['why','why blocked','why is this blocked','repeat','repeat warning','explain','किन','किन रोकेको','फेरि भन्नुहोस्'].includes(s))return 'repeat';
    return null;
  }
  function safeUrl(input){try{const u=new URL(input);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}}
  function block(r){return Number.isFinite(r?.score)&&r.score<60;}
  function reasonTexts(r,lang='en'){
    const out=[],i=lang==='ne'?2:1;
    for(const reason of Array.isArray(r?.reasons)?r.reasons:[]){
      const pair=pairs.find(p=>p[0].test(String(reason)));
      if(pair&&!out.includes(pair[i]))out.push(pair[i]);
      if(out.length===3)break;
    }
    return out;
  }
  function summary(url,r,lang='en',blocked=false){
    const t=text[lang]||text.en,u=new URL(safeUrl(url)||'https://unknown.invalid/');
    const host=u.hostname.slice(0,120);
    const reasons=reasonTexts(r,lang);
    const score=Number.isFinite(r?.score)?Math.round(r.score):null;
    const scoreText=score===null?'':lang==='ne'?'स्थानीय सुरक्षा सूचक '+score+' मध्ये १००।':'Local safety index '+score+' out of one hundred.';
    return [blocked?t.blocked:t.visit,host+'.',u.protocol==='https:'?t.https:t.http,scoreText,blocked?'':score!==null&&score<75?t.medium:t.low,...(reasons.length?[t.why,...reasons]:[]),t.unknown,blocked?t.instruction:''].filter(Boolean).join(' ');
  }
  function permitMatches(permit,url,now=Date.now()){return !!permit&&permit.expires>=now&&safeUrl(permit.url)===safeUrl(url)&&!!safeUrl(url);}
  function allowedDocument(approved,url,doc){return !!approved&&!!doc&&approved.documentId===doc&&safeUrl(approved.url)===safeUrl(url);}
  return {text,command,safeUrl,block,reasonTexts,summary,permitMatches,allowedDocument};
})();
if(typeof module!=='undefined')module.exports=ShivaxVoice;
