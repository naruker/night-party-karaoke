const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let guestPlayer=null,guestPlayerReady=false,guestUserEnabled=false,guestCurrentId=null,guestPlaying=null,guestLatestState=null,previewOpenId=null,queueMarkup='';
function renderGuestQueue(d){const waiting=d.queue.map((s,i)=>'<li class="queue-song"><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by||'ไม่ระบุชื่อ')+'</small></span></li>').join('');const current=d.current?'<li class="current-song"><span class="num">▶</span><span class="song"><b>'+esc(d.current.title)+'</b><small>กำลังเล่น</small></span></li>':'';const html=current+waiting||'<li class="empty-queue">ยังไม่มีเพลง ลองเป็นคนแรกสิ!</li>';if(html!==queueMarkup){document.getElementById('queue').innerHTML=html;queueMarkup=html;}}
function guestMessage(message){const status=document.getElementById('guestPlayStatus'),empty=document.getElementById('guestVideoEmpty'),title=empty?.querySelector('b'),detail=empty?.querySelector('small');if(status)status.textContent='เล่นวิดีโอไม่ได้';if(empty)empty.style.display='flex';if(title)title.textContent=message;if(detail)detail.textContent='ลองเปลี่ยนเพลง หรือตรวจสอบการเชื่อมต่ออินเทอร์เน็ต';}
function onYouTubeIframeAPIReady(){const frame=document.querySelector('.guest-video-frame'),width=Math.max(frame?.clientWidth||320,200),height=Math.round(width*9/16);guestPlayer=new YT.Player('guestPlayer',{width:String(width),height:String(height),playerVars:{autoplay:0,controls:1,rel:0,playsinline:1,enablejsapi:1,origin:window.location.origin},events:{onReady:()=>{guestPlayerReady=true;const button=document.getElementById('enableVideoBtn');button.disabled=!guestLatestState?.current;if(guestLatestState)syncGuestVideo(guestLatestState);},onStateChange:e=>{const status=document.getElementById('guestPlayStatus');if(e.data===YT.PlayerState.PLAYING)status.textContent='กำลังเล่น';else if(e.data===YT.PlayerState.PAUSED)status.textContent='หยุดชั่วคราว';else if(e.data===YT.PlayerState.BUFFERING)status.textContent='กำลังโหลดวิดีโอ...';},onError:e=>{const messages={2:'รหัสวิดีโอไม่ถูกต้อง',5:'มือถือไม่รองรับรูปแบบวิดีโอนี้',100:'ไม่พบวิดีโอนี้ หรือวิดีโอถูกลบ',101:'เจ้าของเพลงไม่อนุญาตให้เล่นบนเว็บไซต์อื่น',150:'เจ้าของเพลงไม่อนุญาตให้เล่นบนเว็บไซต์อื่น',153:'YouTube ไม่ได้รับข้อมูลอ้างอิงของเว็บไซต์'};guestMessage((messages[e.data]||'YouTube เกิดข้อผิดพลาด')+' (รหัส '+e.data+')');console.error('YouTube player error:',e.data);}}});}
function syncGuestVideo(d){guestLatestState=d;const empty=document.getElementById('guestVideoEmpty'),title=document.getElementById('guestNowPlaying'),status=document.getElementById('guestPlayStatus'),button=document.getElementById('enableVideoBtn'),emptyTitle=empty.querySelector('b'),emptyDetail=empty.querySelector('small');if(!d.current){guestCurrentId=null;guestPlaying=false;title.textContent='ยังไม่มีเพลงที่กำลังเล่น';status.textContent='รอเพลง';empty.style.display='flex';emptyTitle.textContent='รอเจ้าภาพเปิดเพลง';emptyDetail.textContent='เมื่อเริ่มเพลง วิดีโอจะแสดงที่นี่';button.disabled=true;button.textContent='▶ แตะเพื่อเปิดวิดีโอและเสียง';if(guestPlayerReady)guestPlayer.stopVideo();return;}title.textContent='🎵 '+d.current.title;button.disabled=!guestPlayerReady;button.textContent=guestUserEnabled?'✓ เปิดการเล่นวิดีโอแล้ว':'▶ แตะครั้งแรกเพื่อเปิดวิดีโอและเสียง';if(!guestPlayerReady){empty.style.display='flex';emptyTitle.textContent='กำลังเชื่อมต่อ YouTube';emptyDetail.textContent='รอสักครู่...';return;}if(d.current.videoId!==guestCurrentId){guestCurrentId=d.current.videoId;guestPlaying=!!d.playing;empty.style.display='none';if(guestUserEnabled&&d.playing){guestPlayer.loadVideoById(d.current.videoId);status.textContent='กำลังเล่นเพลงเดียวกับจอหลัก';}else guestPlayer.cueVideoById(d.current.videoId);}else if(d.playing!==guestPlaying){guestPlaying=!!d.playing;if(d.playing&&guestUserEnabled)guestPlayer.playVideo();else if(!d.playing)guestPlayer.pauseVideo();}status.textContent=d.playing?'เจ้าภาพกำลังเล่นเพลง':'รอเล่น / พักเพลง';}
async function refresh(){try{const r=await fetch('/api/rooms/'+PARTY_KEY,{cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.error||'โหลดคิวไม่สำเร็จ');document.getElementById('count').textContent=d.queue.length+' เพลง';renderGuestQueue(d);syncGuestVideo(d);if(d.closed){document.getElementById('feedback').textContent='ห้องนี้ปิดรับเพลงชั่วคราว';document.getElementById('addBtn').disabled=true;}else document.getElementById('addBtn').disabled=false;}catch(e){console.error(e);}}

document.getElementById('enableVideoBtn').onclick=()=>{if(!guestPlayerReady||!guestLatestState?.current)return;guestUserEnabled=true;guestCurrentId=guestLatestState.current.videoId;guestPlaying=!!guestLatestState.playing;document.getElementById('guestVideoEmpty').style.display='none';if(guestLatestState.playing){guestPlayer.loadVideoById(guestLatestState.current.videoId);document.getElementById('guestPlayStatus').textContent='กำลังเล่นเพลงเดียวกับจอหลัก';}else{guestPlayer.cueVideoById(guestLatestState.current.videoId);document.getElementById('guestPlayStatus').textContent='รอเจ้าภาพเริ่มเพลง';}document.getElementById('enableVideoBtn').textContent='✓ เปิดการเล่นวิดีโอแล้ว';};
document.getElementById('addBtn').onclick=async()=>{const url=document.getElementById('songUrl').value.trim(),f=document.getElementById('feedback');if(!url){f.textContent='กรุณาวางลิงก์ YouTube ก่อนนะ';return;}const b=document.getElementById('addBtn');b.disabled=true;b.textContent='กำลังเพิ่มเพลง...';try{const r=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,by:document.getElementById('nickname').value})}),d=await r.json();if(!r.ok)throw new Error(d.error||'เพิ่มเพลงไม่สำเร็จ');f.textContent='🎉 เพิ่มเพลงเข้าคิวเรียบร้อยแล้ว!';document.getElementById('songUrl').value='';await refresh();}catch(e){f.textContent=e.message;}finally{b.disabled=false;b.textContent='➕ เพิ่มเพลงเข้าคิว';}};
refresh();setInterval(refresh,1800);


