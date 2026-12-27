const test=require('node:test'),assert=require('node:assert/strict');
const guard=require('../engine/navigation-guard.js');
function mock(){
 let rules=[],store={};
 const api={runtime:{getURL:path=>'chrome-extension://abcdefghijklmnop/'+path},storage:{local:{get:async k=>({[k]:store[k]}),set:async data=>Object.assign(store,data)}},declarativeNetRequest:{getDynamicRules:async()=>structuredClone(rules),updateDynamicRules:async({removeRuleIds,addRules})=>{rules=rules.filter(r=>!removeRuleIds.includes(r.id)).concat(structuredClone(addRules));}}};
 return {api,rules:()=>rules,manager:guard.create(api)};
}
test('domain normalization and hostname boundary',()=>{
 assert.equal(guard.domainOf('HTTPS://Hack.com./some/path?q=1'),'hack.com');
 assert.equal(guard.domainOf('fakehack.com'),'fakehack.com');
 assert.equal(guard.matches('foo.hack.com','hack.com'),true);
 assert.equal(guard.matches('hack.com.evil.test','hack.com'),false);
 assert.equal(guard.matches('fakehack.com','hack.com'),false);
 for(const invalid of ['javascript:alert(1)','https://hack.com@evil.test','file:///hack.com','127.0.0.1','a b.com','localhost'])assert.equal(guard.domainOf(invalid),null);
});
test('default list installs persistent redirect rules to local page',async()=>{
 const m=mock(); const r=await m.manager.handle('BLOCK_INIT');
 assert.deepEqual(r.domains,guard.DEFAULTS.slice().sort());assert.equal(m.rules().length,3);
 for(const rule of m.rules()){assert.equal(rule.action.type,'redirect');assert.deepEqual(rule.condition.resourceTypes,['main_frame']);assert.match(rule.action.redirect.url,/^chrome-extension:\/\/abcdefghijklmnop\/blocked.html\?domain=/);assert.equal(rule.condition.requestDomains.length,1);}
});
test('adding concurrent domains retains both and duplicate is not added',async()=>{
 const m=mock();await Promise.all([m.manager.handle('BLOCK_ADD','one.test'),m.manager.handle('BLOCK_ADD','two.test')]);await m.manager.handle('BLOCK_ADD','https://one.test/');
 const {domains}=await m.manager.handle('BLOCK_LIST');
 assert.equal(domains.filter(d=>d==='one.test').length,1);assert.ok(domains.includes('two.test'));assert.ok(domains.includes('hack.com'));
});
test('removal persists across worker recreation and does not restore defaults',async()=>{
 const m=mock();await m.manager.handle('BLOCK_INIT');for(const d of guard.DEFAULTS)await m.manager.handle('BLOCK_REMOVE',d);
 const restarted=guard.create(m.api);assert.deepEqual((await restarted.handle('BLOCK_LIST')).domains,[]);
 assert.deepEqual((await restarted.handle('BLOCK_RESET')).domains,guard.DEFAULTS.slice().sort());
});
test('manifest grants DNR and exposes only warning html for redirection',()=>{
 const manifest=require('../manifest.json');assert.ok(manifest.permissions.includes('declarativeNetRequest'));assert.ok(manifest.web_accessible_resources.some(r=>r.resources.includes('blocked.html')));assert.ok(!manifest.web_accessible_resources.some(r=>r.resources.includes('blocklist.html')));
});
