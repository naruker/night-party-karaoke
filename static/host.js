let player=null,ready=false,lastSongId=null,state=null,previewOpenId=null,queueMarkup="",refreshSeq=0,nextPending=false,loadAttempt=0;
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function previewMarkup(song){const id=esc(song.videoId);return '<div class="mini-preview"><iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist='+id+'&rel=0" title="ตัวอย่างเพลง '+esc(song.title)+'" allow="autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe></div>';}
function renderQueue(d){const html=d.queue.map((s,i)=>'<li class="queue-song"><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by)+'</small></span><button class="tiny" data-remove="'+esc(s.id)+'" aria-label="ลบเพลง">✕</button>'+previewMarkup(s)+'</li>').join('')||'<li class="empty-queue">ยังไม่มีเพลงในคิว</li>';if(html!==queueMarkup){document.getElementById('queue').innerHTML=html;queueMarkup=html;}}
function setStageExpanded(expanded){document.body.classList.toggle("stage-expanded",expanded);const button=document.getElementById("stageSizeBtn");if(button){button.textContent=expanded?"↙ ย่อจอ":"⛶ ขยายจอ";button.setAttribute("aria-pressed",String(expanded));}}
function startCurrentSong(song){
  if(!ready||!song||!player)return;
  const attempt=++loadAttempt;
  const songId=song.id,videoId=song.videoId;
  setStageExpanded(false);
  const overlay=document.getElementById('emptyStage');
  if(overlay)overlay.hidden=true;
  try{
    // Explicitly stop the previous playback before loading the next video.
    // Use the documented positional arguments for broad IFrame API compatibility.
    player.pauseVideo();
    player.stopVideo();
    player.loadVideoById(videoId,0);
    lastSongId=songId;
    // Start after the load command has been handed to the iframe.
    setTimeout(()=>{
      if(attempt===loadAttempt&&state?.current?.id===songId){
        try{player.playVideo();}catch(error){console.error('Unable to start next song',error);}
      }
    },350);
    // Verify that the YouTube iframe actually switched to the requested video.
    setTimeout(()=>{
      if(attempt!==loadAttempt||state?.current?.id!==songId)return;
      try{
        const actual=player.getVideoData()?.video_id;
        if(actual!==videoId){
          player.loadVideoById({videoId,startSeconds:0});
          player.playVideo();
        }
      }catch(error){console.error('Retry loading next song failed',error);}
    },1400);
  }catch(error){
    console.error('Unable to load current song',error);
    lastSongId=null;
  }
}
function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'',playerVars:{autoplay:1,controls:1,rel:0},events:{onReady:()=>{ready=true;if(state?.current){lastSongId=state.current.id;startCurrentSong(state.current);}},onStateChange:e=>{if(e.data===YT.PlayerState.ENDED){control('next');}}}});}
async function control(action,id){if(action==='next'&&nextPending)return; if(action==='next')nextPending=true; try{const response=await fetch(`/api/rooms/${PARTY_KEY}/control`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id})});const data=await response.json();if(!response.ok)throw new Error(data.error||'สั่งงานไม่สำเร็จ');refreshSeq++;render(data);}catch(e){console.error(e);}finally{if(action==='next')nextPending=false;}}
function render(d){state=d;document.getElementById('roomTitle').innerHTML=`${esc(d.name)} <em>พร้อมลุย!</em>`;document.getElementById('count').textContent=d.queue.length+' เพลง';renderQueue(d);
document.getElementById('nowPlaying').textContent=d.current?'🎤 กำลังเล่น: '+d.current.title:'ยังไม่มีเพลงที่กำลังเล่น';document.getElementById('emptyStage').hidden=!!d.current;document.getElementById('roomStatus').textContent=d.closed?'● ปิดรับเพลงแล้ว':'● เปิดรับเพลง';document.getElementById('closeBtn').textContent=d.closed?'เปิดรับเพลง':'ปิดรับเพลง';
if(d.current&&d.current.id!==lastSongId&&ready){startCurrentSong(d.current);}if(!d.current&&lastSongId!==null){loadAttempt++;lastSongId=null;setStageExpanded(false);if(ready)player.stopVideo();}}
document.getElementById('queue').addEventListener('click',e=>{const remove=e.target.closest('[data-remove]');if(remove)control('remove',remove.dataset.remove);});
async function refresh(){const seq=++refreshSeq;try{const r=await fetch(`/api/rooms/${PARTY_KEY}`,{cache:'no-store'});if(r.ok&&seq===refreshSeq)render(await r.json());}catch(e){console.error(e);}}
document.getElementById('nextBtn').onclick=()=>control('next');document.getElementById('stageNextBtn').onclick=()=>control('next');document.getElementById('stageSizeBtn').onclick=()=>setStageExpanded(!document.body.classList.contains('stage-expanded'));document.getElementById('pauseBtn').onclick=()=>{if(ready)player.pauseVideo();control('pause');};document.getElementById('playBtn').onclick=()=>{if(ready)player.playVideo();control('play');};document.getElementById('clearBtn').onclick=()=>control('clear');document.getElementById('closeBtn').onclick=()=>control(state&&state.closed?'open':'close');refresh();setInterval(refresh,1800);


const hostAddBtn=document.getElementById('hostAddBtn');
hostAddBtn?.addEventListener('click',async()=>{
  const input=document.getElementById('hostSongUrl');
  const feedback=document.getElementById('hostAddFeedback');
  const url=input.value.trim();
  if(!url){feedback.textContent='กรุณาวางลิงก์ YouTube ก่อนครับ';return;}
  hostAddBtn.disabled=true;
  hostAddBtn.textContent='กำลังเพิ่ม...';
  feedback.textContent='';
  try{
    const response=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({url,by:'เจ้าภาพ'})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'เพิ่มเพลงไม่สำเร็จ');
    input.value='';
    feedback.textContent='🎉 เพิ่มเพลงเข้าคิวเรียบร้อยแล้ว';
    await refresh();
  }catch(error){
    feedback.textContent=error.message||'เกิดข้อผิดพลาด กรุณาลองอีกครั้ง';
  }finally{
    hostAddBtn.disabled=false;
    hostAddBtn.textContent='เพิ่มเพลง';
  }
});
document.getElementById('hostSongUrl')?.addEventListener('keydown',event=>{
  if(event.key==='Enter')hostAddBtn?.click();
});
