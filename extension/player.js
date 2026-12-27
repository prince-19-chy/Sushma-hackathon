const clip = new Audio('audio/checked.mp3');
const alerts = Object.freeze({camera:'camera',mic:'mic',both:'both',blocked:'blocked'});
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if (sender.id !== chrome.runtime.id || sender.tab) return false;
  if (message.type === 'STOP_CHECKED_AUDIO') {
    clip.pause();
    respond({stopped:true});
  } else if (message.type === 'PLAY_CHECKED_AUDIO' || (message.type === 'PLAY_ALERT_AUDIO' && Object.hasOwn(alerts,message.kind))) {
    clip.pause();
    clip.src = message.type === 'PLAY_CHECKED_AUDIO' ? 'audio/checked.mp3' : 'audio/alert-'+alerts[message.kind]+'.mp3';
    clip.currentTime = 0;
    clip.play().then(()=>respond({playing:true}),()=>respond({playing:false}));
    return true;
  }
  return false;
});
