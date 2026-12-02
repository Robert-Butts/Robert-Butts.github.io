/* ============================================================
   ABOUT PAGE TRAIL (about-trail.js)
   The drawings for about.html:
     1. THE COMPASS at the top of the page: a compass drawn in fine
        lines in 3D. Its needle (amber for teaching, blue for data)
        drifts and spins and never settles. The compass leans toward
        the mouse, and it drifts down and fades as the page scrolls.
     2. THE TRAIL down the page: two threads are drawn as you scroll.
        - The early years sit in fog. Only a small circle around the
          front of the trail is clear, like walking with a lantern.
          The threads are gray and tangled, and dead ends branch off
          and stop.
        - In Orlando the fog thickens and the threads walk in circles.
        - At the "clues" chapter each thread glows in its own color.
        - At the coach chapter, a small compass on the trail settles
          and points down the trail. The threads take on color and
          pull free of the tangle, and the fog lifts.
        - In the meadow, the rest of the route shows ahead as a
          dotted line, and the lines of the land spread out.
        - The two threads join into one white line at the end of the
          trail, under a night sky.

   The chapters are plain HTML in about.html. This file measures
   where each chapter sits and builds the trail around them, so
   the text can change without breaking the drawing. It rebuilds
   whenever the page changes size.

   Anyone whose device asks for reduced motion sees a still compass,
   a lighter, still fog, and the finished trail. Without JavaScript,
   the chapters read as plain text.
   ============================================================ */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';

  /* ---- EDIT: colors ---- */
  var AMBER = '#F0B95A';   /* the teaching thread */
  var BLUE = '#75AADB';    /* the data thread */
  var GRAY = '#6B7787';    /* both threads, before they find their color */
  var WHITE = '#E8EDF4';   /* where the two threads meet */
  var TOPO = '#8FC4A0';    /* the faint lines of the land */
  var FOG = [24, 29, 37];  /* the fog, as red, green, blue */

  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var smooth = function (a, b, v) {
    if (b <= a) return v < a ? 0 : 1;
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  var wrap = function (d) { return ((d + 180) % 360 + 360) % 360 - 180; };
  /* a repeatable random number, so the drawing looks the same on every visit */
  var makeRand = function (seed) {
    return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  };
  /* a smooth random wobble along one direction, from -1 to 1 */
  function wobble(seed) {
    var r = makeRand(seed), v = [];
    for (var i = 0; i < 256; i++) v.push(r() * 2 - 1);
    return function (x) {
      var i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
      var a = v[((i % 256) + 256) % 256], b = v[(((i + 1) % 256) + 256) % 256];
      return a + (b - a) * t;
    };
  }
  /* smooth random ground height over a flat area (for the lines of the land, and the fog) */
  function hash(ix, iy, s) { var h = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
  function noise2(x, y, s, period) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var P = period || 0;
    var w = function (i) { return P ? ((i % P) + P) % P : i; };
    var a = hash(w(ix), w(iy), s), b = hash(w(ix + 1), w(iy), s), c = hash(w(ix), w(iy + 1), s), d = hash(w(ix + 1), w(iy + 1), s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function ground(x, y) { return noise2(x, y, 1) * 0.62 + noise2(x * 2.1, y * 2.1, 2) * 0.26 + noise2(x * 4.3, y * 4.3, 3) * 0.12; }

  /* =========================================================
     1. THE COMPASS
     ========================================================= */
  (function compass() {
    var box = document.querySelector('[data-compass]');
    if (!box) return;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    box.appendChild(canvas);

    /* ---- EDIT: the compass ---- */
    var TIP = -1.0;              /* how far the face tips back (radians) */
    var YAW = 0.35;              /* how far it turns to the side */
    var TURN = 0.4, TILT = 0.22; /* how far it leans toward the mouse */
    var CAM = 3.4;               /* the camera's distance: smaller gives stronger depth */
    var SWING = 2.4;             /* how restless the needle is */
    var DEPTH = 0.16;            /* the thickness of the case */

    /* the parts, drawn as lines: [points as x, y, z...], how bright, how thick */
    var parts = [];
    function ring(r, z) { var p = []; for (var i = 0; i <= 96; i++) { var t = i / 96 * Math.PI * 2; p.push(Math.cos(t) * r, Math.sin(t) * r, z); } return p; }
    parts.push([ring(1, DEPTH), 0.14, 1]);   /* the back of the case */
    for (var d = 0; d < 360; d += 30) {      /* the sides of the case */
      var t = d * Math.PI / 180;
      parts.push([[Math.cos(t), Math.sin(t), 0, Math.cos(t), Math.sin(t), DEPTH], 0.12, 1]);
    }
    parts.push([ring(1, 0), 0.46, 1.3]);     /* the rim */
    parts.push([ring(0.84, 0), 0.3, 1]);     /* the inner ring */
    for (d = 0; d < 360; d += 5) {           /* the marks around the dial */
      var major = d % 30 === 0, r0 = major ? 0.86 : 0.9;
      t = d * Math.PI / 180;
      parts.push([[Math.cos(t) * r0, Math.sin(t) * r0, 0, Math.cos(t) * 0.98, Math.sin(t) * 0.98, 0], major ? 0.45 : 0.2, 1]);
    }
    var rose = [];                           /* the eight-pointed star in the middle */
    for (var k = 0; k <= 16; k++) {
      var ang = k / 16 * Math.PI * 2 - Math.PI / 2;
      var rr = k % 2 ? 0.11 : (k % 4 === 0 ? 0.62 : 0.36);
      rose.push(Math.cos(ang) * rr, Math.sin(ang) * rr, -0.02);
    }
    parts.push([rose, 0.32, 1]);
    for (k = 0; k < 4; k++) {
      ang = k * Math.PI / 2 - Math.PI / 2;
      parts.push([[0, 0, -0.05, Math.cos(ang) * 0.62, Math.sin(ang) * 0.62, -0.02], 0.18, 1]);
    }
    var letters = [['N', -Math.PI / 2, 0.85], ['E', 0, 0.5], ['S', Math.PI / 2, 0.5], ['W', Math.PI, 0.5]];

    var W = 0, H = 0, CX = 0, CY = 0, S = 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() {
      W = box.clientWidth; H = box.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var phone = W < 760;
      CX = phone ? W * 0.5 : W * 0.7;
      CY = phone ? H * 0.31 : H * 0.5;
      S = phone ? W * 0.36 : Math.min(W * 0.25, H * 0.38);
    }

    var lean = { x: 0, y: 0 }, want = { x: 0, y: 0 };
    var wa = wobble(41), wb = wobble(77), needle = 0.6;
    var view = { tip: TIP, yaw: YAW };
    function project(x, y, z, out) {
      var ct = Math.cos(view.tip), st = Math.sin(view.tip), cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
      var y1 = y * ct - z * st, z1 = y * st + z * ct;
      var x2 = x * cy + z1 * sy, z2 = z1 * cy - x * sy;
      var f = CAM / (CAM + z2);
      out[0] = CX + x2 * f * S; out[1] = CY + y1 * f * S; out[2] = f;
      return out;
    }
    var P = [0, 0, 1];
    function poly(list, close) {
      ctx.beginPath();
      for (var i = 0; i < list.length; i++) { project(list[i][0], list[i][1], list[i][2], P); if (i) ctx.lineTo(P[0], P[1]); else ctx.moveTo(P[0], P[1]); }
      if (close) ctx.closePath();
    }
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      view.tip = TIP + lean.y + Math.sin(t * 0.4) * 0.03;
      view.yaw = YAW + lean.x + Math.sin(t * 0.27) * 0.08;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = '#8B97A7';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i][0];
        ctx.beginPath();
        for (var j = 0; j < p.length; j += 3) { project(p[j], p[j + 1], p[j + 2], P); if (j) ctx.lineTo(P[0], P[1]); else ctx.moveTo(P[0], P[1]); }
        ctx.globalAlpha = parts[i][1]; ctx.lineWidth = parts[i][2]; ctx.stroke();
      }
      /* the letters N, E, S, W */
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = WHITE;
      for (i = 0; i < letters.length; i++) {
        var L = letters[i];
        project(Math.cos(L[1]) * 0.73, Math.sin(L[1]) * 0.73, 0, P);
        ctx.globalAlpha = L[2];
        ctx.font = '500 ' + Math.round(S * 0.1 * P[2]) + 'px "IBM Plex Mono", monospace';
        ctx.fillText(L[0], P[0], P[1]);
      }
      /* the needle: amber half and blue half, never settling */
      var ca = Math.cos(needle), sa = Math.sin(needle), z = -0.09;
      var rot = function (x, y) { return [x * ca - y * sa, x * sa + y * ca, z]; };
      var tipN = rot(0, -0.78), tipS = rot(0, 0.78), sideR = rot(0.085, 0), sideL = rot(-0.085, 0);
      ctx.lineWidth = 1.2;
      poly([tipN, sideR, sideL], true);
      ctx.globalAlpha = 0.85; ctx.fillStyle = AMBER; ctx.fill(); ctx.strokeStyle = AMBER; ctx.stroke();
      poly([tipS, sideR, sideL], true);
      ctx.fillStyle = BLUE; ctx.fill(); ctx.strokeStyle = BLUE; ctx.stroke();
      project(0, 0, -0.11, P);
      ctx.globalAlpha = 1; ctx.fillStyle = WHITE;
      ctx.beginPath(); ctx.arc(P[0], P[1], Math.max(2, S * 0.035 * P[2]), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    var running = false, raf = 0, last = 0, clock = 0, visible = true;
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now; clock += dt;
      lean.x += (want.x - lean.x) * 0.05; lean.y += (want.y - lean.y) * 0.05;
      needle += dt * SWING * (0.85 * wa(clock * 0.32) + 0.5 * wb(clock * 0.85));   /* drifts, turns back, sometimes spins */
      draw(clock);
      if (running) raf = requestAnimationFrame(frame);
    }
    function start() { if (!running && !reduce) { running = true; last = 0; raf = requestAnimationFrame(frame); } }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    size(); draw(0);
    window.addEventListener('resize', function () { size(); draw(clock); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(clock); });
    if (reduce) return;

    window.addEventListener('pointermove', function (e) {
      want.x = (e.clientX / window.innerWidth - 0.5) * TURN;
      want.y = (e.clientY / window.innerHeight - 0.5) * TILT;
    }, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible && !document.hidden) start(); else stop();
      }).observe(box);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (visible) start(); });
    start();

    /* as the page scrolls, the compass drifts down a little and fades away */
    var onScroll = function () {
      var y = window.scrollY, k = clamp(y / (H * 0.9), 0, 1);
      canvas.style.opacity = (1 - k).toFixed(3);
      canvas.style.transform = 'translateY(' + (y * 0.3).toFixed(1) + 'px)';
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  })();

  /* =========================================================
     2. THE TRAIL
     ========================================================= */
  (function trail() {
    var sec = document.getElementById('trail');
    if (!sec || !document.createElementNS) return;
    var chapters = Array.prototype.slice.call(sec.querySelectorAll('.ab-ch'));
    if (chapters.length < 5) return;

    /* the chapters rise in as they come into view */
    if (!reduce && 'IntersectionObserver' in window) {
      var cobs = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); cobs.unobserve(e.target); } });
      }, { threshold: 0.1, rootMargin: '0px 0px -12% 0px' });
      chapters.forEach(function (ch) { cobs.observe(ch); });
    } else {
      chapters.forEach(function (ch) { ch.classList.add('in'); });
    }

    function make(name, attrs, parent) {
      var el = document.createElementNS(NS, name);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(el);
      return el;
    }
    function empty(el) { while (el.firstChild) el.removeChild(el.firstChild); }
    function layer(cls) { return make('svg', { 'class': 'ab-layer ' + cls, 'aria-hidden': 'true', focusable: 'false' }); }
    var topo = layer('ab-topo'), stars = layer('ab-stars'), path = layer('ab-path');
    sec.insertBefore(path, sec.firstChild);
    sec.insertBefore(stars, path);
    sec.insertBefore(topo, stars);

    /* the fog: a canvas fixed to the screen, above the drawing and under the text */
    var fog = document.createElement('canvas');
    fog.className = 'ab-fog'; fog.setAttribute('aria-hidden', 'true');
    sec.insertBefore(fog, path.nextSibling);
    var fctx = fog.getContext && fog.getContext('2d');
    var FS = 0.5;   /* the fog is drawn at half size, since it is soft anyway */
    var fogTex = null, fogPat = null, fogOn = false, drift = 0;
    function makeFogTexture() {
      var N = 128, PER = 4, c = document.createElement('canvas');
      c.width = c.height = N;
      var x = c.getContext('2d'), img = x.createImageData(N, N);
      for (var py = 0; py < N; py++) for (var px = 0; px < N; px++) {
        var u = px / N * PER, v = py / N * PER;
        var n = noise2(u, v, 5, PER) * 0.6 + noise2(u * 2, v * 2, 6, PER) * 0.28 + noise2(u * 4, v * 4, 7, PER) * 0.12;
        var o = (py * N + px) * 4;
        img.data[o] = FOG[0] + n * 16; img.data[o + 1] = FOG[1] + n * 18; img.data[o + 2] = FOG[2] + n * 22;
        img.data[o + 3] = Math.round((0.74 + 0.26 * n) * 255);
      }
      x.putImageData(img, 0, 0);
      return c;
    }
    function sizeFog() {
      if (!fctx) return;
      fog.width = Math.ceil(window.innerWidth * FS); fog.height = Math.ceil(window.innerHeight * FS);
      if (!fogTex) fogTex = makeFogTexture();
      fogPat = fctx.createPattern(fogTex, 'repeat');
    }

    /* where an element sits, measured from the top of the trail (page motion does not affect it) */
    function yIn(el) { var y = 0; while (el && el !== sec) { y += el.offsetTop; el = el.offsetParent; } return y; }
    /* the middle of an element's first line */
    function firstLine(el) {
      var h = el.offsetHeight, lh = parseFloat(getComputedStyle(el).lineHeight);
      return yIn(el) + (lh && lh < h ? lh : h) / 2;
    }
    function pinOf(ch) { return ch.querySelector('.ab-summit') || ch.querySelector('.ab-when') || ch.querySelector('h2') || ch; }
    function size(svg, W, H, top) {
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.style.width = W + 'px'; svg.style.height = H + 'px'; svg.style.top = (top || 0) + 'px';
    }
    /* a top-to-bottom color fade: stops is a list of [y, color, opacity] */
    function fade(defs, id, H, stops) {
      var g = make('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: H }, defs), prev = 0;
      stops.forEach(function (s) {
        var o = clamp(s[0] / H, prev, 1); prev = o;
        make('stop', { offset: o.toFixed(5), 'stop-color': s[1], 'stop-opacity': s[2] }, g);
      });
    }
    function lineD(pts) {
      var parts = ['M', pts[0][0].toFixed(1), pts[0][1].toFixed(1)];
      for (var i = 1; i < pts.length; i++) parts.push('L', pts[i][0].toFixed(1), pts[i][1].toFixed(1));
      return parts.join(' ');
    }

    var T = null;   /* everything measured and built; rebuilt when the layout changes */

    function build() {
      var W = sec.clientWidth, H = sec.offsetHeight;
      if (!W || !H) return;
      var phone = W < 760;
      var cx = phone ? 26 : W / 2;

      /* ---- EDIT: the shape of the trail (phone, then wider screens) ---- */
      var P = phone
        ? { bulge: 0, loop: 10, wander: 4, sep: 3.5, per: [38, 47], width: 1.6, glow: 6, pin: 5, start: cx, step: 2, lamp: 150, lampWild: 105, cm: 11 }
        : { bulge: Math.min(W * 0.2, 290), loop: 26, wander: 12, sep: 7, per: [82, 104], width: 1.9, glow: 8, pin: 6, start: W * 0.7, step: 2.5, lamp: 230, lampWild: 160, cm: 15 };
      /* bulge: how far the trail swings into the empty side beside each chapter
         loop, wander: the size of the tangle's loops, and how far it drifts
         sep: the space between the two threads once they run side by side
         per: how often each thread loops, in pixels (different, so they tangle)
         lamp, lampWild: the size of the clear circle in the fog (Ohio, then Orlando)
         cm: the size of the small compass on the coach chapter's marker */
      var FOG_D = 0.9, FOG_WILD = 0.97;    /* ---- EDIT: how thick the fog is (Ohio, then Orlando) ---- */

      /* the markers: one per chapter, on its first line */
      var pins = chapters.map(function (ch) { return firstLine(pinOf(ch)); });
      var last = pins.length - 1, yEnd = pins[last];
      var at = {};
      chapters.forEach(function (ch, i) { var ph = ch.getAttribute('data-phase'); if (ph) at[ph] = i; });
      var fogI = at.fog != null ? at.fog : 0, wildI = at.wild != null ? at.wild : 1, cluesI = at.clues != null ? at.clues : 2;
      var turnI = at.turn != null ? at.turn : 3, meadowI = at.meadow != null ? at.meadow : 4;
      var yTurn = pins[turnI], yMeadow = pins[meadowI];
      var after = yMeadow - yTurn;
      var yWild0 = pins[wildI] - 0.4 * (pins[wildI] - pins[fogI]), yWild1 = pins[cluesI] - 80;
      var yJoin = yEnd - 0.55 * (yEnd - pins[last - 1]);
      var clue = {};
      ['teach', 'data'].forEach(function (k) {
        var p = sec.querySelector('[data-clue="' + k + '"]');
        if (p) clue[k] = [yIn(p), yIn(p) + p.offsetHeight];
      });

      /* the trail's middle line: it meets each marker, then swings to the empty side beside the chapter */
      var wp = [[0, P.start]];
      for (var i = 0; i <= last; i++) {
        wp.push([pins[i], cx]);
        if (i < last) {
          var side = chapters[i].getAttribute('data-side') === 'left' ? 1 : -1;
          wp.push([(pins[i] + pins[i + 1]) / 2, cx + side * P.bulge]);
        }
      }
      function middle(y) {
        if (y <= wp[0][0]) return wp[0][1];
        for (var j = 1; j < wp.length; j++) {
          if (y <= wp[j][0]) {
            var a = wp[j - 1], b = wp[j], t = (y - a[0]) / ((b[0] - a[0]) || 1);
            return a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * t)) / 2;
          }
        }
        return wp[wp.length - 1][1];
      }
      function wildness(y) { return smooth(yWild0 - 100, yWild0 + 100, y) * (1 - smooth(yWild1 - 100, yWild1 + 100, y)); }
      /* how tangled the threads are: some in Ohio, most in Orlando, none once they pull free at the coach chapter */
      function tangle(y) {
        var level = 0.72 + 0.58 * wildness(y) - 0.12 * smooth(yWild1, yWild1 + 200, y);
        return level * smooth(0, 160, y) * (1 - smooth(yTurn - 60, yTurn + after * 0.5, y));
      }
      /* how far apart they run (0 while tangled, then side by side, then 0 again where they meet) */
      function apart(y) { return smooth(yTurn, yTurn + after * 0.6, y) * (1 - smooth(yJoin, yEnd - 24, y)); }
      /* how thick the fog is at height y, and how big the clear circle is */
      function density(y) {
        var d = FOG_D + (FOG_WILD - FOG_D) * wildness(y);
        d *= smooth(-260, pins[fogI] - 40, y);              /* it rolls in below the opening */
        d *= 1 - smooth(yTurn - 20, yMeadow - 120, y);      /* it lifts across the coach chapter */
        return reduce ? d * 0.6 : d;
      }
      function lamp(y) { return P.lamp + (P.lampWild - P.lamp) * wildness(y); }

      var defsList = [
        { color: AMBER, side: -1, per: P.per[0], ph: 0, seed: 3, clue: clue.teach, id: 'A' },
        { color: BLUE, side: 1, per: P.per[1], ph: 2.2, seed: 8, clue: clue.data, id: 'B' }
      ];

      empty(path); empty(topo); empty(stars);
      size(path, W, H); size(topo, W, H);
      var defs = make('defs', {}, path);

      var threads = defsList.map(function (d) {
        var wob = wobble(d.seed), wob2 = wobble(d.seed + 40), wob3 = wobble(d.seed + 80);
        var xs = [], ys = [], th = d.ph;
        for (var t = 0; t <= yEnd; t += P.step) {
          var tg = tangle(t);
          var R = P.loop * tg * (0.5 + 0.95 * (wob2(t / 120) * 0.5 + 0.5));
          th += (2 * Math.PI / d.per) * (1 + 0.5 * wob3(t / 150)) * P.step;
          var settle = 1 - smooth(yJoin, yEnd, t);
          xs.push(middle(t) + d.side * P.sep * apart(t) + P.wander * (0.12 + 0.88 * tg) * settle * wob(t / 210) + R * Math.sin(th));
          ys.push(t - R * Math.cos(th));
        }
        xs.push(cx); ys.push(yEnd);   /* both threads finish exactly at the last marker */

        var n = xs.length, cum = new Float64Array(n), cmax = new Float64Array(n), pts = [[xs[0], ys[0]]];
        cmax[0] = ys[0];
        for (var i = 1; i < n; i++) {
          cum[i] = cum[i - 1] + Math.sqrt((xs[i] - xs[i - 1]) * (xs[i] - xs[i - 1]) + (ys[i] - ys[i - 1]) * (ys[i] - ys[i - 1]));
          cmax[i] = Math.max(cmax[i - 1], ys[i]);
          pts.push([xs[i], ys[i]]);
        }
        var L = cum[n - 1] + 2;

        /* the thread's color down the page: gray, a glow at its clue, color from the turn, white at the end */
        var line = [[0, GRAY, 0.8]], glow = [[0, GRAY, 0]];
        if (d.clue) {
          line.push([d.clue[0] - 70, GRAY, 0.8], [d.clue[0], d.color, 1], [d.clue[1], d.color, 1], [d.clue[1] + 90, GRAY, 0.8]);
          glow.push([d.clue[0] - 70, d.color, 0], [d.clue[0], d.color, 0.4], [d.clue[1], d.color, 0.4], [d.clue[1] + 90, d.color, 0]);
        }
        line.push([yTurn - 30, GRAY, 0.8], [yTurn + 80, d.color, 1], [yJoin, d.color, 1], [yEnd - 8, WHITE, 1], [H, WHITE, 1]);
        glow.push([yTurn - 30, d.color, 0], [yTurn + 80, d.color, 0.2], [yJoin, d.color, 0.2], [yEnd - 8, WHITE, 0.26], [H, WHITE, 0.26]);
        fade(defs, 'abLine' + d.id, H, line);
        fade(defs, 'abGlow' + d.id, H, glow);

        return { d: d, xs: xs, ys: ys, cum: cum, cmax: cmax, L: L, path: lineD(pts) };
      });

      var g = make('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, path);

      /* the route ahead, shown as a dotted line once the fog lifts */
      var ahead = [];
      for (var ya = yMeadow - 30; ya <= yEnd; ya += 6) ahead.push([middle(ya), ya]);
      var aheadEl = make('path', {
        'class': 'ab-ahead', d: lineD(ahead), stroke: WHITE, 'stroke-opacity': 0.34,
        'stroke-width': phone ? 1.4 : 1.6, 'stroke-dasharray': '0.5 8'
      }, g);

      /* the dead ends: short side paths that branch off in the fog and stop (two in Ohio, five in Orlando) */
      var deads = [];
      function deadEnd(y0, dir, seed) {
        var r = makeRand(seed), len = phone ? 15 + r() * 7 : 80 + r() * 80, rise = (r() - 0.45) * (phone ? 24 : 90);
        var bend = phone ? 3 : 10, phase = r() * 6, x0 = middle(y0), pts = [];
        for (var i = 0; i <= 18; i++) {
          var t = i / 18;
          pts.push([x0 + dir * len * t, y0 + rise * t + bend * Math.sin(t * Math.PI * 1.6 + phase) * t]);
        }
        var Ld = 0;
        for (i = 1; i < pts.length; i++) Ld += Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2));
        Ld += 2;
        var el = make('path', {
          d: lineD(pts), stroke: GRAY, 'stroke-opacity': 0.75, 'stroke-width': phone ? 1.2 : 1.4,
          'stroke-dasharray': Ld + ' ' + Ld, 'stroke-dashoffset': Ld
        }, g);
        var e = pts[pts.length - 1], s = phone ? 2.5 : 4;   /* a small x where the path stops */
        var x = make('path', {
          d: 'M' + (e[0] - s) + ' ' + (e[1] - s) + 'L' + (e[0] + s) + ' ' + (e[1] + s) + 'M' + (e[0] + s) + ' ' + (e[1] - s) + 'L' + (e[0] - s) + ' ' + (e[1] + s),
          stroke: GRAY, 'stroke-width': phone ? 1.2 : 1.4, opacity: 0
        }, g);
        deads.push({ el: el, x: x, L: Ld, y0: y0 });
      }
      var seedN = 100;
      [[fogI, wildI, [0.32, 0.64]], [wildI, cluesI, [0.12, 0.3, 0.48, 0.66, 0.84]]].forEach(function (set) {
        var a = pins[set[0]], b = pins[set[1]];
        var dir = chapters[set[0]].getAttribute('data-side') === 'left' ? 1 : -1;
        set[2].forEach(function (f, k) {
          deadEnd(a + (b - a) * f, phone ? (k % 2 ? 1 : -1) : dir, seedN++);
        });
      });

      /* the threads: glows first, then lines */
      threads.forEach(function (th) {
        th.glowEl = make('path', { d: th.path, stroke: 'url(#abGlow' + th.d.id + ')', 'stroke-width': P.glow, 'stroke-dasharray': th.L + ' ' + th.L, 'stroke-dashoffset': th.L }, g);
      });
      threads.forEach(function (th) {
        th.lineEl = make('path', { d: th.path, stroke: 'url(#abLine' + th.d.id + ')', 'stroke-width': P.width, 'stroke-dasharray': th.L + ' ' + th.L, 'stroke-dashoffset': th.L }, g);
      });

      /* the markers (the coach chapter gets a small compass instead) */
      var halo = make('circle', { 'class': 'ab-halo', cx: cx, cy: yEnd, r: phone ? 16 : 24 }, path);
      var marks = [];
      pins.forEach(function (y, i) {
        if (i === turnI) return;
        var c = make('circle', { 'class': 'ab-pin' + (i > turnI ? ' lit' : ''), cx: middle(y).toFixed(1), cy: y.toFixed(1), r: i === last ? P.pin + 1.5 : P.pin }, path);
        marks.push({ el: c, y: y });
      });
      var cmg = make('g', { 'class': 'ab-cmark', transform: 'translate(' + middle(yTurn).toFixed(1) + ' ' + yTurn.toFixed(1) + ')' }, path);
      make('circle', { 'class': 'ab-cm-ring', r: P.cm }, cmg);
      for (var q = 0; q < 8; q++) {
        var qa = q * Math.PI / 4, q0 = q % 2 ? P.cm - 2.5 : P.cm - 4.5;
        make('line', { x1: (Math.sin(qa) * q0).toFixed(2), y1: (-Math.cos(qa) * q0).toFixed(2), x2: (Math.sin(qa) * (P.cm - 1)).toFixed(2), y2: (-Math.cos(qa) * (P.cm - 1)).toFixed(2), stroke: '#8B97A7', 'stroke-opacity': 0.7, 'stroke-width': 1 }, cmg);
      }
      var cmNeedle = make('g', {}, cmg), nl = P.cm - 3.5, nw = phone ? 2.2 : 2.8;
      make('path', { d: 'M0 ' + (-nl) + 'L' + nw + ' 0L' + (-nw) + ' 0Z', fill: AMBER }, cmNeedle);
      make('path', { d: 'M0 ' + nl + 'L' + nw + ' 0L' + (-nw) + ' 0Z', fill: BLUE }, cmNeedle);
      make('circle', { r: phone ? 1.4 : 1.8, fill: WHITE }, cmNeedle);
      /* the needle settles pointing down the trail */
      var dx = middle(yTurn + 40) - middle(yTurn);
      var cm = { g: cmg, needle: cmNeedle, a: 47, v: 0, wob: wobble(59), target: Math.atan2(dx, -40) * 180 / Math.PI };

      threads.forEach(function (th) {
        th.head = make('circle', { 'class': 'ab-head', r: phone ? 3 : 3.5, fill: GRAY, opacity: 0 }, path);
      });

      /* the lines of the land: tight in the early years, spreading out wide in the meadow */
      (function () {
        var G = phone ? 14 : 18, sc = phone ? 0.0042 : 0.0026, LEVELS = 14, INDEX = 4;
        var nx = Math.ceil(W / G) + 1, ny = Math.ceil(H / G) + 1, v = new Float32Array(nx * ny), lo = 1e9, hi = -1e9;
        for (var j = 0; j < ny; j++) {
          var m = smooth(yTurn, yMeadow, j * G);
          for (var i = 0; i < nx; i++) {
            var x = i * G, y = j * G;
            var h = ground(x * sc + 3.7, y * sc + 1.3) * (1 - m) + ground(x * sc * 0.45 + 9.1, y * sc * 0.45 + 4.2) * m;
            v[j * nx + i] = h; if (h < lo) lo = h; if (h > hi) hi = h;
          }
        }
        var stepH = (hi - lo) / (LEVELS + 1), plain = [], index = [];
        for (var j2 = 0; j2 < ny - 1; j2++) for (var i2 = 0; i2 < nx - 1; i2++) {
          var a = v[j2 * nx + i2], b = v[j2 * nx + i2 + 1], c = v[(j2 + 1) * nx + i2 + 1], d = v[(j2 + 1) * nx + i2];
          var mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
          var l0 = Math.max(1, Math.ceil((mn - lo) / stepH)), l1 = Math.min(LEVELS, Math.floor((mx - lo) / stepH));
          var x0 = i2 * G, y0 = j2 * G;
          for (var l = l0; l <= l1; l++) {
            var lev = lo + l * stepH, qq = [];
            if ((a < lev) !== (b < lev)) qq.push(x0 + G * (lev - a) / (b - a), y0);
            if ((b < lev) !== (c < lev)) qq.push(x0 + G, y0 + G * (lev - b) / (c - b));
            if ((d < lev) !== (c < lev)) qq.push(x0 + G * (lev - d) / (c - d), y0 + G);
            if ((a < lev) !== (d < lev)) qq.push(x0, y0 + G * (lev - a) / (d - a));
            var out = (l % INDEX === 0) ? index : plain;
            for (var k = 0; k + 3 < qq.length; k += 4) {
              out.push('M' + Math.round(qq[k]) + ' ' + Math.round(qq[k + 1]) + 'L' + Math.round(qq[k + 2]) + ' ' + Math.round(qq[k + 3]));
            }
          }
        }
        var tdefs = make('defs', {}, topo);
        var top = 240, end0 = yEnd - (phone ? 650 : 850), end1 = yEnd - 120;
        fade(tdefs, 'abTopo', H, [[0, TOPO, 0], [top, TOPO, 0.06], [yMeadow - 100, TOPO, 0.06], [yMeadow + 150, TOPO, 0.085], [end0, TOPO, 0.085], [end1, TOPO, 0], [H, TOPO, 0]]);
        fade(tdefs, 'abTopoIx', H, [[0, TOPO, 0], [top, TOPO, 0.12], [yMeadow - 100, TOPO, 0.12], [yMeadow + 150, TOPO, 0.15], [end0, TOPO, 0.15], [end1, TOPO, 0], [H, TOPO, 0]]);
        var tg = make('g', { fill: 'none', 'stroke-width': 1 }, topo);
        make('path', { d: plain.join(''), stroke: 'url(#abTopo)' }, tg);
        make('path', { d: index.join(''), stroke: 'url(#abTopoIx)' }, tg);
      })();

      /* the night sky over the end of the trail */
      (function () {
        var top = Math.max(0, yEnd - (phone ? 520 : 680)), h = H - top, r = makeRand(31), count = phone ? 55 : 120;
        size(stars, W, h, top);
        for (var i = 0; i < count; i++) {
          var x = r() * W, y = r() * h, o = (0.2 + r() * 0.55) * smooth(0, h * 0.4, y);
          var tw = r() < 0.3;
          var st = make('circle', {
            'class': 'ab-star' + (tw ? ' tw' : ''), cx: x.toFixed(1), cy: y.toFixed(1),
            r: (0.5 + Math.pow(r(), 3) * 1.3).toFixed(2), fill: r() < 0.12 ? BLUE : WHITE, opacity: o.toFixed(2)
          }, stars);
          if (tw) st.setAttribute('style', '--o:' + o.toFixed(2) + ';--d:' + (2 + r() * 3).toFixed(1) + 's;--dl:' + (-r() * 4).toFixed(1) + 's');
        }
      })();

      T = {
        threads: threads, marks: marks, halo: halo, deads: deads, ahead: aheadEl, cm: cm,
        yEnd: yEnd, yTurn: yTurn, yMeadow: yMeadow, middle: middle, density: density, lamp: lamp,
        lx: P.start, ly: 0,
        colorAt: function (d, y) {
          if (y >= yEnd - 30) return WHITE;
          if (y >= yTurn + 30) return d.color;
          if (d.clue && y >= d.clue[0] - 20 && y <= d.clue[1] + 40) return d.color;
          return GRAY;
        }
      };
      sizeFog();
      headY = reduce ? 1e9 : target();
      apply(headY);
      setNeedle(reduce ? cm.target : cm.a);
      kick();
    }

    /* how far down the trail is drawn: the point a little below the middle of the screen */
    function target() { return window.innerHeight * 0.62 - sec.getBoundingClientRect().top; }

    /* the length of a thread drawn by the time the trail reaches height y */
    function reach(th, y) {
      var c = th.cmax, n = c.length;
      if (y <= c[0]) return { len: 0, x: th.xs[0], y: th.ys[0] };
      if (y >= c[n - 1]) return { len: th.L, x: th.xs[n - 1], y: th.ys[n - 1] };
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (c[m] <= y) lo = m; else hi = m; }
      var f = (y - c[lo]) / ((c[hi] - c[lo]) || 1);
      return {
        len: th.cum[lo] + (th.cum[hi] - th.cum[lo]) * f,
        x: th.xs[lo] + (th.xs[hi] - th.xs[lo]) * f,
        y: th.ys[lo] + (th.ys[hi] - th.ys[lo]) * f
      };
    }

    function apply(y) {
      if (!T) return;
      var sx = 0, sy = 0;
      T.threads.forEach(function (th) {
        var r = reach(th, y), off = (th.L - r.len).toFixed(1);
        th.lineEl.setAttribute('stroke-dashoffset', off);
        th.glowEl.setAttribute('stroke-dashoffset', off);
        var moving = r.len > 0 && r.len < th.L - 2;
        th.head.setAttribute('cx', r.x.toFixed(1)); th.head.setAttribute('cy', r.y.toFixed(1));
        th.head.setAttribute('fill', T.colorAt(th.d, r.y));
        th.head.setAttribute('opacity', moving ? 1 : 0);
        sx += r.x; sy += r.y;
      });
      /* the lantern follows the front of the trail (with reduced motion, the part of the trail in the middle of the screen) */
      if (reduce) { var t = target(); T.lx = T.middle(t); T.ly = t; }
      else { T.lx = sx / T.threads.length; T.ly = sy / T.threads.length; }
      T.marks.forEach(function (m) { m.el.classList.toggle('on', y >= m.y - 2); });
      T.halo.classList.toggle('on', y >= T.yEnd - 2);
      T.deads.forEach(function (d) {
        var p = smooth(d.y0 - 10, d.y0 + 60, y);
        d.el.setAttribute('stroke-dashoffset', (d.L * (1 - p)).toFixed(1));
        d.x.setAttribute('opacity', p > 0.97 ? 0.8 : 0);
      });
      T.ahead.classList.toggle('on', y >= T.yMeadow - 100);
      T.cm.g.classList.toggle('on', y >= T.yTurn - 2);
    }

    /* the small compass: wanders until the trail reaches it, then settles pointing down the trail */
    function setNeedle(a) { if (T) T.cm.needle.setAttribute('transform', 'rotate(' + a.toFixed(2) + ')'); }
    function stepNeedle(dt, clock) {
      if (!T || reduce) return false;
      var cm = T.cm, r = cm.g.getBoundingClientRect();
      if (r.bottom < -60 || r.top > window.innerHeight + 60) return false;
      if (headY >= T.yTurn - 2) {
        var diff = wrap(cm.target - cm.a);
        cm.v += (diff * 40 - cm.v * 9) * dt;
        cm.a += cm.v * dt;
        if (Math.abs(diff) < 0.3 && Math.abs(cm.v) < 0.5) { cm.a = cm.target; cm.v = 0; setNeedle(cm.a); return false; }
      } else {
        cm.v = 0;
        cm.a += dt * 170 * cm.wob(clock * 0.45);
      }
      setNeedle(cm.a);
      return true;
    }

    /* the fog, redrawn as the page scrolls and as it slowly drifts */
    function drawFog() {
      if (!T || !fctx || !fog.width) return false;
      var rect = sec.getBoundingClientRect(), vh = window.innerHeight, N = 12, ds = [], most = 0;
      for (var k = 0; k <= N; k++) { var d = T.density(k / N * vh - rect.top); ds.push(d); if (d > most) most = d; }
      if (most < 0.01) { if (fogOn) { fog.classList.remove('on'); fogOn = false; } return false; }
      if (!fogOn) { fog.classList.add('on'); fogOn = true; }
      var w = fog.width, h = fog.height;
      fctx.globalCompositeOperation = 'source-over';
      fctx.clearRect(0, 0, w, h);
      var paint = fogPat || 'rgb(' + FOG.join(',') + ')';
      if (fogPat && fogPat.setTransform && typeof DOMMatrix !== 'undefined') {
        fogPat.setTransform(new DOMMatrix().translate(-drift * FS, (rect.top * 0.5 - drift * 0.35) * FS).scale(4.5 * FS));
      }
      fctx.fillStyle = paint; fctx.fillRect(0, 0, w, h);
      /* keep the fog only where the story is foggy */
      fctx.globalCompositeOperation = 'destination-in';
      var lg = fctx.createLinearGradient(0, 0, 0, h);
      ds.forEach(function (d, k) { lg.addColorStop(k / N, 'rgba(0,0,0,' + d.toFixed(3) + ')'); });
      fctx.fillStyle = lg; fctx.fillRect(0, 0, w, h);
      /* the lantern: a clear circle around the front of the trail */
      var hx = (T.lx + rect.left) * FS, hy = (T.ly + rect.top) * FS, rad = T.lamp(T.ly) * FS;
      fctx.globalCompositeOperation = 'destination-out';
      var rg = fctx.createRadialGradient(hx, hy, 0, hx, hy, rad);
      rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.5, 'rgba(0,0,0,0.92)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = rg; fctx.fillRect(hx - rad, hy - rad, rad * 2, rad * 2);
      /* and a soft, warm light inside it, so it reads as a lantern, not a hole */
      fctx.globalCompositeOperation = 'source-over';
      var lit = T.density(T.ly) / 0.97;
      var gl = fctx.createRadialGradient(hx, hy, 0, hx, hy, rad * 1.05);
      gl.addColorStop(0, 'rgba(255,236,205,' + (0.1 * lit).toFixed(3) + ')');
      gl.addColorStop(0.5, 'rgba(255,236,205,' + (0.045 * lit).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(255,236,205,0)');
      fctx.fillStyle = gl; fctx.fillRect(hx - rad * 1.05, hy - rad * 1.05, rad * 2.1, rad * 2.1);
      return true;
    }

    /* one loop runs everything, and only while something is moving */
    var headY = 0, raf = 0, last = 0, clock = 0;
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now; clock += dt;
      var busy = false;
      if (!reduce) {
        var want = target();
        headY += (want - headY) * 0.14;
        if (Math.abs(want - headY) < 0.5) headY = want; else busy = true;
      }
      apply(headY);
      if (stepNeedle(dt, clock)) busy = true;
      if (drawFog() && !reduce) { drift += dt * 9; busy = true; }
      if (busy) raf = requestAnimationFrame(frame); else last = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    window.addEventListener('scroll', kick, { passive: true });

    /* rebuild when the layout changes (a new window size, or the fonts arriving) */
    var timer = 0, lastW = 0, lastH = 0;
    function rebuild() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = sec.clientWidth, h = sec.offsetHeight;
        if (w === lastW && h === lastH && T) { sizeFog(); kick(); return; }
        lastW = w; lastH = h; build();
      }, 120);
    }
    build();
    lastW = sec.clientWidth; lastH = sec.offsetHeight;
    if ('ResizeObserver' in window) new ResizeObserver(rebuild).observe(sec);
    window.addEventListener('resize', rebuild);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; rebuild(); });
  })();
})();
