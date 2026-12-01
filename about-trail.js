/* ============================================================
   ABOUT PAGE TRAIL (about-trail.js)
   Two drawings for about.html:
     1. THE SCRIBBLE CLOUD at the top of the page: a slow-turning
        tangle of faint lines in 3D, drawn on a canvas. Two of the
        lines are colored, amber for teaching and blue for data,
        hidden among the gray ones. The cloud leans toward the
        mouse, and it drifts down and fades as the page scrolls.
     2. THE TRAIL down the page: two threads are drawn as you
        scroll. They start tangled and gray (the lost years), glow
        in their own colors at the "clues" chapter, take on color
        at the coach chapter, pull free of the tangle and run side
        by side, and join into one white line at the end of the
        trail, under a night sky. A marker on the trail lights up
        at each chapter. Faint topographic lines sit behind it all.

   The chapters are plain HTML in about.html. This file measures
   where each chapter sits and builds the trail around them, so
   the text can change without breaking the drawing. It rebuilds
   whenever the page changes size.

   Anyone whose device asks for reduced motion sees a still cloud
   and the finished trail. Without JavaScript, the chapters read
   as plain text.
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
  var TOPO = '#8FC4A0';    /* the faint topographic lines */

  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var smooth = function (a, b, v) {
    if (b <= a) return v < a ? 0 : 1;
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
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
  /* smooth random ground height over a flat area (for the topographic lines) */
  function hash(ix, iy, s) { var h = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
  function noise2(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function ground(x, y) { return noise2(x, y, 1) * 0.62 + noise2(x * 2.1, y * 2.1, 2) * 0.26 + noise2(x * 4.3, y * 4.3, 3) * 0.12; }

  /* =========================================================
     1. THE SCRIBBLE CLOUD
     ========================================================= */
  (function cloud() {
    var box = document.querySelector('[data-scribble]');
    if (!box) return;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    box.appendChild(canvas);

    /* ---- EDIT: the cloud ---- */
    var LINES = 58;              /* how many scribbled lines */
    var STEPS = 150;             /* points in each line (the two colored lines get half again as many) */
    var SPEED = 0.027;           /* how far each step moves */
    var CURL = 0.7;              /* how sharply the lines turn: higher is messier */
    var SPIN = 0.07;             /* how fast the cloud turns (radians per second) */
    var TURN = 0.45, TILT = 0.3; /* how far it leans toward the mouse */
    var CAM = 3.2;               /* the camera's distance: smaller gives stronger depth */

    var rand = makeRand(19), lines = [];
    for (var s = 0; s < LINES; s++) {
      var n = s < 2 ? Math.round(STEPS * 1.5) : STEPS;
      var px = (rand() - 0.5) * 1.1, py = (rand() - 0.5) * 1.1, pz = (rand() - 0.5) * 1.1;
      var vx = rand() - 0.5, vy = rand() - 0.5, vz = rand() - 0.5;
      var pts = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) {
        vx += (rand() - 0.5) * CURL; vy += (rand() - 0.5) * CURL; vz += (rand() - 0.5) * CURL;
        if (Math.sqrt(px * px + py * py + pz * pz) > 0.85) { vx -= px * 2; vy -= py * 2; vz -= pz * 2; }   /* turn back toward the middle */
        var sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        vx /= sp; vy /= sp; vz /= sp;
        px += vx * SPEED; py += vy * SPEED; pz += vz * SPEED;
        pts[i * 3] = px; pts[i * 3 + 1] = py; pts[i * 3 + 2] = pz;
      }
      lines.push({ p: pts, n: n, color: s === 0 ? AMBER : (s === 1 ? BLUE : null), a: 0.14 + rand() * 0.22 });
    }
    lines.reverse();   /* the two colored lines are drawn last, so they sit on top */

    var W = 0, H = 0, CX = 0, CY = 0, S = 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() {
      W = box.clientWidth; H = box.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var phone = W < 760;
      CX = phone ? W * 0.5 : W * 0.68;
      CY = phone ? H * 0.36 : H * 0.52;
      S = phone ? W * 0.62 : Math.min(W * 0.33, H * 0.46);
    }

    var lean = { x: 0, y: 0 }, want = { x: 0, y: 0 };
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      var yaw = -0.6 + t * SPIN + lean.x, pitch = 0.18 + lean.y;
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (var k = 0; k < lines.length; k++) {
        var L = lines[k], p = L.p, zs = 0;
        ctx.beginPath();
        for (var i = 0; i < L.n; i++) {
          var x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
          var x1 = x * cy + z * sy, z1 = z * cy - x * sy;
          var y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
          var f = CAM / (CAM + z2);
          var sx = CX + x1 * f * S, syy = CY + y1 * f * S;
          if (i) ctx.lineTo(sx, syy); else ctx.moveTo(sx, syy);
          zs += z2;
        }
        var near = clamp(0.5 - zs / L.n, 0, 1);   /* 1 close to the camera, 0 far away */
        if (L.color) { ctx.strokeStyle = L.color; ctx.globalAlpha = 0.34 + 0.34 * near; ctx.lineWidth = 1.4; }
        else { ctx.strokeStyle = '#8B97A7'; ctx.globalAlpha = L.a * (0.35 + 0.9 * near); ctx.lineWidth = 1; }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    var running = false, raf = 0, last = 0, clock = 0, visible = true;
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now; clock += dt;
      lean.x += (want.x - lean.x) * 0.05; lean.y += (want.y - lean.y) * 0.05;
      draw(clock);
      if (running) raf = requestAnimationFrame(frame);
    }
    function start() { if (!running && !reduce) { running = true; last = 0; raf = requestAnimationFrame(frame); } }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    size(); draw(0);
    window.addEventListener('resize', function () { size(); draw(clock); });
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

    /* as the page scrolls, the cloud drifts down a little and fades away */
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
    if (chapters.length < 3) return;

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

    var T = null;   /* everything measured and built; rebuilt when the layout changes */

    function build() {
      var W = sec.clientWidth, H = sec.offsetHeight;
      if (!W || !H) return;
      var phone = W < 760;
      var cx = phone ? 26 : W / 2;

      /* ---- EDIT: the shape of the trail (phone, then wider screens) ---- */
      var P = phone
        ? { bulge: 0, loop: 11, wander: 5, sep: 3.5, per: [38, 47], width: 1.6, glow: 6, pin: 5, start: cx, step: 2 }
        : { bulge: Math.min(W * 0.2, 290), loop: 28, wander: 16, sep: 7, per: [82, 104], width: 1.9, glow: 8, pin: 6, start: W * 0.68, step: 2.5 };
      /* bulge: how far the trail swings into the empty side beside each chapter
         loop, wander: the size of the tangle's loops, and how far it drifts
         sep: the space between the two threads once they run side by side
         per: how often each thread loops, in pixels (different, so they tangle) */

      /* the markers: one per chapter, on its first line */
      var pins = chapters.map(function (ch) { return firstLine(pinOf(ch)); });
      var last = pins.length - 1, yEnd = pins[last];
      var turnI = 2;
      chapters.forEach(function (ch, i) { if (ch.getAttribute('data-phase') === 'turn') turnI = i; });
      var yTurn = pins[turnI], after = (pins[turnI + 1] || yEnd) - yTurn;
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
      /* how tangled the threads are (1 in the lost years, 0 once they pull free at the coach chapter) */
      function tangle(y) { return smooth(0, 160, y) * (1 - smooth(yTurn - 60, yTurn + after * 0.5, y)); }
      /* how far apart they run (0 while tangled, then side by side, then 0 again where they meet) */
      function apart(y) { return smooth(yTurn, yTurn + after * 0.6, y) * (1 - smooth(yJoin, yEnd - 24, y)); }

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

        var n = xs.length, cum = new Float64Array(n), cmax = new Float64Array(n), parts = ['M', xs[0].toFixed(1), ys[0].toFixed(1)];
        cmax[0] = ys[0];
        for (var i = 1; i < n; i++) {
          cum[i] = cum[i - 1] + Math.sqrt((xs[i] - xs[i - 1]) * (xs[i] - xs[i - 1]) + (ys[i] - ys[i - 1]) * (ys[i] - ys[i - 1]));
          cmax[i] = Math.max(cmax[i - 1], ys[i]);
          parts.push('L', xs[i].toFixed(1), ys[i].toFixed(1));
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

        return { d: d, xs: xs, ys: ys, cum: cum, cmax: cmax, L: L, path: parts.join(' ') };
      });

      /* draw the glows first, then the lines, then the markers and the dots at the front */
      var g = make('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, path);
      threads.forEach(function (th) {
        th.glowEl = make('path', { d: th.path, stroke: 'url(#abGlow' + th.d.id + ')', 'stroke-width': P.glow, 'stroke-dasharray': th.L + ' ' + th.L, 'stroke-dashoffset': th.L }, g);
      });
      threads.forEach(function (th) {
        th.lineEl = make('path', { d: th.path, stroke: 'url(#abLine' + th.d.id + ')', 'stroke-width': P.width, 'stroke-dasharray': th.L + ' ' + th.L, 'stroke-dashoffset': th.L }, g);
      });
      var halo = make('circle', { 'class': 'ab-halo', cx: cx, cy: yEnd, r: phone ? 16 : 24 }, path);
      var marks = pins.map(function (y, i) {
        var c = make('circle', { 'class': 'ab-pin' + (i >= turnI ? ' lit' : ''), cx: middle(y).toFixed(1), cy: y.toFixed(1), r: i === last ? P.pin + 1.5 : P.pin }, path);
        return { el: c, y: y };
      });
      threads.forEach(function (th) {
        th.head = make('circle', { 'class': 'ab-head', r: phone ? 3 : 3.5, fill: GRAY, opacity: 0 }, path);
      });

      /* the topographic lines, traced where the ground crosses each height */
      (function () {
        var G = phone ? 14 : 18, sc = phone ? 0.0042 : 0.0026, LEVELS = 14, INDEX = 4;
        var nx = Math.ceil(W / G) + 1, ny = Math.ceil(H / G) + 1, v = new Float32Array(nx * ny), lo = 1e9, hi = -1e9;
        for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
          var h = ground(i * G * sc + 3.7, j * G * sc + 1.3);
          v[j * nx + i] = h; if (h < lo) lo = h; if (h > hi) hi = h;
        }
        var stepH = (hi - lo) / (LEVELS + 1), plain = [], index = [];
        for (var j2 = 0; j2 < ny - 1; j2++) for (var i2 = 0; i2 < nx - 1; i2++) {
          var a = v[j2 * nx + i2], b = v[j2 * nx + i2 + 1], c = v[(j2 + 1) * nx + i2 + 1], d = v[(j2 + 1) * nx + i2];
          var mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
          var l0 = Math.max(1, Math.ceil((mn - lo) / stepH)), l1 = Math.min(LEVELS, Math.floor((mx - lo) / stepH));
          var x0 = i2 * G, y0 = j2 * G;
          for (var l = l0; l <= l1; l++) {
            var lev = lo + l * stepH, q = [];
            if ((a < lev) !== (b < lev)) q.push(x0 + G * (lev - a) / (b - a), y0);
            if ((b < lev) !== (c < lev)) q.push(x0 + G, y0 + G * (lev - b) / (c - b));
            if ((d < lev) !== (c < lev)) q.push(x0 + G * (lev - d) / (c - d), y0 + G);
            if ((a < lev) !== (d < lev)) q.push(x0, y0 + G * (lev - a) / (d - a));
            var out = (l % INDEX === 0) ? index : plain;
            for (var k = 0; k + 3 < q.length; k += 4) {
              out.push('M' + Math.round(q[k]) + ' ' + Math.round(q[k + 1]) + 'L' + Math.round(q[k + 2]) + ' ' + Math.round(q[k + 3]));
            }
          }
        }
        var tdefs = make('defs', {}, topo);
        var top = 240, end0 = yEnd - (phone ? 650 : 850), end1 = yEnd - 120;
        fade(tdefs, 'abTopo', H, [[0, TOPO, 0], [top, TOPO, 0.06], [end0, TOPO, 0.06], [end1, TOPO, 0], [H, TOPO, 0]]);
        fade(tdefs, 'abTopoIx', H, [[0, TOPO, 0], [top, TOPO, 0.12], [end0, TOPO, 0.12], [end1, TOPO, 0], [H, TOPO, 0]]);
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
        threads: threads, marks: marks, halo: halo, yEnd: yEnd, yTurn: yTurn,
        colorAt: function (d, y) {
          if (y >= yEnd - 30) return WHITE;
          if (y >= yTurn + 30) return d.color;
          if (d.clue && y >= d.clue[0] - 20 && y <= d.clue[1] + 40) return d.color;
          return GRAY;
        }
      };
      headY = reduce ? 1e9 : target();
      apply(headY);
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
      T.threads.forEach(function (th) {
        var r = reach(th, y), off = (th.L - r.len).toFixed(1);
        th.lineEl.setAttribute('stroke-dashoffset', off);
        th.glowEl.setAttribute('stroke-dashoffset', off);
        var moving = r.len > 0 && r.len < th.L - 2;
        th.head.setAttribute('cx', r.x.toFixed(1)); th.head.setAttribute('cy', r.y.toFixed(1));
        th.head.setAttribute('fill', T.colorAt(th.d, r.y));
        th.head.setAttribute('opacity', moving ? 1 : 0);
      });
      T.marks.forEach(function (m) { m.el.classList.toggle('on', y >= m.y - 2); });
      T.halo.classList.toggle('on', y >= T.yEnd - 2);
    }

    /* follow the scroll, easing toward it so the drawing moves smoothly */
    var headY = 0, raf = 0;
    function tick() {
      raf = 0;
      if (reduce) return;
      var want = target();
      headY += (want - headY) * 0.14;
      if (Math.abs(want - headY) < 0.5) headY = want; else raf = requestAnimationFrame(tick);
      apply(headY);
    }
    function kick() { if (!raf && !reduce) raf = requestAnimationFrame(tick); }
    window.addEventListener('scroll', kick, { passive: true });

    /* rebuild when the layout changes (a new window size, or the fonts arriving) */
    var timer = 0, lastW = 0, lastH = 0;
    function rebuild() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = sec.clientWidth, h = sec.offsetHeight;
        if (w === lastW && h === lastH && T) return;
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
