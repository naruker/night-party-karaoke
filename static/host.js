let player=null,ready=false,lastSongId=null,state=null,previewOpenId=null,queueMarkup="",announcementToken=0,stageManualCompact=false;
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function previewMarkup(song){const id=esc(song.videoId);return '<div class="mini-preview"><iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist='+id+'&rel=0" title="ตัวอย่างเพลง '+esc(song.title)+'" allow="autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe></div>';}
function renderQueue(d){const html=d.queue.map((s,i)=>'<li class="queue-song"><span class="num">'+(i+1)+'</span><span class="song"><b>'+esc(s.title)+'</b><small>ขอโดย '+esc(s.by)+'</small></span><button class="tiny" data-remove="'+esc(s.id)+'" aria-label="ลบเพลง">✕</button>'+previewMarkup(s)+'</li>').join('')||'<li class="empty-queue">ยังไม่มีเพลงในคิว</li>';if(html!==queueMarkup){document.getElementById('queue').innerHTML=html;queueMarkup=html;}}
let speechUnlocked=false;
async function startCurrentSong(song){if(!ready||!song)return;stageManualCompact=false;document.body.classList.remove('stage-expanded');updateStageToggle();const token=++announcementToken;const status=document.getElementById('djAnnouncement');const title=String(song.title||'เพลงจาก YouTube').trim();const by=String(song.by||'').trim();document.body.classList.remove('stage-expanded');const play=()=>{if(token!==announcementToken||!state?.current||state.current.videoId!==song.videoId)return;if(status)status.textContent='🎶 กำลังเล่นเพลง';player.loadVideoById(song.videoId);};if(!speechUnlocked){if(status)status.textContent='🔇 แตะ “เปิดใช้งานเสียงประกาศ” ก่อน หากต้องการเสียงอ่าน';window.setTimeout(play,250);return;}if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){play();return;}const synth=window.speechSynthesis;synth.cancel();const voices=synth.getVoices();const thai=voices.filter(v=>v.lang&&v.lang.toLowerCase().startsWith('th'));const voice=thai.find(v=>/siri/i.test(v.name))||thai.find(v=>/(female|woman|kanya|narisa|premium|enhanced)/i.test(v.name))||thai[0];const utter=new SpeechSynthesisUtterance([title,by].filter(Boolean).join(' — '));utter.lang='th-TH';utter.rate=0.88;utter.pitch=1.03;if(voice)utter.voice=voice;let finished=false;const finish=()=>{if(finished||token!==announcementToken)return;finished=true;play();};utter.onend=finish;utter.onerror=finish;synth.resume();synth.speak(utter);window.setTimeout(finish,9000);}
function enableSpeech(){const status=document.getElementById('djAnnouncement');if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){if(status)status.textContent='⚠️ Safari บน iPad ไม่รองรับระบบเสียงอ่าน';return;}const synth=window.speechSynthesis;synth.cancel();const utter=new SpeechSynthesisUtterance('ทดสอบเสียงประกาศภาษาไทย พร้อมใช้งาน');utter.lang='th-TH';utter.rate=0.80;utter.pitch=1.05;const voices=synth.getVoices();const thai=voices.filter(v=>v.lang&&v.lang.toLowerCase().startsWith('th'));const voice=thai.find(v=>/siri/i.test(v.name))||thai.find(v=>/(female|woman|kanya|narisa|premium|enhanced)/i.test(v.name))||thai[0];if(voice)utter.voice=voice;utter.onstart=()=>{speechUnlocked=true;if(status)status.textContent='🔊 เปิดใช้งานเสียงประกาศแล้ว — พร้อมประกาศชื่อเพลงและผู้ขอ';};utter.onend=()=>{speechUnlocked=true;if(status)status.textContent='✅ ทดสอบเสียงสำเร็จ พร้อมใช้งาน';};utter.onerror=e=>{speechUnlocked=false;if(status)status.textContent='⚠️ เปิดเสียงไม่สำเร็จ กรุณาแตะปุ่มอีกครั้งและตรวจสอบระดับเสียง iPad';console.warn('Speech unlock failed',e);};synth.resume();synth.speak(utter);}

