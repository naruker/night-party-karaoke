let player=null,ready=false,lastSongId=null,state=null,previewOpenId=null,queueMarkup="",lyricVideoId=null,lyricLines=[],lyricTimer=null;
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function previewMarkup(song){const id=esc(song.videoId);return '<div class="mini-preview"><iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist='+id+'&rel=0" title="ตัวอย่างเพลง '+esc(song.title)+'" allow="autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe></div>';}
function renderQueue(d){const html=d.queue.map((s,i)=>'<li class="queue-song"><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by)+'</small></span><button class="tiny" data-remove="'+esc(s.id)+'" aria-label="ลบเพลง">✕</button>'+previewMarkup(s)+'</li>').join('')||'<li class="empty-queue">ยังไม่มีเพลงในคิว</li>';if(html!==queueMarkup){document.getElementById('queue').innerHTML=html;queueMarkup=html;}}
function setStageExpanded(expanded){document.body.classList.toggle("stage-expanded",expanded);const button=document.getElementById("stageSizeBtn");if(button){button.textContent=expanded?"↙ ย่อจอ":"⛶ ขยายจอ";button.setAttribute("aria-pressed",String(expanded));}}
function parseLrc(text){const rows=[];const re=/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;for(const raw of text.split(/\r?\n/)){let match;const times=[];while((match=re.exec(raw))!==null){const fraction=match[3]||"0";const ms=fraction.length===1?Number(fraction)*100:fraction.length===2?Number(fraction)*10:Number(fraction);times.push(Number(match[1])*60+Number(match[2])+ms/1000);}re.lastIndex=0;const lyric=raw.replace(/\[[^\]]*\]/g,"").trim();if(lyric&&times.length)for(const time of times)rows.push({time,text:lyric});}return rows.sort((a,b)=>a.time-b.time);}
function renderLyrics(currentTime){const box=document.getElementById("karaokeLyrics");if(!box)return;if(!lyricLines.length){box.innerHTML="";box.classList.remove("has-lyrics");return;}let active=-1;for(let i=0;i<lyricLines.length;i++){if(lyricLines[i].time<=currentTime)active=i;else break;}if(active<0){box.innerHTML='<div class="lyric-line upcoming">'+esc(lyricLines[0].text)+'</div>';box.classList.add("has-lyrics");return;}const start=Math.max(0,active-1),end=Math.min(lyricLines.length,active+3);const markup=lyricLines.slice(start,end).map((line,index)=>'<div class="lyric-line '+(start+index===active?'active':start+index<active?'past':'upcoming')+'">'+esc(line.text)+'</div>').join("");if(box.innerHTML!==markup)box.innerHTML=markup;box.classList.add("has-lyrics");}
async function loadLyrics(videoId){lyricVideoId=videoId;lyricLines=[];renderLyrics(0);const status=document.getElementById("lyricsUploadStatus");try{const response=await fetch("/api/rooms/"+PARTY_KEY+"/lyrics?video_id="+encodeURIComponent(videoId),{cache:"no-store"});const data=await response.json();if(lyricVideoId!==videoId)return;if(data.lyrics){lyricLines=parseLrc(data.lyrics);status.textContent="พบเนื้อเพลงของเพลงนี้แล้ว";}else{status.textContent="เพลงนี้ยังไม่มีเนื้อเพลง · เลือกไฟล์ .LRC เพื่ออัปโหลด";}}catch(error){status.textContent="โหลดเนื้อเพลงไม่สำเร็จ";}}
function updateLyrics(){if(!ready||!player||!lyricLines.length)return;try{renderLyrics(player.getCurrentTime()||0);}catch(error){}}
function startCurrentSong(song){if(!ready||!song)return;setStageExpanded(false);loadLyrics(song.videoId);player.loadVideoById(song.videoId);}
function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'',playerVars:{autoplay:1,controls:1,rel:0},events:{onReady:()=>{ready=true;if(state?.current&&state.current.videoId!==lastSongId){lastSongId=state.current.id;startCurrentSong(state.current);}},onStateChange:e=>{if(e.data===YT.PlayerState.ENDED){control('next');}}}});}
async function control(action,id){try{await fetch(`/api/rooms/${PARTY_KEY}/control`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id})});await refresh();}catch(e){console.error(e);}}
function render(d){const previous=lastSongId;state=d;document.getElementById('roomTitle').innerHTML=`${esc(d.name)} <em>พร้อมลุย!</em>`;document.getElementById('count').textContent=d.queue.length+' เพลง';renderQueue(d);
document.getElementById('nowPlaying').textContent=d.current?'🎤 กำลังเล่น: '+d.current.title:'ยังไม่มีเพลงที่กำลังเล่น';document.getElementById('emptyStage').style.display=d.current?'none':'flex';document.getElementById('roomStatus').textContent=d.closed?'● ปิดรับเพลงแล้ว':'● เปิดรับเพลง';document.getElementById('closeBtn').textContent=d.closed?'เปิดรับเพลง':'ปิดรับเพลง';
if(d.current&&d.current.id!==previous&&ready){lastSongId=d.current.id;player.stopVideo();startCurrentSong(d.current);}if(!d.current){lastSongId=null;setStageExpanded(false);if(ready)player.stopVideo();}}
document.getElementById('queue').addEventListener('click',e=>{const remove=e.target.closest('[data-remove]');if(remove)control('remove',remove.dataset.remove);});
async function refresh(){try{const r=await fetch(`/api/rooms/${PARTY_KEY}`,{cache:'no-store'});if(r.ok)render(await r.json());}catch(e){console.error(e);}}
document.getElementById('nextBtn').onclick=()=>control('next');document.getElementById('stageNextBtn').onclick=()=>control('next');document.getElementById('stageSizeBtn').onclick=()=>setStageExpanded(!document.body.classList.contains('stage-expanded'));document.getElementById('pauseBtn').onclick=()=>{if(ready)player.pauseVideo();control('pause');};document.getElementById('playBtn').onclick=()=>{if(ready)player.playVideo();control('play');};document.getElementById('clearBtn').onclick=()=>control('clear');document.getElementById('closeBtn').onclick=()=>control(state&&state.closed?'open':'close');refresh();setInterval(refresh,1800);lyricTimer=setInterval(updateLyrics,250);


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

const lyricsUploadBtn=document.getElementById("lyricsUploadBtn");
lyricsUploadBtn?.addEventListener("click",async()=>{
  const file=document.getElementById("lyricsFile").files[0];
  const status=document.getElementById("lyricsUploadStatus");
  if(!state?.current){status.textContent="กรุณาเริ่มเพลงก่อน แล้วจึงอัปโหลดเนื้อเพลง";return;}
  if(!file){status.textContent="กรุณาเลือกไฟล์ .LRC ก่อนครับ";return;}
  if(!file.name.toLowerCase().endsWith(".lrc")){status.textContent="รองรับเฉพาะไฟล์ .LRC";return;}
  const form=new FormData();form.append("file",file);form.append("video_id",state.current.videoId);
  lyricsUploadBtn.disabled=true;lyricsUploadBtn.textContent="กำลังอัปโหลด...";
  try{
    const response=await fetch("/api/rooms/"+PARTY_KEY+"/lyrics",{method:"POST",body:form});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"อัปโหลดไม่สำเร็จ");
    status.textContent="🎉 "+data.message;
    await loadLyrics(state.current.videoId);
  }catch(error){status.textContent=error.message||"เกิดข้อผิดพลาดในการอัปโหลด";}
  finally{lyricsUploadBtn.disabled=false;lyricsUploadBtn.textContent="อัปโหลดเนื้อเพลง";}
});
