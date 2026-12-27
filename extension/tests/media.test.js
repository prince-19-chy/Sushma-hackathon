const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function monitor(){
 const events=[]; let calls=0,intervals=0;
 class Track{constructor(kind){this.kind=kind;this.readyState='live';this.events={};}addEventListener(k,f){this.events[k]=f}stop(){this.readyState='ended'}clone(){return new Track(this.kind)}end(){this.stop();this.events.ended?.()}}
 class Devices{getUserMedia(arg){calls++;return arg}}
 const ctx={MediaDevices:Devices,MediaStreamTrack:Track,window:{postMessage:m=>events.push([m.camera,m.mic])},setInterval(){return ++intervals},clearInterval(){}};
 vm.runInNewContext(fs.readFileSync('engine/media-monitor.js','utf8'),ctx);
 return {events,Track,device:new Devices(),calls:()=>calls};
}
test('passive media observation: no capture request, unchanged promise, stop and end',async()=>{
 const a=monitor();assert.equal(a.calls(),0);
 const camera=new a.Track('video'),mic=new a.Track('audio');
 const pending=Promise.resolve({getTracks:()=>[camera,mic]});
 assert.equal(a.device.getUserMedia(pending),pending);
 await pending;await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(a.events,[[true,true]]);assert.equal(a.calls(),1);
 camera.stop();assert.deepEqual(a.events,[[true,true],[false,true]]);
 mic.end();assert.deepEqual(a.events,[[true,true],[false,true],[false,false]]);
});
test('denied permission never reports active',async()=>{const a=monitor(),p=Promise.reject(Error('Denied'));assert.equal(a.device.getUserMedia(p),p);await p.catch(()=>{});assert.deepEqual(a.events,[])});
test('cloned microphone stream remains active until last track stops',async()=>{const a=monitor(),mic=new a.Track('audio');await a.device.getUserMedia(Promise.resolve({getTracks:()=>[mic]}));await new Promise(resolve=>setImmediate(resolve));const clone=mic.clone();mic.stop();assert.deepEqual(a.events,[[false,true]]);clone.stop();assert.deepEqual(a.events,[[false,true],[false,false]])});
async function worker({mute=false,noVoice=false,language='en'}={}){
 const ev={addListener(){}},spoken=[],audio=[],toasts=[];let route;
 const chrome={action:{},webNavigation:{onCommitted:ev,onErrorOccurred:ev},tabs:{onActivated:ev,onRemoved:ev,sendMessage:async(id,m)=>toasts.push(m)},storage:{onChanged:ev,local:{get(d,cb){cb({...d,voiceMuted:mute,language})}}},runtime:{onMessage:{addListener(f){route=f}},onInstalled:ev,id:'test',getURL:s=>'chrome-extension://test/'+s,getContexts:async()=>[],sendMessage:async m=>audio.push(m)},offscreen:{createDocument:async()=>{}},tts:{getVoices:async()=>noVoice?[]:[{lang:language==='ne'?'ne-NP':'en-US',voiceName:'local'}],speak:async(t,o)=>{spoken.push(t);o.onEvent({type:'end'})},stop(){}},declarativeNetRequest:{getDynamicRules:async()=>[{id:31000,action:{redirect:{url:'chrome-extension://test/blocked.html?domain=hack.com'}}}]}};
 vm.runInNewContext(fs.readFileSync('background.js','utf8'),{chrome,importScripts(){},URL,console,setTimeout:()=>1,clearTimeout(){},SHIVAXCloudConfig:{},SHIVAXCloud:{create:()=>({})}});
 const sender={id:'test',url:'https://demo.example',frameId:0,tab:{active:true,id:4}};
 const send=(m,s=sender)=>new Promise(resolve=>route(m,s,resolve));
 return {send,sender,spoken,audio,toasts};
}
test('camera, mic and combined warnings with frame aggregation',async()=>{const w=await worker();await w.send({type:'MEDIA_ACTIVITY',camera:true,mic:false});await w.send({type:'MEDIA_ACTIVITY',camera:false,mic:true},{...w.sender,frameId:2});assert.match(w.spoken[0],/camera is on/);assert.match(w.spoken[1],/camera and microphone are on/);assert.equal(w.toasts.length,2);await w.send({type:'MEDIA_ACTIVITY',camera:true,mic:false});assert.equal(w.spoken.length,2);});
test('muted still shows toast, no voice',async()=>{const w=await worker({mute:true});await w.send({type:'MEDIA_ACTIVITY',camera:false,mic:true});assert.equal(w.toasts.length,1);assert.equal(w.spoken.length,0);});
test('English fallback when device voice missing',async()=>{const w=await worker({noVoice:true});await w.send({type:'MEDIA_ACTIVITY',camera:false,mic:true});assert.equal(w.audio[0].kind,'mic');assert.equal(w.audio[0].type,'PLAY_ALERT_AUDIO');});
test('blocked voice requires verified rule and extension warning URL',async()=>{const w=await worker();await w.send({type:'SPEAK_BLOCKED'});assert.equal(w.spoken.length,0);await w.send({type:'SPEAK_BLOCKED'},{...w.sender,url:'chrome-extension://test/blocked.html?domain=not-listed.com'});assert.equal(w.spoken.length,0);await w.send({type:'SPEAK_BLOCKED'},{...w.sender,url:'chrome-extension://test/blocked.html?domain=hack.com'});assert.match(w.spoken[0],/blocked this website/);});
test('Nepali voice where local voice exists',async()=>{const w=await worker({language:'ne'});await w.send({type:'MEDIA_ACTIVITY',camera:true,mic:false});assert.match(w.spoken[0],/क्यामेरा/);});
