/* avatar.js — 2D anime girl avatar (blink, lip-sync, expressions, outfits) */
(function () {
  'use strict';

  var canvas = document.getElementById('avatarCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var W = 0, H = 0, DPR = 1;
  var t0 = performance.now();

  var OUTFITS = {
    pink: { dress: '#ff7ab6', dress2: '#c74286', trim: '#ffd3e8', hair: '#2b1220', acc: '🎀', accColor: '#ff9ccb', eye: '#ff5fa2' },
    blue: { dress: '#4a9fe8', dress2: '#1f5d9e', trim: '#c9e9ff', hair: '#101a2b', acc: '✦', accColor: '#9fd8ff', eye: '#54b7ff' },
    black: { dress: '#2a2a34', dress2: '#15151c', trim: '#8c8c9e', hair: '#171018', acc: '♣', accColor: '#c9a0ff', eye: '#b18cff' },
    white: { dress: '#f4ecf7', dress2: '#c9b8d4', trim: '#ffffff', hair: '#3a2230', acc: '❀', accColor: '#ffd0e6', eye: '#8a6fb0' }
  };

  var BGS = {
    night: ['#1b0a26', '#07060f', '#ff86c2'],
    sakura: ['#2c1020', '#150610', '#ffb3d1'],
    neon: ['#071c24', '#050512', '#38d6ff'],
    beach: ['#3a1a2a', '#0a1220', '#ffc857']
  };

  function cfg() { return window.Jarvis && window.Jarvis.getConfig ? window.Jarvis.getConfig() : {}; }
  function phase() { return window.Jarvis && window.Jarvis.getPhase ? window.Jarvis.getPhase() : 'idle'; }
  function lastUserText() {
    var list = window.Jarvis && window.Jarvis.getMessages ? window.Jarvis.getMessages() : [];
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] && list[i].role === 'user') return String(list[i].text || '');
    }
    return '';
  }

  var SAD = /(মন খারাপ|দুঃখ|কাঁদ|কান্না|একা|sad|depress|lonely|tired|ক্লান্ত|miss|মিস)/i;
  var HAPPY = /(ভালোবাসি|love|খুশি|হাসি|happy|সুন্দর|good|ধন্যবাদ|thanks)/i;

  function resize() {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  /* -------------------------------------------------------------- eyes */
  function drawEye(x, y, blink, wide, color, look) {
    var open = Math.max(0.06, 1 - blink) * wide;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, open);

    var w = 13, h = 16;
    var g = ctx.createLinearGradient(0, -h, 0, h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#f3e6ef');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill();

    var ix = look * 3, iy = 1;
    var ig = ctx.createRadialGradient(ix, iy + 3, 1, ix, iy, 10);
    ig.addColorStop(0, '#ffffff');
    ig.addColorStop(0.25, color);
    ig.addColorStop(1, '#3a1030');
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(ix, iy, 9, 12, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#1a0716';
    ctx.beginPath(); ctx.ellipse(ix, iy, 4.2, 7, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.arc(ix - 3.5, iy - 5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ix + 3, iy + 4, 1.3, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#12040e';
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.restore();
  }

  /* ------------------------------------------------------------- mouth */
  function drawMouth(open, smile, pout) {
    ctx.save();
    ctx.translate(0, 56);
    if (open > 0.04) {
      var h = 2 + open * 9;
      ctx.fillStyle = '#8a2743';
      ctx.beginPath(); ctx.ellipse(0, 0, 5.5 + open * 1.5, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff9db8';
      ctx.beginPath(); ctx.ellipse(0, h * 0.45, 3.4, h * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#8a2743';
      ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath();
      if (pout) ctx.arc(0, -1, 3, Math.PI * 0.15, Math.PI * 0.85);
      else ctx.arc(0, -2, 5.5, Math.PI * 0.18 + (1 - smile) * 0.4, Math.PI * 0.82 - (1 - smile) * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------- draw */
  function draw(now) {
    requestAnimationFrame(draw);
    if (!W || !H) return;
    if (!document.body.classList.contains('avatar-mode')) return;

    var t = (now - t0) / 1000;
    var c = cfg();
    var ph = phase();
    var outfit = OUTFITS[c.outfit] || OUTFITS.pink;
    var bg = BGS[c.avatarBg] || BGS.night;

    /* background */
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, bg[0]);
    bgGrad.addColorStop(1, bg[1]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    /* floating hearts / sparkles */
    for (var i = 0; i < 9; i++) {
      var hx = (Math.sin(t * 0.5 + i * 1.7) * 0.5 + 0.5) * W;
      var hy = ((t * 10 + i * 60) % (H + 60)) * -1 + H;
      ctx.globalAlpha = 0.12 + 0.1 * Math.sin(t + i);
      ctx.fillStyle = bg[2];
      ctx.font = (9 + (i % 3) * 4) + 'px sans-serif';
      ctx.fillText(i % 2 ? '♥' : '✦', hx, hy);
    }
    ctx.globalAlpha = 1;

    /* glow behind */
    var glow = ctx.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, Math.min(W, H) * 0.55);
    glow.addColorStop(0, 'rgba(255,134,194,.18)');
    glow.addColorStop(1, 'rgba(255,134,194,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    var s = Math.min(W, H) / 300;
    ctx.save();
    ctx.translate(W / 2, H / 2 + 10 * s);
    ctx.scale(s, s);

    var bob = Math.sin(t * 1.6) * 2;
    var sway = Math.sin(t * 1.1) * 1.5;
    ctx.translate(0, bob);

    /* ---- hair back ---- */
    ctx.fillStyle = outfit.hair;
    ctx.beginPath();
    ctx.ellipse(0, 18, 68, 78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-62, 5);
    ctx.quadraticCurveTo(-82 + sway, 90, -54 + sway, 155);
    ctx.quadraticCurveTo(-26, 120, -20, 80);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(62, 5);
    ctx.quadraticCurveTo(82 + sway, 90, 54 + sway, 155);
    ctx.quadraticCurveTo(26, 120, 20, 80);
    ctx.closePath();
    ctx.fill();

    /* ---- shoulders / dress ---- */
    var dressGrad = ctx.createLinearGradient(0, 95, 0, 170);
    dressGrad.addColorStop(0, outfit.dress);
    dressGrad.addColorStop(1, outfit.dress2);
    ctx.fillStyle = dressGrad;
    ctx.beginPath();
    ctx.moveTo(-80, 170);
    ctx.quadraticCurveTo(-58, 102, -18, 98);
    ctx.lineTo(18, 98);
    ctx.quadraticCurveTo(58, 102, 80, 170);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outfit.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, 99);
    ctx.quadraticCurveTo(0, 112, 20, 99);
    ctx.stroke();

    /* neck */
    ctx.fillStyle = '#f7cdb6';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-10, 74, 20, 28, 8) : ctx.rect(-10, 74, 20, 28);
    ctx.fill();

    /* ---- face ---- */
    var faceGrad = ctx.createRadialGradient(-10, 0, 8, 0, 24, 64);
    faceGrad.addColorStop(0, '#ffe6d6');
    faceGrad.addColorStop(1, '#f5c3ad');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(0, 22, 51, 58, 0, 0, Math.PI * 2);
    ctx.fill();

    /* ears */
    ctx.fillStyle = '#f7cdb6';
    ctx.beginPath(); ctx.ellipse(-50, 26, 7, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(50, 26, 7, 12, 0, 0, Math.PI * 2); ctx.fill();

    /* ---- hair fringe ---- */
    ctx.fillStyle = outfit.hair;
    ctx.beginPath();
    ctx.moveTo(-52, 8);
    ctx.quadraticCurveTo(-46, -46, 0, -50);
    ctx.quadraticCurveTo(46, -46, 52, 8);
    ctx.quadraticCurveTo(34, -12, 22, -6);
    ctx.quadraticCurveTo(10, -26, -2, -8);
    ctx.quadraticCurveTo(-16, -28, -26, -6);
    ctx.quadraticCurveTo(-40, -14, -52, 8);
    ctx.closePath();
    ctx.fill();
    /* side locks */
    ctx.beginPath();
    ctx.moveTo(-52, 8); ctx.quadraticCurveTo(-60 + sway, 50, -44, 86); ctx.quadraticCurveTo(-48, 40, -40, 10); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(52, 8); ctx.quadraticCurveTo(60 + sway, 50, 44, 86); ctx.quadraticCurveTo(48, 40, 40, 10); ctx.closePath(); ctx.fill();

    /* ---- expression state ---- */
    var sad = SAD.test(lastUserText());
    var happy = HAPPY.test(lastUserText());
    var blinkT = (t % 4.6);
    var blink = blinkT > 4.3 ? 1 : blinkT > 4.15 ? 0.55 : 0;
    if (Math.sin(t * 0.7) > 0.995) blink = 1;
    var wide = ph === 'listening' ? 1.15 : ph === 'thinking' ? 0.9 : 1;
    var look = ph === 'thinking' ? Math.sin(t * 2) * 0.8 : Math.sin(t * 0.5) * 0.35;

    /* brows */
    ctx.strokeStyle = outfit.hair;
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    if (sad) { ctx.moveTo(-34, -2); ctx.quadraticCurveTo(-24, 2, -14, -1); }
    else if (happy) { ctx.moveTo(-34, 0); ctx.quadraticCurveTo(-24, -6, -14, 0); }
    else { ctx.moveTo(-34, -1); ctx.quadraticCurveTo(-24, -5, -14, -1); }
    ctx.stroke();
    ctx.beginPath();
    if (sad) { ctx.moveTo(14, -1); ctx.quadraticCurveTo(24, 2, 34, -2); }
    else if (happy) { ctx.moveTo(14, 0); ctx.quadraticCurveTo(24, -6, 34, 0); }
    else { ctx.moveTo(14, -1); ctx.quadraticCurveTo(24, -5, 34, -1); }
    ctx.stroke();

    /* eyes */
    drawEye(-23, 24, blink, wide, outfit.eye, look);
    drawEye(23, 24, blink, wide, outfit.eye, look);

    /* blush */
    ctx.fillStyle = 'rgba(255,120,160,.22)';
    ctx.beginPath(); ctx.ellipse(-34, 45, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(34, 45, 11, 5, 0, 0, Math.PI * 2); ctx.fill();

    /* nose */
    ctx.strokeStyle = 'rgba(190,120,105,.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, 40); ctx.quadraticCurveTo(-2, 43, 1, 44); ctx.stroke();

    /* mouth: lip-sync while speaking */
    var openAmt = 0;
    if (ph === 'speaking') openAmt = 0.45 + 0.55 * Math.abs(Math.sin(t * 16) * Math.sin(t * 5.3 + 1));
    else if (ph === 'listening') openAmt = 0.12;
    drawMouth(openAmt, happy ? 1 : sad ? 0.2 : 0.7, ph === 'thinking');

    /* ---- accessory ---- */
    ctx.fillStyle = outfit.accColor;
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(outfit.acc, 44, -14);

    /* earrings for blue */
    if (c.outfit === 'blue') {
      ctx.fillStyle = '#9fd8ff';
      ctx.beginPath(); ctx.arc(-50, 40, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(50, 40, 3, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    /* name plate */
    var name = c.mood === 'gf' ? (c.herName || 'Riya') : 'J.A.R.V.I.S';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,214,235,.9)';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText(String(name).toUpperCase(), W / 2, H - 12);
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvas.parentElement);
  else window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(draw);

  window.Avatar = { resize: resize };
})();
