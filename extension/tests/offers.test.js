const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {loadEngine,baseContext} = require('./helpers/load-engine');
const E = loadEngine();
test('coupon and subscription purposes are recognized; payment can match a real subscription',()=>{
  for (const [title,id] of [['Redeem your free coupon','claim_prize'],['Buy discounted premium subscription','buy_subscription']]) {
    const context=baseContext({title,headings:[title],textSample:title,sensitiveCategories:['otp']});
    const result=E.SHIVAXIntentEngine.analyzeContext(context,{otpPurposeId:'password_reset'});
    assert.equal(result.intentAnalysis.intent.expectedId,id);
    assert.equal(result.authorization.verdict,'critical');
  }
  assert.equal(E.SHIVAXAuthorization.evaluateOtp('buy_subscription','payment').verdict,'ok');
  assert.equal(E.SHIVAXAuthorization.evaluateOtp('buy_subscription','device_registration').verdict,'critical');
});
test('critical mismatch stays blocked even after review delay',()=>{
  const ui=E.SHIVAXInterventionUI;
  ui._state={mode:'submit',pauseUntil:Date.now()-100,overrideChecked:true,
    analysis:{intentAnalysis:{authorization:{otp:{established:true,verdict:'critical'}}}}};
  assert.equal(ui._canApprove(),false);
  ui._state=null;
});
test('declared destination checks catch suspicious links and avoid ordinary navigation',()=>{
  const S=E.SHIVAXScanner;
  assert.equal(S.assessLink('https://shop.example','https://verify-wallet.xyz/otp','Claim coupon',{level:'low'}).hostname,'verify-wallet.xyz');
  assert.equal(S.assessLink('https://shop.example','https://google.com@evil.example/','details',{level:'low'}).hostname,'evil.example');
  assert.equal(S.assessLink('https://shop.example','/help','Claim offer',{level:'high'}),null);
  assert.equal(S.assessLink('https://shop.example','https://google.com/','Read article',{level:'low'}),null);
});
test('RDAP age is an additive signal only; unavailable has no age score',()=>{
  const S=E.SHIVAXScanner;
  const base={url:'https://example.org/'};
  const none=S.getRiskScore(base);
  const unavailable=S.getRiskScore({...base,registration:{status:'unavailable'}});
  const young=S.getRiskScore({...base,registration:{status:'available',ageDays:2}});
  assert.equal(none.score,unavailable.score);
  assert(young.awardedIndicators.some(x=>x.id==='young_domain'));
  assert(young.score<60);
});
function domainModule(mockFetch){
  const storage={learnSites:true,domainLookup:true};
  const sandbox={Date,URL,AbortSignal,fetch:mockFetch,chrome:{storage:{local:{
    get:async defaults=>({...defaults,...storage}),set:async patch=>Object.assign(storage,patch)
  }}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../engine/domain-intel.js'),'utf8')+';this.intel=SHIVAXDomainIntel',sandbox);
  return {intel:sandbox.intel,storage};
}
test('visits must be repeated, spaced and exact-host; no network call',async()=>{
  const {intel,storage}=domainModule(()=>{throw Error('unexpected network')});
  const t=Date.now(),gap=31*60000;
  for(let i=0;i<3;i++)assert.equal(await intel.remember('shop.example',t+i*gap),false);
  assert(await intel.remember('shop.example',t+3*gap));
  assert.equal(await intel.remember('shop.example.evil',t+3*gap),false);
  storage.learnSites=false;
  assert.equal(await intel.remember('shop.example',t+4*gap),false);
});
test('lookup extracts data, validates returned domain, caches, skips reserved domains',async()=>{
  let calls=0;
  const {intel}=domainModule(async url=>{
    calls++;
    assert.equal(url,'https://rdap.org/domain/example.org');
    return {ok:true,url:'https://registry.example/rdap/domain/example.org',json:async()=>({
      ldhName:'example.org',events:[{eventAction:'registration',eventDate:'2020-01-01T00:00:00Z'}],
      entities:[{roles:['registrar'],vcardArray:['vcard',[['fn',{},'text','Example registrar']]]}]
    })};
  });
  const result=await intel.lookup('example.org');
  assert.equal(result.status,'available');assert.equal(result.registrar,'Example registrar');
  assert.equal((await intel.lookup('example.org')).status,'available');
  assert.equal((await intel.lookup('private.test')).status,'unavailable');
  assert.equal(calls,1);
});
