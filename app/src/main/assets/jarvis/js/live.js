/* live.js — Gemini-style hands-free voice chat */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var overlay = $('#liveMode');
  var lines = $('#liveLines');
  var caption = $('#liveCaption');
  var hint = $('#liveHint');
  var micBtn = $('#liveMic');
  var closeBtn = $('#liveClose');
  var nameEl = $('#liveName');

  if (!overlay) return;

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recog = null;
  var isOpen = false;
  var listening = false;
  var working = false;
  var auto = true;
  var finalText = '';
  var lastError = '';
  var restartTimer = null;
  var WAKE = /^(?:(?:hey|হেই|হে|ok|ওকে)\s+)?(?:jarvis|জার্ভিস|জারভিস)(?:[\s,।!?:;-]+|$)/i;

  function stripWake(t) {
    var s = String(t || '').trim();
    var out = s.replace(WAKE, '').trim();
    return out || s;
  }
  function ensureMic(cb) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return cb(true);
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      try { s.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
      cb(true);
    }).catch(function () { cb(false); });
  }

  function cfg() { return window.Jarvis ? window.Jarvis.getConfig() : {}; }
  function herName() {
    var c = cfg();
    return c.mood === 'gf' ? (c.herName || 'Riya') : 'J.A.R.V.I.S';
  }
  function setState(s) {
    overlay.dataset.state = s;
  }
  function clean(s) {
    return String(s || '').replace(/\*\*|__|`/g, '').replace(/https?:\/\/\S+/g, '').trim();
  }
  function addLine(who, text) {
    var div = document.createElement('div');
    div.className = 'll ' + (who === 'me' ? 'me' : 'her');
    var b = document.createElement('b');
    b.textContent = who === 'me' ? 'you' : herName();
    div.appendChild(b);
    div.appendChild(document.createTextNode(clean(text)));
    lines.appendChild(div);
    while (lines.children.length > 5) lines.removeChild(lines.firstChild);
  }
  function resetLines() { lines.innerHTML = ''; }

  function initRecog() {
    if (!SR) return null;
    recog = new SR();
    recog.continuous = false;
    recog.interimResults = true;
    recog.maxAlternatives = 1;
    recog.lang = cfg().sttLang || 'bn-BD';

    recog.onstart = function () {
      listening = true;
      lastError = '';
      setState('listening');
      caption.textContent = 'শুনছি… কথা বলো';
      hint.textContent = 'hands-free · ট্যাপ করে থামাও';
    };

    recog.onresult = function (e) {
      var interim = '', final = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (final) finalText = final;
      var live = final || interim;
      if (live) caption.textContent = '“' + live.slice(0, 60) + (live.length > 60 ? '…' : '') + '”';
    };

    recog.onerror = function (e) {
      lastError = e.error;
      listening = false;
      var map = {
        'not-allowed': 'মাইকের অনুমতি দরকার',
        'service-not-allowed': 'voice service বন্ধ আছে',
        'no-speech': 'কিছু শোনা যায়নি',
        'network': 'ইন্টারনেট দরকার',
        'audio-capture': 'মাইক পাওয়া যাচ্ছে না',
        'language-not-supported': 'এই ভাষা সাপোর্টেড না'
      };
      if (e.error !== 'aborted') {
        caption.textContent = map[e.error] || ('voice error: ' + e.error);
        if (window.Jarvis) window.Jarvis.toast(map[e.error] || ('voice error: ' + e.error));
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        auto = false;
        hint.textContent = 'মাইকের অনুমতি ছাড়া ভয়েস চলবে না · টাইপ করে চ্যাট করো';
      }
      setState('idle');
    };

    recog.onend = function () {
      listening = false;
      var text = finalText.trim();
      finalText = '';
      if (text) {
        process(text);
        return;
      }
      if (!isOpen) return;
      if (auto && lastError !== 'not-allowed' && lastError !== 'service-not-allowed') {
        restartTimer = setTimeout(function () {
          if (isOpen && auto && !working && !listening) startListening();
        }, 600);
      } else if (lastError === 'no-speech') {
        caption.textContent = 'ট্যাপ করে আবার বলো';
      }
    };
    return recog;
  }

  function startListening() {
    if (!isOpen || working || listening) return;
    if (!SR) {
      caption.textContent = 'এই browser-এ voice input নেই';
      hint.textContent = 'Chrome-এ খুললে ভয়েস চ্যাট কাজ করবে · এখন টাইপ করে চ্যাট করো';
      return;
    }
    if (!recog) initRecog();
    if (!recog) return;
    recog.lang = cfg().sttLang || 'bn-BD';
    clearTimeout(restartTimer);
    try {
      recog.start();
    } catch (e) {
      restartTimer = setTimeout(function () {
        if (isOpen && !working && !listening) startListening();
      }, 400);
    }
  }

  function stopListening() {
    auto = false;
    clearTimeout(restartTimer);
    if (recog) { try { recog.abort(); } catch (e) {} }
    listening = false;
    setState('idle');
    caption.textContent = 'থামানো হয়েছে · আবার কথা বলতে মাইকে ট্যাপ করো';
    hint.textContent = 'tap to talk';
  }

  async function process(text) {
    if (!isOpen || working) return;
    text = stripWake(text);
    working = true;
    setState('thinking');
    caption.textContent = 'ভাবছি…';
    hint.textContent = 'thinking…';
    addLine('me', text);

    try {
      var res = await window.Jarvis.ask(text);
      if (!res) {
        working = false;
        if (isOpen) {
          caption.textContent = 'একটু অপেক্ষা করো…';
          setTimeout(function () { if (isOpen) startListening(); }, 900);
        }
        return;
      }
      addLine('her', res.speakText || res.text);
      setState('speaking');
      caption.textContent = 'বলছি…';
      hint.textContent = 'speaking…';
      await window.Jarvis.speak(res.speakText || res.text, res.lang || 'bn');
    } catch (e) {
      addLine('her', 'একটু সমস্যা হলো… আবার বলবে?');
    }

    working = false;
    if (!isOpen) return;
    setState('idle');
    if (auto) {
      caption.textContent = 'আবার বলো…';
      restartTimer = setTimeout(function () {
        if (isOpen && auto && !working && !listening) startListening();
      }, 450);
    } else {
      caption.textContent = 'ট্যাপ করে আবার শুরু করো';
    }
  }

  function openMode() {
    if (isOpen) return;
    if (window.Voice && Voice.unlock) Voice.unlock();
    isOpen = true;
    auto = true;
    working = false;
    finalText = '';
    lastError = '';
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    nameEl.textContent = herName();
    resetLines();
    setState('idle');
    caption.textContent = 'শুনছি… কথা বলো';
    hint.textContent = 'hands-free · ট্যাপ করে থামাও';
    addLine('her', cfg().mood === 'gf' ? 'হ্যাঁ জান, বলো — আমি শুনছি 💗' : 'বলুন স্যার, আমি শুনছি।');
    if (window.Jarvis) window.Jarvis.stopSpeech();
    ensureMic(function (ok) {
      if (!ok) {
        caption.textContent = 'মাইকের অনুমতি দরকার';
        hint.textContent = 'ব্রাউজার/অ্যাপ সেটিংসে মাইক চালু করুন';
        return;
      }
      setTimeout(startListening, 300);
    });
  }

  function closeMode() {
    isOpen = false;
    auto = false;
    clearTimeout(restartTimer);
    if (recog) { try { recog.abort(); } catch (e) {} }
    listening = false;
    working = false;
    if (window.Jarvis) window.Jarvis.stopSpeech();
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    setState('idle');
  }

  micBtn.addEventListener('click', function () {
    if (listening || working) { stopListening(); return; }
    auto = true;
    startListening();
  });
  closeBtn.addEventListener('click', closeMode);

  window.LiveMode = { open: openMode, close: closeMode };
})();
