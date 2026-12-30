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


/* Guest YouTube search: uses the same server-side YouTube API and queue endpoint as the host. */
const guestSearchPopup=document.getElementById('guestSearchPopup');
const guestSearchStatus=document.getElementById('guestPopupSearchStatus');
const guestSearchResults=document.getElementById('guestPopupSearchResults');
const guestSongSearch=document.getElementById('guestSongSearch');
const guestArtistSearch=document.getElementById('guestArtistSearch');
const guestPopupSongSearch=document.getElementById('guestPopupSongSearch');
const guestPopupArtistSearch=document.getElementById('guestPopupArtistSearch');
const guestSearchHint=document.getElementById('guestSearchHint');
let guestSongTimer=null,guestArtistTimer=null,guestSearchSequence=0;
function openGuestSearchPopup(){guestSearchPopup.classList.add('open');guestSearchPopup.setAttribute('aria-hidden','false');}
function closeGuestSearchPopup(){guestSearchPopup.classList.remove('open');guestSearchPopup.setAttribute('aria-hidden','true');}
document.querySelectorAll('[data-guest-search-close]').forEach(el=>el.addEventListener('click',closeGuestSearchPopup));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&guestSearchPopup.classList.contains('open'))closeGuestSearchPopup();});
function guestMeaningfulLength(value){return String(value||'').replace(/^karaoke\\s*/i,'').trim().length;}
function guestSearchMessage(message){if(guestSearchStatus)guestSearchStatus.textContent=message;if(guestSearchHint)guestSearchHint.textContent=message;}
function renderGuestSearchResults(items){
  if(!items.length){guestSearchResults.innerHTML='<div class="guest-search-empty">ไม่พบเพลงที่ตรงกับคำค้นหา ลองพิมพ์ชื่อใหม่ได้เลย</div>';return;}
  guestSearchResults.innerHTML=items.map(item=>'<article class="guest-search-result"><img class="guest-search-thumb" src="'+esc(item.thumbnail||'')+'" alt=""><div class="guest-search-info"><b>'+esc(item.title)+'</b><small>'+esc(item.channel)+'</small></div><button class="guest-search-add" type="button" data-guest-video="'+esc(item.videoId)+'" data-guest-title="'+esc(item.title)+'">＋ เพิ่มเข้าคิว</button></article>').join('');
}
async function runGuestYouTubeSearch(rawQuery){
  const query=String(rawQuery||'').trim();
  if(guestMeaningfulLength(query)<4){guestSearchMessage('พิมพ์คำค้นหาอย่างน้อย 4 ตัวอักษร');guestSearchResults.innerHTML='';return;}
  openGuestSearchPopup();guestSearchMessage('กำลังค้นหาเพลงบน YouTube...');
  const seq=++guestSearchSequence;
  try{
    const response=await fetch('/api/youtube/search?q='+encodeURIComponent(query),{cache:'no-store'});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'ค้นหาไม่สำเร็จ');
    if(seq!==guestSearchSequence)return;
    renderGuestSearchResults(data.items||[]);
    guestSearchMessage((data.items||[]).length?'พบ '+data.items.length+' เพลง — แตะเพิ่มเข้าคิวได้เลย':'ไม่พบเพลงที่ตรงกับคำค้นหา');
  }catch(error){if(seq===guestSearchSequence)guestSearchMessage(error.message||'ค้นหาไม่สำเร็จ กรุณาลองอีกครั้ง');}
}
async function runGuestArtistSearch(rawName){
  const name=String(rawName||'').trim().replace(/\\s+/g,' ');
  if(name.length<4){guestSearchMessage('พิมพ์ชื่อศิลปินอย่างน้อย 4 ตัวอักษร');guestSearchResults.innerHTML='';return;}
  guestPopupArtistSearch.value=name;guestSearchPopup.classList.add('open');
  await runGuestYouTubeSearch(name+' karaoke');
}
function connectGuestSearchInput(input,kind,delay){
  if(!input)return;
  input.addEventListener('input',()=>{
    const raw=input.value;
    if(kind==='song'){
      guestPopupSongSearch.value=raw;if(guestSongSearch!==input)guestSongSearch.value=raw;
      clearTimeout(guestSongTimer);
      if(guestMeaningfulLength(raw)<4){guestSearchMessage('พิมพ์คำค้นหาอย่างน้อย 4 ตัวอักษร');guestSearchResults.innerHTML='';return;}
      guestSearchPopup.classList.add('open');
      guestSongTimer=setTimeout(()=>runGuestYouTubeSearch(raw),delay);
    }else{
      guestPopupArtistSearch.value=raw;if(guestArtistSearch!==input)guestArtistSearch.value=raw;
      clearTimeout(guestArtistTimer);
      if(raw.trim().length<4){guestSearchMessage('พิมพ์ชื่อศิลปินอย่างน้อย 4 ตัวอักษร');guestSearchResults.innerHTML='';return;}
      guestSearchPopup.classList.add('open');
      guestArtistTimer=setTimeout(()=>runGuestArtistSearch(raw),delay+150);
    }
  });
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter')return;
    event.preventDefault();
    if(kind==='song')runGuestYouTubeSearch(input.value);
    else runGuestArtistSearch(input.value);
  });
}
[guestSongSearch,guestPopupSongSearch].forEach(input=>connectGuestSearchInput(input,'song',750));
[guestArtistSearch,guestPopupArtistSearch].forEach(input=>connectGuestSearchInput(input,'artist',850));
guestSearchResults?.addEventListener('click',async event=>{
  const button=event.target.closest('[data-guest-video]');if(!button)return;
  const videoId=button.dataset.guestVideo,title=button.dataset.guestTitle||'เพลงจาก YouTube';
  button.disabled=true;button.textContent='กำลังเพิ่ม...';
  try{
    const response=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.youtube.com/watch?v='+encodeURIComponent(videoId),title,by:document.getElementById('nickname')?.value||'แขก'})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'เพิ่มเพลงไม่สำเร็จ');
    button.textContent='✓ เพิ่มแล้ว';button.classList.add('added');
    if(guestSearchHint)guestSearchHint.textContent='🎉 เพิ่มเพลงเข้าคิวเรียบร้อยแล้ว!';
    await refresh();
  }catch(error){button.disabled=false;button.textContent='ลองอีกครั้ง';guestSearchMessage(error.message||'เพิ่มเพลงไม่สำเร็จ');}
});
