/* voice.js — speech output (TTS) wrapper */
window.Voice = (function () {
  'use strict';

  var synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
  var voices = [];
  var seq = 0;
  var geminiCtx = null;
  var geminiSrc = null;

  var FEMALE = /female|woman|aria|samantha|zira|jenny|heera|kalpana|swara|aditi|priya|tara|nicky|ava|allison|susan|kathy|serena|moira|veena|salli|joanna|amy|emma|google uk english female|google us english/i;

  function refresh() {
    if (!synth) return;
    try { voices = synth.getVoices() || []; } catch (e) { voices = []; }
  }
  if (synth) {
    refresh();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refresh);
  }

  function baseOf(lang) { return String(lang || 'en-US').toLowerCase().replace('_', '-').split('-')[0]; }

  function pick(lang, preferFemale, voiceURI) {
    refresh();
    if (!voices.length) return null;
    if (voiceURI) {
      var chosen = voices.find(function (v) { return v.voiceURI === voiceURI; });
      if (chosen) return chosen;
    }
    var target = String(lang || 'en-US').toLowerCase();
    var base = baseOf(target);
    var pool = voices;

    if (preferFemale) {
      var sameLang = voices.filter(function (v) { return baseOf(v.lang) === base; });
      var women = sameLang.filter(function (v) {
        return FEMALE.test(v.name) || FEMALE.test(v.voiceURI);
      });
      var exactWomen = women.filter(function (v) { return v.lang.toLowerCase().replace('_', '-') === target; });
      if (exactWomen.length) return exactWomen[0];
      if (women.length) return women[0];
      var exactSame = sameLang.filter(function (v) { return v.lang.toLowerCase().replace('_', '-') === target; });
      if (exactSame.length) return exactSame[0];
      if (sameLang.length) return sameLang[0];
    }

    var v = pool.find(function (x) { return x.lang.toLowerCase().replace('_', '-') === target; });
    if (v) return v;
    v = pool.find(function (x) { return baseOf(x.lang) === base; });
    if (v) return v;
    v = pool.find(function (x) { return baseOf(x.lang) === 'en'; });
    return v || pool[0] || null;
  }

  function hasVoice(base) {
    refresh();
    var b = String(base || '').toLowerCase();
    return voices.some(function (v) { return v.lang.toLowerCase().replace('_', '-').indexOf(b) === 0; });
  }

  function split(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    var parts;
    try { parts = clean.split(/(?<=[.!?।])\s+/); }
    catch (e) { parts = clean.split(/([.!?।])\s+/); }
    var out = [], cur = '';
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i] || '').trim();
      if (!p) continue;
      if (cur && (cur + ' ' + p).length > 190) { out.push(cur); cur = p; }
      else cur = (cur ? cur + ' ' : '') + p;
    }
    if (cur) out.push(cur);
    return out;
  }

  function speakOne(text, opts) {
    return new Promise(function (resolve) {
      if (!synth) return resolve(false);
      var u;
      try { u = new SpeechSynthesisUtterance(text); } catch (e) { return resolve(false); }
      var lang = opts.lang || 'en-US';
      var v = pick(lang, opts.preferFemale, opts.voiceURI);
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = lang; }
      u.rate = Math.max(0.5, Math.min(2, Number(opts.rate) || 1));
      u.pitch = Math.max(0.5, Math.min(2, opts.preferFemale
        ? Math.max(1.35, Number(opts.pitch) || 1.35)
        : (Number(opts.pitch) || 1)));
      u.volume = 1;
      var done = false;
      function finish(ok) { if (done) return; done = true; resolve(ok); }
      u.onend = function () { finish(true); };
      u.onerror = function () { finish(false); };
      try { synth.speak(u); } catch (e) { return finish(false); }
      var guard = Math.min(45000, 2500 + text.length * 110);
      setTimeout(function () {
        if (done) return;
        var speaking = false;
        try { speaking = synth.speaking; } catch (e) {}
        if (!speaking) finish(false);
      }, guard);
    });
  }

  function nativeSpeak(text, opts) {
    try {
      if (!window.JarvisNative || !window.JarvisNative.ttsAvailable || !window.JarvisNative.ttsAvailable()) return false;
      return window.JarvisNative.speak(
        text,
        opts.lang || 'bn-BD',
        Math.max(1.35, Number(opts.pitch) || 1.35),
        Number(opts.rate) || 1
      );
    } catch (e) { return false; }
  }

  function deviceSpeak(text, opts) {
    lastSpokenEngine = 'device';
    stopAudio();
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return Promise.resolve(false);
    if (window.JarvisNative && window.JarvisNative.speakNative) {
      try {
        window.JarvisNative.speakNative(
          clean,
          opts.lang || 'bn-BD',
          Number(opts.pitch) || (opts.preferFemale ? 1.35 : 1),
          Number(opts.rate) || 1
        );
        return Promise.resolve(true);
      } catch (e) {}
    }
    if (!synth) return Promise.resolve(false);
    var my = ++seq;
    try { synth.cancel(); } catch (e) {}
    var chunks = split(clean);
    var p = Promise.resolve(true);
    chunks.forEach(function (chunk) {
      p = p.then(function (ok) {
        if (!ok || my !== seq) return false;
        return speakOne(chunk, opts);
      });
    });
    return p;
  }

  /* -------------------------------------------------- Gemini TTS (female) */
  var audioCtx = null;
  var currentSrc = null;
  var GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
  var lastSpokenEngine = 'device';
  var lastSpoken = { text: '', at: 0 };
  var lastTtsError = '';

  function stopAudio() {
    if (!currentSrc) return;
    try { currentSrc.stop(); } catch (e) {}
    try { currentSrc.disconnect(); } catch (e) {}
    currentSrc = null;
  }

  function unlock() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }

  function playPcm(b64, rate, speed) {
    return new Promise(function (resolve) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return resolve(false);
        audioCtx = audioCtx || new AC();
        if (audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var samples = new Int16Array(bytes.buffer);
        var buf = audioCtx.createBuffer(1, samples.length, rate);
        var ch = buf.getChannelData(0);
        for (var j = 0; j < samples.length; j++) ch[j] = samples[j] / 32768;
        stopAudio();
        var src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 1;
        src.connect(audioCtx.destination);
        src.onended = function () {
          if (currentSrc === src) currentSrc = null;
          resolve(true);
        };
        currentSrc = src;
        try { if (synth) { synth.pause(); synth.cancel(); synth.resume(); } } catch (e) {}
        src.start();
      } catch (e) { resolve(false); }
    });
  }

  function geminiSpeak(text, opts) {
    var key = opts.ttsKey || opts.apiKey;
    lastTtsError = '';
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!key || !clean || !window.fetch) return Promise.resolve(false);
    var body = {
      contents: [{ parts: [{ text: clean }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.geminiVoice || 'Kore' } } }
      }
    };
    return fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_TTS_MODEL + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      var cand = json.candidates && json.candidates[0];
      var part = cand && cand.content && cand.content.parts && cand.content.parts[0];
      var data = part && part.inlineData && part.inlineData.data;
      if (!data) throw new Error('no audio');
      var mime = part.inlineData.mimeType || 'audio/L16;rate=24000';
      var m = /rate=(\d+)/.exec(mime);
      return playPcm(data, m ? +m[1] : 24000, opts.rate).then(function (ok) {
        if (ok) lastSpokenEngine = 'gemini';
        return ok;
      });
    }).catch(function (e) { lastTtsError = (e && e.message) ? e.message : 'network error'; return false; });
  }

  function speak(text, opts) {
    opts = opts || {};
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return Promise.resolve(false);
    var now = Date.now();
    if (clean === lastSpoken.text && now - lastSpoken.at < 2500) return Promise.resolve(true);
    lastSpoken = { text: clean, at: now };
    if (opts.engine === 'gemini' && (opts.ttsKey || opts.apiKey)) {
      seq++;
      try { if (synth) synth.cancel(); } catch (e) {}
      stopAudio();
      return geminiSpeak(clean, opts).then(function (ok) {
        if (ok) return true;
        stopAudio();
        try { if (synth) synth.cancel(); } catch (e) {}
        if (nativeSpeak(clean, opts)) return true;
        if (window.Jarvis && window.Jarvis.toast) window.Jarvis.toast('Gemini TTS কাজ করছে না — ফোনের ভয়েস ব্যবহার হচ্ছে');
        return deviceSpeak(clean, opts);
      });
    }
    if (nativeSpeak(clean, opts)) return Promise.resolve(true);
    return deviceSpeak(clean, opts);
  }

  function stop() {
    seq++;
    stopAudio();
    if (window.JarvisNative && window.JarvisNative.stopNativeSpeech) {
      try { window.JarvisNative.stopNativeSpeech(); } catch (e) {}
    }
    if (!synth) return;
    try { synth.cancel(); } catch (e) {}
  }

  return {
    speak: speak,
    stop: stop,
    unlock: unlock,
    lastEngine: function () { return lastSpokenEngine; },
    lastError: function () { return lastTtsError; },
    hasVoice: hasVoice,
    supported: function () { return !!synth; },
    refresh: refresh,
    list: function () { refresh(); return voices.slice(); },
    pickFor: function (lang, preferFemale, voiceURI) {
      var v = pick(lang, preferFemale, voiceURI);
      return v ? (v.name + ' · ' + v.lang) : 'none';
    }
  };
})();
