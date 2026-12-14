/* app.js — JARVIS UI, moods, chat, voice I/O */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var KEY_SET = 'jarvis.settings.v1';
  var KEY_CHAT = 'jarvis.chat.v1';

  var DEFAULTS = {
    provider: 'offline',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: '',
    sttLang: 'bn-BD',
    city: 'Dhaka',
    rate: 1,
    pitch: 1.3,
    voiceOut: true,
    voiceURI: '',
    mood: 'jarvis',
    herName: 'Riya',
    avatar: true,
    outfit: 'pink',
    avatarBg: 'night',
    ttsEngine: 'device',
    geminiVoice: 'Kore',
    ttsKey: ''
  };

  function read(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var cfg = Object.assign({}, DEFAULTS, read(KEY_SET, {}));
  var messages = read(KEY_CHAT, []);
  if (!Array.isArray(messages)) messages = [];

  var els = {
    chat: $('#chat'), input: $('#input'), mic: $('#btnMic'), send: $('#btnSend'),
    voiceBtn: $('#btnVoice'), moodBtn: $('#btnMood'), settingsBtn: $('#btnSettings'),
    clearBtn: $('#btnClear'), statusText: $('#statusText'), orbSub: $('#orbSub'),
    orbTitle: $('#orbTitle'), brandText: $('#brandText'), chips: $('#chips'),
    engine: $('#engineBadge'), modal: $('#settingsModal'), toast: $('#toast'), orb: $('#orb'),
    memBtn: $('#btnMemory'), memModal: $('#memoryModal')
  };

  var busy = false;
  var phase = 'idle';
  var speakSeq = 0;
  var warnedBnVoice = false;
  var audioCtx = null;
  var hiddenAt = 0;

  var PHASE = {
    idle: { label: 'standby', sub: 'মাইক চাপুন বা টাইপ করুন · tap mic or type' },
    listening: { label: 'listening', sub: 'শুনছি… · listening' },
    thinking: { label: 'processing', sub: 'ভাবছি… · thinking' },
    speaking: { label: 'speaking', sub: 'বলছি… · speaking' }
  };
  var PALETTES = {
    jarvis: { idle: '#38d6ff', listening: '#ffc857', thinking: '#b18cff', speaking: '#7dffb2' },
    gf: { idle: '#ff86c2', listening: '#ffb37a', thinking: '#c99bff', speaking: '#ffa8d8' },
    friend: { idle: '#7dffb2', listening: '#ffd166', thinking: '#9b8cff', speaking: '#5ee0ff' }
  };
  function palette() {
    return PALETTES[cfg.mood === 'gf' ? 'gf' : cfg.mood === 'friend' ? 'friend' : 'jarvis'];
  }

  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cleanAscii(s) {
    return String(s == null ? '' : s).replace(/[^\x20-\x7E]/g, '').trim();
  }
  function format(text) {
    return esc(text)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }
  function strip(text) {
    return String(text || '').replace(/`/g, '').replace(/\*\*|__/g, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
      .replace(/^[ \t]*#+[ \t]*/gm, '').replace(/https?:\/\/\S+/g, '')
      .replace(/\n{2,}/g, '\n').trim();
  }
  function detectLang(t) { return Brain.hasBn(t) ? 'bn' : 'en'; }
  function saveChat() {
    write(KEY_CHAT, messages.slice(-60).map(function (m) {
      return { id: m.id, role: m.role, text: m.text, links: m.links || null, time: m.time };
    }));
  }
  function scrollChat(force) {
    if (!els.chat) return;
    if (force) { try { els.chat.scrollTo({ top: els.chat.scrollHeight, behavior: 'smooth' }); return; } catch (e) {} }
    els.chat.scrollTop = els.chat.scrollHeight;
  }

  var toastTimer = null;
  function toast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 3400);
  }

  function unlockAudio() {
    try {
      if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      if (window.Voice && Voice.unlock) Voice.unlock();
    } catch (e) {}
  }
  function beep() {
    try {
      unlockAudio();
      if (!audioCtx) return;
      [880, 1180].forEach(function (freq, i) {
        var t = audioCtx.currentTime + i * 0.18;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t); o.stop(t + 0.45);
      });
    } catch (e) {}
  }

  function setPhase(p) {
    if (!PHASE[p]) p = 'idle';
    phase = p;
    document.body.dataset.phase = p;
    if (els.statusText) els.statusText.textContent = PHASE[p].label;
    if (els.orbSub && p !== 'listening') els.orbSub.textContent = PHASE[p].sub;
    if (els.mic) els.mic.classList.toggle('listening', p === 'listening');
  }

  /* ------------------------------------------------------------- messages */
  function herLabel() {
    if (cfg.mood === 'gf') return cfg.herName || 'Riya';
    if (cfg.mood === 'friend') return 'দোস্ত';
    return 'jarvis';
  }
  function avatarText() {
    return cfg.mood === 'gf' ? '♥' : cfg.mood === 'friend' ? 'F' : 'J';
  }

  function renderMessage(m) {
    var node = document.createElement('div');
    node.className = 'msg ' + (m.role === 'user' ? 'user' : 'jarvis');
    node.dataset.id = m.id || uid();

    var av = document.createElement('div');
    av.className = 'avatar';
    av.textContent = m.role === 'user' ? 'YOU' : avatarText();

    var col = document.createElement('div');
    col.className = 'col';
    var who = document.createElement('div');
    who.className = 'who';
    who.textContent = m.role === 'user' ? 'you' : herLabel();

    var bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.innerHTML = format(m.text || '');

    col.appendChild(who); col.appendChild(bubble);
    node.appendChild(av); node.appendChild(col);
    if (m.links && m.links.length) renderLinks(node, m.links);
    els.chat.appendChild(node);
    scrollChat();
    return node;
  }

  function renderLinks(node, links) {
    var row = node.querySelector('.links');
    if (!row) {
      row = document.createElement('div'); row.className = 'links';
      node.querySelector('.col').appendChild(row);
    }
    row.innerHTML = '';
    links.forEach(function (l) {
      if (!l || !l.url) return;
      var a = document.createElement('a');
      a.className = 'link-chip'; a.href = l.url; a.rel = 'noopener';
      if (/^https?:/i.test(l.url)) a.target = '_blank';
      a.textContent = l.label || l.url;
      row.appendChild(a);
    });
  }

  function bubbleOf(m) {
    var node = els.chat.querySelector('[data-id="' + m.id + '"]');
    return node ? node.querySelector('.bubble') : null;
  }
  function updateBubble(m) {
    var b = bubbleOf(m);
    if (b) b.innerHTML = format(m.text || '');
    scrollChat();
  }

  function addMessage(role, text, extra) {
    var m = { id: uid(), role: role, text: text, links: (extra && extra.links) || null, time: Date.now() };
    messages.push(m);
    saveChat();
    return { m: m, node: renderMessage(m) };
  }

  function showTyping() {
    var node = document.createElement('div');
    node.className = 'msg jarvis';
    node.innerHTML = '<div class="avatar">' + avatarText() + '</div><div class="col"><div class="who">' + esc(herLabel()) + '</div><div class="bubble typing"><i></i><i></i><i></i></div></div>';
    els.chat.appendChild(node);
    scrollChat();
    return node;
  }
  function hideTyping(node) { if (node && node.parentNode) node.parentNode.removeChild(node); }

  function typeWriter(bubble, text) {
    return new Promise(function (resolve) {
      if (!bubble) return resolve();
      if (!text || text.length > 320) { bubble.innerHTML = format(text); scrollChat(); return resolve(); }
      var total = Math.min(1500, 320 + text.length * 9);
      var step = Math.max(2, Math.ceil(text.length / (total / 16)));
      var i = 0;
      var timer = setInterval(function () {
        i = Math.min(text.length, i + step);
        bubble.innerHTML = format(text.slice(0, i)) + '<span class="caret"></span>';
        scrollChat();
        if (i >= text.length) {
          clearInterval(timer);
          bubble.innerHTML = format(text);
          resolve();
        }
      }, 16);
    });
  }

  /* ----------------------------------------------------------------- TTS */
  function speakAsync(text, lang, force) {
    var clean = strip(text);
    if (!clean) return Promise.resolve(false);
    if (!force && !cfg.voiceOut) return Promise.resolve(false);
    if (lang === 'bn' && !Voice.hasVoice('bn') && !warnedBnVoice &&
      !(window.JarvisNative && window.JarvisNative.ttsAvailable && window.JarvisNative.ttsAvailable())) {
      warnedBnVoice = true;
      toast('বাংলা voice পাওয়া যায়নি — ডিভাইসে Bengali TTS যোগ করুন (Settings → Text-to-speech)');
    }
    speakSeq++;
    var my = speakSeq;
    setPhase('speaking');
    return Voice.speak(clean, {
      lang: lang === 'bn' ? 'bn-BD' : 'en-US',
      rate: Number(cfg.rate) || 1,
      preferFemale: true,
      voiceURI: cfg.voiceURI || '',
      pitch: Number(cfg.pitch) || 1.3,
      engine: cfg.ttsEngine || 'device',
      geminiVoice: cfg.geminiVoice || 'Kore',
      ttsKey: cfg.ttsKey || '',
      apiKey: cfg.apiKey || ''
    }).then(function (ok) {
      if (my === speakSeq && phase === 'speaking') setPhase('idle');
      return ok;
    });
  }
  function speakOut(text, lang) { return speakAsync(text, lang, true); }

  /* -------------------------------------------------------------- respond */
  function scheduleTimer(timer) {
    if (!timer || !timer.ms) return;
    setTimeout(function () {
      beep();
      var lang = timer.lang || 'bn';
      var text = lang === 'bn'
        ? '⏰ সময় হয়ে গেছে' + (timer.what ? ' — ' + timer.what : '') + '।'
        : '⏰ Time\'s up' + (timer.what ? ' — ' + timer.what : '') + '.';
      deliver({ text: text, lang: lang });
    }, Math.max(500, timer.ms));
  }

  async function deliver(res) {
    res = res || {};
    var text = res.text || '…';
    var lang = res.lang || detectLang(text);
    var added = addMessage('jarvis', text, { links: res.links });
    var bubble = added.node.querySelector('.bubble');
    if (res.links) renderLinks(added.node, res.links);
    scrollChat(true);
    if (text.length <= 320) await typeWriter(bubble, text);
    else { bubble.innerHTML = format(text); scrollChat(); }
    if (res.timer) scheduleTimer(res.timer);
    if (res.speak !== false) speakOut(res.speakText || text, lang);
  }

  function history() {
    return messages.filter(function (m) { return m.role === 'user' || m.role === 'jarvis'; })
      .slice(-14).map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', text: m.text }; });
  }

  async function ask(text) {
    text = String(text || '').trim();
    if (!text || busy) return null;
    busy = true;
    speakSeq++; Voice.stop();
    var prev = history();
    addMessage('user', text);
    setPhase('thinking');
    try {
      var res = await Brain.reply(text, prev, cfg, {});
      var added = addMessage('jarvis', res.text, { links: res.links });
      if (res.links) renderLinks(added.node, res.links);
      if (res.timer) scheduleTimer(res.timer);
      scrollChat(true);
      return res;
    } catch (e) {
      var msg = 'কিছু একটা সমস্যা হয়েছে — ' + (e && e.message ? e.message : 'unknown error');
      addMessage('jarvis', msg);
      return { text: msg, lang: 'bn', speak: false };
    } finally {
      busy = false;
      if (phase === 'thinking') setPhase('idle');
    }
  }

  async function send(raw) {
    var text = String(raw == null ? els.input.value : raw).trim();
    if (!text || busy) return;
    text = stripWake(text);
    busy = true;
    els.input.value = '';
    unlockAudio();
    speakSeq++; Voice.stop();

    var prev = history();
    addMessage('user', text);
    setPhase('thinking');
    var typing = showTyping();
    var started = false, sm = null, sn = null;

    try {
      var res = await Brain.reply(text, prev, cfg, {
        onToken: function (partial) {
          if (!started) {
            started = true;
            hideTyping(typing);
            var a = addMessage('jarvis', '');
            sm = a.m; sn = a.node;
          }
          sm.text = partial;
          updateBubble(sm);
        }
      });
      hideTyping(typing);
      if (started && sm) {
        sm.text = (res && res.text) || sm.text;
        updateBubble(sm);
        if (res && res.links) renderLinks(sn, res.links);
        if (res && res.timer) scheduleTimer(res.timer);
        saveChat();
        if (!res || res.speak !== false) speakOut((res && (res.speakText || res.text)) || sm.text, (res && res.lang) || detectLang(sm.text));
      } else {
        await deliver(res || {});
      }
    } catch (e) {
      hideTyping(typing);
      await deliver({ text: 'সমস্যা হয়েছে — ' + (e && e.message ? e.message : 'unknown error'), lang: 'bn', speak: false });
    } finally {
      busy = false;
      if (phase === 'thinking') setPhase('idle');
    }
  }

  /* ---------------------------------------------------------------- voice */
  var WAKE = /^(?:(?:hey|হেই|হে|ok|ওকে)\s+)?(?:jarvis|জার্ভিস|জারভিস)(?:[\s,।!?:;-]+|$)/i;
  function stripWake(t) {
    var s = String(t || '').trim();
    var out = s.replace(WAKE, '').trim();
    return out || s;
  }
  function requestMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(true);
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
      return true;
    }).catch(function () { return false; });
  }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recog = null;
  var gotFinal = false;

  function ensureRecog() {
    if (!SR) return null;
    if (recog) return recog;
    recog = new SR();
    recog.continuous = false;
    recog.interimResults = true;
    recog.maxAlternatives = 1;
    recog.lang = cfg.sttLang || 'bn-BD';

    recog.onstart = function () {
      gotFinal = false;
      setPhase('listening');
      els.orbSub.textContent = 'শুনছি… বলুন';
    };
    recog.onresult = function (e) {
      var interim = '', final = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (interim) els.input.value = interim;
      if (final) { els.input.value = final; gotFinal = true; }
      var live = final || interim;
      if (live) els.orbSub.textContent = '“' + live.slice(0, 56) + (live.length > 56 ? '…' : '') + '”';
    };
    recog.onerror = function (e) {
      gotFinal = false;
      var map = {
        'not-allowed': 'মাইকের অনুমতি দরকার — অ্যাপ/ব্রাউজার সেটিংসে মাইক চালু করুন',
        'service-not-allowed': 'এই ডিভাইসে voice service বন্ধ আছে',
        'no-speech': 'কিছু শোনা যায়নি — আবার চেষ্টা করুন',
        'network': 'voice input-এর জন্য ইন্টারনেট দরকার',
        'audio-capture': 'মাইক পাওয়া যাচ্ছে না',
        'language-not-supported': 'এই ভাষা voice input-এ সাপোর্টেড না — Settings থেকে ভাষা বদলান',
        'aborted': ''
      };
      if (e.error !== 'aborted') toast(map[e.error] || ('voice error: ' + e.error));
      setPhase('idle');
    };
    recog.onend = function () {
      var value = els.input.value.trim();
      if (gotFinal && value && !busy) send(value);
      else if (phase === 'listening') setPhase('idle');
      gotFinal = false;
    };
    return recog;
  }

  function toggleMic() {
    var nativeSpeech = !!(window.JarvisNative && window.JarvisNative.nativeSpeechAvailable && window.JarvisNative.nativeSpeechAvailable());
    if (nativeSpeech) {
      if (phase === 'listening') {
        try { window.JarvisNative.stopVoiceInput(); } catch (e) {}
        setPhase('idle');
        return;
      }
      if (busy) return;
      unlockAudio();
      speakSeq++; Voice.stop();
      setPhase('listening');
      if (els.orbSub) els.orbSub.textContent = 'শুনছি… বলুন';
      try { window.JarvisNative.startVoiceInput(cfg.sttLang || 'bn-BD'); }
      catch (e) { setPhase('idle'); toast('ভয়েস চালু করা যাচ্ছে না'); }
      return;
    }
    var r = ensureRecog();
    if (!r) { toast('এই browser-এ voice input নেই — নিচে টাইপ করুন'); els.input.focus(); return; }
    if (phase === 'listening') {
      gotFinal = false;
      try { r.abort(); } catch (e) {}
      setPhase('idle');
      return;
    }
    if (busy) return;
    unlockAudio();
    speakSeq++; Voice.stop();
    r.lang = cfg.sttLang || 'bn-BD';
    var begin = function () {
      try { r.start(); }
      catch (e) {
        try { r.stop(); } catch (e2) {}
        setTimeout(function () { try { r.start(); } catch (e3) {} }, 250);
      }
    };
    requestMic().then(function (ok) {
      if (!ok) { toast('মাইকের অনুমতি দরকার'); return; }
      begin();
    });
  }

  /* --------------------------------------------------------------- chips */
  var CHIPS = {
    jarvis: [
      { label: 'কয়টা বাজে?', send: 'কয়টা বাজে?' },
      { label: '🌤 আজকের আবহাওয়া', send: 'আজকের আবহাওয়া' },
      { label: '⏱ 5 min timer', send: 'set a 5 minute timer' },
      { label: '😄 কৌতুক', send: 'কৌতুক বলো' },
      { label: '📝 নোট দেখাও', send: 'নোট দেখাও' },
      { label: 'কী করতে পারো?', send: 'help' }
    ],
    gf: [
      { label: 'কী করছো?', send: 'কী করছো?' },
      { label: 'আমাকে ভালোবাসো?', send: 'আমাকে ভালোবাসো?' },
      { label: 'কমপ্লিমেন্ট দাও', send: 'কমপ্লিমেন্ট দাও' },
      { label: 'মন খারাপ', send: 'মন খারাপ' },
      { label: '😄 কৌতুক', send: 'কৌতুক বলো' },
      { label: 'গুড নাইট', send: 'good night' }
    ],
    friend: [
      { label: 'কী খবর?', send: 'কী খবর?' },
      { label: 'বোর লাগছে', send: 'বোর লাগছে' },
      { label: 'কী করব ভাবো', send: 'কী করব ভাবো' },
      { label: 'মোটিভেট করো', send: 'মোটিভেট করো' },
      { label: '😄 কৌতুক', send: 'কৌতুক বলো' },
      { label: '🌤 আজকের আবহাওয়া', send: 'আজকের আবহাওয়া' }
    ]
  };

  function renderChips() {
    els.chips.innerHTML = '';
    (CHIPS[cfg.mood === 'gf' ? 'gf' : cfg.mood === 'friend' ? 'friend' : 'jarvis']).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'chip'; b.type = 'button'; b.textContent = c.label;
      b.addEventListener('click', function () {
        unlockAudio();
        if (c.label.slice(-1) === '…') { els.input.value = c.send; els.input.focus(); return; }
        send(c.send);
      });
      els.chips.appendChild(b);
    });
  }

  /* -------------------------------------------------------------- welcome */
  function welcome() {
    var h = new Date().getHours();
    var text;
    if (cfg.mood === 'gf') {
      text = (h < 4 ? 'এখনো জেগে আছো, জান?' : h < 12 ? 'শুভ সকাল, জান!' : h < 17 ? 'শুভ অপরাহ্ন, জান!' : h < 20 ? 'শুভ সন্ধ্যা, জান!' : 'শুভ রাত্রি, জান!') +
        '\n\nআমি **' + (cfg.herName || 'Riya') + '** — তোমার মানুষ 💗 মাইক চেপে কথা বলো, নয়তো টাইপ করো। মাঝে মাঝে মাইক চেপে আমি নিজেও কথা বলব।';
    } else if (cfg.mood === 'friend') {
      text = (h < 4 ? 'এখনো জেগে আছো নাকি?' : h < 12 ? 'শুভ সকাল' : h < 17 ? 'কী খবর' : h < 20 ? 'শুভ সন্ধ্যা' : 'রাত জাগা আড্ডা?') +
        ', দোস্ত! আমি তোমার বন্ধু — J.A.R.V.I.S-এর ফ্রেন্ড মোড 😎\n\n🎙 মাইক চেপে বাংলা বা English-এ বলো, নয়তো টাইপ করো। গসিপ, প্ল্যান, পড়া, কোড — যা নিয়েই হোক, আড্ডা দিই।';
    } else {
      text = (h < 5 ? 'রাত জেগে আছেন?' : h < 12 ? 'শুভ সকাল' : h < 17 ? 'শুভ অপরাহ্ন' : h < 20 ? 'শুভ সন্ধ্যা' : 'শুভ রাত্রি') +
        ', স্যার। আমি **J.A.R.V.I.S** — আপনার ব্যক্তিগত সহকারী।\n\n🎙 মাইক চেপে বাংলা বা English-এ কথা বলুন, নয়তো নিচে টাইপ করুন। “কী করতে পারো?” লিখলে সব কমান্ড দেখাব।';
    }
    addMessage('jarvis', text);
  }

  function renderAll() {
    els.chat.innerHTML = '';
    if (!messages.length) { welcome(); return; }
    messages.slice(-40).forEach(function (m) {
      if (!m || (m.role !== 'user' && m.role !== 'jarvis')) return;
      if (!m.id) m.id = uid();
      renderMessage(m);
    });
    scrollChat();
  }

  /* ---------------------------------------------------------------- modal */
  function syncAiFields() {
    $('#aiFields').style.display = $('#provider').value === 'offline' ? 'none' : 'block';
  }
  function syncMoodFields() {
    $('#herNameField').style.display = $('#mood').value === 'gf' ? 'flex' : 'none';
    var af = $('#avatarFields');
    if (af) af.style.display = $('#mood').value === 'gf' ? 'block' : 'none';
  }
  function syncVoiceFields() {
    var f = $('#geminiVoiceField');
    var sel = $('#ttsEngine');
    if (f) f.style.display = sel && sel.value === 'gemini' ? 'flex' : 'none';
  }
  function fillVoiceOptions() {
    var sel = $('#voiceSelect');
    if (!sel) return;
    var list = (window.Voice && Voice.list) ? Voice.list() : [];
    sel.innerHTML = '';
    var auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Auto — মেয়েলি ভয়েস (সুপারিশ)';
    sel.appendChild(auto);
    list.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v.voiceURI;
      o.textContent = v.name + ' · ' + v.lang;
      sel.appendChild(o);
    });
    sel.value = cfg.voiceURI || '';
  }
  function fillSettings() {
    $('#provider').value = cfg.provider || 'offline';
    $('#baseUrl').value = cfg.baseUrl || '';
    $('#model').value = cfg.model || '';
    $('#apiKey').value = cfg.apiKey || '';
    if ($('#ttsEngine')) $('#ttsEngine').value = cfg.ttsEngine || 'device';
    if ($('#geminiVoice')) $('#geminiVoice').value = cfg.geminiVoice || 'Kore';
    if ($('#ttsKey')) $('#ttsKey').value = cfg.ttsKey || '';
    syncVoiceFields();
    $('#sttLang').value = cfg.sttLang || 'bn-BD';
    $('#city').value = cfg.city || '';
    $('#rate').value = cfg.rate || 1;
    $('#rateVal').textContent = (Number(cfg.rate) || 1).toFixed(2).replace(/0$/, '') + '×';
    if ($('#pitch')) {
      $('#pitch').value = cfg.pitch || 1.3;
      $('#pitchVal').textContent = (Number(cfg.pitch) || 1.3).toFixed(2);
    }
    if ($('#voiceInfo')) $('#voiceInfo').textContent = '';
    $('#mood').value = cfg.mood || 'jarvis';
    $('#herName').value = cfg.herName || '';
    if ($('#avatarOn')) $('#avatarOn').value = cfg.avatar === false ? '0' : '1';
    if ($('#outfit')) $('#outfit').value = cfg.outfit || 'pink';
    if ($('#avatarBg')) $('#avatarBg').value = cfg.avatarBg || 'night';
    if ($('#appPin')) $('#appPin').value = '';
    fillVoiceOptions();
    $('#testResult').textContent = '';
    $('#testResult').className = 'test-result';
    var buildEl = $('#buildInfo');
    if (buildEl) {
      var src = '';
      try { src = document.querySelector('script[src*="app.js"]').getAttribute('src') || ''; } catch (e) {}
      var ver = (src.match(/v=(\d+)/) || [])[1];
      buildEl.textContent = 'JARVIS build ' + (ver ? 'v' + ver : 'dev') + ' · ' + (location.host || location.protocol);
    }
    syncAiFields(); syncMoodFields();
  }
  function readForm() {
    return {
      provider: $('#provider').value,
      baseUrl: cleanAscii($('#baseUrl').value),
      model: cleanAscii($('#model').value),
      apiKey: cleanAscii($('#apiKey').value),
      sttLang: $('#sttLang').value,
      city: $('#city').value.trim(),
      rate: Number($('#rate').value) || 1,
      pitch: Number($('#pitch') ? $('#pitch').value : cfg.pitch) || 1.3,
      voiceURI: $('#voiceSelect') ? $('#voiceSelect').value : (cfg.voiceURI || ''),
      mood: $('#mood').value,
      herName: $('#herName').value.trim() || 'Riya',
      avatar: $('#avatarOn') ? $('#avatarOn').value === '1' : true,
      outfit: $('#outfit') ? $('#outfit').value : 'pink',
      avatarBg: $('#avatarBg') ? $('#avatarBg').value : 'night',
      ttsEngine: $('#ttsEngine') ? $('#ttsEngine').value : 'device',
      geminiVoice: $('#geminiVoice') ? $('#geminiVoice').value : 'Kore',
      ttsKey: $('#ttsKey') ? cleanAscii($('#ttsKey').value) : '',
      voiceOut: cfg.voiceOut
    };
  }
  function providerChanged() {
    syncAiFields();
    var p = $('#provider').value;
    var bu = $('#baseUrl').value.trim();
    var model = $('#model').value.trim();
    if (p === 'gemini') {
      if (!bu || /api\.openai\.com/.test(bu)) $('#baseUrl').value = 'https://generativelanguage.googleapis.com/v1beta/openai';
      if (!model || model === 'gpt-4o-mini') $('#model').value = 'gemini-3.5-flash';
    } else if (p === 'openai') {
      if (!bu || /generativelanguage/.test(bu)) $('#baseUrl').value = DEFAULTS.baseUrl;
      if (!model || /gemini/.test(model)) $('#model').value = DEFAULTS.model;
    }
  }
  function openSettings() { fillSettings(); els.modal.classList.add('open'); els.modal.setAttribute('aria-hidden', 'false'); }
  function closeSettings() { els.modal.classList.remove('open'); els.modal.setAttribute('aria-hidden', 'true'); }

  /* ------------------------------------------------------- memory view */
  var memCat = 'all';
  var memQuery = '';

  function renderMemoryTabs() {
    var tabs = $('#memTabs');
    if (!tabs || !window.Memory) return;
    tabs.innerHTML = '';
    var list = [{ key: 'all', label: 'সব', icon: '🧠' }];
    Object.keys(Memory.CATS).forEach(function (k) {
      list.push({ key: k, label: Memory.CATS[k].bn, icon: Memory.CATS[k].icon });
    });
    list.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mem-tab' + (memCat === t.key ? ' active' : '');
      b.textContent = t.icon + ' ' + t.label;
      b.addEventListener('click', function () {
        memCat = t.key; memQuery = '';
        var s = $('#memSearch'); if (s) s.value = '';
        renderMemoryTabs(); renderMemory();
      });
      tabs.appendChild(b);
    });
  }

  function renderMemory() {
    var listEl = $('#memList');
    if (!listEl || !window.Memory) return;
    var items = memQuery ? Memory.search(memQuery) : (memCat === 'all' ? Memory.all() : Memory.byCat(memCat));
    items = items.slice().reverse();
    listEl.innerHTML = '';
    if (!items.length) {
      listEl.innerHTML = '<div class="mem-empty">এখনো কিছু নেই — নিচে লিখে যোগ করুন।</div>';
      return;
    }
    items.forEach(function (m) {
      var row = document.createElement('div');
      row.className = 'mem-item';
      row.dataset.id = m.id;

      var icon = document.createElement('span');
      icon.className = 'mem-icon';
      icon.textContent = (Memory.CATS[m.cat] || Memory.CATS.personal).icon;

      var body = document.createElement('div');
      body.className = 'mem-body';
      var txt = document.createElement('div');
      txt.className = 'mem-text';
      txt.textContent = m.text;
      var meta = document.createElement('div');
      meta.className = 'mem-meta';
      var c = Memory.CATS[m.cat] || Memory.CATS.personal;
      meta.textContent = c.bn + (m.date ? ' · ' + Memory.dateLabel(m.date) : '') + ' · ' + new Date(m.at).toLocaleDateString();
      body.appendChild(txt); body.appendChild(meta);

      var edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'mem-act'; edit.textContent = '✎'; edit.title = 'Edit';
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'mem-act'; del.textContent = '🗑'; del.title = 'Delete';

      edit.addEventListener('click', function () {
        var input = document.createElement('input');
        input.className = 'mem-edit'; input.value = m.text; input.maxLength = 240;
        txt.replaceWith(input); input.focus(); input.select();
        var finished = false;
        function done(save) {
          if (finished) return;
          finished = true;
          if (save && input.value.trim()) Memory.update(m.id, input.value.trim());
          renderMemory();
        }
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') done(true);
          else if (e.key === 'Escape') done(false);
        });
        input.addEventListener('blur', function () { done(true); });
      });
      del.addEventListener('click', function () { Memory.remove(m.id); renderMemory(); });

      row.appendChild(icon); row.appendChild(body); row.appendChild(edit); row.appendChild(del);
      listEl.appendChild(row);
    });
  }

  function addMemoryFromForm() {
    if (!window.Memory) return;
    var textEl = $('#memText'), catEl = $('#memCat');
    var text = textEl ? textEl.value.trim() : '';
    if (!text) { if (textEl) textEl.focus(); return; }
    Memory.add(catEl ? catEl.value : 'personal', text);
    if (textEl) { textEl.value = ''; textEl.focus(); }
    memQuery = '';
    var s = $('#memSearch'); if (s) s.value = '';
    renderMemory();
  }

  var memClearArmed = false;
  var memClearTimer = null;
  function openMemory() {
    if (!window.Memory) { toast('Memory লোড হয়নি'); return; }
    memQuery = ''; memCat = 'all';
    var s = $('#memSearch'); if (s) s.value = '';
    var sel = $('#memCat');
    if (sel && !sel.children.length) {
      Object.keys(Memory.CATS).forEach(function (k) {
        var o = document.createElement('option');
        o.value = k; o.textContent = Memory.CATS[k].icon + ' ' + Memory.CATS[k].bn;
        sel.appendChild(o);
      });
    }
    renderMemoryTabs(); renderMemory();
    els.memModal.classList.add('open'); els.memModal.setAttribute('aria-hidden', 'false');
  }
  function closeMemory() { els.memModal.classList.remove('open'); els.memModal.setAttribute('aria-hidden', 'true'); }

  /* ---------------------------------------------------------- app PIN */
  var PIN_KEY = 'jarvis.pin.v1';
  function hashPin(s) {
    var h = 5381;
    s = 'jarvis:' + String(s || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }
  function getPinHash() { try { return localStorage.getItem(PIN_KEY) || ''; } catch (e) { return ''; } }
  function lockOpen() {
    if (!getPinHash()) return;
    var l = $('#lockScreen');
    if (!l) return;
    l.classList.add('open'); l.setAttribute('aria-hidden', 'false');
    setTimeout(function () { var p = $('#lockPin'); if (p) p.focus(); }, 200);
  }
  function tryUnlock() {
    var inp = $('#lockPin'), msg = $('#lockMsg');
    if (!inp) return;
    if (hashPin(inp.value) === getPinHash()) {
      $('#lockScreen').classList.remove('open');
      $('#lockScreen').setAttribute('aria-hidden', 'true');
      inp.value = ''; if (msg) msg.textContent = '';
      toast('আনলক হয়েছে');
    } else {
      if (msg) msg.textContent = 'ভুল PIN — আবার চেষ্টা করুন';
      inp.value = ''; inp.focus();
    }
  }

  function applySettings() {
    var mood = cfg.mood === 'gf' ? 'gf' : cfg.mood === 'friend' ? 'friend' : 'jarvis';
    document.body.dataset.mood = mood;
    document.body.classList.toggle('avatar-mode', mood === 'gf' && cfg.avatar !== false);
    var name = mood === 'gf' ? (cfg.herName || 'Riya') : mood === 'friend' ? 'দোস্ত' : 'J.A.R.V.I.S';
    if (els.brandText) els.brandText.textContent = mood === 'friend' ? 'FRIEND MODE' : name.toUpperCase();
    if (els.orbTitle) els.orbTitle.textContent = name;
    if (els.engine) {
      els.engine.textContent = cfg.provider === 'offline' ? 'LOCAL CORE'
        : (cfg.provider === 'gemini' ? (cfg.model || 'GEMINI') : (cfg.model || 'AI CORE'));
    }
    if (els.voiceBtn) {
      els.voiceBtn.classList.toggle('off', !cfg.voiceOut);
      els.voiceBtn.setAttribute('aria-pressed', cfg.voiceOut ? 'true' : 'false');
      els.voiceBtn.title = cfg.voiceOut ? 'Voice output on' : 'Voice output off';
    }
    if (els.moodBtn) {
      els.moodBtn.classList.toggle('heart-on', mood === 'gf');
      els.moodBtn.classList.toggle('bro-on', mood === 'friend');
      els.moodBtn.title = mood === 'jarvis' ? 'Switch to girlfriend mode'
        : mood === 'gf' ? 'Switch to friend mode' : 'Switch to assistant mode';
    }
    if (els.input) {
      els.input.placeholder = mood === 'gf' ? 'জান, কী বলবে…'
        : mood === 'friend' ? 'দোস্ত, কী খবর…' : 'কথা বলুন বা টাইপ করুন…';
    }
    if (recog) recog.lang = cfg.sttLang || 'bn-BD';
  }

  function moodTransition() {
    var text;
    if (cfg.mood === 'gf') {
      text = 'এসে গেছি, জান… 💗 কী নিয়ে ভাবছিলে?';
    } else if (cfg.mood === 'friend') {
      text = 'এই যে দোস্ত! ফ্রেন্ড মোড অন 😎 কী খবর, কী নিয়ে আড্ডা দেব?';
    } else {
      text = 'ব্যাক ইন অ্যাসিস্ট্যান্ট মোড, স্যার। কীভাবে সাহায্য করতে পারি?';
    }
    deliver({ text: text, lang: 'bn' });
  }

  function saveSettings() {
    var prevMood = cfg.mood;
    var next = Object.assign({}, DEFAULTS, readForm());
    if (next.provider !== 'offline' && !next.baseUrl) {
      next.baseUrl = next.provider === 'gemini' ? 'https://generativelanguage.googleapis.com/v1beta/openai' : DEFAULTS.baseUrl;
    }
    if (!next.model) next.model = next.provider === 'gemini' ? 'gemini-3.5-flash' : DEFAULTS.model;
    cfg = next;
    write(KEY_SET, cfg);
    var pinField = $('#appPin');
    if (pinField && pinField.value.trim()) {
      var pin = pinField.value.trim();
      if (!/^\d{4,8}$/.test(pin)) toast('PIN ৪–৮ সংখ্যার হতে হবে');
      else { try { localStorage.setItem(PIN_KEY, hashPin(pin)); } catch (e) {} }
      pinField.value = '';
    }
    applySettings();
    renderChips();
    if (prevMood !== cfg.mood) renderAll();
    closeSettings();
    toast('সেটিংস সেভ হয়েছে');
    if (prevMood !== cfg.mood) moodTransition();
  }

  /* ----------------------------------------------------------------- orb */
  var ocanvas = els.orb;
  var octx = ocanvas ? ocanvas.getContext('2d') : null;
  var orb = { w: 0, h: 0, dpr: 1, amp: 0 };
  var particles = [];
  for (var pi = 0; pi < 42; pi++) {
    particles.push({ a: Math.random() * Math.PI * 2, r: 1.2 + Math.random() * 0.6, s: 0.15 + Math.random() * 0.5, size: 0.6 + Math.random() * 1.5, off: Math.random() });
  }
  function resizeOrb() {
    if (!ocanvas || !octx) return;
    var rect = ocanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    orb.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    orb.w = rect.width; orb.h = rect.height;
    ocanvas.width = Math.round(rect.width * orb.dpr);
    ocanvas.height = Math.round(rect.height * orb.dpr);
    octx.setTransform(orb.dpr, 0, 0, orb.dpr, 0, 0);
  }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function draw(now) {
    requestAnimationFrame(draw);
    if (!octx || !orb.w) return;
    if (document.body.classList.contains('avatar-mode')) return;
    var t = now / 1000;
    var c = octx, W = orb.w, H = orb.h, cx = W / 2, cy = H / 2;
    var R = Math.min(W, H) * 0.30;
    var col = palette()[phase] || palette().idle;

    var target = phase === 'listening' ? 0.55 + Math.random() * 0.4
      : phase === 'speaking' ? 0.45 + Math.sin(t * 8) * 0.18 + Math.random() * 0.12
      : 0.10 + Math.sin(t * 1.4) * 0.05;
    orb.amp += (target - orb.amp) * 0.10;
    var amp = Math.max(0, Math.min(1, orb.amp));

    c.clearRect(0, 0, W, H);
    var g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 2.2);
    g.addColorStop(0, rgba(col, 0.30 * amp + 0.10));
    g.addColorStop(0.4, rgba(col, 0.10 + 0.12 * amp));
    g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 2.2, 0, Math.PI * 2); c.fill();

    c.save(); c.translate(cx, cy); c.rotate(t * 0.06);
    c.strokeStyle = rgba(col, 0.35); c.lineWidth = 1;
    for (var i = 0; i < 72; i++) {
      var a = i / 72 * Math.PI * 2, r1 = R * 1.62;
      var r2 = r1 + (i % 6 === 0 ? 7 : 3) + (i % 2 ? amp * 4 : 0);
      c.beginPath(); c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); c.stroke();
    }
    c.restore();

    c.save(); c.translate(cx, cy); c.rotate(-t * 0.18);
    c.setLineDash([R * 0.10, R * 0.16]);
    c.strokeStyle = rgba(col, 0.5); c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, R * 1.38, 0, Math.PI * 2); c.stroke();
    c.restore();

    function arc(radius, start, len, speed, width, alpha) {
      c.save(); c.translate(cx, cy); c.rotate(t * speed);
      c.strokeStyle = rgba(col, alpha); c.lineWidth = width; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0, radius, start, start + len); c.stroke();
      c.restore();
    }
    arc(R * 1.14, 0, 1.1, 0.9, 2.5, 0.8);
    arc(R * 1.14, Math.PI, 0.7, 0.9, 2.5, 0.5);
    arc(R * 1.25, 2.2, 0.9, -0.5, 1.5, 0.45);

    for (var p = 0; p < particles.length; p++) {
      var pt = particles[p];
      var ang = pt.a + t * pt.s * 0.25;
      var rad = R * (pt.r + amp * 0.12 * Math.sin(t * 2 + pt.off * 6));
      c.fillStyle = rgba(col, 0.30 + 0.45 * pt.off);
      c.beginPath(); c.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, pt.size, 0, Math.PI * 2); c.fill();
    }

    c.save(); c.translate(cx, cy);
    for (var b = 0; b < 64; b++) {
      var ba = b / 64 * Math.PI * 2 - Math.PI / 2;
      var wave = (Math.sin(b * 0.7 + t * 6) + Math.cos(b * 1.7 - t * 4)) / 2;
      var len = 2 + amp * 14 * (0.35 + 0.65 * Math.abs(wave));
      var br1 = R * 0.92;
      c.strokeStyle = rgba(col, 0.22 + 0.55 * amp);
      c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(Math.cos(ba) * br1, Math.sin(ba) * br1);
      c.lineTo(Math.cos(ba) * (br1 + len), Math.sin(ba) * (br1 + len));
      c.stroke();
    }
    c.restore();

    var cg = c.createRadialGradient(cx - R * 0.15, cy - R * 0.2, R * 0.05, cx, cy, R * 0.8);
    cg.addColorStop(0, 'rgba(255,255,255,' + (0.5 + 0.35 * amp) + ')');
    cg.addColorStop(0.28, rgba(col, 0.85));
    cg.addColorStop(1, rgba(col, 0.02));
    c.fillStyle = cg; c.beginPath(); c.arc(cx, cy, R * 0.8, 0, Math.PI * 2); c.fill();

    c.strokeStyle = rgba(col, 0.8); c.lineWidth = 1.5;
    c.beginPath(); c.arc(cx, cy, R * 0.52, 0, Math.PI * 2); c.stroke();

    c.save(); c.translate(cx, cy); c.rotate(t * 0.4);
    c.strokeStyle = rgba(col, 0.7); c.lineWidth = 1.2;
    c.beginPath();
    for (var k = 0; k < 3; k++) {
      var ka = k / 3 * Math.PI * 2;
      var kx = Math.cos(ka) * R * 0.30, ky = Math.sin(ka) * R * 0.30;
      if (k) c.lineTo(kx, ky); else c.moveTo(kx, ky);
    }
    c.closePath(); c.stroke();
    c.restore();

    c.fillStyle = '#eaffff'; c.shadowColor = col; c.shadowBlur = 20 + amp * 30;
    c.beginPath(); c.arc(cx, cy, 2.5 + amp * 2, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0;
  }

  /* ---------------------------------------------------------------- boot */
  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (reg && reg.update) reg.update();
      }).catch(function () {});
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!window.__swReloaded) { window.__swReloaded = true; location.reload(); }
      });
    }
  }

  var installEvt = null;
  function isStandalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    } catch (e) { return false; }
  }
  function installStepsHtml() {
    var ua = navigator.userAgent || '';
    var ios = /iphone|ipad|ipod/i.test(ua);
    var base = ios ? [
      'Safari-তে অ্যাপটা খুলুন',
      'নিচের Share (⬆️) বাটনে চাপুন',
      '“Add to Home Screen” বেছে নিন',
      'Add চাপুন — JARVIS হোম স্ক্রিনে চলে আসবে'
    ] : [
      'Chrome-এ অ্যাপটা খুলুন (HTTPS বা localhost ঠিকানায়)',
      'উপরে ডানদিকের ⋮ মেনুতে চাপুন',
      '“Install app” বা “Add to Home screen” বেছে নিন',
      'Install চাপুন — JARVIS হোম স্ক্রিন ও অ্যাপ ড্রয়ারে চলে আসবে'
    ];
    var steps = base;
    if (location.protocol === 'file:') {
      steps = ['⚠️ এখন file:// দিয়ে খোলা — এভাবে PWA ইনস্টল হয় না। আগে localhost বা HTTPS ঠিকানায় খুলুন।'].concat(base);
    }
    return steps.map(function (s, i) {
      return '<div class="install-step"><b>' + (i + 1) + '</b><span>' + s + '</span></div>';
    }).join('');
  }
  function setupInstall() {
    var btn = $('#installApp');
    if (!btn) return;
    if (isStandalone()) { btn.style.display = 'none'; return; }
    btn.style.display = 'block';

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installEvt = e;
      btn.textContent = '📲 অ্যাপ ইনস্টল করুন';
    });
    window.addEventListener('appinstalled', function () {
      installEvt = null;
      btn.style.display = 'none';
      toast('JARVIS ইনস্টল হয়েছে 🎉');
    });

    btn.addEventListener('click', function () {
      if (installEvt) {
        installEvt.prompt();
        installEvt = null;
        return;
      }
      var steps = $('#installSteps');
      if (steps) steps.innerHTML = installStepsHtml();
      var modal = $('#installModal');
      if (modal) {
        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
      } else {
        toast('Chrome মেনু (⋮) → Install app / Add to Home screen');
      }
    });

    var closeBtn = $('#closeInstall');
    var modal = $('#installModal');
    if (closeBtn && modal) {
      closeBtn.addEventListener('click', function () {
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
      });
      modal.addEventListener('click', function (e) {
        if (e.target === modal) {
          modal.classList.remove('open');
          modal.setAttribute('aria-hidden', 'true');
        }
      });
    }
  }

  function bind() {
    window.startLockVoice = function () {
      try { unlockAudio(); } catch (e) {}
      if (phase !== 'listening' && !busy) toggleMic();
    };
    window.onNativeSpeech = function (text, final, error) {
      if (error) {
        setPhase('idle');
        if (error.indexOf('error:7') !== 0 && error.indexOf('error:6') !== 0) toast('ভয়েস শোনা গেল না — আবার চেষ্টা করুন');
        return;
      }
      if (text) els.input.value = text;
      if (final && text) { setPhase('idle'); send(text); }
    };
    els.send.addEventListener('click', function () { unlockAudio(); send(); });
    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); unlockAudio(); send(); }
    });
    els.mic.addEventListener('click', toggleMic);

    els.voiceBtn.addEventListener('click', function () {
      cfg.voiceOut = !cfg.voiceOut;
      write(KEY_SET, cfg);
      applySettings();
      if (!cfg.voiceOut) { speakSeq++; Voice.stop(); if (phase === 'speaking') setPhase('idle'); toast('Voice output বন্ধ'); }
      else toast('Voice output চালু');
    });

    els.moodBtn.addEventListener('click', function () {
      var prev = cfg.mood;
      cfg.mood = cfg.mood === 'jarvis' ? 'gf' : cfg.mood === 'gf' ? 'friend' : 'jarvis';
      write(KEY_SET, cfg);
      applySettings();
      renderChips();
      renderAll();
      if (prev !== cfg.mood) moodTransition();
    });

    var liveBtn = $('#btnLive');
    if (liveBtn) liveBtn.addEventListener('click', function () {
      if (window.LiveMode) window.LiveMode.open();
      else toast('Voice chat এখনো লোড হয়নি');
    });

    els.settingsBtn.addEventListener('click', openSettings);
    if (els.memBtn) els.memBtn.addEventListener('click', openMemory);
    if (els.memModal) {
      $('#closeMemory').addEventListener('click', closeMemory);
      els.memModal.addEventListener('click', function (e) { if (e.target === els.memModal) closeMemory(); });
      $('#memSearch').addEventListener('input', function (e) { memQuery = e.target.value; renderMemory(); });
      $('#memAdd').addEventListener('click', addMemoryFromForm);
      $('#memText').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addMemoryFromForm(); } });
      $('#memClearAll').addEventListener('click', function () {
        var btn = this;
        if (!memClearArmed) {
          memClearArmed = true;
          btn.textContent = '⚠️ আবার চাপলে সব মুছে যাবে';
          clearTimeout(memClearTimer);
          memClearTimer = setTimeout(function () {
            memClearArmed = false;
            btn.textContent = '🗑️ সব মেমোরি মুছুন';
          }, 3500);
          return;
        }
        clearTimeout(memClearTimer);
        memClearArmed = false;
        btn.textContent = '🗑️ সব মেমোরি মুছুন';
        Memory.clear(); renderMemory(); toast('সব মেমোরি মুছে ফেলা হয়েছে');
      });
    }
    var removePin = $('#removePin');
    if (removePin) removePin.addEventListener('click', function () {
      try { localStorage.removeItem(PIN_KEY); } catch (e) {}
      toast('PIN লক সরানো হয়েছে');
    });
    var lockBtn = $('#lockBtn');
    if (lockBtn) lockBtn.addEventListener('click', tryUnlock);
    var lockPin = $('#lockPin');
    if (lockPin) lockPin.addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });
    $('#closeSettings').addEventListener('click', closeSettings);
    els.modal.addEventListener('click', function (e) { if (e.target === els.modal) closeSettings(); });
    $('#provider').addEventListener('change', providerChanged);
    $('#mood').addEventListener('change', syncMoodFields);
    if ($('#ttsEngine')) $('#ttsEngine').addEventListener('change', syncVoiceFields);
    $('#rate').addEventListener('input', function (e) {
      $('#rateVal').textContent = (Number(e.target.value)).toFixed(2).replace(/0$/, '') + '×';
    });
    var testVoiceBtn = $('#testVoice');
    if (testVoiceBtn) testVoiceBtn.addEventListener('click', function () {
      unlockAudio();
      var v = $('#voiceSelect') ? $('#voiceSelect').value : '';
      var pitch = Number($('#pitch') ? $('#pitch').value : 1.3) || 1.3;
      var info = $('#voiceInfo');
      if (info) info.textContent = 'ব্যবহার হচ্ছে: ' + Voice.pickFor('bn-BD', true, v) + ' · pitch ' + pitch.toFixed(2);
      var spoken = Voice.speak('হ্যালো! আমি জারভিস — মেয়েলি কণ্ঠে কথা বলছি। কেমন লাগলো?', {
        lang: 'bn-BD', preferFemale: true, voiceURI: v,
        rate: Number($('#rate').value) || 1, pitch: pitch,
        engine: $('#ttsEngine') ? $('#ttsEngine').value : 'device',
        geminiVoice: $('#geminiVoice') ? $('#geminiVoice').value : 'Kore',
        ttsKey: $('#ttsKey') ? $('#ttsKey').value.trim() : '',
        apiKey: $('#apiKey') ? $('#apiKey').value.trim() : (cfg.apiKey || '')
      });
      if (spoken && spoken.then) spoken.then(function () {
        if (info) info.textContent = 'ব্যবহার হয়েছে: ' + (Voice.lastEngine() === 'gemini'
          ? '✓ Gemini TTS (' + ($('#geminiVoice') ? $('#geminiVoice').value : 'Kore') + ')'
          : '⚠ ফোনের TTS (Gemini ব্যর্থ হলে ফলব্যাক)') +
          (Voice.lastError && Voice.lastError() ? ' · কারণ: ' + Voice.lastError() : '');
      });
    });
    var femalePreset = $('#femalePreset');
    if (femalePreset) femalePreset.addEventListener('click', function () {
      var p = $('#pitch'), r = $('#rate');
      if (p) { p.value = 1.5; p.dispatchEvent(new Event('input')); }
      if (r) { r.value = 1.0; r.dispatchEvent(new Event('input')); }
      toast('♀ মেয়েলি প্রিসেট সেট হয়েছে — Test voice চাপুন');
    });
    if ($('#pitch')) $('#pitch').addEventListener('input', function (e) {
      $('#pitchVal').textContent = Number(e.target.value).toFixed(2);
    });
    var testMicBtn = $('#testMic');
    if (testMicBtn) testMicBtn.addEventListener('click', function () {
      var out = $('#micResult');
      if (window.JarvisNative && JarvisNative.nativeSpeechAvailable && JarvisNative.nativeSpeechAvailable()) {
        out.textContent = '✓ নেটিভ ভয়েস প্রস্তুত';
        out.className = 'test-result ok';
        return;
      }
      if (!SR) {
        out.textContent = 'এই browser-এ voice input নেই';
        out.className = 'test-result bad';
        return;
      }
      out.textContent = 'অনুমতি চাওয়া হচ্ছে…';
      out.className = 'test-result';
      requestMic().then(function (ok) {
        out.textContent = ok ? '✓ মাইক প্রস্তুত' : '✗ মাইকের অনুমতি দেয়নি';
        out.className = 'test-result ' + (ok ? 'ok' : 'bad');
      });
    });
    if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', function () {
        if (els.modal.classList.contains('open')) fillVoiceOptions();
      });
    }
    $('#saveSettings').addEventListener('click', saveSettings);

    $('#testBrain').addEventListener('click', async function () {
      var out = $('#testResult');
      var draft = Object.assign({}, DEFAULTS, readForm());
      if (draft.provider === 'offline' || !draft.apiKey) {
        out.textContent = 'API key দিন';
        out.className = 'test-result bad';
        return;
      }
      out.textContent = 'testing…';
      out.className = 'test-result';
      try {
        await Brain.test(draft);
        out.textContent = '✓ connected';
        out.className = 'test-result ok';
      } catch (e) {
        out.textContent = '✗ ' + String(e && e.message ? e.message : 'failed').slice(0, 80);
        out.className = 'test-result bad';
      }
    });

    els.clearBtn.addEventListener('click', function () {
      messages = [];
      saveChat();
      renderAll();
      toast('চ্যাট মুছে ফেলা হয়েছে');
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        hiddenAt = Date.now();
        speakSeq++; Voice.stop();
        if (phase === 'speaking') setPhase('idle');
      } else if (hiddenAt && getPinHash() && Date.now() - hiddenAt > 60000) {
        lockOpen();
      }
    });
  }

  function start() {
    applySettings();
    renderChips();
    renderAll();
    bind();
    setupInstall();
    registerSW();
    if (typeof ResizeObserver === 'function' && ocanvas) new ResizeObserver(resizeOrb).observe(ocanvas.parentElement);
    else window.addEventListener('resize', resizeOrb);
    resizeOrb();
    requestAnimationFrame(draw);
    setPhase('idle');
    lockOpen();
  }

  window.Jarvis = {
    ask: ask,
    speak: function (text, lang) { return speakAsync(text, lang, true); },
    stopSpeech: function () { speakSeq++; Voice.stop(); },
    addMessage: addMessage,
    renderLinks: renderLinks,
    toast: toast,
    beep: beep,
    setPhase: setPhase,
    getPhase: function () { return phase; },
    getConfig: function () { return cfg; },
    getMessages: function () { return messages; },
    isBusy: function () { return busy; },
    hasSpeechInput: function () { return !!SR; }
  };

  start();
})();
