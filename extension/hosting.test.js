const assert=require('node:assert/strict');
const test=require('node:test');
const {inspectUrl,resolvePublicIPv4}=require('./middleware/validate');
const {requestOnce}=require('./services/net');
const {analyzeRedirects}=require('./services/redirects');
const {inspectTls}=require('./services/tls');
const {createApp}=require('./server');
test('blocked private destinations, non-default ports and embedded credentials',async()=>{
 for(const u of ['http://localhost/','https://127.0.0.1/','http://169.254.169.254/','https://[::1]/','https://example.com:8443/','https://user:password@example.com/','https://metadata.google.internal/']){
  assert.equal((await inspectUrl(u,{skipDnsCheck:true})).ok,false,u);
  await assert.rejects(()=>requestOnce(u,{timeoutMs:100}));
 }
});
test('DNS responses must contain only public IPv4; selected IP is pinned',async()=>{
 await assert.rejects(()=>resolvePublicIPv4('example.com',100,async()=>['93.184.216.34','127.0.0.1']));
 await assert.rejects(()=>resolvePublicIPv4('example.com',100,async()=>['10.0.0.1']));
 assert.equal(await resolvePublicIPv4('example.com',100,async()=>['93.184.216.34']),'93.184.216.34');
});
test('direct TLS/redirect probes cannot contact private destinations',async()=>{
 assert.equal((await inspectTls('127.0.0.1')).available,false);
 assert.equal((await analyzeRedirects('http://127.0.0.1/')).available,false);
});
test('health and keyless analysis aggregation, including bad request rejection',async()=>{
 const app=createApp({skipDnsCheck:true,services:{lookupRdap:async()=>({available:true,ageDays:100}),inspectTls:async()=>({available:true,valid:true}),analyzeRedirects:async()=>({available:true,hops:0})}});
 const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
 const base='http://127.0.0.1:'+srv.address().port;
 try{
  const health=await fetch(base+'/health');assert.equal(health.status,200);assert.equal((await health.json()).service,'shivax');
  const analyze=url=>fetch(base+'/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
  const res=await analyze('https://example.com/');assert.equal(res.status,200);const data=await res.json();assert.equal(data.rdap.available,true);assert.equal(data.tls.valid,true);assert.equal(data.safeBrowsing.available,false);
  assert.equal((await analyze('http://127.0.0.1/')).status,400);
  assert.equal((await (await analyze('https://example.com/')).json()).cached,true);
 }finally{await new Promise(r=>srv.close(r));}
});
