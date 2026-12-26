const esc=s=>String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
let guestPlayer=null,guestPlayerReady=false,guestUserEnabled=false,guestCurrentId=null,guestPlaying=null,guestLatestState=null;

function guestMessage(message){
  const status=document.getElementById('guestPlayStatus');
  const empty=document.getElementById('guestVideoEmpty');
  const title=empty?.querySelector('b');
  const detail=empty?.querySelector('small');
  if(status)status.textContent='เล่นวิดีโอไม่ได้';
  if(empty)empty.style.display='flex';
  if(title)title.textContent=message;
  if(detail)detail.textContent='ลองเปลี่ยนเพลง หรือตรวจสอบการเชื่อมต่ออินเทอร์เน็ต';
}

function onYouTubeIframeAPIReady(){
  const frame=document.querySelector('.guest-video-frame');
  const width=Math.max(frame?.clientWidth||320,200);
  const height=Math.round(width*9/16);
  guestPlayer=new YT.Player('guestPlayer',{
    width:String(width),height:String(height),
    playerVars:{autoplay:0,controls:1,rel:0,playsinline:1,enablejsapi:1,origin:window.location.origin},
    events:{
      onReady:()=>{
        guestPlayerReady=true;
        const button=document.getElementById('enableVideoBtn');
        button.disabled=!guestLatestState?.current;
        if(guestLatestState)syncGuestVideo(guestLatestState);
      },
      onStateChange:e=>{
        const status=document.getElementById('guestPlayStatus');
        if(e.data===YT.PlayerState.PLAYING)status.textContent='กำลังเล่น';
        else if(e.data===YT.PlayerState.PAUSED)status.textContent='หยุดชั่วคราว';
        else if(e.data===YT.PlayerState.BUFFERING)status.textContent='กำลังโหลดวิดีโอ...';
      },
      onError:e=>{
        const messages={
          2:'รหัสวิดีโอไม่ถูกต้อง',
          5:'มือถือไม่รองรับรูปแบบวิดีโอนี้',
          100:'ไม่พบวิดีโอนี้ หรือวิดีโอถูกลบ',
          101:'เจ้าของเพลงไม่อนุญาตให้เล่นบนเว็บไซต์อื่น',
          150:'เจ้าของเพลงไม่อนุญาตให้เล่นบนเว็บไซต์อื่น',
          153:'YouTube ไม่ได้รับข้อมูลอ้างอิงของเว็บไซต์'
        };
        guestMessage((messages[e.data]||'YouTube เกิดข้อผิดพลาด')+' (รหัส '+e.data+')');
        console.error('YouTube player error:',e.data);
      }
    }
  });
}

function syncGuestVideo(d){
  guestLatestState=d;
  const empty=document.getElementById('guestVideoEmpty');
  const title=document.getElementById('guestNowPlaying');
  const status=document.getElementById('guestPlayStatus');
  const button=document.getElementById('enableVideoBtn');
  const emptyTitle=empty.querySelector('b');
  const emptyDetail=empty.querySelector('small');

  if(!d.current){
    guestCurrentId=null;guestPlaying=false;
    title.textContent='ยังไม่มีเพลงที่กำลังเล่น';
    status.textContent='รอเพลง';
    empty.style.display='flex';
    emptyTitle.textContent='รอเจ้าภาพเปิดเพลง';
    emptyDetail.textContent='เมื่อเริ่มเพลง วิดีโอจะแสดงที่นี่';
    button.disabled=true;
    button.textContent='▶ แตะเพื่อเปิดวิดีโอและเสียง';
    if(guestPlayerReady)guestPlayer.stopVideo();
    return;
  }

  title.textContent='🎵 '+d.current.title;
  button.disabled=!guestPlayerReady;
  button.textContent=guestUserEnabled?'เปิดวิดีโอแล้ว':'▶ แตะเพื่อเปิดวิดีโอและเสียง';
  if(!guestPlayerReady){
    empty.style.display='flex';
    emptyTitle.textContent='กำลังเชื่อมต่อ YouTube';
    emptyDetail.textContent='รอสักครู่...';
    return;
  }

  if(d.current.videoId!==guestCurrentId){
    guestCurrentId=d.current.videoId;
    guestPlaying=!!d.playing;
    empty.style.display='none';
    if(guestUserEnabled&&d.playing)guestPlayer.loadVideoById(d.current.videoId);
    else guestPlayer.cueVideoById(d.current.videoId);
  }else if(d.playing!==guestPlaying){
    guestPlaying=!!d.playing;
    if(d.playing&&guestUserEnabled)guestPlayer.playVideo();
    else if(!d.playing)guestPlayer.pauseVideo();
  }
  status.textContent=d.playing?'เจ้าภาพกำลังเล่นเพลง':'รอเล่น / พักเพลง';
}

async function refresh(){
  try{
    const r=await fetch('/api/rooms/'+PARTY_KEY,{cache:'no-store'});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error||'โหลดคิวไม่สำเร็จ');
    document.getElementById('count').textContent=d.queue.length+' เพลง';
    document.getElementById('queue').innerHTML=(d.current?['<li class="current-song"><span class="num">▶</span><span class="song"><b>'+esc(d.current.title)+'</b><small>กำลังเล่น</small></span></li>']:[]).concat(d.queue.map((s,i)=>'<li><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by)+'</small></span></li>')).join('')||'<li class="empty-queue">ยังไม่มีเพลง ลองเป็นคนแรกสิ!</li>';
    syncGuestVideo(d);
    if(d.closed){
      document.getElementById('feedback').textContent='ห้องนี้ปิดรับเพลงชั่วคราว';
      document.getElementById('addBtn').disabled=true;
    }else document.getElementById('addBtn').disabled=false;
  }catch(e){console.error(e);}
}

document.getElementById('enableVideoBtn').onclick=()=>{
  if(!guestPlayerReady||!guestLatestState?.current)return;
  guestUserEnabled=true;
  guestCurrentId=guestLatestState.current.videoId;
  guestPlaying=!!guestLatestState.playing;
  document.getElementById('guestVideoEmpty').style.display='none';
  guestPlayer.loadVideoById(guestLatestState.current.videoId);
  document.getElementById('enableVideoBtn').textContent='กำลังเปิดวิดีโอ...';
  document.getElementById('guestPlayStatus').textContent='กำลังเริ่มวิดีโอ';
};

document.getElementById('addBtn').onclick=async()=>{
  const url=document.getElementById('songUrl').value.trim(),f=document.getElementById('feedback');
  if(!url){f.textContent='กรุณาวางลิงก์ YouTube ก่อนนะ';return;}
  const b=document.getElementById('addBtn');b.disabled=true;b.textContent='กำลังเพิ่มเพลง...';
  try{
    const r=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,by:document.getElementById('nickname').value})});
    const d=await r.json();if(!r.ok)throw new Error(d.error||'เพิ่มเพลงไม่สำเร็จ');
    f.textContent='🎉 เพิ่มเพลงเข้าคิวเรียบร้อยแล้ว!';
    document.getElementById('songUrl').value='';await refresh();
  }catch(e){f.textContent=e.message;}
  finally{b.disabled=false;b.textContent='➕ เพิ่มเพลงเข้าคิว';}
};

refresh();
setInterval(refresh,1800);
