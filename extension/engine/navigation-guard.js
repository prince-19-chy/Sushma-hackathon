// Direct navigation protection using persistent declarativeNetRequest rules.
// Explicit domain policy, not a claim that a domain is malicious.
(function (root) {
  'use strict';
  const DEFAULTS=['hack.com','shivax-scam-demo.test','shivax-otp-demo.test'];
  const MIN_ID=31000, MAX_DOMAINS=200;
  function domainOf(input) {
    if(typeof input!=='string') return null;
    const value=input.trim();
    if(!value || value.length>512 || /[\s\\]/.test(value)) return null;
    try {
      const url=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value)?value:'https://'+value);
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password) return null;
      const domain=url.hostname.toLowerCase().replace(/\.$/,'');
      if(domain.length>253||!domain.includes('.')||!domain.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||/^\d+(?:\.\d+){3}$/.test(domain))return null;
      return domain;
    } catch (_) {return null;}
  }
  function matches(host,domain) {host=domainOf(host);return !!host&&(host===domain||host.endsWith('.'+domain));}
  function rulesFor(domains,getURL) {
    return domains.map((domain,i)=>({
      id:MIN_ID+i, priority:100, action:{type:'redirect',redirect:{url:getURL('blocked.html')+'?domain='+encodeURIComponent(domain)}},
      condition:{requestDomains:[domain],resourceTypes:['main_frame']}
    }));
  }
  function create(api) {
    let queue=Promise.resolve();
    const serial=fn=>{const result=queue.then(fn,fn);queue=result.catch(()=>{});return result;};
    const ownRules=async()=> (await api.declarativeNetRequest.getDynamicRules()).filter(r=>r.id>=MIN_ID&&r.id<MIN_ID+MAX_DOMAINS);
    const read=async()=> (await ownRules()).map(r=>domainOf(r.condition?.requestDomains?.[0])).filter(Boolean);
    async function replace(domains) {
      const cleaned=[...new Set(domains.map(domainOf).filter(Boolean))].sort();
      if(cleaned.length>MAX_DOMAINS)throw Error('Maximum '+MAX_DOMAINS+' blocked domains.');
      const old=await ownRules();
      await api.declarativeNetRequest.updateDynamicRules({removeRuleIds:old.map(r=>r.id),addRules:rulesFor(cleaned,p=>api.runtime.getURL(p))});
      await api.storage.local.set({directBlocklistInitialized:true});
      return cleaned;
    }
    async function init() {
      const stored=await api.storage.local.get('directBlocklistInitialized');
      const domains=await read();
      if(stored.directBlocklistInitialized || domains.length)return domains;
      return replace(DEFAULTS);
    }
    // Every request is serialized so simultaneous changes cannot overwrite each other.
    function handle(type,raw) {return serial(async()=>{
      const domains=await init();
      if(type==='BLOCK_LIST'||type==='BLOCK_INIT')return {domains};
      if(type==='BLOCK_RESET')return {domains:await replace(DEFAULTS)};
      const domain=domainOf(raw);
      if(!domain)throw Error('Enter a valid website domain.');
      if(type==='BLOCK_ADD')return {domains:await replace([...domains,domain])};
      if(type==='BLOCK_REMOVE')return {domains:await replace(domains.filter(d=>d!==domain))};
      throw Error('Unknown operation');
    });}
    return {handle};
  }
  const exported={DEFAULTS,domainOf,matches,rulesFor,create};
  if(typeof module!=='undefined')module.exports=exported;
  if(typeof chrome!=='undefined'&&chrome.declarativeNetRequest) {
    const guard=create(chrome);
    chrome.runtime.onInstalled.addListener(()=>guard.handle('BLOCK_INIT').catch(console.error));
    chrome.runtime.onStartup.addListener(()=>guard.handle('BLOCK_INIT').catch(console.error));
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if(!['BLOCK_LIST','BLOCK_ADD','BLOCK_REMOVE','BLOCK_RESET'].includes(message?.type))return false;
      // Content scripts and websites cannot change the policy.
      if(sender.id!==chrome.runtime.id || !sender.url || ![chrome.runtime.getURL('blocklist.html'),chrome.runtime.getURL('blocked.html')].some(url=>sender.url===url||sender.url.startsWith(url+'?'))){reply({success:false,error:'Forbidden'});return false;}
      guard.handle(message.type,message.domain).then(r=>reply({success:true,...r}),e=>reply({success:false,error:String(e.message||e)}));
      return true;
    });
  }
})(typeof globalThis!=='undefined'?globalThis:this);
