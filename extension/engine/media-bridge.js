// ISOLATED world: relay fixed, non-secret flags and display on-page notifications.
(() => {
  'use strict';
  let last='00';
  window.addEventListener('message',event=>{
    if(event.source!==window || event.origin!==location.origin) return;
    const data=event.data;
    if(!data || data.source!=='SHIVAX_MEDIA_V1' || data.phase!=='state' ||
      typeof data.camera!=='boolean' || typeof data.mic!=='boolean')return;
    const key=Number(data.camera)+''+Number(data.mic);
    if(key===last)return;
    last=key;
    try {chrome.runtime.sendMessage({type:'MEDIA_ACTIVITY',camera:data.camera,mic:data.mic}).catch(()=>{});}catch(_){}
  });
  if(window!==window.top)return;
  let host, timer;
  function show(message) {
    const {camera,mic,language}=message;
    if(typeof camera!=='boolean'||typeof mic!=='boolean')return;
    const ne=language==='ne';
    const active=camera||mic;
    const name=ne?(camera&&mic?'क्यामेरा र माइक्रोफोन':camera?'क्यामेरा':'माइक्रोफोन'):(camera&&mic?'Camera and microphone':camera?'Camera':'Microphone');
    if(host)host.remove();
    clearTimeout(timer);
    host=document.createElement('div');
    host.style.cssText='all:initial;position:fixed;bottom:22px;right:22px;z-index:2147483647;width:min(330px,calc(100vw - 44px));';
    const shadow=host.attachShadow({mode:'closed'});
    const card=document.createElement('section');
    card.style.cssText='font:14px/1.45 system-ui,sans-serif;color:#172b3e;background:#fff;border:1px solid #d9e4ec;border-left:4px solid '+(active?'#c47c14':'#0f9d76')+';border-radius:14px;padding:16px;box-shadow:0 8px 32px #15283c33;';
    card.setAttribute('role','status');card.setAttribute('aria-live','polite');
    const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label',ne?'बन्द गर्नुहोस्':'Dismiss');close.style.cssText='float:right;cursor:pointer;background:#f2f5f8;border:0;border-radius:6px;font-size:20px;color:#34445a;padding:0 7px;';close.onclick=()=>host?.remove();
    const label=document.createElement('div');label.style.cssText='font-size:11px;font-weight:800;letter-spacing:1px;color:#547087';label.textContent='SHIVAX · DEVICE PRIVACY';
    const headline=document.createElement('strong');headline.style.cssText='font-size:17px;display:block;margin:7px 0';headline.textContent=active?(ne?name+' सक्रिय छ।':name+(camera&&mic?' are on':' is on')):(ne?'मिडिया पहुँच समाप्त भयो।':'Media access ended');
    const description=document.createElement('div');description.style.cssText='color:#53667a;font-size:13px';description.textContent=active?(ne?'वेबसाइटले मिडिया स्ट्रिम प्रयोग गरिरहेको देखियो। अपेक्षित नभए ब्राउजरको अनुमति जाँच्नुहोस्।':'A website media stream was observed. If unexpected, review the browser’s camera and microphone permissions.'):(ne?'सक्रिय स्ट्रिम अब देखिएन।':'No active media stream is currently observed.');
    card.append(close,label,headline,description);shadow.append(card);
    (document.documentElement||document.body)?.append(host);
    timer=setTimeout(()=>host?.remove(),9000);
  }
  chrome.runtime.onMessage.addListener((message,sender)=>{
    if(sender.id===chrome.runtime.id&&!sender.tab&&message?.type==='MEDIA_TOAST')show(message);
  });
})();
