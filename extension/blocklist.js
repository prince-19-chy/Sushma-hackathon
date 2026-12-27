'use strict';
const $=id=>document.getElementById(id);
async function send(type,domain){
  const result=await chrome.runtime.sendMessage({type,domain});
  if(!result?.success)throw Error(result?.error||'Blocklist unavailable.');
  $('list').replaceChildren();
  for(const item of result.domains){
    const li=document.createElement('li'),name=document.createElement('span'),button=document.createElement('button');
    name.textContent=item;button.type='button';button.className='secondary';button.textContent='Unblock';
    button.addEventListener('click',()=>{if(confirm('Remove '+item+' from the blocklist? This does not verify its safety.'))run('BLOCK_REMOVE',item);});
    li.append(name,button);$('list').append(li);
  }
  $('status').textContent=result.domains.length?result.domains.length+' blocked domains':'No domains blocked';
}
async function run(type,domain){
  try{await send(type,domain);return true;}catch(e){$('status').textContent=e.message;return false;}
}
$('add').addEventListener('submit',async e=>{e.preventDefault();if(await run('BLOCK_ADD',$('domain').value))$('domain').value='';});
$('reset').addEventListener('click',()=>{if(confirm('Replace your blocklist with the default list?'))run('BLOCK_RESET');});
run('BLOCK_LIST');
