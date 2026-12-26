// Background-side authorization, TTS and extension-owned interstitial navigation.
const ShivaxGuard=(()=>{
  const key=id=>'shivaxVoiceGuard:'+id;
  const maxAge=15*60*1000;
  const pendingOps=new Map(),announced=new Map(),latestDoc=new Map();
  async function get(id){return (await chrome.storage.session.get(key(id)))[key(id)]||{};}
  async function set(id,value){await chrome.storage.session.set({[key(id)]:value});}
  function serialized(id,fn){
    const op=(pendingOps.get(id)||Promise.resolve()).catch(()=>{}).then(fn);
    pendingOps.set(id,op);op.finally(()=>{if(pendingOps.get(id)===op)pendingOps.delete(id);}).catch(()=>{});
    return op;
  }
  async function settings(){return chrome.storage.local.get({voiceMode:'all',voiceLanguage:'en',showAlerts:true,autoProtect:true});}
  async function active(id){try{const t=await chrome.tabs.get(id);const w=await chrome.windows.get(t.windowId);return t.active&&w.focused;}catch{return false;}}
  async function speak(id,message,lang,force=false){
    try{
      const s=await settings();if((s.voiceMode==='off'&&!force)||!await active(id))return false;
      const voices=await chrome.tts.getVoices();
      const candidates=voices.filter(v=>v.remote===false||(!v.extensionId&&v.remote!==true));
      const voice=candidates.find(v=>String(v.lang||'').toLowerCase().startsWith(lang==='ne'?'ne':'en'));
      if(!voice)return false;
      await chrome.tts.speak(message.slice(0,850),{voiceName:voice.voiceName,lang:voice.lang,rate:0.95,enqueue:false});
      return true;
    }catch{return false;}
  }
  async function currentMatches(id,url){try{return ShivaxVoice.safeUrl((await chrome.tabs.get(id)).url)===ShivaxVoice.safeUrl(url)&&!!ShivaxVoice.safeUrl(url);}catch{return false;}}
  async function onNavigation(id,url,doc){
    announced.delete(id);latestDoc.set(id,doc);
    if(!ShivaxVoice.safeUrl(url))return;
    return serialized(id,async()=>{
      const r=await get(id);
      if(!await currentMatches(id,url))return;
      if(ShivaxVoice.permitMatches(r.permit,url)){
        r.approved={url,documentId:doc};delete r.permit;delete r.pending;
      }else{
        delete r.approved;delete r.permit;delete r.pending;
      }
      await set(id,r);
    });
  }
  async function verdict(id,url,doc,risk,announce=false){
    if(!ShivaxVoice.safeUrl(url)||!risk)return;
    return serialized(id,async()=>{
      const s=await settings(),r=await get(id);
      if(!s.autoProtect||latestDoc.get(id)!==doc||!await currentMatches(id,url))return;
      if(ShivaxVoice.allowedDocument(r.approved,url,doc))return;
      if(ShivaxVoice.block(risk)&&s.showAlerts){
        if(r.pending&&r.pending.url===url&&r.pending.documentId===doc&&Date.now()-r.pending.created<maxAge)return;
        const token=crypto.randomUUID();
        r.pending={token,url,documentId:doc,created:Date.now(),score:risk.score,reasons:(risk.reasons||[]).map(String).slice(0,12),scope:risk.localAI?.scope||'URL'};
        await set(id,r);
        if(latestDoc.get(id)!==doc||!await currentMatches(id,url)){delete r.pending;await set(id,r);return;}
        try{await chrome.tabs.update(id,{url:chrome.runtime.getURL('warning.html')+'?token='+encodeURIComponent(token)});}
        catch{delete r.pending;await set(id,r);}
        return;
      }
      if(risk.score>=75){r.safeUrl=url;await set(id,r);}
      if(!announce||s.voiceMode==='off'||s.voiceMode==='risk'&&risk.score>=75)return;
      const prev=announced.get(id);
      if(prev&&prev.url===url&&prev.doc===doc&&prev.risk===(risk.score<75))return;
      if(await speak(id,ShivaxVoice.summary(url,risk,s.voiceLanguage),s.voiceLanguage)){
        announced.set(id,{url,doc,risk:risk.score<75});
      }
    });
  }
  function trusted(sender,token){
    return !!sender.tab&&typeof token==='string'&&sender.url===chrome.runtime.getURL('warning.html')+'?token='+encodeURIComponent(token);
  }
  async function pending(sender,token){
    if(!trusted(sender,token))return null;
    const id=sender.tab.id,r=await get(id),p=r.pending;
    const current=await chrome.tabs.get(id);
    return p&&p.token===token&&Date.now()-p.created<=maxAge&&current.url===sender.url?{id,r,p}:null;
  }
  async function action(sender,m){
    if(!trusted(sender,m.token))return {ok:false,error:'Not an authorized warning page'};
    return serialized(sender.tab.id,async()=>{
      const item=await pending(sender,m.token);if(!item)return {ok:false,error:'Warning expired. Reopen the original website to scan again.'};
      const {id,r,p}=item,s=await settings(),lang=s.voiceLanguage==='ne'?'ne':'en';
      if(m.action==='repeat'){
        const spoken=await speak(id,ShivaxVoice.summary(p.url,p,lang,true),lang,!!m.manual);
        return {ok:true,spoken};
      }
      if(!['continue','back'].includes(m.action))return {ok:false,error:'Unknown command'};
      delete r.pending;
      if(m.action==='continue')r.permit={url:p.url,expires:Date.now()+30000};
      else delete r.permit;
      // Only the explicitly authorized exact URL is permitted, once, for the next document.
      await set(id,r);
      const destination=m.action==='continue'?p.url:(r.safeUrl&&r.safeUrl!==p.url?ShivaxVoice.safeUrl(r.safeUrl):null)||'about:blank';
      try{
        await chrome.tabs.update(id,{url:destination});
        await speak(id,ShivaxVoice.text[lang][m.action==='continue'?'continuing':'back'],lang);
        return {ok:true};
      }catch{r.pending=p;delete r.permit;await set(id,r);return {ok:false,error:'Navigation failed. Try again.'};}
    });
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(m.type==='SHIVAX_VOICE_PENDING'){
      pending(sender,m.token).then(async item=>{
        if(!item)return reply({ok:false,error:'This warning has expired.'});
        const s=await settings(),p=item.p;
        return reply({ok:true,domain:new URL(p.url).hostname,score:p.score,scope:p.scope,reasons:ShivaxVoice.reasonTexts(p,s.voiceLanguage),reasonEnglish:ShivaxVoice.reasonTexts(p,'en'),reasonNepali:ShivaxVoice.reasonTexts(p,'ne'),lang:s.voiceLanguage,summary:ShivaxVoice.summary(p.url,p,s.voiceLanguage,true)});
      }).catch(()=>reply({ok:false,error:'Warning unavailable'}));return true;
    }
    if(m.type==='SHIVAX_VOICE_ACTION'){
      action(sender,m).then(reply).catch(()=>reply({ok:false,error:'Unable to complete command'}));return true;
    }
    if(m.type==='SHIVAX_VOICE_STOP'&&sender.url?.startsWith(chrome.runtime.getURL('warning.html')+'?token=')){
      pending(sender,m.token).then(p=>{if(p)chrome.tts.stop();reply({ok:!!p});}).catch(()=>reply({ok:false}));return true;
    }
  });
  chrome.tabs.onRemoved.addListener(id=>{announced.delete(id);latestDoc.delete(id);chrome.storage.session.remove(key(id)).catch(()=>{});});
  return {onNavigation,verdict,speak,settings,active};
})();
