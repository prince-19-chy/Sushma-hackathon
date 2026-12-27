const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),test=require('node:test');
const source=fs.readFileSync('content.js','utf8');
function tab(opt={}){
 let now=0,queue=[],serial=0,visible=false,events={},voice=0,scans=0,warnings=0,panel,listener;
 const node=()=>({append(){},setAttribute(){},attachShadow:node,appendChild(){visible=true},remove(){visible=false}});
 const ctx={location:{hostname:opt.host||'shop.example',href:'https://shop.example/'},document:{createElement(tag){const n=node();if(tag==='section')panel=n;return n},documentElement:node(),getElementById:()=>null,addEventListener(k,f){events[k]=f}},addEventListener(k,f){events[k]=f},setTimeout(fn,t){queue.push({id:++serial,fn,at:now+t});return serial},clearTimeout(id){queue=queue.filter(e=>e.id!==id)},SHIVAXContextAnalyzer:{collectContext:()=>({})},SHIVAXIntentEngine:{analyzeContext(){scans++;if(opt.error)throw Error();return {risk:{level:opt.level||'low'},authorization:{serious:!!opt.serious},intentAnalysis:{},manipulation:{categories:[]}}}},SHIVAXInterventionUI:{isOpen:()=>!!opt.open,showPageWarning(){warnings++}},chrome:{runtime:{onMessage:{addListener(f){listener=f}},sendMessage(m,cb){if(m.type==='PAGE_CONTEXT_SCAN'&&!opt.missing)cb({success:true,risk:{level:opt.bg||opt.level||'low'}});if(m.type==='SPEAK_SCAN_REPORT')voice++}},storage:{local:{get(o,cb){cb({...o,...opt})}},onChanged:{addListener(){}}}}};
 ctx.window=ctx;vm.runInNewContext(source,ctx);
 return {until(t){while(queue.some(e=>e.at<=t)){queue.sort((a,b)=>a.at-b.at);let e=queue.shift();now=e.at;e.fn()}now=t;return {visible,done:panel?.className==='done',voice,scans,warnings}},hide(){ctx.document.hidden=true;events.visibilitychange()},go(){ctx.location.href+='other'},warn(){listener({type:'TAB_STATE_UPDATE',payload:{risk:{level:'high'},url:ctx.location.href}})}};
}
test('automatic full three seconds and exactly one report',()=>{const x=tab();assert(x.until(0).visible);assert.deepEqual(x.until(2999),{visible:true,done:false,voice:0,scans:1,warnings:0});assert.deepEqual(x.until(3000),{visible:true,done:true,voice:1,scans:2,warnings:0});assert.equal(x.until(6250).visible,false);assert.equal(x.until(30000).voice,1)});
for(const host of ['facebook.com','google.com','www.google.com.np','youtube.com','youtu.be','m.tiktok.com','snapchat.com'])test('quiet '+host,()=>{let t=tab({host});assert(!t.until(0).visible);assert.equal(t.until(5000).scans,1);assert.equal(t.until(5000).voice,0)});
for(const host of ['fakegoogle.com','google.com.example.org']) test(host,()=>assert.equal(tab({host}).until(3000).voice,1));
for(const o of [{level:'caution'},{level:'high'},{level:'critical'},{bg:'high'},{error:true},{missing:true},{serious:true},{open:true},{autoProtect:false},{showAlerts:false}])test(JSON.stringify(o),()=>{const x=tab(o);assert.equal(x.until(5000).voice,0);assert(!x.until(5000).visible)});
test('mute',()=>{let x=tab({voiceMuted:true}).until(3000);assert(x.done);assert.equal(x.voice,0)});
for(const action of ['hide','go','warn'])test(action,()=>{let x=tab();x.until(2500);x[action]();assert(!x.until(3000).visible);assert.equal(x.until(3000).voice,0)});
test('late risk',()=>{let o={},x=tab(o);x.until(2900);o.level='high';assert(x.until(3000).warnings);assert.equal(x.until(3100).voice,0)});
async function worker(opts={}){
 const ev={addListener(){}},spoken=[],audio=[];let route;
 const chrome={action:{},webNavigation:{onCommitted:ev,onErrorOccurred:ev},tabs:{onActivated:ev,onRemoved:ev},storage:{onChanged:ev,local:{get(d,cb){cb({...d,...opts})}}},runtime:{onMessage:{addListener(f){route=f}},onInstalled:ev,id:'test',getURL:s=>s,getContexts:async()=>[],sendMessage:async m=>audio.push(m.type)},offscreen:{createDocument:async()=>{}},tts:{getVoices:async()=>opts.none?[]:[{lang:opts.language==='ne'?'ne-NP':'en-US',remote:opts.remote,voiceName:'test'}],speak:async(t,o)=>{spoken.push(t);if(opts.fail)o.onEvent({type:'error'})},stop(){}}};
 const ctx={chrome,importScripts(){},URL,console,SHIVAXCloudConfig:{},SHIVAXCloud:{create:()=>({handle:async()=>({})})}};vm.runInNewContext(fs.readFileSync('background.js','utf8')+";tabStates[4]={url:'https://x.example',pageSummary:{},risk:{level:'low'}}",ctx);
 const sender={id:'test',url:'https://x.example',frameId:0,tab:{active:!opts.inactive,id:4}};
 for(let n=0;n<2;n++) await new Promise(resolve=>route({type:'SPEAK_SCAN_REPORT'},sender,resolve));
 await new Promise(resolve=>setImmediate(resolve));return {spoken,audio}
}
test('English TTS and dedup',async()=>assert.deepEqual((await worker()).spoken,['Safe browsing is active. No obvious threats detected.']));
test('Nepali TTS',async()=>assert.match((await worker({language:'ne'})).spoken[0],/सुरक्षित/));
for(const opt of [{none:true},{remote:true},{fail:true}])test('fallback '+JSON.stringify(opt),async()=>assert.deepEqual((await worker(opt)).audio,['PLAY_CHECKED_AUDIO']));
for(const opt of [{voiceMuted:true},{inactive:true}])test('silent '+JSON.stringify(opt),async()=>assert.deepEqual(await worker(opt),{spoken:[],audio:[]}));
