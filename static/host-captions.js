(() => {
  const button = document.getElementById('captionToggleBtn');
  const status = document.getElementById('captionStatus');
  const caption = document.getElementById('karaokeCaption');
  if (!button || !status || !caption) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    button.disabled = true;
    status.textContent = 'เบราว์เซอร์นี้ไม่รองรับการรู้จำเสียงทดลอง · แนะนำ Microsoft Edge หรือ Chrome รุ่นล่าสุด';
    return;
  }

  let recognition = null;
  let active = false;
  let restarting = false;
  let finalText = '';
  let restartTimer = null;

  function show(text) {
    const clean = String(text || '').trim();
    caption.textContent = clean;
    caption.classList.toggle('is-visible', Boolean(clean));
  }

  function stop(message) {
    active = false;
    restarting = false;
    clearTimeout(restartTimer);
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
    button.textContent = '🎤 เปิดคำบรรยายเสียงทดลอง';
    button.classList.add('secondary');
    status.textContent = message || 'ปิดคำบรรยายเสียงแล้ว';
  }

  function startRecognition() {
    if (!active || restarting) return;
    restarting = true;
    try {
      recognition = new SpeechRecognition();
      recognition.lang = 'th-TH';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        restarting = false;
        status.textContent = '🎧 กำลังฟังเสียงจากไมโครโฟน · วางไมค์ใกล้ลำโพง';
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const phrase = result[0] && result[0].transcript ? result[0].transcript.trim() : '';
          if (!phrase) continue;
          if (result.isFinal) finalText = (finalText + ' ' + phrase).trim();
          else interim += ' ' + phrase;
        }
        const combined = (finalText + ' ' + interim).trim();
        show(combined.slice(-240));
      };

      recognition.onerror = (event) => {
        restarting = false;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          stop('ไม่ได้รับอนุญาตใช้ไมโครโฟน · อนุญาตไมโครโฟนในแถบที่อยู่เว็บแล้วลองใหม่');
        } else if (event.error === 'audio-capture') {
          stop('ไม่พบไมโครโฟน · ตรวจสอบไมโครโฟนของเครื่อง');
        } else if (event.error === 'network') {
          stop('บริการรู้จำเสียงเชื่อมต่อไม่ได้ · ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          status.textContent = 'เกิดข้อผิดพลาดในการรับเสียง: ' + event.error;
        }
      };

      recognition.onend = () => {
        restarting = false;
        if (active) {
          clearTimeout(restartTimer);
          restartTimer = setTimeout(startRecognition, 350);
        }
      };

      recognition.start();
    } catch (error) {
      restarting = false;
      stop('เริ่มระบบรู้จำเสียงไม่ได้ · กรุณาลองใหม่');
      console.warn('Karaoke speech recognition:', error);
    }
  }

  button.addEventListener('click', () => {
    if (active) {
      stop('ปิดคำบรรยายเสียงแล้ว');
      return;
    }
    finalText = '';
    show('');
    active = true;
    button.textContent = '⏹ ปิดคำบรรยายเสียง';
    button.classList.remove('secondary');
    status.textContent = 'กำลังขออนุญาตใช้ไมโครโฟน...';
    startRecognition();
  });

  window.addEventListener('pagehide', () => {
    active = false;
    clearTimeout(restartTimer);
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
  });
})();