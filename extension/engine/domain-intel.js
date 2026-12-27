// Background-only public registration lookup and local familiarity tracking.
const SHIVAXDomainIntel = {
  async remember(host, now = Date.now()) {
    const { siteVisits = {}, learnSites = true } = await chrome.storage.local.get({siteVisits: {}, learnSites: true});
    if (!learnSites || !host) return false;
    const visits = Object.fromEntries(Object.entries(siteVisits).filter(([,v]) => v && now - v.last < 30 * 86400000));
    const previous = visits[host];
    const familiar = Boolean(previous && previous.count >= 3);
    if (!previous || now - previous.last >= 30 * 60000) {
      visits[host] = {count: Math.min(3, (previous?.count || 0) + 1), last: now};
    }
    const bounded = Object.fromEntries(Object.entries(visits).sort((a,b) => b[1].last-a[1].last).slice(0,300));
    await chrome.storage.local.set({siteVisits: bounded});
    return familiar;
  },
  lastRequestAt: 0,
  async lookup(domain) {
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(domain) ||
        /\.(localhost|local|test|example|invalid|internal|onion|lan|home|arpa)$/i.test(domain))
      return {status:'unavailable'};
    const now = Date.now();
    const {rdapCache = {}} = await chrome.storage.local.get({rdapCache:{}});
    if (rdapCache[domain] && now-rdapCache[domain].checkedAt < 86400000) return rdapCache[domain];
    if (now - this.lastRequestAt < 1100) return {status:'unavailable'};
    this.lastRequestAt = now;
    let result = {status:'unavailable', checkedAt:now};
    try {
      const response = await fetch('https://rdap.org/domain/'+encodeURIComponent(domain), {
        credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(5000),
        headers:{Accept:'application/rdap+json'}
      });
      if (response.ok && new URL(response.url).protocol === 'https:') {
        const data = await response.json();
        if ((data.ldhName || '').toLowerCase() === domain) {
          const date = action => {
            const value = (data.events || []).find(e=>e.eventAction===action)?.eventDate;
            return Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
          };
          const registration = date('registration');
          const expiration = date('expiration');
          const registrar = (data.entities || []).find(e=>e.roles?.includes('registrar'));
          const name = registrar?.vcardArray?.[1]?.find(v=>v[0]==='fn')?.[3];
          result = {status:'available',checkedAt:now,registration,expiration,
            ageDays:registration ? Math.max(0,Math.floor((now-Date.parse(registration))/86400000)) : null,
            registrar:typeof name==='string' ? name.slice(0,120) : null};
        }
      }
    } catch (_) { /* Offline or registry unavailable. No risk points assigned. */ }
    const entries = Object.entries({...rdapCache,[domain]:result}).sort((a,b)=>b[1].checkedAt-a[1].checkedAt);
    if ((await chrome.storage.local.get({domainLookup:false})).domainLookup) await chrome.storage.local.set({rdapCache:Object.fromEntries(entries.slice(0,200))});
    return result;
  }
};
