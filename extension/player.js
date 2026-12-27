const clip = new Audio('audio/checked.mp3');
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if (sender.id !== chrome.runtime.id || sender.tab) return false;
  if (message.type === 'STOP_CHECKED_AUDIO') {
    clip.pause();
    respond({stopped:true});
  } else if (message.type === 'PLAY_CHECKED_AUDIO') {
    clip.currentTime = 0;
    clip.play().then(()=>respond({playing:true}),()=>respond({playing:false}));
    return true;
  }
  return false;
});