function updateStageToggle(){const btn=document.getElementById('stageToggleBtn');if(!btn)return;const expanded=document.body.classList.contains('stage-expanded');btn.textContent=expanded?'ย่อจอ ⤢':'⛶ ขยายจอ';btn.setAttribute('aria-label',expanded?'ย่อจอ':'ขยายจอ');}
document.getElementById('stageToggleBtn')?.addEventListener('click',()=>{const expanded=document.body.classList.contains('stage-expanded');if(expanded){document.body.classList.remove('stage-expanded');stageManualCompact=true;}else{document.body.classList.add('stage-expanded');stageManualCompact=false;}updateStageToggle();});
function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'',playerVars:{autoplay:1,controls:1,rel:0},events:{onReady:()=>{ready=true;if(state?.current&&state.current.videoId!==lastSongId){lastSongId=state.current.id;startCurrentSong(state.current);}},onStateChange:e=>{if(e.data===YT.PlayerState.PLAYING){if(!stageManualCompact)document.body.classList.add('stage-expanded');updateStageToggle();}if(e.data===YT.PlayerState.ENDED){if(!newYearSpecialTrack)showRandomScore(state?.current);newYearSpecialTrack=false;document.body.classList.remove('stage-expanded');stageManualCompact=false;updateStageToggle();control('next');}}}});}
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


