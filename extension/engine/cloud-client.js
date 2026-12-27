// Background-only. No page data, secrets or tokens are returned to content scripts.
const SHIVAXCloud = (() => {
  function create(config, storage, fetcher=fetch) {
    const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) && /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key);
    let queue = Promise.resolve();
    const serial = fn => { const result=queue.then(fn,fn); queue=result.catch(()=>{}); return result; };
    const state = async () => (await storage.get('shivaxCloud')).shivaxCloud || null;
    const set = value => value ? storage.set({shivaxCloud:value}) : storage.remove('shivaxCloud');
    async function request(path, method='GET', body, token, prefer) {
      if (!configured) throw Error('Cloud accounts are not configured for this build.');
      const headers={apikey:config.key,'Content-Type':'application/json'};
      if (token) headers.Authorization='Bearer '+token;
      if (prefer) headers.Prefer=prefer;
      const response=await fetcher(config.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
      if (!response.ok) {
        const e=Error(response.status===401?'Session expired. Sign in again.':response.status===429?'Too many requests. Try later.':response.status===400?'Request rejected. Check your details and email confirmation.':'Cloud request failed ('+response.status+').');
        e.status=response.status; throw e;
      }
      if (response.status===204 || response.headers.get('content-length')==='0') return null;
      const raw=await response.text(); return raw?JSON.parse(raw):null;
    }
    function account(data, sync=false) {
      if (!data?.access_token || !data.refresh_token || !data.user?.id) throw Error('Sign in again after confirming your email.');
      return {token:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000,user:data.user.id,email:data.user.email||'',sync};
    }
    async function session() {
      const s=await state(); if (!s) throw Error('Sign in first.');
      if (s.expires>Date.now()+60000) return s;
      try { const next=account(await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:s.refresh}),s.sync); if(next.user!==s.user) throw Error('Account changed.'); await set(next); return next; }
      catch(e) { if(e.status===400||e.status===401) await set(null); throw e; }
    }
    function row(e) {
      const domain=String(e.domain||'').toLowerCase();
      if (!/^[a-z0-9.\-:]{1,200}$/.test(domain)||!['high','critical'].includes(e.level)||!Number.isFinite(e.timestamp)||e.timestamp<0||e.timestamp>Date.now()+60000||!Number.isFinite(e.score)) return null;
      return {domain,score:Math.round(Math.min(100,Math.max(0,e.score))),level:e.level,kind:e.kind==='replay'?'replay':'scan',occurred_at:new Date(e.timestamp).toISOString()};
    }
    async function upload(s, entries) {
      const rows=entries.slice(0,50).map(row).filter(Boolean);
      const unique=[...new Map(rows.map(r=>[JSON.stringify(r),r])).values()];
      if(unique.length) await request('/rest/v1/shivax_history?on_conflict=user_id,domain,level,score,kind,occurred_at','POST',unique,s.token,'resolution=ignore-duplicates,return=minimal,missing=default');
      return unique.length;
    }
    async function handle(type,m={}) {
      return serial(async()=>{
        if(type==='CLOUD_STATUS') {const s=await state(); return {configured,signedIn:!!s,email:s?.email||'',sync:!!s?.sync,lastSyncError:s?.lastSyncError||''};}
        if(type==='CLOUD_SIGNOUT'){ const s=await state(); await set(null); if(s) {try{await request('/auth/v1/logout?scope=local','POST',undefined,s.token);}catch(_){}} return {}; }
        if(type==='CLOUD_SIGNIN'||type==='CLOUD_SIGNUP'){
          const email=String(m.email||'').trim(),password=String(m.password||'');
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<8||password.length>128) throw Error('Enter a valid email and 8–128 character password.');
          const data=await request(type==='CLOUD_SIGNUP'?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{email,password});
          if(!data?.access_token) return {confirmation:true};
          await set(account(data)); return {signedIn:true};
        }
        if(type==='CLOUD_AUTO'){const s=await session();s.sync=m.enabled===true;await set(s);return {sync:s.sync};}
        if(type==='CLOUD_EVENT'){const s=await state();if(!s?.sync)return {};try{const active=await session();const uploaded=await upload(active,[m.entry]);active.lastSyncError='';await set(active);return {uploaded};}catch(e){const current=await state();if(current){current.lastSyncError='An incident could not sync. Use Sync existing local history to retry.';await set(current);}throw e;}}
        const s=await session();
        if(type==='CLOUD_UPLOAD'){const uploaded=await upload(s,m.entries||[]);s.lastSyncError='';await set(s);return {uploaded};}
        if(type==='CLOUD_LIST')return {rows:await request('/rest/v1/shivax_history?select=domain,score,level,kind,occurred_at&order=occurred_at.desc&limit=50','GET',undefined,s.token)};
        if(type==='CLOUD_DELETE'){s.sync=false;await set(s);await request('/rest/v1/shivax_history?user_id=eq.'+encodeURIComponent(s.user),'DELETE',undefined,s.token);return {};}
        throw Error('Unknown cloud action');
      });
    }
    return {handle,row};
  }
  return {create};
})();
if(typeof module!=='undefined')module.exports=SHIVAXCloud;
