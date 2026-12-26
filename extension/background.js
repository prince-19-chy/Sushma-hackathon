importScripts('engine.js');
const { supported, classify } = ShivaxEngine;
const running = new Map();
const revisions = new Map();
const resultKey = 'latestScan';
async function getTab(id) {
  if (!Number.isInteger(id)) throw Error('invalid_tab');
  const tab = await chrome.tabs.get(id);
  if (!tab.active || !supported(tab.url)) throw Error('unsupported');
  return tab;
}
async function scan(id) {
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    const tab = await getTab(id);
    const revision = revisions.get(id) || 0;
    let page = null;
    try {
      const results = await chrome.scripting.executeScript({target:{tabId:id}, files:['content.js']});
      page = results?.[0]?.result;
    } catch { /* Restricted page or revoked tab access: keep URL-only checks. */ }
    const current = await getTab(id);
    if (current.url !== tab.url || (revisions.get(id)||0) !== revision) throw Error('page_changed');
    const result = { ...classify(tab.url,page), domain:new URL(tab.url).hostname, tabId:id, scannedAt:Date.now() };
    await chrome.storage.session.set({[resultKey]:result});
    if ((revisions.get(id)||0) !== revision) {
      const stored = (await chrome.storage.session.get(resultKey))[resultKey];
      if (stored?.tabId === id && stored.scannedAt === result.scannedAt) await chrome.storage.session.remove(resultKey);
      throw Error('page_changed');
    }
    return result;
  })();
  running.set(id,job);
  try { return await job; } finally { running.delete(id); }
}
chrome.runtime.onMessage.addListener((message,sender,respond) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('popup.html') ||
      !message || !Number.isInteger(message.tabId) || !['scan','latest'].includes(message.type)) return;
  (async () => {
    const tab = await getTab(message.tabId);
    if (message.type === 'scan') return scan(tab.id);
    if (running.has(tab.id)) return running.get(tab.id);
    const result = (await chrome.storage.session.get(resultKey))[resultKey];
    return result?.tabId === tab.id && result.domain === new URL(tab.url).hostname ? result : null;
  })().then(result => respond({ok:true,result}), error => respond({ok:false,error:['unsupported','page_changed'].includes(error.message)?error.message:'unavailable'}));
  return true;
});
async function invalidate(id) {
  revisions.set(id,(revisions.get(id)||0)+1);
  const result = (await chrome.storage.session.get(resultKey))[resultKey];
  if (result?.tabId === id) await chrome.storage.session.remove(resultKey);
}
chrome.tabs.onUpdated.addListener((id,change) => {
  if (change.status === 'loading' || change.url) invalidate(id).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(id => {
  invalidate(id).catch(()=>{}).finally(()=>revisions.delete(id));
});
