/* memory.js — long-term memory for JARVIS (categories, dates, search) */
window.Memory = (function () {
  'use strict';

  var KEY = 'jarvis.memory.v1';
  var MAX = 300;
  var BN = '০১২৩৪৫৬৭৮৯';

  var CATS = {
    personal: { bn: 'ব্যক্তিগত', en: 'About you', icon: '👤' },
    preference: { bn: 'পছন্দ', en: 'Preferences', icon: '💗' },
    dates: { bn: 'তারিখ', en: 'Dates', icon: '📅' },
    relationship: { bn: 'সম্পর্ক', en: 'Relationship', icon: '💞' },
    task: { bn: 'কাজ', en: 'Tasks', icon: '🗂' }
  };

  var MONTHS = {
    bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
    en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
  };

  function toEnDigits(s) {
    return String(s == null ? '' : s).replace(/[০-৯]/g, function (d) { return String(BN.indexOf(d)); });
  }
  function toBnDigits(s) {
    return String(s == null ? '' : s).replace(/\d/g, function (d) { return BN[+d]; });
  }
  function monthBn(i) { return MONTHS.bn[i] || ''; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function read() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (m) { return m && m.text; }) : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch (e) {}
  }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  /* ------------------------------------------------------------- dates */
  function parseDate(text) {
    var s = toEnDigits(text).toLowerCase();
    var i, j, idx, before, after, day;
    for (i = 0; i < 12; i++) {
      var names = [MONTHS.en[i], MONTHS.en[i].slice(0, 3), MONTHS.bn[i]];
      for (j = 0; j < names.length; j++) {
        var nm = String(names[j]).toLowerCase();
        if (!nm) continue;
        idx = s.indexOf(nm);
        if (idx === -1) continue;
        before = s.slice(0, idx).match(/(\d{1,2})\s*(?:tarikh|তারিখ)?\s*$/);
        after = s.slice(idx + nm.length).match(/^\s*(\d{1,2})/);
        day = before ? +before[1] : after ? +after[1] : 0;
        if (day >= 1 && day <= 31) return { month: i + 1, day: day };
      }
    }
    var m = s.match(/(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?/);
    if (m) {
      var a = +m[1], b = +m[2];
      var year = m[3] ? (+m[3] < 100 ? 2000 + (+m[3]) : +m[3]) : null;
      if (a <= 31 && b <= 12) return { month: b, day: a, year: year };
      if (a <= 12 && b <= 31) return { month: a, day: b, year: year };
    }
    return null;
  }

  function dateLabel(date) {
    if (!date) return '';
    return date.day + ' ' + monthBn(date.month - 1) + (date.year ? ' ' + date.year : '');
  }

  function autoCat(text) {
    var t = String(text || '').toLowerCase();
    if (parseDate(t) || /(birthday|জন্মদিন|anniversary|অ্যানিভার্সারি|বিবাহবার্ষিকী|wedding|doj|ডেট অফ বার্থ)/i.test(t)) return 'dates';
    if (/(girlfriend|boyfriend|প্রেম|ভালোবাস|love|relationship|wife|husband|স্ত্রী|স্বামী|জান|crush|কাছে|কিস)/i.test(t)) return 'relationship';
    if (/(পছন্দ|ভালো লাগে|ভালোবাসি|favorite|favourite|like|dislike|অপছন্দ|প্রিয়)/i.test(t)) return 'preference';
    if (/(কাজ|project|প্রজেক্ট|deadline|todo|টাস্ক|মনে করিয়ে|exam|পরীক্ষা)/i.test(t)) return 'task';
    return 'personal';
  }

  /* -------------------------------------------------------------- CRUD */
  function add(cat, text, extra) {
    text = String(text || '').trim().replace(/\s+/g, ' ');
    if (!text) return null;
    if (!CATS[cat]) cat = autoCat(text);
    var list = read();
    var date = parseDate(text);
    var item = {
      id: uid(),
      cat: cat,
      text: text.slice(0, 240),
      at: Date.now(),
      date: (extra && extra.date) || date || null
    };
    /* same text in the same category: update instead of duplicating */
    var dup = null;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].cat === cat && String(list[i].text).toLowerCase() === text.toLowerCase()) { dup = list[i]; break; }
    }
    if (dup) { dup.at = item.at; dup.date = item.date || dup.date; }
    else list.push(item);
    write(list);
    return dup || item;
  }

  function all() { return read(); }
  function byCat(cat) { return read().filter(function (m) { return m.cat === cat; }); }
  function get(id) { return read().filter(function (m) { return m.id === id; })[0] || null; }

  function search(q) {
    var term = String(q || '').toLowerCase().trim();
    if (!term) return [];
    return read().filter(function (m) {
      return String(m.text).toLowerCase().indexOf(term) !== -1 ||
        String(CATS[m.cat] ? CATS[m.cat].en : '').toLowerCase().indexOf(term) !== -1;
    });
  }

  function update(id, text) {
    var list = read();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list[i].text = String(text || '').trim().slice(0, 240) || list[i].text;
        list[i].date = parseDate(list[i].text) || list[i].date;
        list[i].at = Date.now();
      }
    }
    write(list);
  }

  function remove(id) {
    write(read().filter(function (m) { return m.id !== id; }));
  }

  function clear(cat) {
    if (!cat) { write([]); return; }
    write(read().filter(function (m) { return m.cat !== cat; }));
  }

  /* ------------------------------------------------------ date helpers */
  function todayEvents(now) {
    now = now || new Date();
    var m = now.getMonth() + 1, d = now.getDate();
    return read().filter(function (x) { return x.date && x.date.month === m && x.date.day === d; });
  }

  function upcoming(days, now) {
    days = days || 30;
    now = now || new Date();
    var out = [];
    read().forEach(function (x) {
      if (!x.date) return;
      var y = now.getFullYear();
      var next = new Date(y, x.date.month - 1, x.date.day);
      if (next < new Date(y, now.getMonth(), now.getDate())) next = new Date(y + 1, x.date.month - 1, x.date.day);
      var diff = Math.round((next - new Date(y, now.getMonth(), now.getDate())) / 86400000);
      if (diff <= days) out.push({ item: x, days: diff, next: next });
    });
    out.sort(function (a, b) { return a.days - b.days; });
    return out;
  }

  /* ---------------------------------------------------- AI context */
  function context(limit) {
    var list = read();
    if (!list.length) return '';
    limit = limit || 24;
    var lines = list.slice(-limit).map(function (m) {
      var c = CATS[m.cat] || CATS.personal;
      return '- [' + c.en + '] ' + m.text;
    });
    return 'Long-term memory about the user (use it naturally, do not recite it):\n' + lines.join('\n');
  }

  /* ------------------------------------------------ auto-capture */
  function autoCapture(text) {
    var q = String(text || '').trim();
    var m;
    if ((m = q.match(/^(?:আমার|my)\s+(?:নাম|name)\s*(?:হলো|is|:)?\s*([^\n,।.]{2,40})/i))) {
      return add('personal', 'আমার নাম ' + m[1].trim());
    }
    if ((m = q.match(/(?:আমার\s*)?(?:জন্মদিন|birthday)\s*(?:হলো|is|:|-)?\s*([^\n।]{2,40})/i)) && parseDate(m[1])) {
      return add('dates', 'জন্মদিন: ' + m[1].trim(), { date: parseDate(m[1]) });
    }
    if ((m = q.match(/(?:আমার\s*)?(?:girlfriend|boyfriend|প্রেমিকা|প্রেমিক|wife|husband|স্ত্রী|স্বামী)(?:ের|র)?\s*(?:নাম|name)\s*(?:হলো|is|:)?\s*([^\n,।.]{2,40})/i))) {
      return add('relationship', 'পার্টনারের নাম ' + m[1].trim());
    }
    return null;
  }

  /* --------------------------------------------------- formatting */
  function label(cat, lang) {
    var c = CATS[cat] || CATS.personal;
    return c.icon + ' ' + (lang === 'bn' ? c.bn : c.en);
  }

  function listText(items, lang) {
    if (!items.length) return '';
    var groups = {};
    items.forEach(function (m) {
      var k = CATS[m.cat] ? m.cat : 'personal';
      (groups[k] = groups[k] || []).push(m);
    });
    var out = [];
    Object.keys(groups).forEach(function (k) {
      out.push(label(k, lang));
      groups[k].forEach(function (m) {
        out.push('• ' + m.text);
      });
    });
    return out.join('\n');
  }

  return {
    CATS: CATS,
    add: add,
    all: all,
    get: get,
    byCat: byCat,
    search: search,
    update: update,
    remove: remove,
    clear: clear,
    parseDate: parseDate,
    dateLabel: dateLabel,
    todayEvents: todayEvents,
    upcoming: upcoming,
    context: context,
    autoCapture: autoCapture,
    autoCat: autoCat,
    label: label,
    listText: listText,
    toBn: toBnDigits,
    toEn: toEnDigits,
    pad: pad
  };
})();
