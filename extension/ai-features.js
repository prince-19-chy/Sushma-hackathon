// Feature extractor shared by browser inference and model training. No field values or network access.
const ShivaxFeatures = (() => {
  const spec = [
    ['http','Unencrypted transport','असुरक्षित जडान'],
    ['ip','Numeric address','आईपी ठेगाना'],
    ['encodedDomain','Encoded/lookalike characters','असामान्य डोमेन अक्षर'],
    ['lookalike','Possible brand lookalike','ब्रान्डसँग मिल्दोजुल्दो डोमेन'],
    ['hostPressure','Suspicious host wording','शंकास्पद डोमेन शब्द'],
    ['deepHost','Unusually deep subdomains','धेरै उपडोमेन'],
    ['shortener','Hidden destination via shortener','छोटो लिङ्कबाट लुकाइएको गन्तव्य'],
    ['unusualUrl','Unusual URL structure','असामान्य URL'],
    ['sensitive','Sensitive form fields','संवेदनशील फारम विवरण'],
    ['externalForm','External form destination','बाहिरी फारम गन्तव्य'],
    ['sensitiveExternal','Sensitive data crosses origins','संवेदनशील विवरण अर्को वेबसाइटमा जाने'],
    ['otp','One-time code requested','एक पटकको कोड मागिएको'],
    ['brandMismatch','Possible brand/domain mismatch','ब्रान्ड र डोमेन नमिलेको'],
    ['urgency','Urgent or coercive wording','हतार वा दबाब दिने शब्द'],
    ['scriptRisk','Suspicious script indicators','शंकास्पद स्क्रिप्ट संकेत'],
    ['download','Unexpected download prompt','अप्रत्याशित डाउनलोड अनुरोध'],
    ['hiddenFrame','Hidden frame','लुकाइएको फ्रेम'],
    ['redirect','Potential redirect manipulation','सम्भावित रिडाइरेक्ट हेरफेर'],
    ['sensitiveHttp','Sensitive data without HTTPS','HTTPS बिना संवेदनशील विवरण'],
    ['credentialInUrl','Credentials in URL authority','URL मा लगइन विवरण']
  ];
  const names=spec.map(x=>x[0]);
  function extract(u={},p={},f={}) {
    u=u||{};p=p||{};f=f||{};
    const has=x=>Array.isArray(x)&&x.length>0;
    const types=new Set([...(Array.isArray(p.sensitiveFieldTypes)?p.sensitiveFieldTypes:[]),...(Array.isArray(f.types)?f.types:[])]);
    const sensitive=!!(p.hasPasswordField||p.hasPaymentField||types.size);
    const ext=has(p.externalFormActions)||!!f.external;
    const http=u.isHTTPS===false||f.secure===false;
    return {
      http,ip:!!u.isIP,encodedDomain:!!u.isPunycode,lookalike:has(u.lookalikes)||!!f.lookalike,
      hostPressure:!!u.hasSuspiciousKeywords,deepHost:!!u.hasExcessiveSubdomains,shortener:!!u.isShortener,
      unusualUrl:!!(u.isLong||u.hasSuspiciousChars||u.hasSuspiciousPath),sensitive,externalForm:ext,
      sensitiveExternal:sensitive&&ext,otp:types.has('otp'),brandMismatch:!!(p.brandMismatch||f.brandMismatch),
      urgency:has(p.urgencyLanguage)||!!f.urgency,scriptRisk:!!(has(p.obfuscatedJS)||has(p.dataExfil)||has(p.cryptoMiners)||p.clipboardHijack),
      download:has(p.downloadPrompts),hiddenFrame:has(p.hiddenIframes),redirect:has(p.suspiciousRedirects)||!!p.baseTagHijack,
      sensitiveHttp:sensitive&&http,credentialInUrl:!!u.hasEmbeddedCredentials
    };
  }
  return {spec,names,extract};
})();
if(typeof module!=='undefined')module.exports=ShivaxFeatures;
