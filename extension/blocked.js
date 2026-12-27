'use strict';
const domain=new URLSearchParams(location.search).get('domain')||'';
const display=/^[a-z0-9.-]{1,253}$/.test(domain)?domain:'Blocked website';
document.getElementById('domain').textContent=display;
chrome.runtime.sendMessage({type:'BLOCK_LIST'},r=>{
  if(chrome.runtime.lastError||!r?.success||!r.domains.includes(domain)){
    document.getElementById('explanation').textContent='SHIVAX policy warning. This screen does not verify the safety of a website. Check the current blocklist in settings.';
  }
});
document.getElementById('back').addEventListener('click',()=>{if(history.length>1)history.back();else location.replace('about:blank');});
document.getElementById('manage').addEventListener('click',()=>location.assign(chrome.runtime.getURL('blocklist.html')));
