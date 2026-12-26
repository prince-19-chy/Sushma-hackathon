const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.join(__dirname,'..','extension');
const source = file => fs.readFileSync(path.join(dir,file),'utf8');
require('../extension/engine.js');
const E = globalThis.ShivaxEngine;
const clean = {urgency:false,countdown:false,password:false,otp:false,externalAction:false};
const website = 'https://example.com/';
const level = (url,page=clean) => E.classify(url,page).level;
test('manifest has valid MV3 entries and minimal permissions, all paths exist', () => {
  const m=JSON.parse(source('manifest.json'));
  assert.equal(m.manifest_version,3);
  assert.deepEqual(m.permissions.sort(),['activeTab','scripting','storage']);
  assert.equal(m.host_permissions,undefined);
  for (const file of [m.action.default_popup,m.background.service_worker,...Object.values(m.icons)]) assert.ok(fs.existsSync(path.join(dir,file)));
  for(const file of ['popup.js','popup.css','content.js','engine.js']) assert.ok(fs.existsSync(path.join(dir,file)));
  assert.ok(!source('popup.html').includes('onclick='));
});
test('normal website and password/OTP alone are low concern', () => {
  assert.equal(level(website),'low');
  assert.equal(level('https://esewa.com.np/login',{...clean,password:true,otp:true}),'low');
  assert.deepEqual(E.classify(website,{...clean,password:true}).findings,[]);
});
test('domain lookalikes, deceptive structure, root extraction', () => {
  assert.equal(E.rootDomain('login.esewa.com.np'),'esewa.com.np');
  assert.equal(level('https://esewaa.com/'),'caution');
  assert.ok(E.urlSignals('https://esewa.example.com/').includes('lookalike'));
  assert.ok(!E.urlSignals('https://login.esewa.com.np/').includes('lookalike'));
  assert.ok(E.urlSignals('https://a.b.c.example.com/').includes('subdomains'));
  assert.ok(E.urlSignals('https://example.com/account/verify').includes('sensitivePath'));
});
test('cross-domain URL redirect is evidence, not automatically high risk', () => {
  assert.equal(level('https://example.com/?next=https%3A%2F%2Fexample.org'),'caution');
  assert.ok(!E.urlSignals('https://example.com/?next=https%3A%2F%2Fwww.example.com').includes('redirect'));
});
test('multiple independent strong signals can be high risk', () => {
  const result=E.classify('https://esewaa.com/',{...clean,urgency:true,countdown:true,otp:true});
  assert.equal(result.level,'high');
  assert.ok(result.findings.includes('credentials'));
  assert.equal(level(website,{...clean,urgency:true,countdown:true}),'caution');
});
test('unsupported URL and incomplete inspection are not declared safe or fraudulent', () => {
  for(const url of ['chrome://extensions','file:///tmp/a','javascript:alert(1)','not a url',undefined]) assert.equal(E.supported(url),false);
  assert.equal(level(website,null),'incomplete');
  assert.equal(level(website,{urgency:true}),'incomplete');
  assert.equal(level('https://esewaa.com/',null),'caution');
});
function pageScan({text='',inputs=[],links=[]}={}) {
  const document={body:{innerText:text},querySelectorAll:selector=>selector==='input'?inputs:links};
  return JSON.parse(JSON.stringify(vm.runInNewContext(source('content.js'),{
    document, URL, location:new URL(website), getComputedStyle:()=>({display:'block',visibility:'visible'})
  })));
}
const field=(type,attrs={})=>({type,getAttribute:k=>attrs[k],getClientRects:()=>[{}],get value(){throw Error('form value must never be read');}});
const link=(href,innerText)=>({href,innerText,getClientRects:()=>[{}]});
test('content script detects pressure, countdown, field metadata and external action without reading any values', () => {
  assert.deepEqual(pageScan({text:'Immediate action required. Offer ends in 04:59. Time remaining.',inputs:[field('password'),field('text',{autocomplete:'one-time-code'})],links:[link('https://example.org/','Verify now')]}),
    {urgency:true,countdown:true,password:true,otp:true,externalAction:true});
});
test('normal external links, login, and time of day are not adverse evidence', () => {
  const page=pageScan({text:'Meeting at 12:30',inputs:[field('password')],links:[link('https://example.org/','Read more')]});
  assert.deepEqual(page,{...clean,password:true});
  assert.equal(level(website,page),'low');
});
function worker({url=website,inject=async()=>[{result:clean}]}={}) {
  const mem={}; let tab={id:9,url,active:true}; let listener,changed,removed; let calls=0;
  const chrome={
    runtime:{id:'test',getURL:f=>'chrome-extension://test/'+f,onMessage:{addListener:f=>listener=f}},
    tabs:{get:async()=>({...tab}),onUpdated:{addListener:f=>changed=f},onRemoved:{addListener:f=>removed=f}},
    scripting:{executeScript:async()=>{calls++;return inject();}},
    storage:{session:{get:async k=>({[k]:mem[k]}),set:async o=>Object.assign(mem,o),remove:async k=>delete mem[k]}}
  };
  const context=vm.createContext({chrome,URL,console,Date});
  context.importScripts=f=>vm.runInContext(source(f),context);
  vm.runInContext(source('background.js'),context);
  const sender={id:'test',url:chrome.runtime.getURL('popup.html')};
  return {mem,calls:()=>calls,send:(type,s=sender)=>new Promise(resolve=>{
    if(listener({type,tabId:9},s,resolve)!==true) resolve('rejected');
  }),navigate:u=>{tab.url=u;changed(9,{url:u,status:'loading'});},remove:()=>removed(9)};
}
test('worker validates messages, scans once, persists only flags/domain/time, and reloads latest',async()=>{
  const w=worker();
  assert.equal(await w.send('scan',{id:'test',url:'https://example.com/'}),'rejected');
  const [a,b]=await Promise.all([w.send('scan'),w.send('scan')]);
  assert.equal(a.ok,true); assert.equal(b.ok,true); assert.equal(w.calls(),1);
  assert.equal(a.result.level,'low'); assert.equal(a.result.domain,'example.com');
  assert.deepEqual(Object.keys(w.mem.latestScan).sort(),['domain','findings','level','pageChecked','scannedAt','tabId']);
  assert.deepEqual((await w.send('latest')).result,a.result);
  w.navigate('https://example.com/other');
  assert.equal((await w.send('latest')).result,null);
});
test('worker recovers from script failure with URL-only result and rejects internal pages',async()=>{
  const w=worker({inject:async()=>{throw Error('access denied');}});
  assert.equal((await w.send('scan')).result.level,'incomplete');
  const restricted=worker({url:'chrome://extensions/'});
  assert.equal((await restricted.send('scan')).ok,false);
});
test('worker refuses stale results when navigation happens during a scan',async()=>{
  let release;
  const w=worker({inject:()=>new Promise(resolve=>release=()=>resolve([{result:clean}]))});
  const job=w.send('scan');
  await new Promise(resolve=>setImmediate(resolve));
  w.navigate('https://example.org/');
  release();
  assert.equal((await job).error,'page_changed');
  assert.equal(w.mem.latestScan,undefined);
});
class Element {
  constructor(){this.hidden=false;this.disabled=false;this.textContent='';this.dataset={};this.handlers={};this.children=[];}
  addEventListener(k,f){this.handlers[k]=f;}
  setAttribute(k,v){this[k]=v;}
  replaceChildren(){this.children=[];}
  append(e){this.children.push(e);}
  click(){return this.handlers.click?.();}
}
async function popup({url=website,latest=null,scan=null}={}) {
  const ids=[...source('popup.html').matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  const nodes=Object.fromEntries(ids.map(id=>[id,new Element()]));
  const translations=[...source('popup.html').matchAll(/data-i="([^"]+)"/g)].map(m=>Object.assign(new Element(),{dataset:{i:m[1]}}));
  let chosen='en', scanCalls=0;
  const document={documentElement:{},getElementById:id=>nodes[id],querySelectorAll:()=>translations,createElement:()=>new Element()};
  const chrome={tabs:{query:async()=>[{id:9,url}]},storage:{local:{get:async()=>({language:chosen}),set:async o=>{chosen=o.language;}}},runtime:{sendMessage:async m=>{
    if(m.type==='latest')return {ok:true,result:latest};
    scanCalls++;return scan?scan():{ok:true,result:{...E.classify(url,clean),tabId:9,domain:new URL(url).hostname,scannedAt:Date.now()}};
  }}};
  vm.runInNewContext(source('popup.js'),{document,chrome,URL,console});
  await new Promise(resolve=>setImmediate(resolve));
  return {nodes,document,chosen:()=>chosen,scanCalls:()=>scanCalls};
}
test('popup identifies active website, shows scanning, prevents repeats and renders a real result',async()=>{
  let release;
  const p=await popup({scan:()=>new Promise(resolve=>release=()=>resolve({ok:true,result:{...E.classify(website,clean),tabId:9,domain:'example.com'}}))});
  assert.equal(p.nodes.domain.textContent,'example.com');
  assert.equal(p.nodes.scan.disabled,false);
  const click=p.nodes.scan.click();
  assert.equal(p.nodes.scan.disabled,true);
  assert.equal(p.nodes.spinner.hidden,false);
  p.nodes.scan.click();
  assert.equal(p.scanCalls(),1);
  release();await click;
  assert.equal(p.nodes['result-title'].textContent,'No obvious warning signs detected.');
  assert.equal(p.nodes.result.hidden,false);
  p.nodes.ne.click();
  assert.equal(p.document.documentElement.lang,'ne');
  assert.match(p.nodes['result-title'].textContent,/चेतावनी/);
  assert.equal(p.chosen(),'ne');
});
test('popup unsupported page, malformed result and explicit fallback',async()=>{
  const a=await popup({url:'chrome://settings/'});
  assert.equal(a.nodes.scan.disabled,true);
  assert.match(a.nodes['site-status'].textContent,/cannot be scanned/);
  const b=await popup({scan:async()=>({ok:true,result:{fake:true}})});
  await b.nodes.scan.click();
  assert.equal(b.nodes.result.hidden,true);
  assert.match(b.nodes.feedback.textContent,/could not finish/);
  const c=await popup({latest:{...E.classify(website,null),domain:'example.com',tabId:9}});
  assert.equal(c.nodes['result-title'].textContent,'Unable to complete some checks.');
  assert.match(c.nodes.coverage.textContent,/URL checks only/);
});
test('popup shows at most three findings with an honest remaining count',async()=>{
  const result={level:'high',pageChecked:true,findings:['lookalike','urgency','credentials','countdown'],domain:'example.com',tabId:9};
  const p=await popup({latest:result});
  assert.equal(p.nodes.findings.children.length,3);
  assert.match(p.nodes.more.textContent,/\+1 additional finding/);
});
