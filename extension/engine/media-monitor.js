// MAIN world: observe website-initiated capture only; never request or record media.
(() => {
  'use strict';
  const tracks = new Set();
  const proto = globalThis.MediaDevices?.prototype;
  if (!proto || typeof proto.getUserMedia !== 'function') return;
  let previous = '00', poll = null;
  function report(phase, camera, mic) {
    window.postMessage({source:'SHIVAX_MEDIA_V1',phase,camera:!!camera,mic:!!mic}, '*');
  }
  function update() {
    for (const track of tracks) if (track.readyState === 'ended') tracks.delete(track);
    if(!tracks.size && poll!==null){clearInterval(poll);poll=null;}
    const camera = [...tracks].some(t=>t.kind==='video');
    const mic = [...tracks].some(t=>t.kind==='audio');
    const state = Number(camera)+''+Number(mic);
    if (state!==previous) {
      previous=state;
      report('state',camera,mic);
    }
  }
  function observe(track) {
    if (!track || !['audio','video'].includes(track.kind) || track.readyState==='ended') return;
    tracks.add(track);
    if(poll===null)poll=setInterval(update,1000);
    track.addEventListener('ended',update,{once:true});
  }
  const original = proto.getUserMedia;
  try {
    proto.getUserMedia = function (...args) {
      // Do not read constraints (which may include device identifiers), or change the request.
      const result = Reflect.apply(original,this,args);
      Promise.resolve(result).then(stream=>{
        try { for (const track of stream.getTracks()) observe(track); update(); } catch (_) {}
      },()=>{}).catch(()=>{});
      return result;
    };
  } catch (_) { return; }
  const tp=globalThis.MediaStreamTrack?.prototype;
  if (tp && typeof tp.stop==='function') {
    const stop=tp.stop;
    try { tp.stop=function(...args){const result=Reflect.apply(stop,this,args);if(tracks.has(this))update();return result;}; } catch (_) {}
  }
  if (tp && typeof tp.clone==='function') {
    const clone=tp.clone;
    try { tp.clone=function(...args){const result=Reflect.apply(clone,this,args);if(tracks.has(this)){observe(result);update();}return result;}; } catch (_) {}
  }
  // The poll runs only while a tracked stream exists.
})();
