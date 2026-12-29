let player=null,ready=false,lastSongId=null,state=null,previewOpenId=null,queueMarkup="",announcementToken=0,stageManualCompact=false;
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function previewMarkup(song){const id=esc(song.videoId);return '<div class="mini-preview"><iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist='+id+'&rel=0" title="ตัวอย่างเพลง '+esc(song.title)+'" allow="autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe></div>';}
function renderQueue(d){const html=d.queue.map((s,i)=>'<li class="queue-song"><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by)+'</small></span><button class="tiny" data-remove="'+esc(s.id)+'" aria-label="ลบเพลง">✕</button>'+previewMarkup(s)+'</li>').join('')||'<li class="empty-queue">ยังไม่มีเพลงในคิว</li>';if(html!==queueMarkup){document.getElementById('queue').innerHTML=html;queueMarkup=html;}}
let speechUnlocked=false;
async function startCurrentSong(song){if(!ready||!song)return;stageManualCompact=false;document.body.classList.remove('stage-expanded');updateStageToggle();const token=++announcementToken;const status=document.getElementById('djAnnouncement');const title=String(song.title||'เพลงจาก YouTube').trim();const by=String(song.by||'').trim();document.body.classList.remove('stage-expanded');const play=()=>{if(token!==announcementToken||!state?.current||state.current.videoId!==song.videoId)return;if(status)status.textContent='🎶 กำลังเล่นเพลง';player.loadVideoById(song.videoId);};if(!speechUnlocked){if(status)status.textContent='🔇 แตะ “เปิดใช้งานเสียงประกาศ” ก่อน หากต้องการเสียงอ่าน';window.setTimeout(play,250);return;}if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){play();return;}const synth=window.speechSynthesis;synth.cancel();const voices=synth.getVoices();const thai=voices.filter(v=>v.lang&&v.lang.toLowerCase().startsWith('th'));const voice=thai.find(v=>/siri/i.test(v.name))||thai.find(v=>/(female|woman|kanya|narisa|premium|enhanced)/i.test(v.name))||thai[0];const utter=new SpeechSynthesisUtterance([title,by].filter(Boolean).join(' — '));utter.lang='th-TH';utter.rate=0.88;utter.pitch=1.03;if(voice)utter.voice=voice;let finished=false;const finish=()=>{if(finished||token!==announcementToken)return;finished=true;play();};utter.onend=finish;utter.onerror=finish;synth.resume();synth.speak(utter);window.setTimeout(finish,9000);}
function enableSpeech(){const status=document.getElementById('djAnnouncement');if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){if(status)status.textContent='⚠️ Safari บน iPad ไม่รองรับระบบเสียงอ่าน';return;}const synth=window.speechSynthesis;synth.cancel();const utter=new SpeechSynthesisUtterance('ทดสอบเสียงประกาศภาษาไทย พร้อมใช้งาน');utter.lang='th-TH';utter.rate=0.80;utter.pitch=1.05;const voices=synth.getVoices();const thai=voices.filter(v=>v.lang&&v.lang.toLowerCase().startsWith('th'));const voice=thai.find(v=>/siri/i.test(v.name))||thai.find(v=>/(female|woman|kanya|narisa|premium|enhanced)/i.test(v.name))||thai[0];if(voice)utter.voice=voice;utter.onstart=()=>{speechUnlocked=true;if(status)status.textContent='🔊 เปิดใช้งานเสียงประกาศแล้ว — พร้อมประกาศชื่อเพลงและผู้ขอ';};utter.onend=()=>{speechUnlocked=true;if(status)status.textContent='✅ ทดสอบเสียงสำเร็จ พร้อมใช้งาน';};utter.onerror=e=>{speechUnlocked=false;if(status)status.textContent='⚠️ เปิดเสียงไม่สำเร็จ กรุณาแตะปุ่มอีกครั้งและตรวจสอบระดับเสียง iPad';console.warn('Speech unlock failed',e);};synth.resume();synth.speak(utter);}

function updateStageToggle(){const btn=document.getElementById('stageToggleBtn');if(!btn)return;const expanded=document.body.classList.contains('stage-expanded');btn.textContent=expanded?'ย่อจอ ⤢':'⛶ ขยายจอ';btn.setAttribute('aria-label',expanded?'ย่อจอ':'ขยายจอ');}
document.getElementById('stageToggleBtn')?.addEventListener('click',()=>{const expanded=document.body.classList.contains('stage-expanded');if(expanded){document.body.classList.remove('stage-expanded');stageManualCompact=true;}else{document.body.classList.add('stage-expanded');stageManualCompact=false;}updateStageToggle();});
function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'',playerVars:{autoplay:1,controls:1,rel:0},events:{onReady:()=>{ready=true;if(state?.current&&state.current.videoId!==lastSongId){lastSongId=state.current.id;startCurrentSong(state.current);}},onStateChange:e=>{if(e.data===YT.PlayerState.PLAYING){if(!stageManualCompact)document.body.classList.add('stage-expanded');updateStageToggle();}if(e.data===YT.PlayerState.ENDED){document.body.classList.remove('stage-expanded');stageManualCompact=false;updateStageToggle();control('next');}}}});}
async function control(action,id){try{await fetch(`/api/rooms/${PARTY_KEY}/control`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id})});await refresh();}catch(e){console.error(e);}}
function render(d){const previous=lastSongId;state=d;document.getElementById('roomTitle').innerHTML=`${esc(d.name)} <em>พร้อมลุย!</em>`;document.getElementById('count').textContent=d.queue.length+' เพลง';renderQueue(d);
document.getElementById('nowPlaying').textContent=d.current?'🎤 กำลังเล่น: '+d.current.title:'ยังไม่มีเพลงที่กำลังเล่น';document.getElementById('emptyStage').style.display=d.current?'none':'flex';document.getElementById('roomStatus').textContent=d.closed?'● ปิดรับเพลงแล้ว':'● เปิดรับเพลง';document.getElementById('closeBtn').textContent=d.closed?'เปิดรับเพลง':'ปิดรับเพลง';
if(d.current&&d.current.id!==previous&&ready){lastSongId=d.current.id;player.stopVideo();startCurrentSong(d.current);}if(!d.current){lastSongId=null;announcementToken++;document.body.classList.remove('stage-expanded');stageManualCompact=false;updateStageToggle();if('speechSynthesis'in window)window.speechSynthesis.cancel();if(ready)player.stopVideo();}}
document.getElementById('queue').addEventListener('click',e=>{const remove=e.target.closest('[data-remove]');if(remove)control('remove',remove.dataset.remove);});
async function refresh(){try{const r=await fetch(`/api/rooms/${PARTY_KEY}`,{cache:'no-store'});if(r.ok)render(await r.json());}catch(e){console.error(e);}}
document.getElementById('nextBtn').onclick=()=>control('next');document.getElementById('pauseBtn').onclick=()=>{if(ready)player.pauseVideo();control('pause');};document.getElementById('playBtn').onclick=()=>{if(ready)player.playVideo();control('play');};document.getElementById('clearBtn').onclick=()=>control('clear');document.getElementById('closeBtn').onclick=()=>control(state&&state.closed?'open':'close');refresh();setInterval(refresh,1800);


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
