(() => {
  const list=document.getElementById('replay-history');
  const clear=document.getElementById('clear-replay');
  async function render(){
    const {shivaxReplayHistory=[]}=await chrome.storage.local.get('shivaxReplayHistory');
    list.replaceChildren();
    if(!shivaxReplayHistory.length){list.textContent='No replay decisions yet.';return;}
    for(const r of shivaxReplayHistory){
      const item=document.createElement('div');item.className='history-item';
      item.textContent=new Date(r.timestamp).toLocaleString()+' · '+r.destination+' · '+r.score+'/100 · '+r.decision+' · '+r.types.join(', ');
      list.append(item);
    }
  }
  clear.addEventListener('click',async()=>{await chrome.storage.local.remove('shivaxReplayHistory');render();});
  chrome.storage.onChanged.addListener(c=>{if(c.shivaxReplayHistory)render();});
  render();
})();
