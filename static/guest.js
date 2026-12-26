const esc=s=>String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
let guestPlayer=null,guestPlayerReady=false,guestUserEnabled=false,guestCurrentId=null,guestPlaying=null,guestLatestState=null;
function onYouTubeIframeAPIReady(){
  guestPlayer=new YT.Player('guestPlayer',{width:'100%',height:'100%',videoId:'',playerVars:{autoplay:0,controls:1,rel:0,playsinline:1},events:{
    onReady:()=>{guestPlayerReady=true;document.getElementById('enableVideoBtn').disabled=false;if(guestLatestState)syncGuestVideo(guestLatestState);},
    onStateChange:e=>{if(e.data===YT.PlayerState.PLAYING)document.getElementById('guestPlayStatus').textContent='กำลังเล่น';else if(e.data===YT.PlayerState.PAUSED)document.getElementById('guestPlayStatus').textContent='หยุดชั่วคราว';}
  }});
}
function syncGuestVideo(d){
  guestLatestState=d;
  const empty=document.getElementById('guestVideoEmpty'),title=document.getElementById('guestNowPlaying'),status=document.getElementById('guestPlayStatus'),button=document.getElementById('enableVideoBtn');
  if(!d.current){guestCurrentId=null;guestPlaying=false;title.textContent='ยังไม่มีเพลงที่กำลังเล่น';status.textContent='รอเพลง';empty.style.display='flex';button.textContent='▶ แตะเพื่อเปิดวิดีโอและเสียง';if(guestPlayerReady)guestPlayer.stopVideo();return;}
  empty.style.display='none';title.textContent='🎵 '+d.current.title;button.textContent=guestUserEnabled?'เปิดวิดีโอแล้ว':'▶ แตะเพื่อเปิดวิดีโอและเสียง';button.disabled=!guestPlayerReady;
  if(!guestPlayerReady)return;
  if(d.current.videoId!==guestCurrentId){
    guestCurrentId=d.current.videoId;guestPlaying=!!d.playing;
    if(guestUserEnabled&&d.playing)guestPlayer.loadVideoById(d.current.videoId);else guestPlayer.cueVideoById(d.current.videoId);
  }else if(d.playing!==guestPlaying){
    guestPlaying=!!d.playing;
    if(d.playing&&guestUserEnabled)guestPlayer.playVideo();else if(!d.playing)guestPlayer.pauseVideo();
  }
  status.textContent=d.playing?'เจ้าภาพกำลังเล่นเพลง':'รอเล่น / พักเพลง';
}
async function refresh(){try{const r=await fetch('/api/rooms/'+PARTY_KEY);const d=await r.json();if(!r.ok)throw new Error(d.error||'โหลดคิวไม่สำเร็จ');document.getElementById('count').textContent=d.queue.length+' เพลง';document.getElementById('queue').innerHTML=(d.current?[\x60<li class="current-song"><span class="num">▶</span><span class="song"><b>${esc(d.current.title)}</b><small>กำลังเล่น</small></span></li>\x60]:[]).concat(d.queue.map((s,i)=>\x60<li><span class="num">${i+1}</span><span class="song"><b>${esc(s.title)}</b><small>ขอโดย ${esc(s.by)}</small></span></li>\x60)).join('')||'<li class="empty-queue">ยังไม่มีเพลง ลองเป็นคนแรกสิ!</li>';syncGuestVideo(d);if(d.closed){document.getElementById('feedback').textContent='ห้องนี้ปิดรับเพลงชั่วคราว';document.getElementById('addBtn').disabled=true;}else{document.getElementById('addBtn').disabled=false;}}catch(e){console.error(e);}}
document.getElementById('enableVideoBtn').onclick=()=>{if(!guestPlayerReady||!guestLatestState?.current)return;guestUserEnabled=true;guestCurrentId=guestLatestState.current.videoId;guestPlaying=!!guestLatestState.playing;guestPlayer.loadVideoById(guestLatestState.current.videoId);document.getElementById('enableVideoBtn').textContent='เปิดวิดีโอแล้ว';document.getElementById('guestPlayStatus').textContent='กำลังเริ่มวิดีโอ';};
document.getElementById('addBtn').onclick=async()=>{const url=document.getElementById('songUrl').value.trim(),f=document.getElementById('feedback');if(!url){f.textContent='กรุณาวางลิงก์ YouTube ก่อนนะ';return;}const b=document.getElementById('addBtn');b.disabled=true;b.textContent='กำลังเพิ่มเพลง...';try{const r=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,by:document.getElementById('nickname').value})});const d=await r.json();if(!r.ok)throw new Error(d.error||'เพิ่มเพลงไม่สำเร็จ');f.textContent='🎉 เพิ่มเพลงเข้าคิวเรียบร้อยแล้ว!';document.getElementById('songUrl').value='';await refresh();}catch(e){f.textContent=e.message;}finally{b.disabled=false;b.textContent='➕ เพิ่มเพลงเข้าคิว';}};
refresh();setInterval(refresh,1800);