// Guest party interactions: cheers and messages are sent directly to the host screen.
let lastPartySend=0;
async function sendPartyEvent(payload){
  const now=Date.now();
  if(now-lastPartySend<650)return;
  lastPartySend=now;
  const feedback=document.getElementById('partyFeedback');
  try{
    const response=await fetch('/api/rooms/'+PARTY_KEY+'/party-events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'ส่งไม่สำเร็จ');
    if(feedback)feedback.textContent=payload.type==='message'?'ส่งข้อความแล้ว 🎉':'ส่งกำลังใจแล้ว ❤️';
  }catch(error){if(feedback)feedback.textContent=error.message||'ส่งไม่สำเร็จ กรุณาลองอีกครั้ง';}
}
document.querySelectorAll('[data-cheer]').forEach(button=>{
  button.addEventListener('click',()=>sendPartyEvent({type:'cheer',emoji:button.dataset.cheer,by:document.getElementById('nickname')?.value||'แขก'}));
});
document.getElementById('sendPartyMessage')?.addEventListener('click',async()=>{
  const input=document.getElementById('partyMessage');
  const message=input.value.trim();
  if(!message){document.getElementById('partyFeedback').textContent='พิมพ์ข้อความก่อนส่งนะครับ';return;}
  await sendPartyEvent({type:'message',message,by:document.getElementById('nickname')?.value||'แขก'});
  input.value='';
});
document.getElementById('partyMessage')?.addEventListener('keydown',event=>{if(event.key==='Enter')document.getElementById('sendPartyMessage')?.click();});
