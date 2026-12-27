// Bounded, DNS-pinned requests. Every connection, including each redirect,
// resolves anew and is connected only to an already checked public IPv4.
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const { inspectUrl, resolvePublicIPv4 } = require('../middleware/validate');

async function requestOnce(url, options = {}) {
  const deadline = Date.now() + Math.min(Number(options.timeoutMs) || 6000, 10000);
  const target = await inspectUrl(url, { skipDnsCheck: true });
  if (!target.ok) throw Error('Blocked destination');
  const parsed = target.parsed;
  const address = await resolvePublicIPv4(target.hostname, Math.min(4000, Math.max(1, deadline-Date.now())));
  if (Date.now() >= deadline) throw Error('Request timed out');
  const secure = parsed.protocol === 'https:';
  if (options.httpsOnly && !secure) throw Error('HTTPS required');
  return new Promise((resolve, reject) => {
    const transport = secure ? https : http;
    const args = {
      hostname: address, port: secure ? 443 : 80,
      path: parsed.pathname + parsed.search, method: options.method || 'GET',
      headers: { ...(options.headers || {}), Host: parsed.host }, agent: false,
      ...(secure ? { servername: net.isIP(target.hostname) ? '' : target.hostname,
        checkServerIdentity: (_, cert) => require('node:tls').checkServerIdentity(target.hostname, cert),
        rejectUnauthorized: true } : {})
    };
    let timer;
    const req = transport.request(args, res => {
      const headers = { get: key => { const v = res.headers[String(key).toLowerCase()]; return Array.isArray(v) ? v[0] : v || null; } };
      const status = res.statusCode;
      const result = { status, ok: status >= 200 && status < 300, headers, body: null, json: async () => { throw Error('No response body'); } };
      if (options.headersOnly || (status >= 300 && status < 400)) {
        clearTimeout(timer); res.destroy(); resolve(result); return;
      }
      const chunks = []; let bytes = 0;
      res.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 1024*1024) req.destroy(Error('Response limit exceeded'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => { clearTimeout(timer); const buffer=Buffer.concat(chunks); result.json=async()=>JSON.parse(buffer.toString('utf8')); resolve(result); });
    });
    timer = setTimeout(() => req.destroy(Error('Request timed out')), Math.max(1, deadline-Date.now()));
    req.on('error', err => { clearTimeout(timer); reject(err); });
    req.end(options.body);
  });
}
async function fetchWithTimeout(url, options = {}) {
  let current = url;
  const deadline = Date.now() + Math.min(Number(options.timeoutMs) || 6000,10000);
  for(let hop=0;hop<=4;hop++){
    const remaining=deadline-Date.now();
    if(remaining<=0)throw Error('Request timed out');
    const res=await requestOnce(current,{...options,timeoutMs:remaining,httpsOnly:options.redirect !== 'manual'});
    if(options.redirect==='manual'||res.status<300||res.status>=400||!res.headers.get('location'))return res;
    if(hop===4)throw Error('Redirect limit exceeded');
    current=new URL(res.headers.get('location'),current).href;
  }
}
function safeRootDomain(hostname) {
  const h=String(hostname||'').toLowerCase().replace(/\.$/,'');
  if(!h||/^[\d.]+$/.test(h)||h.includes(':'))return '';
  const p=h.split('.');const multi=/^(co|com|org|net|gov|edu|ac|mil|gob|nic)\.[a-z]{2}$/.test(p.slice(-2).join('.'));
  return p.slice(-(multi?3:2)).join('.');
}
module.exports={fetchWithTimeout,safeRootDomain,requestOnce};