// Shared party effects: receive guest cheers and messages without touching the song queue.
let lastPartyEventId=0,newYearSpecialTrack=false;
function showCheer(emoji){
  const layer=document.getElementById('partyFxLayer');if(!layer)return;
  const item=document.createElement('span');item.className='floating-cheer';item.textContent=emoji;
  item.style.left=(8+Math.random()*84)+'%';item.style.setProperty('--drift',((Math.random()*120)-60)+'px');
  layer.appendChild(item);window.setTimeout(()=>item.remove(),3600);
}
let messageTimer=null;
function showPartyMessage(payload){
  const layer=document.getElementById('partyMessageLayer');if(!layer)return;
  layer.replaceChildren();
  const card=document.createElement('div');card.className='party-message-card';
  const quote=document.createElement('strong');quote.textContent=payload.message||'';
  const by=document.createElement('small');by.textContent='💌 '+(payload.by||'แขก');
  card.append(quote,by);layer.appendChild(card);
  if(messageTimer)clearTimeout(messageTimer);
  messageTimer=window.setTimeout(()=>layer.replaceChildren(),7500);
}
const scoreBoard={};
function showScoreCard(payload){
  const box=document.getElementById('scoreOverlay');if(!box)return;
  box.replaceChildren();
  const title=document.createElement('div');title.className='score-award';title.textContent='🏆 '+payload.award;
  const score=document.createElement('div');score.className='score-number';score.textContent=payload.score+'/100';
  const singer=document.createElement('div');singer.className='score-singer';singer.textContent='🎤 '+payload.by;
  box.append(title,score,singer);box.classList.add('visible');
  window.setTimeout(()=>box.classList.remove('visible'),7000);
}
function showRandomScore(song){
  if(!song)return;
  const score=60+Math.floor(Math.random()*41);
  const awards=['เพลงยอดเยี่ยม','นักร้องขวัญใจ','เรียกเสียงฮา'];
  const payload={type:'score',by:song.by||'นักร้อง',song:song.title||'',score,award:awards[Math.floor(Math.random()*awards.length)]};
  showScoreCard(payload);
  fetch('/api/rooms/'+PARTY_KEY+'/party-events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).catch(()=>{});
}
function renderScoreSummary(){
  const box=document.getElementById('scoreSummary');if(!box)return;
  const rows=Object.entries(scoreBoard).sort((a,b)=>b[1].total/b[1].count-a[1].total/a[1].count);
  box.replaceChildren();
  const heading=document.createElement('b');heading.textContent='🏆 ตารางคะแนนเพื่อความสนุก';box.appendChild(heading);
  if(!rows.length){const empty=document.createElement('p');empty.textContent='ยังไม่มีคะแนน ลองร้องเพลงให้จบสักเพลงก่อนนะ';box.appendChild(empty);}
  rows.forEach(([name,data],index)=>{const row=document.createElement('div');row.className='score-row';row.textContent=(index+1)+'. '+name+' — '+Math.round(data.total/data.count)+'/100 ('+data.count+' เพลง)';box.appendChild(row);});
  box.hidden=false;
}
document.getElementById('scoreSummaryBtn')?.addEventListener('click',renderScoreSummary);
async function pollPartyEvents(){
  try{
    const response=await fetch('/api/rooms/'+PARTY_KEY+'/party-events?after='+lastPartyEventId,{cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    data.events.forEach(event=>{
      lastPartyEventId=Math.max(lastPartyEventId,event.id||0);
      const p=event.payload||{};
      if(event.type==='cheer')showCheer(p.emoji||'🎉');
      if(event.type==='message')showPartyMessage(p);
      if(event.type==='score'){
        const name=p.by||'นักร้อง';const entry=scoreBoard[name]||(scoreBoard[name]={total:0,count:0});
        entry.total+=(Number(p.score)||0);entry.count+=1;
      }
    });
  }catch(error){console.warn('Party events unavailable',error);}
}
async function initializePartyEvents(){
  try{
    const response=await fetch('/api/rooms/'+PARTY_KEY+'/party-events?after=0',{cache:'no-store'});
    if(response.ok){const data=await response.json();data.events.forEach(event=>{lastPartyEventId=Math.max(lastPartyEventId,event.id||0);if(event.type==='score'){const p=event.payload||{},name=p.by||'นักร้อง',entry=scoreBoard[name]||(scoreBoard[name]={total:0,count:0});entry.total+=(Number(p.score)||0);entry.count+=1;}});}
  }catch(error){}
  pollPartyEvents();
}
initializePartyEvents();setInterval(pollPartyEvents,1000);

// Countdown to 00:00 on 1 January 2027 in Thailand (UTC+7), independent of device timezone.
const countdownTarget=Date.UTC(2026,11,31,17,0,0);
let countdownCelebrationStarted=false;
function updateNewYearCountdown(){
  const overlay=document.getElementById('countdownOverlay');if(!overlay||countdownCelebrationStarted)return;
  const remaining=countdownTarget-Date.now();
  if(remaining>60000)return;
  overlay.classList.add('visible');
  const seconds=Math.max(0,Math.ceil(remaining/1000));
  const mins=String(Math.floor(seconds/60)).padStart(2,'0');
  const secs=String(seconds%60).padStart(2,'0');
  document.getElementById('countdownNumber').textContent=mins+':'+secs;
  if(remaining<=0){
    countdownCelebrationStarted=true;
    document.getElementById('countdownCaption').textContent='สวัสดีปีใหม่ ๒๕๗๐!';
    overlay.classList.add('fireworks');
    window.setTimeout(()=>{
      overlay.classList.remove('visible','fireworks');
      if(ready&&player){
        document.getElementById('djAnnouncement').textContent='🎆 HAPPY NEW YEAR! กำลังเปิดเพลงฉลองปีใหม่';
        newYearSpecialTrack=true;player.loadVideoById('-ZoRz7bkd_Q');
      }
    },6500);
  }
}
updateNewYearCountdown();setInterval(updateNewYearCountdown,250);


// Search YouTube directly from the host screen; add results through the existing queue API.
const hostSongSearch=document.getElementById('hostSongSearch');
const hostSearchStatus=document.getElementById('hostSearchStatus');
const hostSearchResults=document.getElementById('hostSearchResults');
let hostSearchTimer=null,hostSearchRequest=0,lastHostSearchQuery='';
function clearHostSearchResults(){if(hostSearchResults)hostSearchResults.replaceChildren();}
function renderHostSearchResults(items, resultsEl=hostSearchResults, statusEl=hostSearchStatus){
  resultsEl.replaceChildren();
  if(!items.length){statusEl.textContent='ไม่พบเพลงที่ตรงกับคำค้น ลองพิมพ์ชื่อเพลงหรือศิลปินใหม่ครับ';return;}
  hostSearchStatus.textContent='พบ '+items.length+' เพลง — กดเพิ่มเข้าคิวได้เลย';
  items.forEach(item=>{
    const card=document.createElement('div');card.className='host-search-result';
    const img=document.createElement('img');img.className='host-search-thumb';img.alt='ภาพปกเพลง';img.loading='lazy';img.src=item.thumbnail||'';
    const info=document.createElement('div');info.className='host-search-info';
    const title=document.createElement('b');title.textContent=item.title||'เพลงจาก YouTube';
    const channel=document.createElement('small');channel.textContent=item.channel||'YouTube';
    const add=document.createElement('button');add.type='button';add.className='host-search-add';add.textContent='＋ เพิ่มคิว';
    add.addEventListener('click',async()=>{
      add.disabled=true;add.textContent='กำลังเพิ่ม...';
      try{
        const response=await fetch('/api/rooms/'+PARTY_KEY+'/queue',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({url:'https://www.youtube.com/watch?v='+item.videoId,title:item.title,by:'เจ้าภาพ'})
        });
        const data=await response.json();
        if(!response.ok)throw new Error(data.error||'เพิ่มเพลงไม่สำเร็จ');
        add.textContent='✓ เพิ่มแล้ว';add.classList.add('added');
        hostSearchStatus.textContent='🎉 เพิ่ม "'+item.title+'" เข้าคิวเรียบร้อยแล้ว';
        await refresh();
      }catch(error){add.disabled=false;add.textContent='ลองอีกครั้ง';hostSearchStatus.textContent=error.message||'เพิ่มเพลงไม่สำเร็จ';}
    });
    info.append(title,channel);card.append(img,info,add);resultsEl.appendChild(card);
  });
}
async function searchHostYouTube(query){
  const requestId=++hostSearchRequest;
  hostSearchStatus.textContent='กำลังค้นหาเพลง...';
  try{
    const response=await fetch('/api/youtube/search?q='+encodeURIComponent(query),{cache:'no-store'});
    const data=await response.json();
    if(requestId!==hostSearchRequest)return;
    if(!response.ok)throw new Error(data.error||'ค้นหาไม่สำเร็จ');
    renderHostSearchResults(data.items||[]);
  }catch(error){
    if(requestId!==hostSearchRequest)return;
    clearHostSearchResults();hostSearchStatus.textContent=error.message||'ค้นหาไม่สำเร็จ กรุณาลองใหม่';
  }
}
hostSongSearch?.addEventListener('input',()=>{
  const query=hostSongSearch.value.trim();
  window.clearTimeout(hostSearchTimer);hostSearchRequest++;
  clearHostSearchResults();
  if(query.length<2){hostSearchStatus.textContent='เติมชื่อเพลงหรือศิลปินต่อท้ายคำว่า karaoke';lastHostSearchQuery='';return;}
  if(query===lastHostSearchQuery)return;
  hostSearchStatus.textContent='กำลังรอคำค้น...';
  hostSearchTimer=window.setTimeout(()=>{lastHostSearchQuery=query;searchHostYouTube(query);},850);
});
hostSongSearch?.addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();window.clearTimeout(hostSearchTimer);const query=hostSongSearch.value.trim();if(query.length>=2){lastHostSearchQuery=query;searchHostYouTube(query);}}
});

 
// Dedicated artist-only search: append "karaoke" automatically to the artist name.
const hostArtistSearch=document.getElementById('hostArtistSearch');
const hostArtistSearchStatus=document.getElementById('hostArtistSearchStatus');
const hostArtistSearchResults=document.getElementById('hostArtistSearchResults');
let hostArtistSearchTimer=null,hostArtistSearchRequest=0,lastHostArtistQuery='';
async function searchHostArtist(query){
  const requestId=++hostArtistSearchRequest;
  hostArtistSearchStatus.textContent='กำลังค้นหาเพลงคาราโอเกะของศิลปิน...';
  try{
    const searchTerm=query+' karaoke';
    const response=await fetch('/api/youtube/search?q='+encodeURIComponent(searchTerm),{cache:'no-store'});
    const data=await response.json();
    if(requestId!==hostArtistSearchRequest)return;
    if(!response.ok)throw new Error(data.error||'ค้นหาไม่สำเร็จ');
    renderHostSearchResults(data.items||[],hostArtistSearchResults,hostArtistSearchStatus);
  }catch(error){
    if(requestId!==hostArtistSearchRequest)return;
    hostArtistSearchResults.replaceChildren();
    hostArtistSearchStatus.textContent=error.message||'ค้นหาไม่สำเร็จ กรุณาลองใหม่';
  }
}
hostArtistSearch?.addEventListener('input',()=>{
  const artist=hostArtistSearch.value.trim().replace(/\\s+/g,' ');
  window.clearTimeout(hostArtistSearchTimer);hostArtistSearchRequest++;
  hostArtistSearchResults.replaceChildren();
  if(artist.length<2){hostArtistSearchStatus.textContent='พิมพ์ชื่อศิลปินอย่างน้อย 2 ตัวอักษร';lastHostArtistQuery='';return;}
  if(artist.toLocaleLowerCase()===lastHostArtistQuery)return;
  hostArtistSearchStatus.textContent='กำลังรอคำค้น...';
  hostArtistSearchTimer=window.setTimeout(()=>{lastHostArtistQuery=artist.toLocaleLowerCase();searchHostArtist(artist);},1200);
});
hostArtistSearch?.addEventListener('keydown',event=>{
  if(event.key==='Enter'){
    event.preventDefault();window.clearTimeout(hostArtistSearchTimer);
    const artist=hostArtistSearch.value.trim().replace(/\\s+/g,' ');
    if(artist.length>=2){lastHostArtistQuery=artist.toLocaleLowerCase();searchHostArtist(artist);}
  }
});
