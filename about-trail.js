/* ============================================================
   ABOUT PAGE TRAIL (about-trail.js)
   The drawings for about.html, in two parts:

   1. THE JOURNEY (section#journey): the early years, in fog.
      - The title sits inside heavy, drifting fog, with thin wisps
        passing in front of it.
      - A very squiggly gray line (two tangled threads) is drawn as
        you scroll. Only a small pocket of fog clears around its
        front, so you cannot see far ahead.
      - On larger screens the view moves at an angle: down and to the
        right until the line runs into a large dead end (it knots up
        and stops), then down and to the left into a second dead end,
        then on toward the coach conversation. In the clues stretch,
        each thread glows in its own color.
      - At the coach conversation the tangled line goes into one point,
        which flares, and two clean lines come out the other side:
        amber for teaching and blue for data. The fog opens, the sky
        clears, and the view settles above the meadow.
      - On phones, and for anyone whose device asks for reduced motion,
        the same story scrolls straight down.

   2. THE MEADOW (section#trail): the two clean lines run down the page
      past the teaching and data chapters, with the route ahead shown as
      a dotted line, and meet at one point after the last chapter. From
      there both run on, with three new colored lines, each its own way,
      into a new and lighter fog.

   A small owl sits where the line begins, facing the visitor, and again
   where the new lines start, looking out at the fog.

   The text is plain HTML in about.html. This file measures where the
   text sits and builds the drawing around it, so the words can change
   without breaking anything. Without JavaScript, the page reads as
   plain text.
   ============================================================ */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';

  /* ---- EDIT: colors ---- */
  var AMBER = '#F0B95A';   /* the teaching line */
  var BLUE = '#75AADB';    /* the data line */
  var TANGLE = '#8E9AAB';  /* the squiggly line before it comes into focus */
  var WHITE = '#E8EDF4';   /* the turning point, and where the two lines meet */
  var FOG_COLOR = [178, 192, 210];   /* the fog: a pale blue-gray mist */
  var NEW = ['#B79CFF', '#F2716F', '#7FD18C'];   /* the new lines at the end: violet, red, green */
  var TOPO = '#8FC4A0';    /* the faint lines of the land in the meadow */

  /* ---------- small helpers ---------- */
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var smooth = function (a, b, v) {
    if (b <= a) return v < a ? 0 : 1;
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  var lerp2 = function (p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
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
  /* smooth random height over a flat area (for the fog and the lines of the land); period makes it tile */
  function hash(ix, iy, s) { var h = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
  function noise2(x, y, s, period) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var P = period || 0, w = function (i) { return P ? ((i % P) + P) % P : i; };
    var a = hash(w(ix), w(iy), s), b = hash(w(ix + 1), w(iy), s), c = hash(w(ix), w(iy + 1), s), d = hash(w(ix + 1), w(iy + 1), s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function ground(x, y) { return noise2(x, y, 1) * 0.62 + noise2(x * 2.1, y * 2.1, 2) * 0.26 + noise2(x * 4.3, y * 4.3, 3) * 0.12; }
  function make(name, attrs, parent) {
    var el = document.createElementNS(NS, name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function empty(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function lineD(pts) {
    var parts = ['M', pts[0][0].toFixed(1), pts[0][1].toFixed(1)];
    for (var i = 1; i < pts.length; i++) parts.push('L', pts[i][0].toFixed(1), pts[i][1].toFixed(1));
    return parts.join(' ');
  }
  /* a top-to-bottom color fade: stops is a list of [y, color, opacity] */
  function fade(defs, id, H, stops) {
    var g = make('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: H }, defs), prev = 0;
    stops.forEach(function (s) {
      var o = clamp(s[0] / H, prev, 1); prev = o;
      make('stop', { offset: o.toFixed(5), 'stop-color': s[1], 'stop-opacity': s[2] }, g);
    });
  }
  /* a line's lengths along its points, for drawing it bit by bit */
  function measure(pts) {
    var n = pts.length, cum = new Float64Array(n), cmax = new Float64Array(n);
    cmax[0] = pts[0][1];
    for (var i = 1; i < n; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy);
      cmax[i] = Math.max(cmax[i - 1], pts[i][1]);
    }
    return { pts: pts, cum: cum, cmax: cmax, L: cum[n - 1] + 2 };
  }
  /* the point a given length along a line */
  function pointAt(m, len) {
    var c = m.cum, n = c.length;
    if (len <= 0) return m.pts[0];
    if (len >= c[n - 1]) return m.pts[n - 1];
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (c[mid] <= len) lo = mid; else hi = mid; }
    var f = (len - c[lo]) / ((c[hi] - c[lo]) || 1);
    return [m.pts[lo][0] + (m.pts[hi][0] - m.pts[lo][0]) * f, m.pts[lo][1] + (m.pts[hi][1] - m.pts[lo][1]) * f];
  }
  /* how much of a line is drawn by the time the walk reaches height y (for straight-down scrolling) */
  function lengthAtY(m, y) {
    var c = m.cmax, n = c.length;
    if (y <= c[0]) return 0;
    if (y >= c[n - 1]) return m.L;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (c[mid] <= y) lo = mid; else hi = mid; }
    var f = (y - c[lo]) / ((c[hi] - c[lo]) || 1);
    return m.cum[lo] + (m.cum[hi] - m.cum[lo]) * f;
  }

  /* soft, billowing cloud shapes that tile, for the fog to be painted with */
  function cloudTile(seed, PER, soft) {
    var N = 128, c = document.createElement('canvas');
    c.width = c.height = N;
    var x = c.getContext('2d'), img = x.createImageData(N, N);
    for (var py = 0; py < N; py++) for (var px = 0; px < N; px++) {
      var u = px / N * PER, v = py / N * PER;
      var n = noise2(u, v, seed, PER) * 0.6 + noise2(u * 2, v * 2, seed + 1, PER) * 0.28 + noise2(u * 4, v * 4, seed + 2, PER) * 0.12;
      var o = (py * N + px) * 4;
      img.data[o] = FOG_COLOR[0] - 10 + n * 18; img.data[o + 1] = FOG_COLOR[1] - 10 + n * 18; img.data[o + 2] = FOG_COLOR[2] - 8 + n * 16;
      img.data[o + 3] = Math.round(smooth(0.22, 0.22 + soft, n) * 255);
    }
    x.putImageData(img, 0, 0);
    /* soften it: blur the tile into a larger one, wrapping at the edges so it still tiles */
    var B = 256, big = document.createElement('canvas');
    big.width = big.height = B;
    var bx = big.getContext('2d');
    bx.imageSmoothingEnabled = true;
    if ('filter' in bx) bx.filter = 'blur(7px)';
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) bx.drawImage(c, ox * B, oy * B, B, B);
    return big;
  }

  /* the owl: a few simple lines, sitting at x, y. From the front it faces the visitor; from behind it looks ahead. */
  function owl(parent, x, y, scale, behind, strength) {
    var g = make('g', { 'class': 'ab-owl', transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + scale + ')', stroke: WHITE, 'stroke-width': 1.5, opacity: strength }, parent);
    var p = function (d, more) { var at = { d: d }; for (var k in (more || {})) at[k] = more[k]; return make('path', at, g); };
    var DARK = '#10151C';
    p('M-27 1 Q-8 -1.2 6 0.6 T27 0', { 'stroke-opacity': 0.6 });                           /* the perch */
    if (behind) {
      p('M-5.5 -8 L-4.6 12 Q0 14 4.6 12 L5.5 -8', { fill: DARK });                         /* the tail */
      p('M-1.6 0 L-1.4 12.5 M1.6 0 L1.4 12.5', { 'stroke-opacity': 0.5, 'stroke-width': 1.1 });
      p('M-13 -39 C-21 -33 -20.5 -13 -5 -3 Q0 -1 5 -3 C20.5 -13 21 -33 13 -39 Z', { fill: DARK });   /* the body */
      p('M-16.5 -34 C-14 -21 -7 -10 3 -2.5 M16.5 -34 C14 -21 7 -10 -3 -2.5');              /* folded wings */
      p('M-11.5 -27 q2 5 5 8.5 M11.5 -27 q-2 5 -5 8.5 M-5.5 -29 q2 5 5.5 8 q3.5 -3 5.5 -8', { 'stroke-opacity': 0.5, 'stroke-width': 1.1 });
      p('M-15.5 -62 C-11.5 -59 -6 -58.5 0 -58.5 C6 -58.5 11.5 -59 15.5 -62 C18.5 -53 18 -42 11 -37.5 C5 -34.5 -5 -34.5 -11 -37.5 C-18 -42 -18.5 -53 -15.5 -62 Z', { fill: DARK });   /* the head */
      p('M-7 -51 l1.6 2.2 M0 -53 l0 2.6 M7 -51 l-1.6 2.2 M-3.6 -45 l0.8 2.4 M3.6 -45 l-0.8 2.4', { 'stroke-opacity': 0.5, 'stroke-width': 1.1 });
      return g;
    }
    p('M-17 -61 C-12 -57.5 -6 -56.5 0 -56.5 C6 -56.5 12 -57.5 17 -61 C18.5 -54 19 -48 17.5 -41 C21.5 -24 17 -5 0 -2 C-17 -5 -21.5 -24 -17.5 -41 C-19 -48 -18.5 -54 -17 -61 Z', { fill: DARK });
    p('M-15 -57.5 C-9 -54.5 -3.5 -52 0 -46 C3.5 -52 9 -54.5 15 -57.5', { 'stroke-width': 1.3 });   /* the brow */
    [-8, 8].forEach(function (ex) {
      make('circle', { cx: ex, cy: -44.5, r: 5.6, 'stroke-width': 1.3 }, g);
      make('circle', { cx: ex, cy: -44.5, r: 2.5, fill: WHITE, stroke: 'none' }, g);
      var lid = make('g', { 'class': 'lid' }, g);
      make('circle', { cx: ex, cy: -44.5, r: 4.9, fill: DARK, stroke: 'none' }, lid);
      make('path', { d: 'M' + (ex - 4.4) + ' -44 Q' + ex + ' -41 ' + (ex + 4.4) + ' -44', 'stroke-width': 1.3 }, lid);
    });
    p('M-2 -41 L0 -36.5 L2 -41', { 'stroke-width': 1.3 });                                  /* the beak */
    p('M-18.5 -33 C-14.5 -22 -13 -13 -9 -5.5 M18.5 -33 C14.5 -22 13 -13 9 -5.5');           /* wings at its sides */
    p('M-5 -28 l2 2.4 l2 -2.4 M1 -28 l2 2.4 l2 -2.4 M-2 -21 l2 2.4 l2 -2.4 M-5 -14 l2 2.4 l2 -2.4 M1 -14 l2 2.4 l2 -2.4', { 'stroke-opacity': 0.55, 'stroke-width': 1.1 });
    p('M-5 -2 L-5 1 M5 -2 L5 1');
    return g;
  }

  /* =========================================================
     1. THE JOURNEY
     ========================================================= */
  (function journey() {
    var sec = document.getElementById('journey');
    if (!sec || !document.createElementNS) return;
    var stage = sec.querySelector('.ab-stage'), front = sec.querySelector('.ab-front');
    if (!stage || !front) return;
    var piece = {};
    Array.prototype.forEach.call(front.children, function (el) { var k = el.getAttribute('data-leg'); if (k) piece[k] = el; });
    var names = ['open', '1', '2', '3', 'focus'];
    for (var q = 0; q < names.length; q++) if (!piece[names[q]]) return;
    var test = document.createElement('canvas');
    if (!test.getContext || !test.getContext('2d')) return;

    sec.classList.add('live');
    var back = document.createElement('div');
    back.className = 'ab-back'; back.setAttribute('aria-hidden', 'true');
    stage.insertBefore(back, stage.firstChild);
    var svg = make('svg', { focusable: 'false' });
    back.appendChild(svg);
    function fogCanvas(cls) { var c = document.createElement('canvas'); c.className = 'ab-fogc ' + cls; c.setAttribute('aria-hidden', 'true'); return c; }
    var fogB = fogCanvas('back'), fogF = fogCanvas('front');
    stage.insertBefore(fogB, front);
    stage.appendChild(fogF);
    var bctx = fogB.getContext('2d'), fctx = fogF.getContext('2d');
    var FS = 0.5;   /* the fog is drawn at half size, since it is soft anyway */

    /* ---- EDIT: the fog ---- */
    var SLATE = [27, 35, 45];               /* the sky inside the fog */
    var NIGHT = [14, 17, 22];               /* the sky once the fog opens (the site's own dark) */

    var tileFar = cloudTile(11, 3, 0.75), tileNear = cloudTile(23, 4, 0.6);
    var patFar = null, patNear = null, patWisp = null;
    function sizeFog() {
      var w = Math.ceil(stage.clientWidth * FS), h = Math.ceil(stage.clientHeight * FS);
      fogB.width = w; fogB.height = h; fogF.width = w; fogF.height = h;
      patFar = bctx.createPattern(tileFar, 'repeat');
      patNear = bctx.createPattern(tileNear, 'repeat');
      patWisp = fctx.createPattern(tileNear, 'repeat');
    }
    var canMove = !!(window.DOMMatrix && patTest());
    function patTest() { try { var p = bctx.createPattern(tileFar, 'repeat'); return p && typeof p.setTransform === 'function'; } catch (e) { return false; } }
    function movePat(p, x, y, s) { if (canMove && p) p.setTransform(new DOMMatrix().translate(x, y).scale(s)); }

    function place(el, x, y) { el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; }

    var L = null;   /* the whole layout, rebuilt when the window changes size */

    function layout() {
      var W = stage.clientWidth, H = stage.clientHeight || window.innerHeight;
      if (!W || !H) return;
      var phone = W < 760, angled = W >= 900 && !reduce;
      var pad = Math.max(phone ? 20 : 28, (W - 1180) / 2 + 28);

      /* ---- EDIT: the squiggles (phone, then larger screens) ---- */
      var S = phone
        ? { loop: 11, wander: 4, knot: 24, sep: 3.5, width: 1.6, glow: 6, step: 2, per: [38, 47], pocket: 130 }
        : { loop: 34, wander: 14, knot: 86, sep: 7, width: 1.9, glow: 8, step: 2.5, per: [82, 104], pocket: 210 };
      /* loop, wander: how big the squiggles are, and how far they drift
         knot: the size of each dead end, where the line tangles up and stops
         sep: the space between the two clean lines
         pocket: the size of the clear patch of fog around the front of the line */

      var cw = angled ? clamp(W * 0.3, 300, 440) : (phone ? W - 74 : Math.min(440, W / 2 - 100));
      piece.open.style.width = Math.round(phone ? W - 40 : Math.min(620, W - pad * 2)) + 'px';
      ['1', '2', '3', 'focus'].forEach(function (k) { piece[k].style.width = Math.round(cw) + 'px'; });
      var hgt = function (k) { return piece[k].offsetHeight; };

      var legs, segs = null, cardC = [], worldW, worldH, F, Cf = null, S0;
      if (angled) {
        /* ---- EDIT: the shape of the walk on larger screens ---- */
        S0 = [W * 0.64, H * 0.62];                       /* where the line begins, beside the title */
        var A = W * 1.15, B = H * 1.05;                  /* how far each leg runs across and down */
        var K1 = [S0[0] + A, S0[1] + B];                 /* the first dead end, down and to the right */
        var K2 = [S0[0], K1[1] + B];                     /* the second, down and to the left */
        F = [S0[0] + W * 0.5, K2[1] + H * 0.95];         /* the turning point */
        legs = [[S0, K1], [K1, K2], [K2, F]];
        place(piece.open, pad, Math.max(110, H * 0.5 - hgt('open') / 2));
        /* each chapter sits beside the middle of its leg, below the line */
        ['1', '2', '3'].forEach(function (k, i) {
          var a = legs[i][0], b = legs[i][1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy);
          var ux = dx / len, uy = dy / len, nx = ux > 0 ? -uy : uy, ny = Math.abs(ux);
          var h = hgt(k), d = (cw / 2) * Math.abs(nx) + (h / 2) * ny + S.loop * 1.45 + S.wander + 60;
          var cx = (a[0] + b[0]) / 2 + nx * d, cy = (a[1] + b[1]) / 2 + ny * d;
          place(piece[k], cx - cw / 2, cy - h / 2);
          cardC.push([cx, cy]);
        });
        place(piece.focus, F[0] + 80, F[1] - 64);
        worldW = Math.max(K1[0] + W * 0.62, cardC[1][0] + cw);
        worldH = F[1] + H * 0.58;
        Cf = [F[0], F[1] + H * 0.08];                    /* where the view comes to rest: the point just above center */
        /* ---- EDIT: how much scrolling each part of the walk takes, in screen heights ---- */
        segs = [['open', 0.4], ['leg', 1.35, 0], ['knot', 0.5, 0], ['leg', 1.35, 1], ['knot', 0.5, 1], ['leg', 1.15, 2], ['focus', 1.0]];
      } else {
        /* straight down: the line on the left edge (phones) or down the middle, with chapters taking turns beside it */
        var tx = phone ? 26 : W / 2;
        var side = function (s) { return phone ? 54 : (s < 0 ? tx - 72 - cw : tx + 72); };
        place(piece.open, phone ? 20 : pad, phone ? 110 : 130);
        var y = (phone ? 110 : 130) + hgt('open') + (phone ? 70 : 110);
        S0 = [tx, y]; y += 40;
        place(piece['1'], side(-1), y); y += hgt('1') + H * 0.2;
        var k1 = [tx, y]; y += H * 0.2;
        place(piece['2'], side(1), y); y += hgt('2') + H * 0.2;
        var k2 = [tx, y]; y += H * 0.2;
        place(piece['3'], side(-1), y); y += hgt('3') + H * 0.24;
        F = [tx, y];
        place(piece.focus, side(1), y - 30);
        legs = [[S0, k1], [k1, k2], [k2, F]];
        worldW = W;
        worldH = Math.max(F[1] + H * 0.95, y - 30 + hgt('focus') + H * 0.3);
      }
      [back, front].forEach(function (el) { el.style.width = Math.ceil(worldW) + 'px'; el.style.height = Math.ceil(worldH) + 'px'; });
      svg.setAttribute('width', Math.ceil(worldW)); svg.setAttribute('height', Math.ceil(worldH));
      svg.setAttribute('viewBox', '0 0 ' + Math.ceil(worldW) + ' ' + Math.ceil(worldH));

      /* ---------- the two tangled threads ---------- */
      function leg(a, b, d, last) {
        var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
        var pts = [];
        for (var l = 0; l <= len; l += S.step) {
          var env = smooth(0, 70, l) * (last ? 1 - smooth(len - 55, len - 4, l) : smooth(0, 70, len - l));
          /* the loops change size and speed as they go, with a smaller wobble on top, so they look hand drawn */
          var R = S.loop * env * (0.35 + 1.15 * (d.w2((d.off + l) / 110) * 0.5 + 0.5));
          d.th += (2 * Math.PI / d.per) * (1 + 0.65 * d.w3((d.off + l) / 130)) * S.step;
          var along = l - R * Math.cos(d.th) + R * 0.22 * Math.sin(d.th * 2.3 + 1.1);
          var across = R * Math.sin(d.th) + R * 0.25 * Math.cos(d.th * 1.7) + S.wander * env * d.w1((d.off + l) / 200);
          pts.push([a[0] + ux * along + nx * across, a[1] + uy * along + ny * across]);
        }
        pts.push([b[0], b[1]]);
        d.off += len;
        return pts;
      }
      /* a dead end: the line tangles into a knot and stops */
      function knot(k, d) {
        var pts = [], M = 260, turns = 5.2;
        for (var j = 0; j <= M; j++) {
          var t = j / M, env = Math.pow(Math.sin(Math.PI * t), 0.55), ang = d.kph + t * turns * Math.PI * 2;
          var r = S.knot * env * (0.62 + 0.38 * (d.w2(j / 26 + d.kph) * 0.5 + 0.5));
          pts.push([k[0] + Math.cos(ang) * r + d.w1(j / 40 + d.kph) * S.knot * 0.12 * env, k[1] + Math.sin(ang) * r * 0.86 + d.w3(j / 40 + d.kph) * S.knot * 0.1 * env]);
        }
        pts.push([k[0], k[1]]);
        d.kph += 1.3;
        return pts;
      }
      var defs0 = [
        { color: AMBER, per: S.per[0], th: 0, kph: 0.4, off: 0, w1: wobble(3), w2: wobble(43), w3: wobble(83), id: 'A' },
        { color: BLUE, per: S.per[1], th: 2.2, kph: 2.9, off: 0, w1: wobble(8), w2: wobble(48), w3: wobble(88), id: 'B' }
      ];
      empty(svg);
      var defs = make('defs', {}, svg);
      var K2y = legs[1][1][1], span = F[1] - K2y;
      var threads = defs0.map(function (d, i) {
        var parts = [leg(legs[0][0], legs[0][1], d), knot(legs[0][1], d), leg(legs[1][0], legs[1][1], d), knot(legs[1][1], d), leg(legs[2][0], legs[2][1], d, true)];
        var pts = [], marks = [0];
        parts.forEach(function (p) { for (var j = 0; j < p.length; j++) pts.push(p[j]); marks.push(pts.length - 1); });
        var m = measure(pts);
        m.ms = marks.map(function (ix) { return m.cum[ix]; });
        /* in the clues stretch, each thread glows in its own color: amber first, then blue */
        var g0 = K2y + Math.max(span * (i === 0 ? 0.2 : 0.52), S.knot + 80), g1 = K2y + span * (i === 0 ? 0.52 : 0.9);
        fade(defs, 'jLine' + d.id, worldH, [[0, TANGLE, 0.9], [g0 - 70, TANGLE, 0.9], [g0, d.color, 1], [g1, d.color, 1], [g1 + 90, TANGLE, 0.9], [worldH, TANGLE, 0.9]]);
        fade(defs, 'jGlow' + d.id, worldH, [[0, d.color, 0], [g0 - 70, d.color, 0], [g0, d.color, 0.45], [g1, d.color, 0.45], [g1 + 90, d.color, 0], [worldH, d.color, 0]]);
        m.d = d;
        return m;
      });
      var g = make('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      threads.forEach(function (m) {
        m.glowEl = make('path', { d: lineD(m.pts), stroke: 'url(#jGlow' + m.d.id + ')', 'stroke-width': S.glow, 'stroke-dasharray': m.L + ' ' + m.L, 'stroke-dashoffset': m.L }, g);
      });
      threads.forEach(function (m) {
        m.lineEl = make('path', { d: lineD(m.pts), stroke: 'url(#jLine' + m.d.id + ')', 'stroke-width': S.width, 'stroke-dasharray': m.L + ' ' + m.L, 'stroke-dashoffset': m.L }, g);
      });

      /* the owl, where the line begins (EDIT its size here: phone, then larger screens) */
      owl(svg, phone ? S0[0] + 6 : S0[0], S0[1] - (phone ? 6 : 12), phone ? 0.72 : 1.15, false, 0.95);

      /* ---------- the turning point, and the two clean lines that come out of it ---------- */
      var rg = make('radialGradient', { id: 'jFlare' }, defs);
      make('stop', { offset: 0, 'stop-color': WHITE, 'stop-opacity': 0.9 }, rg);
      make('stop', { offset: 0.35, 'stop-color': WHITE, 'stop-opacity': 0.28 }, rg);
      make('stop', { offset: 1, 'stop-color': WHITE, 'stop-opacity': 0 }, rg);
      var ahead = make('path', {
        'class': 'ab-ahead', d: 'M' + F[0].toFixed(1) + ' ' + (F[1] + 70).toFixed(1) + 'L' + F[0].toFixed(1) + ' ' + worldH.toFixed(1),
        stroke: WHITE, 'stroke-opacity': 0.34, 'stroke-width': phone ? 1.4 : 1.6, 'stroke-dasharray': '0.5 8'
      }, g);
      var clean = [[-1, AMBER], [1, BLUE]].map(function (c) {
        var x1 = F[0] + c[0] * S.sep;
        var dd = 'M' + F[0] + ' ' + F[1] + ' C' + F[0] + ' ' + (F[1] + 18) + ',' + x1 + ' ' + (F[1] + 22) + ',' + x1 + ' ' + (F[1] + 44) + ' L' + x1 + ' ' + worldH;
        var glow = make('path', { d: dd, stroke: c[1], 'stroke-opacity': 0.22, 'stroke-width': S.glow }, g);
        var line = make('path', { d: dd, stroke: c[1], 'stroke-width': S.width + 0.3 }, g);
        var len = line.getTotalLength ? line.getTotalLength() + 2 : worldH - F[1] + 30;
        [glow, line].forEach(function (el) { el.setAttribute('stroke-dasharray', len + ' ' + len); el.setAttribute('stroke-dashoffset', len); });
        return { line: line, glow: glow, L: len, x: x1, color: c[1] };
      });
      var halo = make('circle', { cx: F[0], cy: F[1], r: phone ? 26 : 46, fill: 'url(#jFlare)', opacity: 0 }, svg);
      var core = make('circle', { cx: F[0], cy: F[1], r: phone ? 4 : 5.5, fill: WHITE, opacity: 0 }, svg);
      var heads = [0, 1].map(function () { return make('circle', { r: phone ? 3 : 3.5, fill: TANGLE, opacity: 0 }, svg); });

      var travel = angled ? segs.reduce(function (s, x) { return s + x[1]; }, 0) * H : worldH - H;
      sec.style.height = Math.ceil(travel + H) + 'px';

      L = {
        W: W, H: H, phone: phone, angled: angled, S: S, legs: legs, segs: segs, cardC: cardC, F: F, Cf: Cf, S0: S0,
        worldW: worldW, worldH: worldH, travel: travel, threads: threads, clean: clean, halo: halo, core: core, heads: heads, ahead: ahead
      };
      sizeFog();
      render();
    }

    /* where the walk is, for a given amount of scrolling */
    function walkAngled(s) {
      var H = L.H, W = L.W, acc = 0, k = 0, u = 0;
      for (k = 0; k < L.segs.length; k++) {
        var len = L.segs[k][1] * H;
        if (s <= acc + len || k === L.segs.length - 1) { u = clamp((s - acc) / len, 0, 1); break; }
        acc += len;
      }
      var seg = L.segs[k], kind = seg[0], C;
      if (kind === 'open') C = lerp2([W / 2, H / 2], L.S0, smooth(0.45, 1, u));
      else if (kind === 'leg') { var lg = L.legs[seg[2]], head = lerp2(lg[0], lg[1], u); C = lerp2(head, L.cardC[seg[2]], 0.45 * Math.sin(Math.PI * u)); }
      else if (kind === 'knot') C = L.legs[seg[2]][1];
      else C = lerp2(L.F, L.Cf, smooth(0.25, 0.95, u));
      return {
        k: k, u: u, kind: kind, camX: C[0] - W / 2, camY: C[1] - H / 2,
        drawn: L.threads.map(function (m) { return k === 0 ? 0 : (kind === 'focus' ? m.ms[5] : m.ms[k - 1] + u * (m.ms[k] - m.ms[k - 1])); }),
        focus: kind === 'focus' ? u : 0,
        stuck: kind === 'knot' ? Math.sin(Math.PI * u) : 0,
        front: k === 0 ? 1 - smooth(0.2, 1, u) : 0
      };
    }
    function walkStraight(s) {
      var H = L.H, camY = clamp(s, 0, L.worldH - H), headY = camY + H * 0.62;
      return {
        k: -1, u: 0, kind: 'straight', camX: 0, camY: camY,
        drawn: L.threads.map(function (m) { return lengthAtY(m, Math.min(headY, L.F[1] + 2)); }),
        focus: clamp((headY - L.F[1]) / (H * 0.4), 0, 1),
        stuck: 0,
        front: 1 - smooth(0, H * 0.5, s)
      };
    }

    /* show which pieces of text the walk has reached, and fade the ones it has passed back into the fog */
    function mark(el, on, past) { el.classList.toggle('in', on); el.classList.toggle('past', past); }
    function showPieces(w) {
      if (L.angled) {
        var k = w.k, u = w.u, at = function (kk, uu) { return k > kk || (k === kk && u >= uu); };
        mark(piece.open, true, at(1, 0.4));
        mark(piece['1'], at(1, 0.15), at(3, 0.45));
        mark(piece['2'], at(3, 0.15), at(5, 0.45));
        mark(piece['3'], at(5, 0.12), at(6, 0.45));
        mark(piece.focus, at(6, 0), false);
      } else {
        ['1', '2', '3', 'focus'].forEach(function (k) {
          var top = parseFloat(piece[k].style.top) - w.camY;
          if (top < L.H * 0.86) piece[k].classList.add('in');
        });
        piece.open.classList.add('in');
      }
    }

    var drift = 0;
    function render() {
      if (!L) return false;
      var rect = sec.getBoundingClientRect(), W = L.W, H = L.H;
      if (rect.bottom < -50 || rect.top > H + 50) return false;
      var s = clamp(-rect.top, 0, L.travel);
      var w = L.angled ? walkAngled(s) : walkStraight(s);
      var tf = 'translate3d(' + (-Math.round(w.camX)) + 'px,' + (-Math.round(w.camY)) + 'px,0)';
      back.style.transform = tf; front.style.transform = tf;

      /* the tangled line, and the dots at its front */
      var px = 0, py = 0;
      L.threads.forEach(function (m, i) {
        var off = (m.L - w.drawn[i]).toFixed(1), vis = w.drawn[i] > 0.5 ? 'visible' : 'hidden';
        m.lineEl.setAttribute('stroke-dashoffset', off); m.lineEl.setAttribute('visibility', vis);
        m.glowEl.setAttribute('stroke-dashoffset', off); m.glowEl.setAttribute('visibility', vis);
        var tip = pointAt(m, w.drawn[i]);
        px += tip[0]; py += tip[1];
        var hd = L.heads[i];
        if (w.focus < 0.12) {
          hd.setAttribute('cx', tip[0].toFixed(1)); hd.setAttribute('cy', tip[1].toFixed(1));
          hd.setAttribute('fill', TANGLE);
          hd.setAttribute('opacity', w.drawn[i] > 1 && w.drawn[i] < m.L - 4 ? 1 : 0);
        }
      });
      px /= 2; py /= 2;

      /* the turning point: it flares, two clean lines come out, the fog opens, and the sky clears */
      var u = w.focus;
      var c = smooth(0.12, 0.8, u);
      L.clean.forEach(function (cl, i) {
        var off = (cl.L * (1 - c)).toFixed(1), cvis = c > 0.001 ? 'visible' : 'hidden';
        cl.line.setAttribute('stroke-dashoffset', off); cl.glow.setAttribute('stroke-dashoffset', off);
        cl.line.setAttribute('visibility', cvis); cl.glow.setAttribute('visibility', cvis);
        if (u >= 0.12) {
          var y = L.F[1] + c * (L.worldH - L.F[1]), x = L.F[0] + (cl.x - L.F[0]) * smooth(0, 44, y - L.F[1]);
          var hd = L.heads[i];
          hd.setAttribute('cx', x.toFixed(1)); hd.setAttribute('cy', y.toFixed(1)); hd.setAttribute('fill', cl.color);
          hd.setAttribute('opacity', c > 0.01 && c < 0.99 ? 1 : 0);
        }
      });
      L.halo.setAttribute('opacity', (smooth(0, 0.18, u) * (1 - 0.55 * smooth(0.25, 0.6, u))).toFixed(3));
      L.core.setAttribute('opacity', smooth(0, 0.1, u).toFixed(3));
      L.ahead.classList.toggle('on', u > 0.5);
      var night = smooth(0.15, 0.85, u), bg = [0, 1, 2].map(function (j) { return Math.round(SLATE[j] + (NIGHT[j] - SLATE[j]) * night); });
      stage.style.setProperty('--stage', 'rgb(' + bg.join(',') + ')');
      showPieces(w);

      /* the fog */
      var dens = 1 - smooth(0.45, 0.95, u);
      var openR = smooth(0.1, 0.75, u) * Math.sqrt(W * W + H * H) * 1.15;
      var w2 = fogB.width, h2 = fogB.height;
      bctx.globalCompositeOperation = 'source-over'; bctx.globalAlpha = 1;
      bctx.clearRect(0, 0, w2, h2);
      if (dens > 0.005) {
        /* an even haze over everything, then two layers of slow, soft billows moving at different speeds */
        bctx.fillStyle = 'rgba(' + FOG_COLOR.join(',') + ',' + (0.24 * dens).toFixed(3) + ')';
        bctx.fillRect(0, 0, w2, h2);
        movePat(patFar, (-w.camX * 0.3 - drift * 1.2) * FS, (-w.camY * 0.3 - drift * 0.25) * FS, 4.6 * FS);
        bctx.globalAlpha = 0.4 * dens; bctx.fillStyle = patFar || 'transparent'; bctx.fillRect(0, 0, w2, h2);
        movePat(patNear, (-w.camX * 0.7 - drift * 2.6) * FS, (-w.camY * 0.7 + drift * 0.35) * FS, 2.5 * FS);
        bctx.globalAlpha = 0.3 * dens; bctx.fillStyle = patNear || 'transparent'; bctx.fillRect(0, 0, w2, h2);
        bctx.globalAlpha = 1;
        bctx.globalCompositeOperation = 'destination-out';
        /* the small clear pocket around the front of the line (smaller in a dead end) */
        var anyDrawn = w.drawn[0] > 1 && u < 0.12;
        if (anyDrawn) {
          var hx = (px - w.camX) * FS, hy = (py - w.camY) * FS, pr = L.S.pocket * (1 - 0.3 * w.stuck) * FS;
          var rg = bctx.createRadialGradient(hx, hy, 0, hx, hy, pr);
          rg.addColorStop(0, 'rgba(0,0,0,0.8)'); rg.addColorStop(0.55, 'rgba(0,0,0,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
          bctx.fillStyle = rg; bctx.fillRect(hx - pr, hy - pr, pr * 2, pr * 2);
        }
        /* the fog opening out from the turning point */
        if (openR > 1) {
          var ox = (L.F[0] - w.camX) * FS, oy = (L.F[1] - w.camY) * FS, orr = openR * FS;
          var og = bctx.createRadialGradient(ox, oy, 0, ox, oy, orr);
          og.addColorStop(0, 'rgba(0,0,0,1)'); og.addColorStop(0.72, 'rgba(0,0,0,1)'); og.addColorStop(1, 'rgba(0,0,0,0)');
          bctx.fillStyle = og; bctx.fillRect(0, 0, w2, h2);
        }
        bctx.globalCompositeOperation = 'source-over';
      }
      /* thin wisps drifting in front of the title */
      fctx.clearRect(0, 0, fogF.width, fogF.height);
      if (w.front > 0.01 && patWisp) {
        movePat(patWisp, (-drift * 3.2) * FS, (drift * 0.5) * FS, 3 * FS);
        fctx.globalAlpha = 0.26 * w.front; fctx.fillStyle = patWisp; fctx.fillRect(0, 0, fogF.width, fogF.height); fctx.globalAlpha = 1;
      }
      return dens > 0.005;
    }

    /* one loop runs everything, while the journey is on screen and the fog is drifting */
    var raf = 0, last = 0;
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      if (!reduce) drift += dt * 12;
      var moving = render();
      if (moving && !reduce && !document.hidden) raf = requestAnimationFrame(frame); else last = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    window.addEventListener('scroll', kick, { passive: true });
    document.addEventListener('visibilitychange', kick);

    /* the "Scroll to follow the trail" link moves the walk along to the first chapter */
    var cue = piece.open.querySelector('.scroll-cue');
    if (cue) cue.addEventListener('click', function (e) {
      if (!L) return;
      e.preventDefault();
      var top = window.scrollY + sec.getBoundingClientRect().top;
      var to = L.angled ? (L.segs[0][1] + L.segs[1][1] * 0.6) * L.H : parseFloat(piece['1'].style.top) - L.H * 0.25;
      window.scrollTo({ top: top + to, behavior: reduce ? 'auto' : 'smooth' });
    });

    var timer = 0, lastW = 0, lastH = 0;
    function relayout() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = stage.clientWidth, h = stage.clientHeight;
        if (w === lastW && h === lastH && L) { kick(); return; }
        lastW = w; lastH = h; layout(); kick();
      }, 120);
    }
    layout();
    lastW = stage.clientWidth; lastH = stage.clientHeight;
    kick();
    window.addEventListener('resize', relayout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; relayout(); });
  })();

  /* =========================================================
     2. THE MEADOW
     ========================================================= */
  (function meadow() {
    var sec = document.getElementById('trail');
    if (!sec || !document.createElementNS) return;
    var chapters = Array.prototype.slice.call(sec.querySelectorAll('.ab-ch'));
    if (chapters.length < 2) return;

    /* the chapters rise in as they come into view */
    if (!reduce && 'IntersectionObserver' in window) {
      var cobs = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); cobs.unobserve(e.target); } });
      }, { threshold: 0.1, rootMargin: '0px 0px -12% 0px' });
      chapters.forEach(function (ch) { cobs.observe(ch); });
    } else {
      chapters.forEach(function (ch) { ch.classList.add('in'); });
    }

    function layer(cls) { return make('svg', { 'class': 'ab-layer ' + cls, 'aria-hidden': 'true', focusable: 'false' }); }
    var next = sec.querySelector('.ab-next');
    if (!next) return;
    sec.classList.add('live');
    var topo = layer('ab-topo'), stars = layer('ab-stars'), path = layer('ab-path'), glow = layer('ab-glow');
    var nfog = document.createElement('canvas'), nctx = nfog.getContext && nfog.getContext('2d');
    nfog.className = 'ab-nfog'; nfog.setAttribute('aria-hidden', 'true');
    sec.insertBefore(glow, sec.firstChild);
    sec.insertBefore(nfog, glow);
    sec.insertBefore(path, nfog);
    sec.insertBefore(stars, path);
    sec.insertBefore(topo, stars);

    /* where an element sits, measured from the top of the section (page motion does not affect it) */
    function yIn(el) { var y = 0; while (el && el !== sec) { y += el.offsetTop; el = el.offsetParent; } return y; }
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

    var T = null;
    function build() {
      var W = sec.clientWidth, H = sec.offsetHeight;
      if (!W || !H) return;
      var phone = W < 760, cx = phone ? 26 : W / 2;
      /* ---- EDIT: the shape of the meadow trail (phone, then larger screens) ---- */
      var P = phone ? { bulge: 0, sep: 3.5, width: 1.9, glow: 6, pin: 5, step: 3 } : { bulge: Math.min(W * 0.2, 290), sep: 7, width: 2.2, glow: 8, pin: 6, step: 3 };

      var pins = chapters.concat(next).map(function (ch) { return firstLine(pinOf(ch)); });
      var last = pins.length - 1, yEnd = pins[last], yJoin = yEnd - 0.55 * (yEnd - pins[last - 1]);
      var wp = [[0, cx]];
      for (var i = 0; i <= last; i++) {
        wp.push([pins[i], cx]);
        if (i < last) wp.push([(pins[i] + pins[i + 1]) / 2, cx + (chapters[i].getAttribute('data-side') === 'left' ? 1 : -1) * P.bulge * (i === last - 1 ? 0.6 : 1)]);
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

      empty(path); empty(topo); empty(stars); empty(glow);
      size(path, W, H); size(topo, W, H); size(glow, W, H);
      var defs = make('defs', {}, path);
      var g = make('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, path);

      /* the route ahead, dotted, so the way forward can be seen */
      var ahead = [];
      for (var ya = 0; ya <= yEnd; ya += 6) ahead.push([middle(ya), ya]);
      var aheadEl = make('path', { 'class': 'ab-ahead', d: lineD(ahead), stroke: WHITE, 'stroke-opacity': 0.34, 'stroke-width': phone ? 1.4 : 1.6, 'stroke-dasharray': '0.5 8' }, g);

      var threads = [[-1, AMBER, 'A', 5], [1, BLUE, 'B', 9]].map(function (d) {
        var wob = wobble(d[3]), pts = [];
        for (var t = 0; t <= yEnd; t += P.step) {
          var together = 1 - smooth(yJoin, yEnd - 24, t);
          pts.push([middle(t) + d[0] * P.sep * together + 2.2 * together * smooth(0, 120, t) * wob(t / 240), t]);
        }
        pts.push([cx, yEnd]);
        var m = measure(pts);
        fade(defs, 'mLine' + d[2], H, [[0, d[1], 1], [yEnd - 70, d[1], 1], [yEnd - 6, WHITE, 1], [H, WHITE, 1]]);
        fade(defs, 'mGlow' + d[2], H, [[0, d[1], 0.2], [yEnd - 70, d[1], 0.2], [yEnd - 6, WHITE, 0.26], [H, WHITE, 0.26]]);
        m.id = d[2]; m.color = d[1];
        return m;
      });
      threads.forEach(function (m) { m.glowEl = make('path', { d: lineD(m.pts), stroke: 'url(#mGlow' + m.id + ')', 'stroke-width': P.glow, 'stroke-dasharray': m.L + ' ' + m.L, 'stroke-dashoffset': m.L }, g); });
      threads.forEach(function (m) { m.lineEl = make('path', { d: lineD(m.pts), stroke: 'url(#mLine' + m.id + ')', 'stroke-width': P.width, 'stroke-dasharray': m.L + ' ' + m.L, 'stroke-dashoffset': m.L }, g); });

      /* ---- EDIT: the lines that run on from the meeting point into the new fog ----
         to: where each one is heading, as a share of the screen width (phone, then larger screens)
         sway: how far it wanders on the way (minus starts left, plus starts right); turns: how many times it changes its mind
         late: how long after the others it sets out */
      var open = H - yEnd;
      var ways = [
        { color: NEW[0], to: phone ? 0.1 : 0.02, sway: phone ? 0.1 : 0.03, turns: 1.6, late: 70 },
        { color: AMBER, to: phone ? 0.3 : 0.33, sway: phone ? -0.03 : -0.07, turns: 1.2, late: 0 },
        { color: NEW[1], to: phone ? 0.86 : 0.7, sway: phone ? -0.08 : -0.085, turns: 1.9, late: 120 },
        { color: BLUE, to: phone ? 0.56 : 0.56, sway: phone ? 0.1 : 0.09, turns: 1.3, late: 0 },
        { color: NEW[2], to: phone ? 1.08 : 1.02, sway: phone ? 0.06 : 0.035, turns: 2.3, late: 40 }
      ].map(function (w, i) {
        var pts = [], reach = open * 0.97, wob = wobble(50 + i * 7);
        for (var t = 0; t <= 1.0001; t += 0.008) {
          var e = Math.pow(t, 1.55);
          pts.push([cx + (w.to * W - cx) * e + W * w.sway * Math.sin(Math.PI * w.turns * t) * t * (2 - t) + W * 0.012 * wob(t * 5) * t, yEnd + reach * t]);
        }
        var m = measure(pts), a = yEnd + open * 0.42, b = yEnd + open * 0.93;
        m.late = w.late; m.color = w.color;
        fade(defs, 'nLine' + i, H, [[0, WHITE, 1], [yEnd, WHITE, 1], [yEnd + 46, w.color, 1], [a, w.color, 1], [b, w.color, 0], [H, w.color, 0]]);
        var line = function (parent, width, strength) {
          return make('path', { d: lineD(pts), fill: 'none', stroke: 'url(#nLine' + i + ')', 'stroke-width': width, 'stroke-opacity': strength, 'stroke-linecap': 'round', 'stroke-dasharray': m.L + ' ' + m.L, 'stroke-dashoffset': m.L }, parent);
        };
        /* the line itself sits behind the fog; the soft light around it shines through in front */
        m.els = [line(g, P.glow, 0.2), line(g, P.width, 1), line(glow, phone ? 26 : 44, 0.05), line(glow, phone ? 13 : 20, 0.09), line(glow, P.width, 0.55)];
        return m;
      });

      /* the owl, beside the meeting point, looking out at the fog */
      owl(path, phone ? cx + 58 : cx - 92, yEnd + (phone ? 30 : 34), phone ? 0.66 : 0.95, true, 0.8);

      var halo = make('circle', { 'class': 'ab-halo', cx: cx, cy: yEnd, r: phone ? 16 : 24 }, path);
      var marks = pins.map(function (y, i) {
        return { el: make('circle', { 'class': 'ab-pin', cx: middle(y).toFixed(1), cy: y.toFixed(1), r: i === last ? P.pin + 1.5 : P.pin }, path), y: y };
      });
      threads.concat(ways).forEach(function (m) { m.head = make('circle', { 'class': 'ab-head', r: phone ? 3 : 3.5, fill: m.color, opacity: 0 }, path); });

      /* the lines of the land: wide and gentle, like a high meadow */
      (function () {
        var G = phone ? 14 : 18, sc = (phone ? 0.0042 : 0.0026) * 0.45, LEVELS = 14, INDEX = 4;
        var nx = Math.ceil(W / G) + 1, ny = Math.ceil(H / G) + 1, v = new Float32Array(nx * ny), lo = 1e9, hi = -1e9;
        for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
          var h = ground(i * G * sc + 9.1, j * G * sc + 4.2);
          v[j * nx + i] = h; if (h < lo) lo = h; if (h > hi) hi = h;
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
            for (var k = 0; k + 3 < qq.length; k += 4) out.push('M' + Math.round(qq[k]) + ' ' + Math.round(qq[k + 1]) + 'L' + Math.round(qq[k + 2]) + ' ' + Math.round(qq[k + 3]));
          }
        }
        var tdefs = make('defs', {}, topo);
        var end0 = yEnd - (phone ? 650 : 850), end1 = yEnd - 120;
        fade(tdefs, 'mTopo', H, [[0, TOPO, 0.03], [220, TOPO, 0.085], [end0, TOPO, 0.085], [end1, TOPO, 0], [H, TOPO, 0]]);
        fade(tdefs, 'mTopoIx', H, [[0, TOPO, 0.05], [220, TOPO, 0.15], [end0, TOPO, 0.15], [end1, TOPO, 0], [H, TOPO, 0]]);
        var tg = make('g', { fill: 'none', 'stroke-width': 1 }, topo);
        make('path', { d: plain.join(''), stroke: 'url(#mTopo)' }, tg);
        make('path', { d: index.join(''), stroke: 'url(#mTopoIx)' }, tg);
      })();

      /* the night sky over the end of the trail */
      (function () {
        var top = Math.max(0, yEnd - (phone ? 520 : 680)), h = H - top, r = makeRand(31), count = phone ? 55 : 120;
        size(stars, W, h, top);
        for (var i = 0; i < count; i++) {
          var x = r() * W, y = r() * h, o = (0.2 + r() * 0.55) * smooth(0, h * 0.4, y) * (1 - smooth(yEnd + open * 0.3, yEnd + open * 0.7, y + top)), tw = r() < 0.3;
          var st = make('circle', { 'class': 'ab-star' + (tw ? ' tw' : ''), cx: x.toFixed(1), cy: y.toFixed(1), r: (0.5 + Math.pow(r(), 3) * 1.3).toFixed(2), fill: r() < 0.12 ? BLUE : WHITE, opacity: o.toFixed(2) }, stars);
          if (tw) st.setAttribute('style', '--o:' + o.toFixed(2) + ';--d:' + (2 + r() * 3).toFixed(1) + 's;--dl:' + (-r() * 4).toFixed(1) + 's');
        }
      })();

      /* the new fog covers the open stretch below the meeting point */
      var fh = Math.ceil(open);
      nfog.style.top = Math.floor(yEnd) + 'px'; nfog.style.width = W + 'px'; nfog.style.height = fh + 'px';
      nfog.width = Math.ceil(W / 2); nfog.height = Math.ceil(fh / 2);

      T = { threads: threads, ways: ways, marks: marks, halo: halo, ahead: aheadEl, yEnd: yEnd, open: open };
      drawFog();
      headY = reduce ? 1e9 : target();
      apply(headY);
    }

    /* the new fog: the same clouds as the first one, but lighter, and thin at the top so the lines enter it slowly */
    var tiles = null, drift = 0;
    function drawFog() {
      if (!nctx || !T) return;
      var w = nfog.width, h = nfog.height;
      if (!tiles) tiles = [cloudTile(11, 3, 0.75), cloudTile(23, 4, 0.6)];
      nctx.globalCompositeOperation = 'source-over'; nctx.globalAlpha = 1;
      nctx.clearRect(0, 0, w, h);
      nctx.fillStyle = 'rgba(' + FOG_COLOR.join(',') + ',0.16)'; nctx.fillRect(0, 0, w, h);
      /* ---- EDIT: how strong each layer of fog is, its size, and its speed ---- */
      [[0, 0.44, 2.3, 0.6], [1, 0.34, 1.25, -1.1]].forEach(function (f) {
        var S = 256 * f[2], x0 = ((drift * f[3]) % S + S) % S - S;
        nctx.save();
        nctx.globalAlpha = f[1]; nctx.translate(x0, 0); nctx.scale(f[2], f[2]);
        nctx.fillStyle = nctx.createPattern(tiles[f[0]], 'repeat');
        nctx.fillRect(0, 0, (w + S) / f[2], h / f[2]);
        nctx.restore();
      });
      nctx.globalAlpha = 1; nctx.globalCompositeOperation = 'destination-in';
      var m = nctx.createLinearGradient(0, 0, 0, h);
      m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.2, 'rgba(0,0,0,0.05)'); m.addColorStop(0.62, 'rgba(0,0,0,0.8)'); m.addColorStop(0.8, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0.75)');
      nctx.fillStyle = m; nctx.fillRect(0, 0, w, h);
    }
    /* it drifts while it is on the screen */
    if (!reduce && nctx && 'IntersectionObserver' in window) {
      var fogOn = false, fogRaf = 0, fogLast = 0;
      var fogTick = function (now) {
        fogRaf = 0;
        if (!fogOn || document.hidden) { fogLast = 0; return; }
        drift += fogLast ? Math.min((now - fogLast) / 1000, 0.05) * 7 : 0; fogLast = now;
        drawFog();
        fogRaf = requestAnimationFrame(fogTick);
      };
      var fogKick = function () { if (fogOn && !fogRaf) fogRaf = requestAnimationFrame(fogTick); };
      new IntersectionObserver(function (es) { fogOn = es[es.length - 1].isIntersecting; fogKick(); }).observe(nfog);
      document.addEventListener('visibilitychange', fogKick);
    }

    /* how far down the lines are drawn. As the section first comes up from the bottom of the screen,
       the lines start right at its top edge, so they carry on from the journey without a gap. */
    function target() {
      var r = sec.getBoundingClientRect(), H = window.innerHeight, p = clamp((H - r.top) / H, 0, 1);
      return H * (1 - 0.38 * p) - r.top;
    }
    function apply(y) {
      if (!T) return;
      T.threads.forEach(function (m) {
        var len = lengthAtY(m, y), off = (m.L - len).toFixed(1), vis = len > 0.5 ? 'visible' : 'hidden';
        m.lineEl.setAttribute('stroke-dashoffset', off); m.glowEl.setAttribute('stroke-dashoffset', off);
        m.lineEl.setAttribute('visibility', vis); m.glowEl.setAttribute('visibility', vis);
        var tip = pointAt(m, len);
        m.head.setAttribute('cx', tip[0].toFixed(1)); m.head.setAttribute('cy', tip[1].toFixed(1));
        m.head.setAttribute('opacity', len > 1 && len < m.L - 4 ? 1 : 0);
      });
      T.ways.forEach(function (m) {
        /* the late ones set out behind the others, and catch up before the end */
        var k = clamp((y - T.yEnd) / T.open, 0, 1), len = lengthAtY(m, y - m.late * (1 - k)), off = (m.L - len).toFixed(1), vis = len > 0.5 ? 'visible' : 'hidden';
        m.els.forEach(function (el) { el.setAttribute('stroke-dashoffset', off); el.setAttribute('visibility', vis); });
        var tip = pointAt(m, len);
        m.head.setAttribute('cx', tip[0].toFixed(1)); m.head.setAttribute('cy', tip[1].toFixed(1));
        m.head.setAttribute('opacity', len > 1 ? (1 - smooth(0.4, 0.75, (tip[1] - T.yEnd) / T.open)).toFixed(2) : 0);
      });
      T.marks.forEach(function (m) { m.el.classList.toggle('on', y >= m.y - 2); });
      T.halo.classList.toggle('on', y >= T.yEnd - 2);
      T.ahead.classList.toggle('on', y > -window.innerHeight * 0.5);
    }

    var headY = 0, raf = 0;
    function tick() {
      raf = 0;
      if (reduce) return;
      var want = target();
      headY += (want - headY) * 0.18;
      if (Math.abs(want - headY) < 0.5) headY = want; else raf = requestAnimationFrame(tick);
      apply(headY);
    }
    function kick() { if (!raf && !reduce) raf = requestAnimationFrame(tick); }
    window.addEventListener('scroll', kick, { passive: true });

    var timer = 0, lastW = 0, lastH = 0;
    function rebuild() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = sec.clientWidth, h = sec.offsetHeight;
        if (w === lastW && h === lastH && T) { kick(); return; }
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
