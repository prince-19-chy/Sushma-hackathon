(() => {
  let enabled=true, intercepted=0, active=null;
  const approvals=new WeakMap();
  chrome.storage.local.get({interceptEnabled:true},r=>enabled=r.interceptEnabled);
  chrome.storage.onChanged.addListener(c=>{if(c.interceptEnabled) enabled=c.interceptEnabled.newValue;});
  function inspect(form,submitter) {
    const action=submitter?.getAttribute('formaction') ?? form.getAttribute('action') ?? location.href;
    const method=(submitter?.getAttribute('formmethod') ?? form.getAttribute('method') ?? 'GET').toUpperCase();
    let target;
    try {target=new URL(action || location.href,document.baseURI).href;} catch {target='invalid:';}
    const fields=Array.from(form.elements).filter(el=>['INPUT','TEXTAREA','SELECT'].includes(el.tagName)&&!el.matches(':disabled')&&el.name&&!['hidden','button','submit','reset','image'].includes(el.type)).map(el=>{
      const text=[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),...Array.from(el.labels||[],l=>l.textContent)].filter(Boolean).join(' ');
      return {el,type:ShivaxReplay.classify({type:el.type,text,autocomplete:el.autocomplete})};
    }).filter(x=>x.type);
    const signals=[];
    try{if(ShivaxScanner.analyzeURL(target).lookalikes?.length)signals.push('lookalike');}catch{}
    const title=document.title.toLowerCase();
    const host=location.hostname.toLowerCase();
    for(const brand of Object.values(ShivaxConfig.BRANDS||{})){
      if(brand.keywords.some(k=>ShivaxUtils.hasWord(title,k))&&!brand.domains.some(d=>host===d||host.endsWith('.'+d))){signals.push('brand');break;}
    }
    const msg=(form.textContent||'').slice(0,5000).toLowerCase();
    if(/urgent|act now|account suspended|verify immediately|तुरुन्त|खाता बन्द/.test(msg))signals.push('urgency');
    const result=ShivaxReplay.evaluate(location.href,target,method,fields.map(x=>x.type),signals);
    try{
      const localAI=ShivaxAI.predict(ShivaxScanner.analyzeURL(location.href),null,{types:result.types,external:result.external,secure:result.secure,lookalike:signals.includes('lookalike'),brandMismatch:signals.includes('brand'),urgency:signals.includes('urgency')});
      result.localAI=localAI;
      if(localAI.phishing.score>=70 && result.types.length){
        result.shouldPause=true;
        result.score=Math.max(result.score,Math.round(localAI.phishing.score*0.65));
        result.reasons.push({points:0,en:'Local AI: suspicious pattern index '+localAI.phishing.score+'/100 (advisory)',ne:'स्थानीय AI: शंकास्पद संकेत '+localAI.phishing.score+'/१०० (अनुमान)'});
      }
    }catch{}
    return {form,submitter,target,method,fields,result,signature:JSON.stringify([target,method,fields.map(x=>x.type),signals])};
  }
  function log(info,decision) {
    // No field values, request body, path, query, or fragment saved.
    let destination='Unknown';try{destination=new URL(info.target).origin;}catch{}
    chrome.runtime.sendMessage({type:'SHIVAX_REPLAY_LOG',record:{destination,types:info.result.types,score:info.result.score,decision}}).catch(()=>{});
  }
  function show(info) {
    if(active)active.close();
    const {form,submitter,result,fields,method}=info;
    const previous=document.activeElement;
    const changed=fields.map(({el})=>{const style=el.style;const old=[style.getPropertyValue('outline'),style.getPropertyPriority('outline'),style.getPropertyValue('outline-offset'),style.getPropertyPriority('outline-offset')];style.setProperty('outline','3px solid #ff625f','important');style.setProperty('outline-offset','3px','important');return {el,old};});
    const host=document.createElement('div');host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important';
    const shadow=host.attachShadow({mode:'closed'});
    const style=document.createElement('style');style.textContent=':host{font-family:system-ui,sans-serif} section{box-sizing:border-box;position:absolute;right:16px;top:16px;width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#101a28;color:#f2f6ff;border:1px solid #526179;border-radius:16px;box-shadow:0 12px 60px #0009;padding:20px;pointer-events:auto;font:14px/1.5 system-ui} h2{font-size:21px;margin:0 0 8px} p,ol{margin:10px 0} .risk{color:#ffab91;font-weight:700} .dest{overflow-wrap:anywhere;background:#1b293b;padding:10px;border-radius:8px} button{font:inherit;cursor:pointer;border:1px solid #677894;border-radius:8px;padding:9px 12px;margin:4px;color:white;background:#22344c} button.primary{background:#136d55;border-color:#36b995} button:focus-visible{outline:3px solid white} h3{font-size:14px;margin-bottom:4px}';
    const panel=document.createElement('section');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','SHIVAX Scam Replay');
    const add=(tag,txt,cls)=>{const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;panel.append(el);return el;};
    add('h2','SHIVAX • Scam Replay');add('p','Submission paused / फारम रोकिएको छ','risk');
    add('p','Risk indicators: '+result.score+'/100 • heuristic, not proof');
    add('h3','1. Requested data / मागिएको विवरण');
    add('p',result.types.map(t=>ShivaxReplay.labels[t].join(' / ')).join(' · ')||'Form metadata only');
    add('h3','2. Declared destination / घोषित गन्तव्य');add('p',method+' '+result.destination,'dest');
    add('h3','3. Why we paused / किन रोकियो');
    result.reasons.forEach(r=>add('p',(r.points?'+'+r.points+' — ':'')+r.en+' / '+r.ne));
    if(result.localAI) add('p','Local AI phishing index: '+result.localAI.phishing.score+'/100 (estimate, not a confirmed threat) / स्थानीय AI को अनुमान, निश्चित खतरा होइन');
    add('h3','4. Safer next step / सुरक्षित विकल्प');
    const advice='Cancel and open the official app or website independently. Never share an OTP with another person.';
    const nepali='रद्द गर्नुहोस् र आधिकारिक एप वा वेबसाइट आफैं खोल्नुहोस्। ओटीपी अरूलाई नदिनुहोस्।';
    add('p',advice+' / '+nepali);add('p','The declared destination may differ from requests made by page scripts.');
    function btn(txt,fn,primary=false){const b=add('button',txt,primary?'primary':'');b.type='button';b.addEventListener('click',fn);return b;}
    function close(){host.remove();changed.forEach(({el,old})=>{el.style.setProperty('outline',old[0],old[1]);el.style.setProperty('outline-offset',old[2],old[3]);});active=null;}
    const cancel=btn('Cancel / रद्द',()=>{log(info,'cancelled');close();previous?.focus();},true);
    btn('Show fields / विवरण देखाउनुहोस्',()=>fields[0]?.el.scrollIntoView({block:'center',behavior:'smooth'}));
    btn('🔊 English',()=>speak('Submission paused. '+result.reasons.map(r=>r.en).join('. ')+'. '+advice,'en-US'));btn('🔊 नेपाली',()=>speak('फारम रोकिएको छ। '+result.reasons.map(r=>r.ne).join('। ')+'। '+nepali,'ne-NP'));
    btn('Proceed anyway / जारी राख्नुहोस्',()=>{
      if(!form.isConnected)return close();
      const current=inspect(form,submitter);
      if(current.signature!==info.signature){close();show(current);return;}
      log(info,'continued');close();approvals.set(form,info.signature);
      try{HTMLFormElement.prototype.requestSubmit.call(form,submitter?.form===form?submitter:undefined);}finally{approvals.delete(form);}
    });
    panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();cancel.click();}});
    shadow.append(style,panel);document.documentElement.append(host);active={close};cancel.focus();
  }
  function speak(text,lang){ try{const u=new SpeechSynthesisUtterance(text);u.lang=lang;const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith(lang.slice(0,2)));if(!voice)return;u.voice=voice;speechSynthesis.cancel();speechSynthesis.speak(u);}catch{} }
  // Delegated capture works with dynamically inserted forms without a DOM observer.
  window.addEventListener('submit',e=>{
    if(!enabled||!(e.target instanceof HTMLFormElement))return;
    const info=inspect(e.target,e.submitter);
    if(approvals.get(e.target)===info.signature){approvals.delete(e.target);return;}
    if(!info.result.shouldPause)return;
    e.preventDefault();e.stopImmediatePropagation();intercepted++;show(info);
  },true);
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m.type==='TOGGLE_INTERCEPT'){enabled=!!m.enabled;reply({enabled});}
    if(m.type==='GET_INTERCEPT_STATUS')reply({enabled,intercepted});
  });
})();
