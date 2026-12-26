// One bounded, metadata-only main-frame snapshot; no user values or continuous polling.
(() => {
  const p={hasPasswordField:false,hasPaymentField:false,sensitiveFieldTypes:[],externalFormActions:[],urgencyLanguage:[],downloadPrompts:[],brandMismatch:null};
  const types=new Set(),origin=location.origin;
  let inspected=0;
  for(const form of Array.from(document.forms).slice(0,24)){
    for(const el of Array.from(form.elements).slice(0,64)){
      if(++inspected>160)break;
      if(!['INPUT','TEXTAREA','SELECT'].includes(el.tagName))continue;
      const type=ShivaxReplay.classify({type:el.type,autocomplete:el.autocomplete,text:[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),...Array.from(el.labels||[],l=>(l.textContent||'').slice(0,120))].join(' ').slice(0,400)});
      if(type)types.add(type);
    }
    try{if(new URL(form.action||location.href,document.baseURI).origin!==origin)p.externalFormActions.push({external:true});}catch{}
    if(inspected>160)break;
  }
  p.sensitiveFieldTypes=[...types];p.hasPasswordField=types.has('password');p.hasPaymentField=types.has('payment');
  for(const brand of Object.values(ShivaxConfig.BRANDS||{})){
    if(brand.keywords.some(k=>ShivaxUtils.hasWord(document.title,k))&&!brand.domains.some(d=>location.hostname===d||location.hostname.endsWith('.'+d))){p.brandMismatch={brand:brand.name};break;}
  }
  let text=(document.title||'').slice(0,200);
  // Bound DOM traversal to avoid continuous whole-page scans.
  if(document.body){
    let walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,count=0;
    while((n=walker.nextNode())&&count++<180&&text.length<5000){
      if(n.parentElement?.closest('script,style,noscript,textarea,select'))continue;
      text+=' '+(n.nodeValue||'').slice(0,160);
    }
  }
  for(const phrase of ['act now','urgent action','account suspended','verify immediately','तुरुन्त','खाता बन्द']){
    if(text.toLowerCase().includes(phrase))p.urgencyLanguage.push(phrase);
  }
  for(const phrase of ['download now','install required','update required','डाउनलोड गर्नुहोस्']){
    if(text.toLowerCase().includes(phrase))p.downloadPrompts.push(phrase);
  }
  async function send(){try{const r=await chrome.runtime.sendMessage({type:'SHIVAX_VOICE_PAGE',signals:p});if(!r?.ok)setTimeout(()=>chrome.runtime.sendMessage({type:'SHIVAX_VOICE_PAGE',signals:p}).catch(()=>{}),500);}catch{}}
  send();
})();
