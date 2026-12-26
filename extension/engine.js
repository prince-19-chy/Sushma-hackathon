/* Local, explainable rules. No network requests. */
(() => {
  const brands = {
    esewa: ['esewa.com.np'], khalti: ['khalti.com'], imepay: ['imepay.com.np'],
    google: ['google.com', 'google.com.np'], facebook: ['facebook.com'],
    paypal: ['paypal.com'], nabilbank: ['nabilbank.com']
  };
  // Small explicit suffix list; this is not a complete public suffix list.
  const multiSuffix = new Set(['com.np','org.np','net.np','edu.np','gov.np','co.uk','org.uk','com.au','co.in','co.nz','co.jp']);
  function rootDomain(host) {
    const parts = host.toLowerCase().replace(/\.$/, '').split('.');
    if (parts.length < 2 || /^\d+(\.\d+){3}$/.test(host) || host.includes(':')) return host;
    const suffix = parts.slice(-2).join('.');
    return parts.slice(multiSuffix.has(suffix) ? -3 : -2).join('.');
  }
  function supported(url) {
    try { return ['https:', 'http:'].includes(new URL(url).protocol); } catch { return false; }
  }
  function editDistance(a,b) {
    let row = Array.from({length: b.length+1}, (_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      for(let j=1;j<=b.length;j++) next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]!==b[j-1]));
      row=next;
    }
    return row[b.length];
  }
  function urlSignals(raw) {
    const u = new URL(raw), host = u.hostname.toLowerCase().replace(/\.$/, ''), root = rootDomain(host);
    const labels = host.split('.'), findings = new Set();
    const label = root.split('.')[0];
    for (const [brand, official] of Object.entries(brands)) {
      if (official.some(d => host === d || host.endsWith('.'+d))) continue;
      if (labels.includes(brand) || (label.length >= 4 && (
        editDistance(label,brand) === 1 || new RegExp('^'+brand+'-(?:login|verify|kyc|secure|support|update)$').test(label)
      ))) findings.add('lookalike');
    }
    if (labels.some(x => x.startsWith('xn--'))) findings.add('encodedDomain');
    if (host.split('.').length - root.split('.').length >= 3) findings.add('subdomains');
    if (u.username || u.password || /^\d+(\.\d+){3}$/.test(host) || host.includes(':')) findings.add('unusualAddress');
    if (u.protocol === 'http:') findings.add('unencrypted');
    const path = u.pathname.toLowerCase().replace(/%2f/gi,'/');
    if (/(?:kyc|account|wallet|prize|free-data)[\/_-]+(?:verify|update|unlock|claim|suspend|login)|(?:verify|update|unlock|claim)[\/_-]+(?:kyc|account|wallet|prize|free-data)/.test(path)) findings.add('sensitivePath');
    for (const key of ['redirect','redirect_uri','return','return_url','next','url','target','continue']) {
      const target = u.searchParams.get(key);
      if (!target) continue;
      try {
        const to = new URL(target, u);
        if (supported(to.href) && rootDomain(to.hostname) !== root) findings.add('redirect');
      } catch {}
    }
    return [...findings];
  }
  // A credential field is context, never an adverse finding by itself.
  const evidence = {
    lookalike: ['identity', 2], encodedDomain: ['identity',1], subdomains: ['identity',1],
    unusualAddress: ['identity',1], unencrypted:['transport',1], sensitivePath:['request',1],
    redirect:['destination',2], urgency:['pressure',2], countdown:['pressure',1],
    externalAction:['destination',1], credentials:['credential',1]
  };
  function classify(raw, page) {
    const findings = new Set(urlSignals(raw));
    const pageChecked = !!page && ['urgency','countdown','password','otp','externalAction'].every(k => typeof page[k] === 'boolean');
    if (pageChecked) {
      for (const key of ['urgency','countdown','externalAction']) if (page[key]) findings.add(key);
      if ((page.password || page.otp) && [...findings].some(k => !['unencrypted','subdomains','encodedDomain','unusualAddress'].includes(k))) findings.add('credentials');
      else if ((page.password || page.otp) && findings.has('unencrypted')) findings.add('credentials');
    }
    const groups = {};
    for (const id of findings) {
      const [group, weight] = evidence[id];
      groups[group] = Math.max(groups[group] || 0, weight);
    }
    const score = Object.values(groups).reduce((a,b)=>a+b,0);
    const strong = ['lookalike','redirect','urgency'].filter(k => findings.has(k)).length;
    let level = 'low';
    if (score >= 5 && Object.keys(groups).length >= 3 && strong >= 2) level = 'high';
    else if (score >= 2) level = 'caution';
    else if (!pageChecked) level = 'incomplete';
    const priority = ['lookalike','redirect','urgency','credentials','externalAction','countdown','sensitivePath','unencrypted','encodedDomain','unusualAddress','subdomains'];
    return { level, findings: priority.filter(k => findings.has(k)), pageChecked };
  }
  globalThis.ShivaxEngine = { supported, rootDomain, urlSignals, classify };
})();
