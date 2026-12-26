(() => {
  const token=new URLSearchParams(location.search).get('token');
  const $=id=>document.getElementById(id);
  const msg=(type,extra={})=>chrome.runtime.sendMessage({type,token,...extra});
  let lang='en',busy=false,ready=false,recognition=null,timer=null,starting=false;
  const recognizer=window.SpeechRecognition||window.webkitSpeechRecognition;
  const language=()=>lang==='ne'?'ne-NP':'en-US';
  function canRecognize(){try{return !!recognizer&&'processLocally' in new recognizer();}catch{return false;}}
  function status(s){$('voice-status').textContent=s;}
  function enable(on){for(const id of ['back','continue','repeat','send'])$(id).disabled=!on;$('mic').disabled=!on||!canRecognize();}
  function finishListening(){
    clearTimeout(timer);timer=null;document.querySelector('.orb').classList.remove('listening');
    if(recognition){try{recognition.abort();}catch{}recognition=null;}
    $('mic').textContent=lang==='ne'?'🎙 आदेश सुन्नुहोस्':'🎙 Listen to my command';$('mic').disabled=!ready||busy||!canRecognize();
  }
  async function run(action,manual=true){
    if(!ready||busy)return;
    finishListening();
    if(!action)return status(lang==='ne'?'आदेश बुझिनँ। फेरि भन्नुहोस्।':'I did not recognize that command. Try “continue anyway”, “go back”, or “why blocked”.');
    busy=true;enable(false);
    try{
      const response=await msg('SHIVAX_VOICE_ACTION',{action,manual});
      if(!response?.ok){status(response?.error||'Command failed.');return;}
      if(action==='repeat')status(response.spoken?(lang==='ne'?'चेतावनी सुनाउँदैछु।':'Reading your warning.'):(lang==='ne'?'अफलाइन आवाज उपलब्ध छैन।':'No local voice is available in this language. Read the warning below.'));
      else{ready=false;status(lang==='ne'?'आदेश स्वीकार गरियो।':'Command accepted. Navigating…');}
    }catch{status('Could not reach SHIVAX. Try again.');}
    finally{busy=false;enable(ready);}
  }
  $('back').addEventListener('click',()=>run('back'));
  $('continue').addEventListener('click',()=>run('continue'));
  $('repeat').addEventListener('click',()=>run('repeat'));
  $('command-form').addEventListener('submit',e=>{e.preventDefault();const c=ShivaxVoice.command($('command').value);$('command').value='';run(c);});
  $('mic').addEventListener('click',async()=>{
    if(!ready||busy||starting)return;
    if(recognition){finishListening();status('Listening stopped.');return;}
    if(!recognizer)return status('This browser does not support offline speech recognition. Type a command instead.');
    let r;
    try{r=new recognizer();if(!('processLocally' in r))throw Error('Offline speech unavailable');r.processLocally=true;r.lang=language();r.continuous=false;r.interimResults=false;r.maxAlternatives=1;}
    catch{return status('On-device recognition is unavailable. Use the buttons or typed commands.');}
    // Stop TTS before listening, never listen to SHIVAX speaking its own commands.
    starting=true;$('mic').disabled=true;
    await msg('SHIVAX_VOICE_STOP').catch(()=>{});
    await new Promise(resolve=>setTimeout(resolve,350));
    starting=false;
    if(!ready||busy||recognition)return;
    recognition=r;$('mic').disabled=false;
    r.onstart=()=>{document.querySelector('.orb').classList.add('listening');$('mic').textContent='Stop listening';status(lang==='ne'?'सुन्दैछु…':'Listening locally…');};
    r.onresult=e=>{
      if(recognition!==r||busy)return;
      const transcript=e.results[e.resultIndex]?.[0]?.transcript||'';
      const action=ShivaxVoice.command(transcript);
      status(action?'Recognized command.':'Command not recognized.');
      run(action);
    };
    r.onerror=e=>{if(recognition!==r)return;finishListening();status('Offline recognition unavailable or microphone permission denied. Use typed commands or buttons.');if(e.error==='language-not-supported'||e.error==='service-not-allowed')$('pack').hidden=typeof recognizer.install!=='function';};
    r.onend=()=>{if(recognition===r){finishListening();status('Listening ended. Press Listen to try again.');}};
    try{r.start();timer=setTimeout(()=>{if(recognition===r){finishListening();status('Listening timed out.');}},12000);}catch{finishListening();status('Could not start offline recognition. Use the buttons.');}
  });
  $('pack').addEventListener('click',async()=>{
    if(!recognizer||typeof recognizer.install!=='function')return;
    try{if(confirm('Download the browser’s offline speech language pack? No microphone audio will be sent.')){
      status('Installing browser language pack…');
      const ok=await recognizer.install({langs:[language()],processLocally:true});
      status(ok?'Language pack installed. Press Listen.':'Offline language pack unavailable. Use typed commands.');
    }}catch{status('Language pack installation failed. Use typed commands.');}
  });
  window.addEventListener('pagehide',finishListening);
  msg('SHIVAX_VOICE_PENDING').then(async r=>{
    if(!r?.ok){status(r?.error||'Warning unavailable. Close this tab.');$('domain').textContent='Warning expired';return;}
    lang=r.lang==='ne'?'ne':'en';
    $('domain').textContent=r.domain;$('score').textContent=r.score+'/100';
    for(const reason of r.reasons||[]){const li=document.createElement('li');li.textContent=reason;$('reasons').append(li);}
    if(!$('reasons').children.length){const li=document.createElement('li');li.textContent=ShivaxVoice.text[lang].unavailable;$('reasons').append(li);}
    if(lang==='ne'){
      document.documentElement.lang='ne';document.querySelector('h1').textContent='सम्भावित खतरा देखियो';$('subtitle').textContent='SHIVAX ले पहुँच रोकिएको छ। जारी राख्नुअघि जोखिम समीक्षा गर्नुहोस्।';$('phrase').textContent='“जारी राख्नुहोस्”, “फर्कनुहोस्” वा “किन” भन्नुहोस्।';$('back').textContent='सुरक्षित ठाउँमा फर्कनुहोस्';$('continue').textContent='एक पटक जारी राख्नुहोस्';$('mic').textContent='🎙 आदेश सुन्नुहोस्';$('repeat').textContent='🔊 चेतावनी सुन्नुहोस्';
    }
    ready=true;enable(true);
    if(!canRecognize()){$('mic').disabled=true;status('Offline voice recognition is unsupported. Use the buttons or typed commands.');}
    else{$('pack').hidden=typeof recognizer.install!=='function';status('Ready. Press Listen to speak a command.');}
    await run('repeat',false);
  }).catch(()=>status('Unable to load this warning. Close this tab.'));
})();
