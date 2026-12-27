// Hosted observations never override the local Intent Firewall or risk score.
const SHIVAXHosted = (() => {
  const base = 'https://shivax-api.onrender.com';
  function originOnly(raw) {
    let u; try { u = new URL(raw); } catch (_) { return null; }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(host) ||
      /\.(?:localhost|local|internal|test|example|invalid|onion|lan|home|arpa|corp)$/i.test(host) ||
      host === 'localhost' || /^\d+(?:\.\d+){3}$/.test(host)) return null;
    return u.origin + '/';
  }
  async function request(path, init = {}, timeoutMs=25000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(base + path, {...init, signal:controller.signal, credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer'});
      if (!res.ok) return {ok:false, http:res.status};
      const content = await res.json();
      return {ok:true, content};
    } catch (_) { return {ok:false, http:null}; } finally { clearTimeout(timer); }
  }
  async function health() {
    const result = await request('/health');
    return {reachable: result.ok && result.content?.status === 'ok', http: result.http || null};
  }
  async function analyze(raw) {
    const url = originOnly(raw);
    if (!url) return {status:'unsupported'};
    const result = await request('/api/analyze', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
    if (!result.ok) return {status:result.http===404?'endpoint-unavailable':'unavailable', http:result.http};
    const data = result.content;
    if (!data || data.available!==true || data.url!==url) return {status:'invalid-response'};
    const rdap = data.rdap?.available===true ? {ageDays: Number.isFinite(data.rdap.ageDays)?data.rdap.ageDays:null, registrar: String(data.rdap.registrar||'').slice(0,100)} : null;
    const tls = data.tls?.available===true ? {valid: data.tls.valid===true, issuer:String(data.tls.issuer||'').slice(0,100)} : null;
    const redirects = data.redirects?.available===true ? {hops:Number.isInteger(data.redirects.hops)?Math.max(0,Math.min(10,data.redirects.hops)):null,crossDomain:data.redirects.crossDomain===true, incomplete:!!data.redirects.error} : null;
    return {status:'available', url, rdap, tls, redirects};
  }
  return {base, originOnly, health, analyze};
})();
if (typeof module !== 'undefined') module.exports = SHIVAXHosted;
