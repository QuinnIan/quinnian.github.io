/* ==========================================================================
   EVAL · js/stars.js — the dark canvas's stars (Quinn 09-29): a background layer BEHIND
   everything, so every card, pill and panel sits on top of it and a star can only ever be
   tucked behind a card, never drawn over one.
   THE TURNING SKY (10-15 Quinn: "a full 360 set of stars... the whole background is constantly
   very slowly moving those stars across the page... like you're on a planet watching the stars"):
   one whole sky, seeded once, set around a pole above the screen; it turns once every twelve
   hours (10-15 later: an hour, so a star crosses the screen in a few minutes), so the stars travel across the page on slow arcs, the way the Earth turns under them.
   The angle comes off the clock, so a refresh lands on the same sky in the same place. The bright
   ones twinkle; the iPad's tilt shifts the near stars more than the far ones (parallax).
   THE EASTER EGG (Quinn 10-15): somewhere in that sky a faint constellation spells the wordmark,
   the three bars of the E and V, A, L, its lines barely there. It is in the sky twice, on opposite sides, so it comes round every half hour.
   Dark only; asleep in light mode, when the tab is hidden, and still under reduced motion.
   Nothing here is data.
   ========================================================================== */
(function () {
  'use strict';
  var G = window.EVAL || (window.EVAL = {});
  var doc = document;
  var cv = null, ctx = null, timer = null, raf = 0;
  var W = 0, H = 0, dpr = 1, PAD = 28;
  var tilt = { x: 0, y: 0 }, aim = { x: 0, y: 0 }, motionOn = false, asked = false;
  var PERIOD = 40 * 60 * 1000;            /* one turn of the sky every 40 minutes (10-15 Quinn: slow but visible; 12-05 Quinn: "move just a little bit faster") */
  var REACH = 4200;                        /* the sky's radius around the pole, in px: covers any screen */
  var stars = null, sprites = null, egg = null;
  var pole = { x: 0, y: 0 };

  function dark() {
    var t = doc.documentElement.getAttribute('data-theme');
    if (t === 'dark') return true;
    if (t === 'light') return false;
    try { return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  function reduced() { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function rgba(tint, a) { return 'rgba(' + tint + ', ' + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ')'; }

  function ensure() {
    if (cv) return cv;
    cv = doc.createElement('canvas');
    cv.id = 'stars';
    cv.setAttribute('aria-hidden', 'true');
    doc.body.insertBefore(cv, doc.body.firstChild);
    ctx = cv.getContext('2d');
    return cv;
  }

  /* ------------------------------------------------------------- the sprites: each kind of star painted once */
  function canvasOf(size) { var c = doc.createElement('canvas'); c.width = c.height = Math.ceil(size * dpr); var x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return { c: c, x: x, s: size }; }
  function core(x, cx, cy, r, tint, a) {
    var glow = x.createRadialGradient(cx, cy, 0, cx, cy, r * 3.2);
    glow.addColorStop(0, rgba(tint, a * 0.55)); glow.addColorStop(0.35, rgba(tint, a * 0.18)); glow.addColorStop(1, rgba(tint, 0));
    x.fillStyle = glow; x.beginPath(); x.arc(cx, cy, r * 3.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = rgba(tint, a); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = rgba('255, 255, 255', a * 0.85); x.beginPath(); x.arc(cx, cy, r * 0.45, 0, Math.PI * 2); x.fill();
  }
  function spike(x, cx, cy, dx, dy, L, tint, a, w) {
    var lg = x.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
    lg.addColorStop(0, rgba(tint, 0)); lg.addColorStop(0.5, rgba(tint, a)); lg.addColorStop(1, rgba(tint, 0));
    x.lineCap = 'round'; x.strokeStyle = lg;
    x.lineWidth = w * 2.6; x.globalAlpha = 0.35;
    x.beginPath(); x.moveTo(cx - dx * L, cy - dy * L); x.lineTo(cx + dx * L, cy + dy * L); x.stroke();
    x.globalAlpha = 1; x.lineWidth = w;
    x.beginPath(); x.moveTo(cx - dx * L, cy - dy * L); x.lineTo(cx + dx * L, cy + dy * L); x.stroke();
  }
  /* 12-05 Quinn: "no two stars should really look the exact same", less of the four-line glare, more speckle.
     A wide palette of star colors, every sprite drawn with its own size, halo, and (for some of the bright ones only)
     faint, tilted, uneven rays; each star then also gets its own scale, so the sky never repeats a star. */
  var TINTS = ['255, 255, 255', '214, 200, 255', '246, 208, 190', '205, 218, 255', '255, 238, 214', '255, 226, 178', '228, 220, 255', '190, 210, 255'];
  function buildSprites() {
    var R = rng(5121205), sp = { dust: [], point: [], bright: [] };
    var span = function (a, b) { return a + R() * (b - a); };
    TINTS.forEach(function (t, ti) {
      for (var d = 0; d < 6; d++) {
        var dr = span(0.3, 1.05), c = canvasOf(5);
        if (R() < 0.35) { var g = c.x.createRadialGradient(2.5, 2.5, 0, 2.5, 2.5, dr * 1.8); g.addColorStop(0, rgba(t, 1)); g.addColorStop(1, rgba(t, 0)); c.x.fillStyle = g; c.x.beginPath(); c.x.arc(2.5, 2.5, dr * 1.8, 0, Math.PI * 2); c.x.fill(); }
        else { c.x.fillStyle = rgba(t, 1); c.x.beginPath(); c.x.arc(2.5, 2.5, dr, 0, Math.PI * 2); c.x.fill(); }
        sp.dust.push({ c: c, t: ti });
      }
      for (var q = 0; q < 6; q++) {
        var pr = span(0.7, 1.9), pc = canvasOf(14); core(pc.x, 7, 7, pr, t, span(0.75, 1));
        sp.point.push({ c: pc, t: ti });
      }
      for (var b = 0; b < 8; b++) {
        var rays = R(), L = span(9, 24), sz = Math.ceil(L * 2 + 10), bc = canvasOf(sz), m = sz / 2, rot = R() * Math.PI / 2, la = span(0.22, 0.42);
        if (rays < 0.65) {
          var ratio = span(0.55, 1);
          spike(bc.x, m, m, Math.cos(rot), Math.sin(rot), L, t, la, 0.7); spike(bc.x, m, m, -Math.sin(rot), Math.cos(rot), L * ratio, t, la * 0.85, 0.7);
          if (rays < 0.15) { spike(bc.x, m, m, Math.cos(rot + 0.785), Math.sin(rot + 0.785), L * 0.4, t, la * 0.5, 0.6); }
        }
        core(bc.x, m, m, span(1.3, 2.3), t, 1);
        sp.bright.push({ c: bc, t: ti });
      }
    });
    return sp;
  }

  /* ------------------------------------------------------------- the sky: one seed, every star in polar terms */
  function buildSky() {
    var rand = rng(20261015);
    var list = [];
    var tint = function () { var t = rand(); return t < 0.42 ? 0 : t < 0.58 ? 1 : t < 0.66 ? 2 : t < 0.78 ? 3 : t < 0.86 ? 4 : t < 0.9 ? 5 : t < 0.96 ? 6 : 7; };
    var area = Math.PI * REACH * REACH;
    var put = function (kind, n, alpha, depth) {
      for (var i = 0; i < n; i++) {
        var r = REACH * Math.sqrt(rand()), th = rand() * Math.PI * 2, ti = tint();
        var pool = sprites[kind].filter(function (s) { return s.t === ti; });
        var sp = pool[Math.floor(rand() * pool.length)];
        var s = { r: r, th: th, sp: sp, k: 0.8 + rand() * 0.55, a: alpha(), depth: depth, tw: kind === 'bright' && rand() < 0.45 ? { speed: 0.5 + rand() * 1.3, phase: rand() * Math.PI * 2 } : (kind === 'point' && rand() < 0.12 ? { speed: 0.3 + rand() * 0.8, phase: rand() * Math.PI * 2 } : null) };
        list.push(s);
      }
    };
    put('dust', Math.round(area / 3000), function () { return 0.08 + rand() * 0.32; }, 0.35);
    put('point', Math.round(area / 16000), function () { return 0.4 + rand() * 0.5; }, 0.55);
    put('bright', Math.round(area / 80000), function () { return 0.6 + rand() * 0.4; }, 1);
    list.sort(function (a, b) { return a.r - b.r; });
    return list;
  }

  /* the wordmark as a constellation, in the logo's own units (viewBox 777 x 171): the E's three bars, V, A with its bar, L */
  var EGG = {
    pts: [[0, 16], [175, 16], [0, 85], [175, 85], [0, 155], [175, 155],
      [218, 0], [312, 171], [405, 0],
      [400, 171], [495, 2], [590, 171], [452, 118], [540, 118],
      [643, 0], [643, 155], [777, 155]],
    lines: [[0, 1], [2, 3], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [14, 15], [15, 16]],
    bright: { 0: 1, 8: 1, 10: 1, 16: 1 },
  };
  function buildEgg() {
    /* it sits on a ring a third of the way into the visible band, upright when it passes the bottom of its arc */
    var scale = 0.5, w = 777 * scale, h = 171 * scale;
    /* 12-05 Quinn: the word is drawn in stars, not lines. Every stroke of the wordmark is strewn with stars a few
       pixels apart, each its own size, brightness and color, nudged off the line so it reads as a cluster in the sky;
       the corners of the letters are the bright ones */
    var R = rng(4220517), dots = [];
    EGG.lines.forEach(function (l) {
      var a = EGG.pts[l[0]], b = EGG.pts[l[1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale, n = Math.max(2, Math.round(len / 7));
      for (var i = 0; i <= n; i++) {
        var f = i / n, end = i === 0 || i === n;
        if (!end && R() < 0.3) continue;
        var x = (a[0] + (b[0] - a[0]) * f) * scale + (end ? 0 : (R() - 0.5) * 4.4), y = (a[1] + (b[1] - a[1]) * f) * scale + (end ? 0 : (R() - 0.5) * 4.4);
        var big = (end && R() < 0.5) || R() < 0.03;
        /* 12-05 Quinn: "a little bit too obvious": sparser, smaller, fainter, so it reads as a patch of sky until you look */
        dots.push({ x: x, y: y, big: big, k: big ? 0.55 + R() * 0.35 : 0.45 + R() * 0.55, a: big ? 0.45 + R() * 0.25 : 0.22 + R() * 0.33, ti: R() < 0.55 ? 0 : R() < 0.6 ? 1 : 6, pick: Math.floor(R() * 6), tw: 0.6 + R() * 1.4, ph: R() * 6.283 });
      }
    });
    /* a little dust around the letters so the word sits inside a patch of sky, not on its own */
    for (var d = 0; d < 70; d++) dots.push({ x: R() * w, y: -10 + R() * (h + 20), dust: true, k: 0.6 + R() * 0.8, a: 0.15 + R() * 0.3, ti: R() < 0.7 ? 0 : 1, pick: Math.floor(R() * 6), tw: 0, ph: 0 });
    return { scale: scale, w: w, h: h, r: null, th: Math.PI * 0.62, dots: dots };
  }

  /* ------------------------------------------------------------- one frame */
  function angleAt(ms) { return ((ms % PERIOD) / PERIOD) * Math.PI * 2; }
  function frame(now) {
    if (!cv || !stars) return;
    var t = (now || performance.now()) / 1000, wall = Date.now();
    var turn = angleAt(wall);
    var ax = motionOn ? aim.x : 0, ay = motionOn ? aim.y : 0;
    tilt.x += (ax - tilt.x) * 0.06; tilt.y += (ay - tilt.y) * 0.06;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    /* only the band of the sky the screen can see */
    var near = Math.max(0, -pole.y - PAD * 2), far = Math.hypot(Math.max(pole.x, W - pole.x) + PAD, H - pole.y + PAD);
    var lo = 0, hi = stars.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (stars[mid].r < near) lo = mid + 1; else hi = mid; }
    for (var i = lo; i < stars.length; i++) {
      var s = stars[i];
      if (s.r > far) break;
      var th = s.th + turn;
      var x = pole.x + Math.cos(th) * s.r + tilt.x * s.depth, y = pole.y + Math.sin(th) * s.r + tilt.y * s.depth;
      var size = s.sp.c.s * s.k;
      if (x < -size || y < -size || x > W + size || y > H + size) continue;
      var a = s.a;
      if (s.tw) a *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.tw.speed + s.tw.phase));
      ctx.globalAlpha = a;
      ctx.drawImage(s.sp.c.c, x - size / 2, y - size / 2, size, size);
    }
    drawEgg(turn, t, 0);   /* 12-05 Quinn: "too obvious... shows up too frequently": one pass per turn of the sky, not two */
    ctx.globalAlpha = 1;
  }
  function drawEgg(turn, t, off) {
    if (!egg || egg.r == null) return;
    var th = egg.th + turn + off, cx = pole.x + Math.cos(th) * egg.r + tilt.x * 0.8, cy = pole.y + Math.sin(th) * egg.r + tilt.y * 0.8;
    if (cx < -egg.w || cy < -egg.w || cx > W + egg.w || cy > H + egg.w) return;
    var rot = th - Math.PI / 2;   /* upright at the bottom of its arc, turning with the sky */
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.translate(-egg.w / 2, -egg.h / 2);
    egg.dots.forEach(function (d) {
      var pool = d.dust ? sprites.dust : d.big ? sprites.bright : sprites.point;
      var mine = pool.filter(function (x) { return x.t === d.ti; }), sp = mine[d.pick % mine.length] || pool[0], size = sp.c.s * d.k;
      ctx.globalAlpha = d.tw ? d.a * (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph))) : d.a;
      ctx.drawImage(sp.c.c, d.x - size / 2, d.y - size / 2, size, size);
    });
    ctx.restore();
  }

  function layout() {
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    /* the pole sits above the screen, a little right of center: the stars cross on wide, shallow arcs */
    pole.x = W * 0.58; pole.y = -H * 1.15;
    if (egg) egg.r = Math.hypot(W * 0.1, H * 0.5 - pole.y);
  }
  function paint() {
    var c = ensure();
    var oldDpr = dpr;
    layout();
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!dark()) { c.setAttribute('data-stars', '0'); stop(); return; }
    if (!sprites || oldDpr !== dpr) { sprites = buildSprites(); stars = null; }
    if (!stars) stars = buildSky();
    if (!egg) { egg = buildEgg(); layout(); }
    c.setAttribute('data-stars', String(stars.length));
    frame(performance.now());
    if (!reduced()) start();
  }

  /* ------------------------------------------------------------- the loop: ~24 frames a second is plenty for a sky */
  var running = false, last = 0;
  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 41) return;
    last = now;
    frame(now);
  }
  function start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(loop); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  function visible() { if (doc.hidden || !dark() || reduced()) stop(); else if (stars) start(); }

  /* ------------------------------------------------------------- the tilt (iPad): near stars shift more than far ones */
  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    var g = e.gamma, b = e.beta;
    var land = (screen.orientation && /landscape/.test(screen.orientation.type)) || Math.abs(window.orientation || 0) === 90;
    var x = land ? b : g, y = land ? -g : (b - 40);
    aim.x = Math.max(-PAD, Math.min(PAD, -x * 0.9));
    aim.y = Math.max(-PAD, Math.min(PAD, -y * 0.6));
    motionOn = true;
  }
  function armMotion() {
    if (asked) return; asked = true;
    try {
      var DOE = window.DeviceOrientationEvent;
      if (!DOE) return;
      if (typeof DOE.requestPermission === 'function') {
        DOE.requestPermission().then(function (r) { if (r === 'granted') window.addEventListener('deviceorientation', onOrientation, { passive: true }); }, function () { });
      } else {
        window.addEventListener('deviceorientation', onOrientation, { passive: true });
      }
    } catch (e) { }
  }
  function firstTouch() {
    if (!dark()) return;
    armMotion();
    doc.removeEventListener('touchend', firstTouch, true);
    doc.removeEventListener('click', firstTouch, true);
  }

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(paint, ms == null ? 120 : ms); }

  function boot() {
    if (!doc.body) return;
    ensure();
    paint();
    window.addEventListener('resize', function () { schedule(160); });
    window.addEventListener('orientationchange', function () { schedule(400); });
    doc.addEventListener('visibilitychange', visible);
    try {
      new MutationObserver(function () { schedule(40); }).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { schedule(40); });
    } catch (e) { }
    try {
      var DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        doc.addEventListener('touchend', firstTouch, true);
        doc.addEventListener('click', firstTouch, true);
      } else if (DOE) { asked = true; window.addEventListener('deviceorientation', onOrientation, { passive: true }); }
    } catch (e) { }
  }
  G.stars = {
    paint: paint, schedule: schedule, frame: frame,
    tilt: function (x, y) { aim.x = x; aim.y = y; motionOn = true; },
    /* where the EVAL constellation is in its turn (0..1), and when it next passes the middle of the screen */
    egg: function () { var turn = angleAt(Date.now()) / (Math.PI * 2), at = ((0.25 - 0.62 / 2 - turn) % 1 + 1) % 1; return { turn: turn, nextInMin: Math.round(at * PERIOD / 60000) }; },
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 120); });
  else setTimeout(boot, 120);
})();
