// Metadata-only form risk evaluation. Never reads field values.
const ShivaxReplay = (() => {
  const labels = {
    otp:['One-time code','एक पटक प्रयोग हुने कोड'], password:['Password','पासवर्ड'],
    payment:['Payment details','भुक्तानी विवरण'], identity:['Identity document','पहिचान पत्र'],
    contact:['Personal/contact details','व्यक्तिगत सम्पर्क विवरण'], address:['Address','ठेगाना']
  };
  function classify(meta) {
    const s = String(meta.text || '').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_-]/g,' ');
    const a = String(meta.autocomplete || '').toLowerCase();
    if (a === 'one-time-code' || /\b(otp|one time|verification code|security code|2fa|mfa|sms code|pin code)\b|ओटीपी|प्रमाणीकरण कोड/.test(s)) return 'otp';
    if (meta.type === 'password' || /\b(password|passcode)\b/.test(s)) return 'password';
    if (a.startsWith('cc-') || /\b(card number|credit card|debit card|cvv|cvc|expiry|card expiry|bank account|wallet pin|payment pin|iban)\b/.test(s)) return 'payment';
    if (/\b(ssn|citizenship|national id|passport|aadhaar|social security|pan number|identity number)\b|नागरिकता|राहदानी/.test(s)) return 'identity';
    if (/\b(address|street|postal|zip)\b|ठेगाना/.test(s) || /address/.test(a)) return 'address';
    if (['email','tel'].includes(meta.type) || /\b(email|phone|mobile|full name|first name|last name|date of birth|dob)\b/.test(s) || /^(email|tel|name|given-name|family-name|bday)/.test(a)) return 'contact';
    return null;
  }
  function evaluate(source, target, method, types, signals = []) {
    const unique = [...new Set(types)], reasons = [];
    let score = 0;
    function add(points,en,ne) {score += points; reasons.push({points,en,ne});}
    let external = true, secure = false, destination = 'Unknown';
    try { const a=new URL(source), b=new URL(target,source); external=a.origin!==b.origin;secure=b.protocol==='https:';destination=b.origin+b.pathname; } catch {}
    if (external) add(35,'Different origin receives this form','यो फारम अर्को वेबसाइटमा जान्छ');
    if (!secure) add(30,'Destination is not encrypted HTTPS','गन्तव्य HTTPS बाट सुरक्षित छैन');
    if (unique.length && method.toUpperCase()==='GET') add(25,'Sensitive fields may appear in the URL','संवेदनशील विवरण URL मा देखिन सक्छ');
    if (unique.includes('otp')) add(30,'One-time code requested; it may authorize access','एक पटकको कोडले खातामा पहुँच दिन सक्छ');
    if (unique.includes('password')) add(15,'Password requested','पासवर्ड मागिएको छ');
    if (unique.includes('payment')) add(25,'Payment credentials requested','भुक्तानी विवरण मागिएको छ');
    if (unique.includes('identity')) add(25,'Identity information requested','पहिचान विवरण मागिएको छ');
    if (unique.some(x=>x==='contact'||x==='address')) add(10,'Personal information requested','व्यक्तिगत विवरण मागिएको छ');
    if (external && unique.length) add(15,'Sensitive data would cross origins','संवेदनशील विवरण अर्को वेबसाइटमा जान्छ');
    if (signals.includes('lookalike')) add(30,'Domain resembles a protected brand','डोमेन परिचित ब्रान्ड जस्तो देखिन्छ');
    if (signals.includes('urgency')) add(15,'Page uses urgent pressure language','पृष्ठले हतार गर्न दबाब दिन्छ');
    if (signals.includes('brand')) add(25,'Page name resembles a brand on a different domain','पृष्ठको नाम अर्को डोमेनको ब्रान्डसँग मिल्छ');
    return {score:Math.min(score,100),reasons,destination,external,secure,types:unique,shouldPause:score>=35 || unique.includes('otp')};
  }
  return {classify,evaluate,labels};
})();
if(typeof module!=='undefined') module.exports=ShivaxReplay;
