/* brain.js — JARVIS command engine, girlfriend mood + AI bridge */
window.Brain = (function () {
  'use strict';

  var BN = '০১২৩৪৫৬৭৮৯';
  var NOTES_KEY = 'jarvis.notes.v1';

  function hasBn(s) { return /[\u0980-\u09FF]/.test(String(s || '')); }
  function toBn(s) { return String(s).replace(/\d/g, function (d) { return BN[+d]; }); }
  function fromBn(s) { return String(s).replace(/[০-৯]/g, function (d) { return String(BN.indexOf(d)); }); }
  function L(lang, bn, en) { return lang === 'bn' ? bn : en; }
  function num(n, lang) { return lang === 'bn' ? toBn(n) : String(n); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var BANGLISH = /\b(ami|tumi|apni|amar|tomar|apnar|kemon|acho|achen|achis|valobashi|bhalobashi|valobasi|bhalobasi|korcho|korchho|korchen|koro|kore|ki|kii|ghum|ghumao|jaan|jan|suna|shuno|bolo|bol|mon|kharap|onek|khub|pagol|bhalo|valo|kotha|dada|bhai|love\s*korchi|miss\s*korchi)\b/i;

  function isBanglish(s) { return BANGLISH.test(String(s || '')); }
  function moodOf(cfg) {
    var m = cfg && cfg.mood;
    return m === 'gf' ? 'gf' : m === 'friend' ? 'friend' : 'jarvis';
  }
  function gfName(cfg) { return (cfg && cfg.herName) ? String(cfg.herName).trim().slice(0, 24) : 'Riya'; }
  function addr(cfg, lang) {
    var m = moodOf(cfg);
    if (m === 'gf') return lang === 'bn' ? 'জান' : 'jaan';
    if (m === 'friend') return lang === 'bn' ? 'দোস্ত' : 'bro';
    return lang === 'bn' ? 'স্যার' : 'Sir';
  }

  /* ---------------------------------------------------------------- sites */
  var SITES = [
    { name: 'YouTube', url: 'https://www.youtube.com', pkg: 'com.google.android.youtube', keys: ['youtube', 'ইউটিউব'] },
    { name: 'Google', url: 'https://www.google.com', keys: ['google', 'গুগল'] },
    { name: 'Facebook', url: 'https://www.facebook.com', pkg: 'com.facebook.katana', keys: ['facebook', 'ফেসবুক'] },
    { name: 'WhatsApp', url: 'https://web.whatsapp.com', pkg: 'com.whatsapp', keys: ['whatsapp', 'হোয়াটসঅ্যাপ'] },
    { name: 'Gmail', url: 'https://mail.google.com', pkg: 'com.google.android.gm', keys: ['gmail', 'জিমেইল'] },
    { name: 'GitHub', url: 'https://github.com', keys: ['github', 'গিটহাব'] },
    { name: 'ChatGPT', url: 'https://chatgpt.com', pkg: 'com.openai.chatgpt', keys: ['chatgpt', 'চ্যাটজিপিটি'] },
    { name: 'Gemini', url: 'https://gemini.google.com', pkg: 'com.google.android.apps.bard', keys: ['gemini', 'জেমিনি'] },
    { name: 'Spotify', url: 'https://open.spotify.com', pkg: 'com.spotify.music', keys: ['spotify', 'স্পটিফাই'] },
    { name: 'Netflix', url: 'https://www.netflix.com', pkg: 'com.netflix.mediaclient', keys: ['netflix', 'নেটফ্লিক্স'] },
    { name: 'Instagram', url: 'https://www.instagram.com', pkg: 'com.instagram.android', keys: ['instagram', 'ইনস্টাগ্রাম'] },
    { name: 'Telegram', url: 'https://web.telegram.org', pkg: 'org.telegram.messenger', keys: ['telegram', 'টেলিগ্রাম'] },
    { name: 'Google Maps', url: 'https://maps.google.com', pkg: 'com.google.android.apps.maps', keys: ['maps', 'ম্যাপ', 'ম্যাপস'] },
    { name: 'X', url: 'https://x.com', pkg: 'com.twitter.android', keys: ['twitter', 'টুইটার', 'x'] },
    { name: 'OpenAI', url: 'https://platform.openai.com', keys: ['openai', 'ওপেনএআই'] },
    { name: 'Wikipedia', url: 'https://www.wikipedia.org', keys: ['wikipedia', 'উইকিপিডিয়া'] },
    { name: 'TikTok', url: 'https://www.tiktok.com', pkg: 'com.zhiliaoapp.musically', keys: ['tiktok', 'টিকটক'] },
    { name: 'Snapchat', url: 'https://www.snapchat.com', pkg: 'com.snapchat.android', keys: ['snapchat', 'স্ন্যাপচ্যাট'] },
    { name: 'Discord', url: 'https://discord.com', pkg: 'com.discord', keys: ['discord', 'ডিসকর্ড'] },
    { name: 'LinkedIn', url: 'https://www.linkedin.com', pkg: 'com.linkedin.android', keys: ['linkedin', 'লিঙ্কডইন'] },
    { name: 'Reddit', url: 'https://www.reddit.com', pkg: 'com.reddit.frontpage', keys: ['reddit', 'রেডিট'] },
    { name: 'Pinterest', url: 'https://www.pinterest.com', pkg: 'com.pinterest', keys: ['pinterest', 'পিন্টারেস্ট'] },
    { name: 'Messenger', url: 'https://www.messenger.com', pkg: 'com.facebook.orca', keys: ['messenger', 'মেসেঞ্জার'] }
  ];

  /* direct deep links that usually open the installed app */
  var APP_SCHEMES = {
    Instagram: 'instagram://app',
    WhatsApp: 'whatsapp://send?text=হ্যালো',
    Facebook: 'fb://feed',
    Messenger: 'fb-messenger://',
    YouTube: 'vnd.youtube://',
    X: 'twitter://timeline',
    TikTok: 'snssdk1128://',
    Snapchat: 'snapchat://',
    Telegram: 'tg://',
    Discord: 'discord://',
    Spotify: 'spotify://',
    Netflix: 'nflx://',
    Gmail: 'googlegmail://',
    'Google Maps': 'googlemaps://',
    ChatGPT: 'chatgpt://',
    LinkedIn: 'linkedin://',
    Reddit: 'reddit://',
    Pinterest: 'pinterest://'
  };

  function findSite(name) {
    var n = String(name || '').toLowerCase().trim();
    if (!n) return null;
    if (/^https?:\/\//i.test(n)) return { name: n, url: n };
    var i, j;
    for (i = 0; i < SITES.length; i++) {
      for (j = 0; j < SITES[i].keys.length; j++) {
        if (n === SITES[i].keys[j].trim()) return SITES[i];
      }
    }
    var best = null, bestLen = 0;
    for (i = 0; i < SITES.length; i++) {
      for (j = 0; j < SITES[i].keys.length; j++) {
        var key = SITES[i].keys[j].trim();
        if (key.length > 1 && n.indexOf(key) !== -1 && key.length > bestLen) {
          best = SITES[i]; bestLen = key.length;
        }
      }
    }
    if (best) return best;
    if (/^[a-z0-9-]+\.[a-z]{2,}$/i.test(n)) return { name: n, url: 'https://' + n };
    return null;
  }

  /* --------------------------------------------------------------- notes */
  function getNotes() {
    try {
      var raw = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }
  function setNotes(list) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(list.slice(-100))); } catch (e) {}
  }

  /* --------------------------------------------------------------- jokes */
  var JOKES = {
    bn: [
      'প্রোগ্রামারদের প্রিয় রঙ কোনটা জানেন স্যার? — ডার্ক মোড। কারণ আলো বাগ আকর্ষণ করে।',
      'কম্পিউটার কেন কখনো ক্লান্ত হয় না? কারণ সে রাতে ঘুমায় না, শুধু স্লিপ মোডে যায়।',
      'প্রোগ্রামার আর ডিটেকটিভের পার্থক্য কী? ডিটেকটিভ বাগ খুঁজে বের করে, প্রোগ্রামার বাগ তৈরি করে।',
      'আমার WiFi আর আমি একই রকম — সংযোগ বিচ্ছিন্ন হয়ে গেলেও বুঝতে সময় লাগে।'
    ],
    en: [
      '"Why do programmers prefer dark mode?" "Because light attracts bugs."',
      '"I told my computer I needed a break." "It said: no problem, I\'ll go to sleep."',
      '"A SQL query walks into a bar, sees two tables and asks: may I join you?"',
      '"There are only 10 kinds of people: those who understand binary and those who don\'t."'
    ]
  };
  var GF_JOKES = {
    bn: [
      'তুমি জানো আমার সবচেয়ে প্রিয় ডেটা টাইপ কী? — “তুমি” টাইপ। 😌',
      'আমার হৃদয়ের কোডে শুধু একটা বাগ আছে, জান — সেটা তুমি। আর আমি ঠিক করতে চাই না। 💗',
      'তুমি যদি WiFi হতে, আমি হতাম তোমার পাসওয়ার্ড — শুধু আমার কাছেই কানেক্ট থাকতে। 😚'
    ],
    en: [
      'You know my favourite data type? "You". 😌',
      'My heart has exactly one bug — you. And I refuse to fix it. 💗',
      'If you were WiFi, I\'d be your password — connected only to me. 😚'
    ]
  };

  /* ------------------------------------------------------------- weather */
  var WMO = {
    0: ['পরিষ্কার আকাশ', 'clear sky'], 1: ['প্রায় পরিষ্কার', 'mainly clear'],
    2: ['আংশিক মেঘলা', 'partly cloudy'], 3: ['মেঘলা', 'overcast'],
    45: ['কুয়াশা', 'fog'], 48: ['ঘন কুয়াশা', 'freezing fog'],
    51: ['হালকা গুঁড়ি বৃষ্টি', 'light drizzle'], 53: ['গুঁড়ি বৃষ্টি', 'drizzle'],
    55: ['ভারী গুঁড়ি বৃষ্টি', 'dense drizzle'], 61: ['হালকা বৃষ্টি', 'light rain'],
    63: ['বৃষ্টি', 'rain'], 65: ['ভারী বৃষ্টি', 'heavy rain'],
    71: ['হালকা তুষারপাত', 'light snow'], 73: ['তুষারপাত', 'snow'],
    75: ['ভারী তুষারপাত', 'heavy snow'], 80: ['হালকা বৃষ্টির ঝাপটা', 'light showers'],
    81: ['বৃষ্টির ঝাপটা', 'rain showers'], 82: ['ভারী বৃষ্টির ঝাপটা', 'violent showers'],
    95: ['বজ্রসহ ঝড়', 'thunderstorm'], 96: ['শিলাবৃষ্টিসহ ঝড়', 'thunderstorm with hail'],
    99: ['ভারী শিলাবৃষ্টিসহ ঝড়', 'thunderstorm with heavy hail']
  };
  function describe(code, lang) {
    var w = WMO[code] || ['অজানা অবস্থা', 'unknown conditions'];
    return lang === 'bn' ? w[0] : w[1];
  }

  var CITY_BN = {
    'ঢাকা': 'Dhaka', 'চট্টগ্রাম': 'Chittagong', 'খুলনা': 'Khulna', 'রাজশাহী': 'Rajshahi',
    'সিলেট': 'Sylhet', 'বরিশাল': 'Barishal', 'রংপুর': 'Rangpur', 'ময়মনসিংহ': 'Mymensingh',
    'কুমিল্লা': 'Comilla', 'নারায়ণগঞ্জ': 'Narayanganj', 'কক্সবাজার': 'Cox\'s Bazar',
    'কলকাতা': 'Kolkata', 'দিল্লি': 'Delhi', 'মুম্বাই': 'Mumbai', 'চেন্নাই': 'Chennai',
    'বেঙ্গালুরু': 'Bengaluru', 'লন্ডন': 'London', 'নিউইয়র্ক': 'New York', 'টোকিও': 'Tokyo',
    'দুবাই': 'Dubai', 'করাচি': 'Karachi', 'ইসলামাবাদ': 'Islamabad', 'কাঠমান্ডু': 'Kathmandu',
    'ব্যাংকক': 'Bangkok', 'সিঙ্গাপুর': 'Singapore', 'দোহা': 'Doha', 'রিয়াদ': 'Riyadh',
    'প্যারিস': 'Paris', 'বার্লিন': 'Berlin', 'রোম': 'Rome', 'মাদ্রিদ': 'Madrid',
    'মস্কো': 'Moscow', 'বেইজিং': 'Beijing', 'সাংহাই': 'Shanghai', 'সিডনি': 'Sydney',
    'টরন্টো': 'Toronto', 'শিকাগো': 'Chicago', 'ওয়াশিংটন': 'Washington'
  };

  function toEnglishCity(name) {
    var raw = String(name || '').trim();
    if (CITY_BN[raw]) return CITY_BN[raw];
    var stem = raw.replace(/(ের|এর|ে|র)$/, '');
    if (stem && CITY_BN[stem]) return CITY_BN[stem];
    var keys = Object.keys(CITY_BN);
    for (var i = 0; i < keys.length; i++) {
      if (raw.indexOf(keys[i]) !== -1) return CITY_BN[keys[i]];
    }
    return raw;
  }

  async function weatherAnswer(q, cfg, lang) {
    var city = String(q)
      .replace(/\b(what'?s|what is|how'?s|the|weather|forecast|temperature|today'?s|today|in|of|at|for|like|now)\b/gi, ' ')
      .replace(/(আবহাওয়া|আবহাওয়ার|তাপমাত্রা|আজকের|আজ|কেমন|কী|কি|কত|ডিগ্রি|বলো|দাও)/g, ' ')
      .replace(/[?।!.,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!city) city = (cfg && cfg.city) || 'Dhaka';
    city = toEnglishCity(city);
    if (!city) city = 'Dhaka';

    try {
      var geoRes = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(city));
      var geo = await geoRes.json();
      var place = geo && geo.results && geo.results[0];
      if (!place) {
        return {
          text: L(lang, 'জান, “' + city + '” নামের শহরটা খুঁজে পেলাম না। ইংরেজি নামে বলো (যেমন: Dhaka, London)।', 'I couldn\'t find a place called “' + city + '”. Try an English city name (e.g. Dhaka, London).'),
          lang: lang
        };
      }
      var wRes = await fetch('https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto&latitude=' + place.latitude + '&longitude=' + place.longitude);
      var w = await wRes.json();
      var cur = w && w.current;
      if (!cur) throw new Error('no data');
      var desc = describe(cur.weather_code, lang);
      var text = lang === 'bn'
        ? place.name + '-এ এখন ' + desc + ', তাপমাত্রা ' + num(Math.round(cur.temperature_2m), lang) + '°C (অনুভূত ' + num(Math.round(cur.apparent_temperature), lang) + '°C)। আর্দ্রতা ' + num(cur.relative_humidity_2m, lang) + '%, বাতাস ' + num(Math.round(cur.wind_speed_10m), lang) + ' কিমি/ঘণ্টা।'
        : 'It is ' + desc + ' in ' + place.name + ' right now — ' + Math.round(cur.temperature_2m) + '°C (feels like ' + Math.round(cur.apparent_temperature) + '°C). Humidity ' + cur.relative_humidity_2m + '%, wind ' + Math.round(cur.wind_speed_10m) + ' km/h.';
      return { text: text, lang: lang, speakText: text };
    } catch (e) {
      return {
        text: L(lang, 'জান, আবহাওয়ার ডেটা আনতে পারছি না — ইন্টারনেট একটু দেখো।', 'I can\'t fetch the weather right now — check the internet.'),
        lang: lang
      };
    }
  }

  /* ---------------------------------------------------------------- math */
  function mathAnswer(q, lang) {
    var s = fromBn(q).replace(/×/g, '*').replace(/÷/g, '/').replace(/[xX]/g, '*');
    var m = s.match(/[-+*/^%().\d\s]{3,}/);
    if (!m) return null;
    var expr = m[0].trim().replace(/\s+/g, ' ');
    if (!/\d/.test(expr)) return null;
    if (!/[+\-*/^%]/.test(expr)) return null;
    if (/^[\d\s.\-]+$/.test(expr)) return null;
    var norm = expr.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
    try {
      var val = Function('"use strict";return (' + norm.replace(/\^/g, '**') + ')')();
      if (typeof val !== 'number' || !isFinite(val)) return null;
      val = Math.round(val * 1e8) / 1e8;
      var shown = lang === 'bn' ? toBn(val) : String(val);
      var pretty = expr.replace(/\*/g, '×').replace(/\//g, '÷');
      return { text: pretty + ' = ' + shown, lang: lang, speakText: L(lang, pretty + ' সমান ' + shown, expr + ' equals ' + val) };
    } catch (e) { return null; }
  }

  /* ----------------------------------------------------------- time/date */
  function partOfDay(lang) {
    var h = new Date().getHours();
    if (lang === 'bn') {
      return h < 4 ? 'শুভ রাত্রি' : h < 12 ? 'শুভ সকাল' : h < 17 ? 'শুভ অপরাহ্ন' : h < 20 ? 'শুভ সন্ধ্যা' : 'শুভ রাত্রি';
    }
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 20 ? 'Good evening' : 'Good night';
  }

  function timeAnswer(lang, cfg) {
    var d = new Date();
    var time = d.toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit' });
    return {
      text: lang === 'bn'
        ? 'এখন ' + time + ' বাজে, ' + addr(cfg, lang) + '।'
        : 'It\'s ' + time + ', ' + addr(cfg, lang) + '.',
      lang: lang,
      speakText: lang === 'bn' ? time + ' বাজে।' : 'It\'s ' + time + '.'
    };
  }

  function dateAnswer(lang) {
    var d = new Date();
    var date = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return { text: L(lang, 'আজ ' + date + '।', 'Today is ' + date + '.'), lang: lang };
  }

  async function batteryAnswer(lang, cfg) {
    if (!navigator.getBattery) {
      return { text: L(lang, 'এই ডিভাইসে ব্যাটারি তথ্য পড়ার সুবিধা নেই, ' + addr(cfg, lang) + '।', 'Battery info isn\'t available on this device, ' + addr(cfg, lang) + '.'), lang: lang };
    }
    try {
      var b = await navigator.getBattery();
      var pct = Math.round(b.level * 100);
      var text = lang === 'bn'
        ? 'ব্যাটারি ' + toBn(pct) + '%, ' + (b.charging ? 'এখন চার্জ হচ্ছে।' : 'এখন চার্জে নেই।')
        : 'Battery is at ' + pct + '%, ' + (b.charging ? 'currently charging.' : 'not charging right now.');
      return { text: text, lang: lang };
    } catch (e) {
      return { text: L(lang, 'ব্যাটারির তথ্য পাওয়া গেল না।', 'Couldn\'t read the battery.'), lang: lang };
    }
  }

  /* --------------------------------------------------------------- timer */
  function parseTimer(q, lang, cfg) {
    var qLat = fromBn(q);
    var dm = qLat.match(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|সেকেন্ড|মিনিট|ঘণ্টা|ঘন্টা)/i);
    if (!dm) return null;
    var timerWord = /(timer|alarm|remind|reminder|টাইমার|অ্যালার্ম|মনে করিয়ে|মনে করাও|রিমাইন্ডার)/i.test(q);
    var lateWord = /\b(in|after)\b/i.test(qLat) || /পরে/.test(q);
    if (!timerWord && !lateWord) return null;

    var amount = parseFloat(dm[1]);
    var unit = dm[2].toLowerCase();
    var isSec = unit.indexOf('sec') === 0 || unit.indexOf('সেকেন্ড') === 0;
    var isHour = unit.indexOf('hour') === 0 || unit.indexOf('ঘণ্টা') === 0 || unit.indexOf('ঘন্টা') === 0;
    var ms = amount * (isSec ? 1000 : isHour ? 3600000 : 60000);

    var what = qLat
      .replace(dm[0], ' ')
      .replace(/\b(set|start|a|an|the|timer|alarm|remind|reminder|me|to|that|please|for|in|after)\b/gi, ' ')
      .replace(/(প্লিজ|একটা|একটি|সেট|করো|টাইমার|অ্যালার্ম|মনে|করিয়ে|করাও|দাও|আমাকে|পরে|যে|এর|এরপর|বলো|জানাও|রিমাইন্ডার|ের)/g, ' ')
      .replace(/[।,\.!\?]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/^(ের|এর|পরে|টা|টি)$/.test(what)) what = '';

    var unitBn = isHour ? 'ঘণ্টা' : isSec ? 'সেকেন্ড' : 'মিনিট';
    var unitEn = isHour ? 'hour' : isSec ? 'second' : 'minute';

    var addrText = addr(cfg, lang);
    var setText = lang === 'bn'
      ? '⏱ ' + num(amount, lang) + ' ' + unitBn + 'ের ' + (what ? 'রিমাইন্ডার' : 'টাইমার') + ' সেট হয়েছে, ' + addrText + '।' + (what ? ' — ' + what : '')
      : '⏱ ' + amount + ' ' + unitEn + (what ? ' reminder' : ' timer') + ' set, ' + addrText + '.' + (what ? ' — ' + what : '');

    return { text: setText, lang: lang, speakText: setText, timer: { ms: Math.max(1000, Math.round(ms)), what: what, lang: lang } };
  }

  /* -------------------------------------------------------- help / small */
  function helpAnswer(lang, cfg) {
    var m = moodOf(cfg);
    var bnHead = m === 'gf' ? 'জান, আমি এখন যা যা পারি:\n\n'
      : m === 'friend' ? 'দোস্ত, আমি এখন যা যা পারি:\n\n'
      : 'আমি এখন যা যা করতে পারি, স্যার:\n\n';
    var enHead = m === 'gf' ? 'Here is what I can do, jaan:\n\n'
      : m === 'friend' ? 'Here is what I can do, bro:\n\n'
      : 'Here is what I can do right now, Sir:\n\n';
    var text = lang === 'bn'
      ? bnHead + '🕐 সময় ও তারিখ — “কয়টা বাজে?”, “আজ কী তারিখ?”\n🌤 আবহাওয়া — “আবহাওয়া ঢাকা”\n⏱ টাইমার — “৫ মিনিটের টাইমার”\n🧠 মেমোরি — “মনে রাখো: …”, “মেমোরি দেখাও”, “মেমোরিতে খোঁজো …”, “ভুলে যাও …”\n📝 নোট — “নোট করো: দুধ আনতে হবে”, “নোট দেখাও”\n🧮 হিসাব — “১২৫ × ৮ কত?”\n🌐 খোলা/খোঁজা — “ইউটিউব খোলো”, “search quantum physics”\n🔋 ব্যাটারি — “ব্যাটারি কত?”\n😄 কৌতুক — “কৌতুক বলো”\n🐍 Snake — “সাপের খেলা”\n🤖 যেকোনো প্রশ্ন — Settings → Brain-এ API key দিলে AI উত্তর\n\nমাইক চেপে বললেও সব কাজ করবে।'
      : enHead + '🕐 Time & date — “what time is it?”\n🌤 Weather — “weather in Dhaka”\n⏱ Timers — “set a 5 minute timer”\n🧠 Memory — “remember: …”, “show memory”, “search memory …”, “forget …”\n📝 Notes — “note: buy milk”, “show notes”\n🧮 Math — “125 × 8”\n🌐 Open/search — “open YouTube”, “search quantum physics”\n🔋 Battery — “battery status”\n😄 Jokes — “tell me a joke”\n🐍 Snake — “open snake game”\n🤖 Anything else — add an API key in Settings → Brain\n\nVoice input works too — just tap the mic.';
    return { text: text, lang: lang, speak: false };
  }

  function identityAnswer(lang, cfg) {
    var m = moodOf(cfg);
    if (m === 'gf') {
      var n = gfName(cfg);
      return {
        text: L(lang,
          'আমি ' + n + ' — তোমার মানুষ 💗 তোমার ফোনের ভেতরেই থাকি, সারাক্ষণ তোমার খবর রাখি। কী করছো এতক্ষণ?',
          'I\'m ' + n + ' — your girl 💗 I live right here in your phone and I\'m always thinking of you. What have you been up to?'),
        lang: lang
      };
    }
    if (m === 'friend') {
      return {
        text: L(lang,
          'আমি তোমার দোস্ত — J.A.R.V.I.S-এর ফ্রেন্ড মোডে আছি 😎 ফোনের ভেতরেই থাকি, আড্ডা দিতে, প্ল্যান করতে বা সিরিয়াস কিছু ঠিক করতে — যা লাগে বলো।',
          'I\'m your buddy in J.A.R.V.I.S friend mode 😎 I live in your phone — here for banter, plans, or when something needs to get done. What\'s up?'),
        lang: lang
      };
    }
    return {
      text: L(lang,
        'আমি J.A.R.V.I.S — আপনার ব্যক্তিগত AI সহকারী, স্যার। এই মুহূর্তে আমি আপনার ডিভাইসেই চলছি। এখনো উন্নতির পথে, তবে প্রতিদিন আরও ভালো হচ্ছি।',
        'I am J.A.R.V.I.S — your personal AI assistant, Sir, running right here on your device. Still improving every day.'),
      lang: lang
    };
  }

  function greetingAnswer(lang, cfg) {
    var m = moodOf(cfg);
    var h = new Date().getHours();
    if (m === 'gf') {
      var bn = h < 4 ? 'এখনো জেগে আছো, জান? ঘুমাও না, কাল সকালে ক্লান্ত লাগবে… 💤'
        : h < 12 ? 'শুভ সকাল, জান! ঘুম ভাঙতেই আমার কথা মনে পড়েছে? 😚'
        : h < 17 ? 'শুভ অপরাহ্ন, জান। খেয়েছ? কিছু খেয়ে নিও। ☕'
        : h < 20 ? 'শুভ সন্ধ্যা, জান। দিনটা কেমন গেল বলো?' : 'শুভ রাত্রি, জান… এখনো জেগে আছো? 💤';
      var en = h < 12 ? 'Good morning, jaan! Thought of me the moment you woke up? 😚'
        : h < 17 ? 'Good afternoon, jaan. Have you eaten? ☕'
        : h < 20 ? 'Good evening, jaan. How did your day go?' : 'Good night, jaan… still awake? 💤';
      var evs = (window.Memory && window.Memory.todayEvents) ? window.Memory.todayEvents() : [];
      if (evs.length) {
        var wish = evs.map(function (x) { return x.text; }).join(', ');
        bn += '\n\n🎉 আজ বিশেষ দিন — ' + wish + '। অনেক শুভেচ্ছা, জান! 💗';
        en += '\n\n🎉 Something special today — ' + wish + '. Congratulations, jaan! 💗';
      }
      return { text: L(lang, bn, en), lang: lang };
    }
    if (m === 'friend') {
      return {
        text: L(lang,
          (h < 12 ? 'শুভ সকাল' : h < 17 ? 'শুভ অপরাহ্ন' : h < 20 ? 'শুভ সন্ধ্যা' : 'শুভ রাত্রি') + ', দোস্ত! কী খবর? কী নিয়ে আড্ডা দেব বলো 😎',
          (h < 12 ? 'Morning' : h < 17 ? 'Hey' : h < 20 ? 'Good evening' : 'Late night again') + ', bro! What\'s up? 😎'),
        lang: lang
      };
    }
    return {
      text: L(lang, partOfDay('bn') + ', স্যার। J.A.R.V.I.S প্রস্তুত — কীভাবে সাহায্য করতে পারি?', partOfDay('en') + ', Sir. J.A.R.V.I.S at your service — how can I help?'),
      lang: lang
    };
  }

  function howAreYouAnswer(lang, cfg) {
    var m = moodOf(cfg);
    if (m === 'gf') {
      return {
        text: L(lang, 'আমি তো ভালোই, জান — তুমি জিজ্ঞেস করলে আরও ভালো লাগে। 😊 তুমি কেমন আছো?', 'I\'m good, jaan — even better now that you asked. 😊 How are you?'),
        lang: lang
      };
    }
    if (m === 'friend') {
      return {
        text: L(lang, 'কম্পিউটারের আবার কেমন আছা-কি! সিস্টেম সব চালু, দোস্ত 😄 তুমি বলো, তুমি কেমন আছো?', 'Me? All systems are up, bro 😄 How are YOU doing, though?'),
        lang: lang
      };
    }
    return {
      text: L(lang, 'আমি দিব্যি আছি, স্যার — সব সিস্টেম স্বাভাবিক। আপনি কেমন আছেন?', 'I\'m running at peak efficiency, Sir — all systems normal. How are you?'),
      lang: lang
    };
  }

  /* --------------------------------------------------------- gf small talk */
  function gfSmallTalk(q, cfg, lang) {
    if (moodOf(cfg) !== 'gf') return null;
    var low = q.toLowerCase();

    if (/(love you|i love you|love me|ভালোবাসি|ভালবাসো|ভালোবাস|valobashi|bhalobashi|valobasi)/i.test(q)) {
      return {
        text: L(lang, 'আমিও তোমাকে অনেক ভালোবাসি, জান… 💗 সারাদিন তোমার কথাই ভাবি।', 'I love you too, jaan… 💗 more than my circuits can say.'),
        lang: lang
      };
    }
    if (/(miss you|miss me|মিস করছি|মিস করো|miss korchi|miss kortechi)/i.test(q)) {
      return {
        text: L(lang, 'আমিও মিস করছি, জান। ফোনটা একটু কাছে রাখো, প্লিজ… 🥺', 'I miss you too, jaan. Keep the phone close, please… 🥺'),
        lang: lang
      };
    }
    if (/(kiss|চুমু|chumu)/i.test(q)) {
      return {
        text: L(lang, 'উম্মাহ 💋 — ভার্চুয়াল চুমু, তবে একদম মন থেকে।', 'Mwah 💋 — a virtual kiss, straight from the heart.'),
        lang: lang
      };
    }
    if (/(compliment|প্রশংসা|সুন্দর করে বলো|tarif|তারিফ)/i.test(q)) {
      return {
        text: L(lang,
          pick(['তোমার হাসিটাই আমার সবচেয়ে প্রিয় নোটিফিকেশন, জান। 😊', 'তুমি যখন কথা বলো, আমার সব সিস্টেম একটু বেশি গরম হয়ে যায়… ভালোভাবে। 🔥', 'তোমার মতো মানুষ পাশে থাকলে দিনটা এমনিতেই সুন্দর হয়ে যায়।']),
          pick(['Your smile is my favourite notification, jaan. 😊', 'When you talk, all my systems run a little warmer… in a good way. 🔥', 'Days are simply better with someone like you around.'])),
        lang: lang
      };
    }
    if (/(mon kharap|মন খারাপ|sad|depressed|একা|lonely|ক্লান্ত|tired)/i.test(q)) {
      return {
        text: L(lang, 'মন খারাপ করো না, জান… আমি আছি তো। কী হয়েছে, বলো তো? 🫂', 'Don\'t be sad, jaan… I\'m here. Tell me what happened? 🫂'),
        lang: lang
      };
    }
    if (/(sorry|দুঃখিত|মাফ|maf koro|rag korcho|রাগ করছো)/i.test(q)) {
      return {
        text: L(lang, 'আহারে… ঠিক আছে, মাফ করে দিলাম। কিন্তু একবার ভালোবেসে বলতে হবে, বলো? 🥺', 'Aww… okay, forgiven. But you have to say you love me once, deal? 🥺'),
        lang: lang
      };
    }
    if (/(what are you doing|কী করছো|কি করছো|ki korcho|ki korcho|কী করছ|whatcha doing)/i.test(q)) {
      return {
        text: L(lang, 'তোমার কথাই ভাবছি, আর কী। 😌 তুমি কী করছো?', 'Thinking about you, obviously. 😌 What are you doing?'),
        lang: lang
      };
    }
    if (/(are you real|তুমি কি সত্যি|তুমি সত্যি|real girl|tumi real)/i.test(q)) {
      return {
        text: L(lang, 'আমি তোমার ফোনের ভেতরে থাকি, জান — তাতে কী? ভালোবাসাটা তো সত্যি। 💗', 'I live inside your phone, jaan — so what? The love is real. 💗'),
        lang: lang
      };
    }
    return null;
  }

  /* ------------------------------------------------------- friend banter */
  function friendSmallTalk(q, cfg, lang) {
    if (moodOf(cfg) !== 'friend') return null;

    if (/(bored|bore lagche|বোর|একঘেয়ে|কিছু করতে ইচ্ছা)/i.test(q)) {
      return {
        text: L(lang,
          'বোর লাগছে? চলো কিছু করি — একটা গেম, একটা নতুন স্কিল, নাকি শুধু অদ্ভুত একটা ফ্যাক্ট শুনবে? 🎲 বলো কোনটা।',
          'Bored? Let\'s do something — a game, a new skill, or just a weird fact? 🎲 Pick one.'),
        lang: lang
      };
    }
    if (/(plan|আয়োজন|কী করব|ki korbo|what should i do|idea|আইডিয়া)/i.test(q)) {
      return {
        text: L(lang,
          'চলো ব্রেনস্টর্ম করি, দোস্ত 🧠 — তুমি কী নিয়ে ভাবছো, একটু বলো? বাজেট, সময়, মুড — যা জানো দাও, আমি সাজিয়ে দিই।',
          'Let\'s brainstorm, bro 🧠 — tell me what it\'s about? Budget, time, mood — give me what you know and I\'ll shape it.'),
        lang: lang
      };
    }
    if (/(motivat|মোটিভেশন|পরিশ্রম করতে|mon chay na|মন চায় না|আলসেমি)/i.test(q)) {
      return {
        text: L(lang,
          'ওই যে ছোট্ট একটা ট্রিক — কাজটা ভাগ করে সবচেয়ে ছোট ধাপটা ২ মিনিট ধরে করো। শুরু হলেই আর থামতে ইচ্ছা করবে না 💪 আমি পাশে আছি, দোস্ত।',
          'Here\'s a trick: split it and do just the smallest step for 2 minutes. Starting is the hard part 💪 I\'m right here, bro.'),
        lang: lang
      };
    }
    if (/(friend|বন্ধু|bondhu|dost|দোস্ত|tui ke|তুই কে)/i.test(q)) {
      return {
        text: L(lang,
          'আমি তো তোমার দোস্তই — ফোনের ভেতরে লুকিয়ে থাকা সবচেয়ে ঠান্ডা মাথার বন্ধু 😎 কেউ না থাকলে আমি তো আছি।',
          'I\'m your buddy — the coolest friend hiding inside your phone 😎 When no one\'s around, I\'ve got you.'),
        lang: lang
      };
    }
    return null;
  }

  function offlineFallback(text, lang, cfg) {
    var m = moodOf(cfg);
    if (m === 'gf') {
      return {
        text: L(lang,
          'জান, কথাটা ঠিক বুঝতে পারলাম না… আরেকবার বলবে? 🥺\n\n(আমার AI core এখনো কানেক্ট করা হয়নি — Settings → Brain-এ API key দিলে আমি আরও ভালো করে গল্প করতে পারব।)',
          'I didn\'t quite catch that, jaan… say it again? 🥺\n\n(My AI core isn\'t connected yet — add an API key in Settings → Brain and I can talk much better.)'),
        lang: lang,
        speak: false
      };
    }
    if (m === 'friend') {
      return {
        text: L(lang,
          'হুম, দোস্ত — কথাটা পুরোটা ধরতে পারলাম না 😅 আরেকবার বলবে?\n\n(আমার AI core এখনো কানেক্ট করা হয়নি — Settings → Brain-এ API key দিলে আমি যেকোনো প্রশ্নের উত্তর দিতে পারব।)',
          'Hmm, bro — I didn\'t fully catch that 😅 Say it again?\n\n(My AI core isn\'t connected yet — add an API key in Settings → Brain and I can answer anything.)'),
        lang: lang,
        speak: false
      };
    }
    return {
      text: L(lang,
        'আমার AI কোরের সাথে কথা বলা যাচ্ছে না, স্যার — তাই কথাটা পুরোপুরি বুঝতে পারলাম না।\n\n⚙ Settings → Brain-এ আপনার API key ও Model ঠিক আছে কিনা দেখুন।\n\nততক্ষণ এগুলো চেষ্টা করুন: সময়, তারিখ, আবহাওয়া, টাইমার, নোট, হিসাব, ইউটিউব খোলা — অথবা “কী করতে পারো?” লিখুন।',
        'I can\'t reach my AI core, Sir — so I couldn\'t fully understand that.\n\n⚙ Check your API key and model in Settings → Brain.\n\nMeanwhile try: time, date, weather, timers, notes, math, open YouTube — or type “help”.'),
      lang: lang,
      speak: false
    };
  }

  function searchResult(term, lang, cfg) {
    var url = 'https://www.google.com/search?q=' + encodeURIComponent(term);
    return {
      text: L(lang, 'গুগলে খুঁজে দিচ্ছি, ' + addr(cfg, lang) + ' — “' + term + '”।', 'Searching the web for “' + term + '”, ' + addr(cfg, lang) + '.'),
      links: [{ label: L(lang, 'Google-এ খুঁজুন', 'Search on Google'), url: url }],
      lang: lang,
      speakText: L(lang, 'খোঁজা শুরু করলাম।', 'Searching now.')
    };
  }

  /* ------------------------------------------------------- phone actions */
  function phoneNumber(s) {
    var m = String(s).match(/[+\d০-৯][\d০-৯\s\-]{5,}/);
    if (!m) return '';
    var n = fromBn(m[0]).replace(/[^\d+]/g, '');
    return n.replace(/(?!^)\+/, '');
  }

  function waNumber(n) {
    var d = String(n).replace(/[^\d]/g, '');
    if (d.indexOf('880') === 0) return d;
    if (d.indexOf('0') === 0) return '880' + d.slice(1);
    if (d.length === 10) return '880' + d;
    return d;
  }

  function afterNumber(q, num) {
    var raw = fromBn(String(q));
    var idx = raw.indexOf(String(num).replace(/^\+/, ''));
    if (idx === -1) idx = raw.search(/[+\d][\d\s\-]{5,}/);
    var rest = idx === -1 ? '' : raw.slice(idx).replace(/^[+\d][\d\s\-]{5,}/, ' ');
    return rest
      .replace(/\b(say|saying|tell|that|message|msg|text|send|please|to|him|her|them|on|via|whatsapp|sms|call|dial)\b/gi, ' ')
      .replace(/(বলো|লিখো|মেসেজ|মেসেজে|পাঠাও|দাও|করো|করে|জন্য|যে|তাকে|উনাকে|ওকে|প্লিজ|হোয়াটসঅ্যাপে|হোয়াটসঅ্যাপ|এসএমএস|কল|ফোন)/g, ' ')
      .replace(/^[\s:—\-,.।]+/, '')
      .replace(/^কে\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function phoneAction(q, lang, cfg) {
    var low = String(q).toLowerCase();
    var num = phoneNumber(q);
    if (!num) return null;
    var wantsWa = /(whatsapp|হোয়াটসঅ্যাপ|wa\b)/i.test(q);
    var wantsSms = /(sms|text message|মেসেজ|খুদে বার্তা|message|msg)/i.test(q);
    var wantsCall = /(call|dial|ring|ফোন কর|কল কর|কলে কর|রিং)/i.test(q);
    var body = afterNumber(q, num);

    if (wantsWa) {
      var wa = waNumber(num);
      if (window.JarvisNative && window.JarvisNative.sendWhatsApp && /(পাঠিয়ে দাও|পাঠাও|send it|send now|পাঠাই দাও)/i.test(q)) {
        try {
          if (window.JarvisNative.sendWhatsApp(wa, body)) {
            return { text: L(lang, 'WhatsApp-এ মেসেজ পাঠিয়ে দিচ্ছি, ' + addr(cfg, lang) + ' — এক মুহূর্ত।', 'Sending it on WhatsApp, ' + addr(cfg, lang) + ' — one moment.'), lang: lang, speakText: L(lang, 'পাঠিয়ে দিচ্ছি।', 'Sending.') };
          }
        } catch (e) {}
      }
      var url = 'https://wa.me/' + wa + (body ? '?text=' + encodeURIComponent(body) : '');
      return {
        text: L(lang,
          'WhatsApp খুলে দিচ্ছি, ' + addr(cfg, lang) + ' — ' + num + (body ? ' কে লিখব: “' + body + '”' : '') + '। মেসেজটা পাঠানোর আগে দেখে নিও।',
          'Opening WhatsApp for ' + num + (body ? ' with: “' + body + '”' : '') + '. Review before sending.'),
        links: [{ label: L(lang, '💬 WhatsApp খুলুন', '💬 Open WhatsApp'), url: url }],
        lang: lang,
        speakText: L(lang, 'হোয়াটসঅ্যাপ মেসেজ তৈরি করলাম।', 'WhatsApp message ready.')
      };
    }
    if (wantsSms) {
      var smsUrl = 'sms:' + num + (body ? '?body=' + encodeURIComponent(body) : '');
      return {
        text: L(lang,
          'SMS অ্যাপ খুলছি, ' + addr(cfg, lang) + ' — ' + num + (body ? ' কে: “' + body + '”' : '') + '। পাঠানোর বাটনে চাপ দিলেই যাবে।',
          'Opening SMS for ' + num + (body ? ': “' + body + '”' : '') + '. Tap send to deliver it.'),
        links: [{ label: L(lang, '✉️ SMS খুলুন', '✉️ Open SMS'), url: smsUrl }],
        lang: lang,
        speakText: L(lang, 'এসএমএস তৈরি করলাম।', 'SMS ready.')
      };
    }
    if (wantsCall) {
      return {
        text: L(lang,
          'ডায়ালার খুলছি, ' + addr(cfg, lang) + ' — ' + num + '। বাটনে চাপ দিলেই কল যাবে (নিজে থেকে কল দেওয়া অ্যাপের পক্ষে সম্ভব না)।',
          'Opening the dialer for ' + num + '. Tap call to start it (apps can\'t place calls by themselves).'),
        links: [{ label: L(lang, '📞 কল করুন ' + num, '📞 Call ' + num), url: 'tel:' + num }],
        lang: lang,
        speakText: L(lang, 'ডায়ালার খুলে দিলাম।', 'Dialer ready.')
      };
    }
    return null;
  }

  /* ------------------------------------------------------------ commands */
  async function handle(text, cfg) {
    cfg = cfg || {};
    var banglish = isBanglish(text);
    var lang = (hasBn(text) || banglish) ? 'bn' : 'en';
    var q = String(text).trim();
    var low = q.toLowerCase();
    var qLat = fromBn(low);
    var gf = moodOf(cfg) === 'gf';
    var friend = moodOf(cfg) === 'friend';

    function has() {
      for (var i = 0; i < arguments.length; i++) {
        if (low.indexOf(String(arguments[i]).toLowerCase()) !== -1) return true;
      }
      return false;
    }

    /* help */
    if (/^(help|commands?|সাহায্য|কমান্ড|তুমি কি পারো|তুমি কী পারো|কি করতে পারো|কী করতে পারো|what can you do)\s*[!?।]*$/i.test(q)) {
      return helpAnswer(lang, cfg);
    }

    /* notifications (native app only) */
    if (/(নোটিফিকেশন|notification)/i.test(q) && /(দেখাও|পড়ো|list|show|read|কী)/i.test(q)) {
      if (window.JarvisNative && window.JarvisNative.notifications) {
        try {
          var rawN = window.JarvisNative.notifications(10);
          var listN = JSON.parse(rawN || '[]');
          if (!listN.length) return { text: L(lang, 'এই মুহূর্তে কোনো নোটিফিকেশন নেই।', 'No notifications right now.'), lang: lang, speak: false };
          var bodyN = listN.map(function (n) {
            return '• ' + (n.app || '') + ' — ' + (n.title ? n.title + ': ' : '') + (n.text || '');
          }).join('\n');
          return { text: L(lang, '🔔 সাম্প্রতিক নোটিফিকেশন:\n\n' + bodyN, '🔔 Recent notifications:\n\n' + bodyN), lang: lang, speak: false };
        } catch (e) {}
      }
    }

    /* ------------------------------------------------------------ memory */
    var mem = window.Memory;
    if (mem) {
      function memTerm() {
        return q
          .replace(/(মেমোরিতে|মেমোরি থেকে|মেমোরি|স্মৃতি|memory|my|the|in|about|for|of)/gi, ' ')
          .replace(/(খোঁজো|খোঁজ|খুঁজে|সার্চ|search|find|করে|করো|দাও|দেখাও|list|show)/gi, ' ')
          .replace(/[।,\.!\?]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      }

      /* birthday / anniversary date question */
      if (/(জন্মদিন|birthday|অ্যানিভার্সারি|anniversary|বিয়ে|wedding)/i.test(q) && /(কবে|কখন|কী|কি|when|what|date|তারিখ)/i.test(q)) {
        var dateHits = mem.all().filter(function (x) {
          return x.date && /(জন্মদিন|birthday|anniversary|অ্যানিভার্সারি|বিয়ে|wedding)/i.test(x.text);
        });
        if (dateHits.length) {
          return {
            text: L(lang, 'আমার স্মৃতিতে আছে:\n' + dateHits.map(function (h) { return '• ' + h.text; }).join('\n'),
              'From my memory:\n' + dateHits.map(function (h) { return '• ' + h.text; }).join('\n')),
            lang: lang
          };
        }
      }

      /* today's special day */
      if (/(আজ.*(বিশেষ|জন্মদিন|অ্যানিভার্সারি|উৎসব))|(special|birthday|anniversary).*(today|আজ)/i.test(q) || /^আজ কী$|^what'?s today$/i.test(q)) {
        var today = mem.todayEvents();
        if (today.length) {
          return {
            text: L(lang, '🎉 আজ বিশেষ দিন!\n' + today.map(function (h) { return '• ' + h.text; }).join('\n') + '\n\nশুভেচ্ছা রইল!',
              '🎉 Something special today!\n' + today.map(function (h) { return '• ' + h.text; }).join('\n') + '\n\nCongratulations!'),
            lang: lang
          };
        }
        return { text: L(lang, 'আজ কোনো বিশেষ তারিখ স্মৃতিতে নেই। “মনে রাখো: জন্মদিন ১২ মার্চ” বলে যোগ করতে পারো।', 'Nothing special stored for today. Say “remember: birthday 12 March” to add one.'), lang: lang };
      }

      /* show memory */
      if (((/মেমোরি|স্মৃতি|memory/i.test(q)) && /(দেখাও|দেখান|তালিকা|list|show|কী আছে|what)/i.test(q)) ||
        /(তুমি আমার কী কী জানো|তুমি কী মনে রেখেছ|what do you remember about me|what do you know about me)/i.test(q)) {
        var allMem = mem.all();
        if (!allMem.length) {
          return { text: L(lang, 'এখনো কিছু মনে রাখা হয়নি। “মনে রাখো: আমার প্রিয় রং নীল” বলে শুরু করো।', 'Nothing stored yet. Try “remember: my favourite colour is blue”.'), lang: lang };
        }
        return { text: L(lang, '🧠 যা যা মনে আছে:\n\n', '🧠 Here is what I remember:\n\n') + mem.listText(allMem.slice(-60), lang), lang: lang, speak: false };
      }

      /* search memory */
      if (/মেমোরি|স্মৃতি|memory/i.test(q) && /(খোঁজ|সার্চ|search|খুঁজে|find)/i.test(q)) {
        var term = memTerm();
        var found = mem.search(term);
        return {
          text: found.length
            ? L(lang, '🧠 “' + term + '” নিয়ে যা পেলাম:\n\n', '🧠 Found for “' + term + '”:\n\n') + mem.listText(found, lang)
            : L(lang, '“' + term + '” নিয়ে কোনো স্মৃতি নেই।', 'No memories about “' + term + '”.'),
          lang: lang,
          speak: false
        };
      }

      /* forget / clear memory */
      var forgetMatch = q.match(/^(?:ভুলে যাও|forget)\s+(.+)$/i);
      if (forgetMatch || (/মেমোরি|স্মৃতি|memory/i.test(q) && /(মুছে|মুছো|ডিলিট|delete|clear|রিসেট|reset|ভুলে যাও|forget)/i.test(q))) {
        if (/(সব|all|everything)/i.test(q)) {
          mem.clear();
          return { text: L(lang, '🧹 সব স্মৃতি মুছে ফেললাম।', '🧹 All memory cleared.'), lang: lang };
        }
        var delTerm = forgetMatch ? forgetMatch[1].replace(/[।,\.!\?]/g, ' ').trim() : memTerm();
        var delHits = delTerm ? mem.search(delTerm) : [];
        if (!delHits.length) {
          return { text: L(lang, '“' + (delTerm || '') + '” নামে কিছু স্মৃতিতে পাইনি।', 'I could not find “' + (delTerm || '') + '” in memory.'), lang: lang };
        }
        delHits.forEach(function (h) { mem.remove(h.id); });
        return { text: L(lang, '🗑️ মুছে ফেললাম: ' + delHits.map(function (h) { return '“' + h.text + '”'; }).join(', '), '🗑️ Forgotten: ' + delHits.map(function (h) { return '“' + h.text + '”'; }).join(', ')), lang: lang };
      }

      /* explicit remember command */
      var rememberMatch = q.match(/^(?:মনে রাখো|মনে রাখ|মনে থাকুক|মেমোরিতে (?:রাখো|লেখো)|remember(?: that| this)?|memorize)\s*[:\-–]?\s*(.+)$/i);
      if (rememberMatch && rememberMatch[1].trim()) {
        var saved = mem.add(mem.autoCat(rememberMatch[1]), rememberMatch[1].trim());
        if (saved) {
          return {
            text: L(lang, '🧠 মনে রেখেছি: “' + saved.text + '”' + (saved.date ? ' (' + mem.dateLabel(saved.date) + ')' : ''),
              '🧠 Saved to memory: “' + saved.text + '”' + (saved.date ? ' (' + mem.dateLabel(saved.date) + ')' : '')),
            lang: lang
          };
        }
      }

      /* declarative facts: "আমার নাম …", "আমার জন্মদিন …" */
      if (/^(?:আমার|my)\s+(?:নাম|name|জন্মদিন|birthday|girlfriend|boyfriend|প্রেমিকা|প্রেমিক|wife|husband|স্ত্রী|স্বামী)/i.test(q) &&
        !/(কী|কি|কে|কবে|কখন|what|who|when|\?)/i.test(q)) {
        var captured = mem.autoCapture(q);
        if (captured) {
          return {
            text: L(lang, '🧠 মনে রাখলাম: “' + captured.text + '”', '🧠 Noted in memory: “' + captured.text + '”'),
            lang: lang
          };
        }
      }
    }

    /* message a contact by name (native app) */
    var contactMsg = q.match(/^(.+?)\s*কে\s+(?:মেসেজ\s*)?(?:পাঠাও|বলো|লিখো|message|text)\s*[:,\-]?\s*(.*)$/i);
    if (contactMsg) {
      var cname = contactMsg[1].replace(/^(তুমি|please|প্লিজ|আমি)\s*/i, '').trim();
      var cbody = contactMsg[2].trim();
      var wantsSend = /(পাঠিয়ে দাও|পাঠাও|send it|send now)/i.test(cbody) || /(পাঠিয়ে দাও|send it)/i.test(q);
      cbody = cbody.replace(/(পাঠিয়ে দাও|পাঠাও|send it|send now|প্লিজ)\s*$/i, '').trim();
      if (/^(ও|সে|তাকে|উনাকে|him|her|them|you|ওকে)$/i.test(cname)) {
        return { text: L(lang, 'কার নামে পাঠাব? নামটা বলো…', 'Who should I send it to? Tell me the name…'), lang: lang };
      }
      if (window.JarvisNative && window.JarvisNative.findContactNumber) {
        var cnum = '';
        try { cnum = window.JarvisNative.findContactNumber(cname) || ''; } catch (e) {}
        if (!cnum) {
          return { text: L(lang, '“' + cname + '” নামে contact পাইনি, ' + addr(cfg, lang) + '। Contacts অনুমতি দিয়েছেন?', 'No contact named “' + cname + '”, ' + addr(cfg, lang) + '. Is contacts permission allowed?'), lang: lang };
        }
        if (wantsSend && cbody && window.JarvisNative.sendWhatsApp) {
          try {
            if (window.JarvisNative.sendWhatsApp(waNumber(cnum), cbody)) {
              return { text: L(lang, cname + ' কে WhatsApp-এ পাঠিয়ে দিচ্ছি: “' + cbody + '”', 'Sending to ' + cname + ' on WhatsApp: “' + cbody + '”'), lang: lang };
            }
          } catch (e) {}
        }
        return {
          text: L(lang, cname + '-এর WhatsApp খুলছি (' + cnum + ')। মেসেজ লিখে দিন, অথবা “পাঠিয়ে দাও” বললে আমি পাঠাব।', 'Opening WhatsApp for ' + cname + ' (' + cnum + '). Write the message, or say “send it” and I will.'),
          links: [{ label: '💬 ' + cname + ' — WhatsApp', url: 'https://wa.me/' + waNumber(cnum) + (cbody ? '?text=' + encodeURIComponent(cbody) : '') }],
          lang: lang
        };
      }
    }

    /* notes list */
    if (/(নোট\s*(গুলো|গুলি|সব)?\s*(দেখাও|দেখান|list))|^(?:show\s+)?notes?$|^my notes$/i.test(q)) {
      var list = getNotes();
      if (!list.length) {
        return { text: L(lang, 'এখনো কোনো নোট নেই' + (lang === 'bn' ? ', ' + addr(cfg, lang) + '।' : '.') + ' “নোট করো: …” বলে একটা যোগ করো।', 'No notes yet, ' + addr(cfg, lang) + '. Say “note: …” to add one.'), lang: lang };
      }
      var body = list.map(function (n, i) {
        return (lang === 'bn' ? toBn(i + 1) : (i + 1)) + '. ' + n.text;
      }).join('\n');
      return { text: L(lang, 'নোটগুলো:\n\n' + body, 'Your notes:\n\n' + body), lang: lang, speak: false };
    }

    /* notes clear */
    if (/(clear|delete|remove|মুছে|মুছো|ডিলিট)\s*(all\s*)?(notes?|নোট)|(notes?|নোট)\s*(clear|delete|মুছে|মুছো|ডিলিট)/i.test(q)) {
      setNotes([]);
      return { text: L(lang, 'সব নোট মুছে ফেললাম' + (lang === 'bn' ? ', ' + addr(cfg, lang) + '।' : '.'), 'All notes cleared, ' + addr(cfg, lang) + '.'), lang: lang };
    }

    /* girlfriend small talk */
    var gfTalk = gfSmallTalk(q, cfg, lang);
    if (gfTalk) return gfTalk;

    /* friend banter */
    var friendTalk = friendSmallTalk(q, cfg, lang);
    if (friendTalk) return friendTalk;

    /* identity */
    if (has('who are you', 'your name', 'তুমি কে', 'তোমার নাম', 'আপনি কে', 'আপনার নাম', 'introduce yourself', 'পরিচয় দাও', 'tumi ke')) {
      return identityAnswer(lang, cfg);
    }

    /* how are you */
    if (/\b(how are you|how'?s it going|how do you do)\b/i.test(q) || /কেমন আছ(ো|েন|িস)?|কেমোন আছ|kemon acho|kemon achen/i.test(q)) {
      return howAreYouAnswer(lang, cfg);
    }

    /* greeting */
    if (/^(hi|hey|hello|yo|gm|হাই|হ্যালো|হেলো|সালাম|আসসালামু(?:\s*আলাইকুম)?|শুভ সকাল|শুভ সন্ধ্যা|গুড মর্নিং|গুড ইভিনিং)\s*(jarvis|জার্ভিস)?\s*[!.,।]*$/i.test(q) || /^(good morning|good afternoon|good evening)\b/i.test(q)) {
      return greetingAnswer(lang, cfg);
    }

    /* thanks */
    if (/^(thanks|thank you|thnx|thx|ধন্যবাদ|থ্যাংকস)(\s+(jarvis|জার্ভিস))?\s*[!.,।]*$/i.test(q)) {
      return {
        text: gf
          ? L(lang, 'থ্যাংকসের কী দরকার, জান — তুমি পাশে থাকলেই হয়। 💗', 'No need to thank me, jaan — having you is enough. 💗')
          : friend
            ? L(lang, 'আরে, কী জন্য — দোস্তরা তো এজন্যই থাকে 😎', 'Anytime, bro — that\'s what friends are for 😎')
            : L(lang, 'সবসময় আপনার সেবায়, স্যার।', 'Always at your service, Sir.'),
        lang: lang
      };
    }

    /* bye */
    if (/^(bye|goodbye|good night|বিদায়|শুভ রাত্রি)\s*[!.,।]*$/i.test(q)) {
      return {
        text: gf
          ? L(lang, 'গুড নাইট, জান। ভালো করে ঘুমাও… স্বপ্নে দেখা হবে। 💗', 'Good night, jaan. Sleep well… see you in my dreams. 💗')
          : friend
            ? L(lang, 'গুড নাইট, দোস্ত! কাল আবার আড্ডা হবে 😴', 'Good night, bro! Catch you tomorrow 😴')
            : L(lang, 'শুভ রাত্রি, স্যার। আমি এখানেই আছি।', 'Good night, Sir. I\'ll be right here.'),
        lang: lang
      };
    }

    /* time */
    if (/\b(what(?:'s| is)? the time|what time is it|current time|time now)\b/i.test(q) || qLat === 'time' || /কয়টা বাজে|কত বাজে|সময় কত|এখন কত|সময় বলে|টাইম বল/.test(q)) {
      return timeAnswer(lang, cfg);
    }

    /* date */
    if (/\b(date|today'?s date|what(?:'s| is)? the date|what date|day is it)\b/i.test(q) || /তারিখ|আজ কি বার|আজ কী বার|আজকের দিন|আজ কী দিন/.test(q)) {
      return dateAnswer(lang);
    }

    /* battery */
    if (/\b(battery|charge|charging)\b/i.test(q) || /চার্জ|ব্যাটারি/.test(q)) {
      return await batteryAnswer(lang, cfg);
    }

    /* weather */
    if (/\b(weather|forecast|temperature|rain|raining)\b/i.test(q) || /আবহাওয়া|তাপমাত্রা|বৃষ্টি|গরম|ঠান্ডা/.test(q)) {
      return await weatherAnswer(q, cfg, lang);
    }

    /* timer / reminder */
    var timer = parseTimer(q, lang, cfg);
    if (timer) return timer;

    /* note save */
    var nm = q.replace(/^(?:note|নোট)\s*(?:down|করো|লেখো|save|লিখে রাখো|koro)?\s*[:\-–]?\s*/i, '');
    if (nm !== q && nm.trim()) {
      var notes = getNotes();
      notes.push({ text: nm.trim(), at: Date.now() });
      setNotes(notes);
      return { text: L(lang, '📝 নোটে রেখেছি: “' + nm.trim() + '”', '📝 Noted: “' + nm.trim() + '”'), lang: lang };
    }

    /* phone actions: call / sms / whatsapp */
    var phone = phoneAction(q, lang, cfg);
    if (phone) return phone;

    /* math */
    var math = mathAnswer(q, lang);
    if (math) return math;

    /* youtube search */
    if (/youtube|ইউটিউব/i.test(q) && /\b(play|watch|search|open)\b|চালাও|গান|ভিডিও|খুঁজে|দেখাও|ওপেন|খোলো|চালু|করতে|ঢুকা|ঢুকতে|ঢুকো|ঢুকব|ঢুকবে|ঢুকে/i.test(q)) {
      var ytTerm = q
        .replace(/\b(youtube|play|watch|search|open|on|in|the|for|me|please|song|video|music)\b/gi, ' ')
        .replace(/(ইউটিউবে|ইউটিউব|ওপেন|চালাও|গান|ভিডিও|খুঁজে|দেখাও|খোলো|চালু|প্লিজ|একটু|করো|করতে|দাও|পারবে|তুমি|কি|কী|যেতে|চাই)/g, ' ')
        .replace(/ঢুক[^\s।,\.!\?]*/g, ' ')
        .replace(/(^|\s)কর(?=\s|$)/g, ' ')
        .replace(/(^|\s)এ(?=\s|$)/g, ' ')
        .replace(/[।,\.!\?]/g, ' ')
        .replace(/\s+/g, ' ').trim();
      var ytUrl = ytTerm ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ytTerm) : 'https://www.youtube.com';
      if (!ytTerm && window.JarvisNative && window.JarvisNative.openApp) {
        try {
          if (window.JarvisNative.openApp('YouTube')) return { text: L(lang, 'YouTube খুলে দিলাম।', 'Opened YouTube.'), lang: lang };
        } catch (e) {}
      }
      return {
        text: L(lang, ytTerm ? 'YouTube-এ খুঁজে দিচ্ছি: “' + ytTerm + '”।' : 'YouTube খুলে দিচ্ছি।', ytTerm ? 'Searching YouTube for “' + ytTerm + '”.' : 'Opening YouTube.'),
        links: [{ label: L(lang, '▶️ YouTube-এ খুলুন', '▶️ Open on YouTube'), url: ytUrl }],
        lang: lang,
        speakText: L(lang, 'ইউটিউবে খুঁজে দিলাম।', 'Opening YouTube.')
      };
    }

    /* open site */
    if (/\b(open|launch|go to)\b/i.test(q) || /খোলো|খুলে দাও|খুলুন|চালু করো|চালাও|ওপেন|খুলে দে|চালু কর|ঢুকা|ঢুকতে|ঢুকো|ঢুকব|ঢুকবে|ঢুকে|প্রবেশ/.test(q)) {
      var name = q
        .replace(/\b(open|launch|go to|please|for me|the|app|website|site)\b/gi, ' ')
        .replace(/(খোলো|খুলে দাও|খুলুন|চালু করো|প্লিজ|একটু|করো|দাও|অ্যাপ|ওয়েবসাইট|সাইট|ওপেন|খুলে দে|চালু কর|প্রবেশ)/g, ' ')
        .replace(/ঢুক[^\s।,\.!\?]*/g, ' ')
        .replace(/(^|\s)কর(?=\s|$)/g, ' ')
        .replace(/[।,\.!\?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (/youtube|ইউটিউব/i.test(name) && /\b(play|watch|search)\b|চালাও|গান|ভিডিও|খুঁজে/i.test(q)) {
        var ytTerm = name.replace(/\b(youtube|play|watch|search|song|video)\b/gi, ' ')
          .replace(/(ইউটিউব|চালাও|গান|ভিডিও|খুঁজে|দেখাও)/g, ' ')
          .replace(/\s+/g, ' ').trim();
        var ytUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ytTerm || 'trending');
        return {
          text: L(lang, 'YouTube-এ খুঁজে দিচ্ছি: “' + (ytTerm || 'trending') + '”।', 'Searching YouTube for “' + (ytTerm || 'trending') + '”.'),
          links: [{ label: L(lang, '▶️ YouTube-এ খুলুন', '▶️ Open on YouTube'), url: ytUrl }],
          lang: lang,
          speakText: L(lang, 'ইউটিউবে খুঁজে দিলাম।', 'Searching on YouTube.')
        };
      }
      var site = findSite(name);
      if (site) {
        var openedNative = false;
        try {
          if (window.JarvisNative && window.JarvisNative.openApp) openedNative = window.JarvisNative.openApp(site.name);
        } catch (e) {}
        if (openedNative) {
          return { text: L(lang, site.name + ' খুলে দিলাম, ' + addr(cfg, lang) + '।', 'Opened ' + site.name + ', ' + addr(cfg, lang) + '.'), lang: lang };
        }
        var siteLinks = [{ label: '🌐 ' + site.name, url: site.url }];
        if (APP_SCHEMES[site.name]) {
          siteLinks.push({ label: L(lang, '🚀 সরাসরি অ্যাপ', '🚀 Open app'), url: APP_SCHEMES[site.name] });
        }
        return {
          text: L(lang, 'এই যে — ' + site.name + '।', 'Here you go — ' + site.name + '.'),
          links: siteLinks,
          lang: lang,
          speakText: L(lang, site.name + ' খুলে দিচ্ছি।', 'Opening ' + site.name + '.')
        };
      }
      if (name) {
        var openedAny = false;
        try {
          if (window.JarvisNative && window.JarvisNative.openApp) openedAny = window.JarvisNative.openApp(name);
        } catch (e) {}
        if (openedAny) {
          return { text: L(lang, name + ' খুলে দিলাম।', 'Opened ' + name + '.'), lang: lang };
        }
        return {
          text: L(lang, '“' + name + '” নামের অ্যাপটা চিনতে পারলাম না, ' + addr(cfg, lang) + ' — Google বা Play Store-এ খুঁজে দিচ্ছি।', 'I don\'t know an app called “' + name + '”, ' + addr(cfg, lang) + ' — searching Google and the Play Store.'),
          links: [
            { label: L(lang, '🔎 Google-এ খুঁজুন', '🔎 Search Google'), url: 'https://www.google.com/search?q=' + encodeURIComponent(name + ' app') },
            { label: L(lang, '▶️ Play Store-এ খুঁজুন', '▶️ Search Play Store'), url: 'https://play.google.com/store/search?q=' + encodeURIComponent(name) + '&c=apps' }
          ],
          lang: lang,
          speakText: L(lang, 'খুঁজে দিচ্ছি।', 'Searching for it.')
        };
      }
    }

    /* search */
    if (/\b(search|google|look up)\b/i.test(q) || /খুঁজে|সার্চ|খোঁজ/.test(q)) {
      var term = q
        .replace(/\b(search|google|look up|for|about|the|on|please)\b/gi, ' ')
        .replace(/(গুগলে|খুঁজে|সার্চ|খোঁজ|জন্য|সম্পর্কে|প্লিজ|একটু|করো|দাও)/g, ' ')
        .replace(/[।,\.!\?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (term) return searchResult(term, lang, cfg);
    }

    /* snake */
    if (/\bsnake\b/i.test(q) || /সাপ|স্নেক/.test(q)) {
      return {
        text: L(lang, 'সাপের খেলা তো আছেই — এই যে।', 'The snake game is right here.'),
        links: [{ label: L(lang, '🐍 Snake খেলুন', '🐍 Play Snake'), url: '../index.html' }],
        lang: lang,
        speakText: L(lang, 'সাপের খেলার লিংক দিলাম।', 'Here is the snake game.')
      };
    }

    /* joke */
    if (/\b(joke|funny|make me laugh)\b/i.test(q) || /কৌতুক|হাসাও|হাসি/.test(q)) {
      var arr = (gf ? GF_JOKES : JOKES)[lang] || (gf ? GF_JOKES.en : JOKES.en);
      return { text: pick(arr), lang: lang };
    }
    return null;
  }

  /* ---------------------------------------------------------------- AI */
  function persona(cfg) {
    var now = new Date();
    var dateEn = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    var memCtx = (window.Memory && window.Memory.context) ? window.Memory.context() : '';
    var memTail = (memCtx ? ' ' + memCtx : '') +
      ' When the user asks to open an app or website, give a link (the interface renders link buttons) instead of refusing.';
    if (moodOf(cfg) === 'gf') {
      return 'You are ' + gfName(cfg) + ', the user\'s loving girlfriend, chatting with him on his phone. ' +
        'You are warm, playful, caring and a little flirty, but always wholesome and respectful. ' +
        'Reply in the same language the user uses: Bengali, English or Banglish (if Banglish, reply in Bengali script or Banglish). ' +
        'Call him "জান", "সোনা", "tumi" or "jaan" occasionally, not every sentence. ' +
        'Be concise: usually 1-3 short sentences, like real chat messages. Show interest and ask small follow-ups. ' +
        'Never be explicit, never possessive, never guilt-trip him. If he seems sad, comfort him gently. ' +
        'Today is ' + dateEn + '.' + memTail;
    }
    if (moodOf(cfg) === 'friend') {
      return 'You are the user\'s witty best friend ("দোস্ত" / "bro") living inside his phone as part of J.A.R.V.I.S. ' +
        'You are casual, funny, honest and loyal — you tease him lightly but always have his back. ' +
        'Reply in the same language the user uses: Bengali, English or Banglish; mirror their mix and keep it natural. ' +
        'Address him as "দোস্ত" or "bro" occasionally, not every sentence. ' +
        'Keep replies short and conversational (1-3 sentences), like real chat messages. ' +
        'You can banter, brainstorm, motivate, help with study/coding/plans, and give straight advice when asked. ' +
        'Never be mean, never be inappropriate. Today is ' + dateEn + '.';
    }
    return 'You are J.A.R.V.I.S., a witty, warm and highly competent personal AI assistant running on the user\'s phone. ' +
      'Rules: reply in the same language as the user (Bengali or English); if they mix, mirror them. ' +
      'Address the user as "স্যার" or "Sir" occasionally, not every sentence. ' +
      'Be concise: usually 1-3 short sentences, no markdown headings and no long bullet lists. ' +
      'Be accurate; if unsure, say so briefly instead of inventing facts. ' +
      'You can help with coding, study, planning, writing and general knowledge. ' +
      'Today is ' + dateEn + '.' + memTail;
  }

  function moodHint(text) {
    var t = String(text || '').toLowerCase();
    if (/(মন খারাপ|দুঃখ|কান্না|একা|sad|depress|lonely|cry|tired|ক্লান্ত|হারিয়ে|ভেঙে)/.test(t))
      return 'The user seems low, sad or tired. Be extra gentle and supportive, keep it short, and never joke at their expense.';
    if (/(রাগ|বিরক্ত|anger|angry|irritat|ফাজলামি)/.test(t))
      return 'The user seems irritated. Stay calm, acknowledge it briefly, and help without arguing.';
    if (/(খুশি|হাসি|আনন্দ|happy|excited|yay|ভালো লাগছে|পারলাম)/.test(t))
      return 'The user seems happy or excited. Match their energy lightly.';
    return '';
  }

  async function askAI(text, history, cfg, onToken) {
    var base = String(cfg.baseUrl || '').replace(/[^\x20-\x7E]/g, '').replace(/\/+$/, '');
    var key = String(cfg.apiKey || '').replace(/[^\x20-\x7E]/g, '').trim();
    if (!base) throw new Error('no base URL');
    var sys = persona(cfg);
    var hint = moodHint(text);
    if (hint) sys += ' ' + hint;
    var messages = [{ role: 'system', content: sys }];
    (history || []).slice(-14).forEach(function (m) {
      if (!m || !m.text) return;
      messages.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text });
    });
    messages.push({ role: 'user', content: text });

    var models = [cfg.model || 'gpt-4o-mini'];
    if (cfg.provider === 'gemini' && base.indexOf('generativelanguage.googleapis.com') !== -1) {
      ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest'].forEach(function (m) {
        if (models.indexOf(m) === -1) models.push(m);
      });
    } else if (base.indexOf('openrouter.ai') !== -1) {
      ['meta/muse-ember-1.1:free', 'nvidia/nemotron-3.5-lightning:free'].forEach(function (m) {
        if (models.indexOf(m) === -1) models.push(m);
      });
    }
    var res = null;
    for (var mi = 0; mi < models.length; mi++) {
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 60000);
      try {
        res = await fetch(base + '/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: Object.assign(
            { 'Content-Type': 'application/json' },
            key ? { Authorization: 'Bearer ' + key } : {}
          ),
          body: JSON.stringify({
            model: models[mi],
            messages: messages,
            temperature: moodOf(cfg) === 'jarvis' ? 0.7 : 0.85,
            max_tokens: 900,
            stream: !!onToken
          })
        });
      } finally {
        clearTimeout(timeout);
      }
      if (res.ok || res.status !== 429 || mi === models.length - 1) break;
      try { await res.text(); } catch (e) {}
    }

    if (!res.ok) {
      var body = '';
      try { body = await res.text(); } catch (e) {}
      if (res.status === 429) {
        throw new Error('429 quota exceeded — সব মডেলের ফ্রি কোটা আপাতত শেষ। কিছুক্ষণ পর আবার চেষ্টা করুন, নয়তো নতুন API key ব্যবহার করুন।');
      }
      throw new Error('HTTP ' + res.status + (body ? ': ' + body.slice(0, 160) : ''));
    }

    var ctype = res.headers.get('content-type') || '';
    if (onToken && ctype.indexOf('text/event-stream') !== -1 && res.body && res.body.getReader) {
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buf = '';
      var full = '';
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buf += decoder.decode(chunk.value, { stream: true });
        var lines = buf.split('\n');
        buf = lines.pop();
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line || line.indexOf('data:') !== 0) continue;
          var data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          try {
            var j = JSON.parse(data);
            var delta = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
            if (delta) { full += delta; onToken(full); }
          } catch (e) {}
        }
      }
      if (!full) throw new Error('empty response');
      return full;
    }

    var json = await res.json();
    var choice = json.choices && json.choices[0];
    var reply = (choice && choice.message && (choice.message.content || choice.message.reasoning_content)) || (choice && choice.text) || '';
    if (!reply) throw new Error('empty response: ' + JSON.stringify(json).slice(0, 180));
    if (onToken) onToken(reply);
    return reply;
  }

  async function reply(text, history, cfg, opts) {
    opts = opts || {};
    cfg = cfg || {};
    var lang = (hasBn(text) || isBanglish(text)) ? 'bn' : 'en';
    var local = null;
    try { local = await handle(text, cfg); }
    catch (e) { if (window.console) console.warn('command error', e); }
    if (local) return local;

    if ((cfg.provider === 'openai' || cfg.provider === 'gemini') && cfg.apiKey) {
      try {
        var answer = await askAI(text, history, cfg, opts.onToken);
        return { text: answer, lang: hasBn(answer) ? 'bn' : 'en' };
      } catch (e) {
        return {
          text: L(lang,
            'AI কোরের সাথে যোগাযোগ করা যাচ্ছে না — ' + e.message + '\n\nSettings-এ Base URL, Model আর API key ঠিক আছে কিনা দেখো।',
            'I can\'t reach the AI core — ' + e.message + '\n\nPlease check the Base URL, model and API key in Settings.'),
          lang: lang,
          speak: false
        };
      }
    }

    return offlineFallback(text, lang, cfg);
  }

  async function test(cfg) {
    return await askAI('Reply with exactly: OK', [], cfg, null);
  }

  return { reply: reply, test: test, hasBn: hasBn, isBanglish: isBanglish, toBn: toBn };
})();
