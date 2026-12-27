'use strict';
const $=id=>document.getElementById(id);
const tell=msg=>{$('status').textContent=msg;};
const call=async(type,data={})=>{
  const r=await chrome.runtime.sendMessage({type,...data});
  if(!r?.success)throw Error(r?.error||'Extension is unavailable.');
  return r;
};
async function list(){
  const r=await call('CLOUD_LIST');$('history').replaceChildren();
  for(const item of r.rows||[]){const li=document.createElement('li');li.textContent=item.domain+' · '+item.level.toUpperCase()+' · '+item.score+'/100 · '+item.kind+' · '+new Date(item.occurred_at).toLocaleString();$('history').append(li);}
  if(!r.rows?.length){const li=document.createElement('li');li.textContent='No online incidents yet.';$('history').append(li);}
}
async function refresh(){
  const r=await call('CLOUD_STATUS');$('login').hidden=!r.configured||r.signedIn;$('signed').hidden=!r.signedIn;
  if(!r.configured){tell('Online accounts are not configured in this build. Local protection is available.');return;}
  if(r.signedIn){$('identity').textContent=r.email;$('auto').checked=r.sync;await list();tell(r.lastSyncError||'Signed in. Your local protection continues.');}
  else tell('Sign in or create an account.');
}
let busy=false;
async function action(fn){if(busy)return;busy=true;document.querySelectorAll('button,input').forEach(el=>el.disabled=true);try{await fn();}catch(e){tell(e.message);if(/Session expired|Sign in first/.test(e.message)){try{await refresh();}catch(_){}}}finally{busy=false;document.querySelectorAll('button,input').forEach(el=>el.disabled=false);}}
async function auth(type){const email=$('email').value,password=$('password').value;$('password').value='';const r=await call(type,{email,password});await refresh();if(r.confirmation)tell('Check your email for confirmation, then sign in.');}
$('auth').addEventListener('submit',e=>{e.preventDefault();action(()=>auth('CLOUD_SIGNIN'));});
$('signup').addEventListener('click',()=>{if($('auth').reportValidity())action(()=>auth('CLOUD_SIGNUP'));});
$('auto').addEventListener('change',()=>action(async()=>{try{await call('CLOUD_AUTO',{enabled:$('auto').checked});tell($('auto').checked?'Auto-sync enabled for future incidents.':'Auto-sync disabled.');}catch(e){$('auto').checked=!$('auto').checked;throw e;}}));
$('upload').addEventListener('click',()=>action(async()=>{if(!confirm('Upload up to 50 saved local high-risk incident records to this account?'))return;const r=await call('CLOUD_UPLOAD');await list();tell('Sync completed ('+r.uploaded+' incident records processed).');}));
$('refresh').addEventListener('click',()=>action(refresh));
$('delete').addEventListener('click',()=>action(async()=>{if(!confirm('Permanently delete the online incident history for this account?'))return;await call('CLOUD_DELETE');await refresh();tell('Online history deleted; auto-sync disabled.');}));
$('signout').addEventListener('click',()=>action(async()=>{await call('CLOUD_SIGNOUT');await refresh();}));
action(refresh);
