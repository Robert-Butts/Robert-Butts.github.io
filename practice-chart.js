/* ============================================================
   PRACTICE CHART (practice-chart.js)
   The top of the Practice page is a chart of the practice tools,
   drawn on the same 3D coordinate plane as the rest of the site:
   a floor of squares, each cut into two right triangles.
     - across: where the tool fits in a data project
     - going back: how long a session takes, from minutes to a week
   Each tool is a small shape built out of triangles, standing
   where it belongs, with a strip of lit floor showing how long
   its sessions run. Its question and name float above it, and
   both are a link that opens the tool.

   As the page scrolls, the camera visits each tool while its
   section is on screen, then pulls back at the end. The link's
   data-stop names that section.

   The tools, where they stand, and the axis labels all come from
   practice.html (the links in <nav class="pr-tools"> and the spans
   in <div class="pr-axes">), so edits happen there.

   If three.js cannot load, or the device has no WebGL, the tools
   show as a plain list of links under the title. Anyone whose
   device asks for reduced motion sees the chart standing still.
   ============================================================ */
(function () {
  'use strict';
  var stage = document.querySelector('[data-prchart]');
  var hero = document.getElementById('top');
  if (!stage || !hero || typeof THREE === 'undefined') return;
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); }
  catch (e) { return; }
  if (!renderer.getContext()) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slice = function (l) { return Array.prototype.slice.call(l); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var smooth = function (a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var seed = 7;
  var rand = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  /* ---- EDIT: the chart's layout, in scene units ---- */
  var S = 0.55;                                            /* one floor square */
  var STAGE_X = function (i) { return -9.6 + i * 4.8; };      /* the five steps of a data project, left to right */
  var TS = 5.5;                                            /* the depth of each step in time (shorter on phones) */
  var TIME_Z = function (t) { return 0.4 - t * TS; };      /* 0 minutes (front) to 3 a week (back) */
  var AX_Z = 2.2, AX_X = -15.5;                              /* where the two axes run */
  var T = 0.28, SW = 1.7, SH = 3.6, BASE = 0.12;           /* the shapes: triangle size, half width, height, lift */
  var SIZE = 0.8;                                          /* how large the shapes stand on the chart */

  var hex = function (h) { var c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  var C = {
    red: hex('#F2716F'), redPale: hex('#F8B0AE'), blue: hex('#75AADB'), blueDeep: hex('#1E2B3B'), blueDim: hex('#3B5675'),
    green: hex('#7FD18C'), greenPale: hex('#C2EFC9'), greenDim: hex('#3C6446'), violet: hex('#B79CFF'),
    amber: hex('#F0B95A'), amberDim: hex('#5A4A2C'), slate: hex('#3A4656')
  };
  var TOOLCOL = { chart: '#F2716F', layers: '#B79CFF', cards: '#75AADB', branch: '#7FD18C', nine: '#F0B95A' };

  /* small drawing helpers for the shapes: inside a box, a circle, or near a line */
  var box = function (x, y, x0, x1, y0, y1) { return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
  var disc = function (x, y, cx, cy, r) { return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r; };
  var near = function (x, y, ax, ay, bx, by, w) {
    var dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    var px = ax + t * dx - x, py = ay + t * dy - y;
    return px * px + py * py <= (w / 2) * (w / 2);
  };
  var tint = function (rgb, f) { return [rgb[0] * f, rgb[1] * f, rgb[2] * f]; };

  /* ---- the five shapes (x runs -1.7 to 1.7, y runs 0 to 3.6) ---- */
  var PAINT = {
    /* Chart Sense: a small bar chart with a rising line */
    chart: function (x, y) {
      if (y < T && Math.abs(x) <= SW) return C.slate;
      if (near(x, y, 0.78, 1.95, 1.15, 2.6, 0.34) || near(x, y, 1.15, 2.6, 1.5, 3.2, 0.34)) return C.redPale;
      if (disc(x, y, 1.5, 3.25, 0.32)) return C.red;
      if (box(x, y, -1.6, -1.05, T, 1.45) || box(x, y, -0.82, -0.27, T, 2.35) || box(x, y, -0.04, 0.51, T, 1.75)) return C.red;
      return null;
    },
    /* Research Card Builder: three layers of a study, stacked */
    layers: function (x, y) {
      if (!box(x, y, -1.6, 1.6, 0.15, 3.1)) return null;
      if (y <= 0.9) return tint(C.violet, 0.5);
      if (y >= 1.2 && y <= 1.95) return tint(C.violet, 0.75);
      if (y >= 2.25) return C.violet;
      return null;
    },
    /* recall(): a flashcard with a code prompt, and the deck behind it */
    cards: function (x, y) {
      if (box(x, y, -0.85, 1.7, 0.15, 2.55)) {
        if (x < -0.55 || x > 1.4 || y < 0.45 || y > 2.25) return C.blue;
        if (near(x, y, -0.4, 1.75, 0.05, 1.38, 0.3) || near(x, y, 0.05, 1.38, -0.4, 1.0, 0.3)) return C.blue;
        if (box(x, y, 0.3, 1.1, 0.75, 1.0)) return C.blue;
        return C.blueDeep;
      }
      if (box(x, y, -1.7, 0.85, 0.95, 3.35)) return C.blueDim;
      return null;
    },
    /* Method Finder: a choice that branches, with one path lit */
    branch: function (x, y) {
      if (disc(x, y, -1.15, 1.8, 0.55)) return C.green;
      if (disc(x, y, 1.25, 3.0, 0.44)) return C.greenPale;
      if (disc(x, y, 1.25, 0.62, 0.44)) return C.greenDim;
      if (near(x, y, -0.6, 1.8, 0.1, 1.8, 0.3) || near(x, y, 0.1, 1.8, 1.0, 2.8, 0.3)) return C.green;
      if (near(x, y, 0.1, 1.8, 1.0, 0.8, 0.3)) return C.greenDim;
      return null;
    },
    /* Visual Vocabulary Challenge: nine families, six of them built */
    nine: function (x, y) {
      var cols = [[-1.6, -0.62], [-0.48, 0.5], [0.64, 1.62]], rows = [[0.15, 1.13], [1.27, 2.25], [2.39, 3.37]];
      var lit = [1, 1, 0, 1, 0, 1, 1, 1, 0];
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        if (box(x, y, cols[c][0], cols[c][1], rows[r][0], rows[r][1])) return lit[r * 3 + c] ? C.amber : C.amberDim;
      }
      return null;
    }
  };

  /* ---- read the tools and labels from the page ---- */
  var nav = hero.querySelector('.pr-tools');
  var axes = hero.querySelector('.pr-axes');
  var tools = slice(nav.querySelectorAll('.pr-tool')).map(function (a) {
    var st = parseFloat(a.getAttribute('data-stage')) || 0;
    var t0 = parseFloat(a.getAttribute('data-time')) || 0, t1 = parseFloat(a.getAttribute('data-time-to')) || t0;
    var id = a.getAttribute('data-stop');
    return {
      el: a, shape: a.getAttribute('data-shape'), st: st, t0: t0, t1: t1,
      sec: id ? document.getElementById(id) : null, feat: a.classList.contains('feat'),
      q: a.querySelector('.pr-q'), n: a.querySelector('.pr-n'), hov: 0, hovTo: 0, focus: 0
    };
  });
  var labels = axes ? slice(axes.querySelectorAll('.pr-ax')) : [];

  document.documentElement.classList.add('pr-3d');

  /* ---- the scene ---- */
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.insertBefore(renderer.domElement, stage.firstChild);
  var bgHex = (getComputedStyle(document.documentElement).getPropertyValue('--bg') || '').trim() || '#0E1116';
  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(bgHex), 30, 64);
  var camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);

  /* everything on the chart is rebuilt when a phone turns into a wider screen, or back */
  var world = null, builtFor = null;
  var build = function () {
    if (world) {
      scene.remove(world);
      world.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    world = new THREE.Group();
    scene.add(world);
    seed = 7;
    tools.forEach(function (tl) { tl.x = STAGE_X(tl.st); tl.z = TIME_Z(tl.t0); tl.z1 = TIME_Z(tl.t1); });

    /* the floor: grid lines every S units, a diagonal through every square */
    var GX0 = -31 * S, GX1 = 26 * S, GZ0 = -35 * S, GZ1 = 8 * S, seg = [], gx, gz;
    for (gx = GX0; gx <= GX1 + 1e-6; gx += S) seg.push(gx, 0, GZ0, gx, 0, GZ1);
    for (gz = GZ0; gz <= GZ1 + 1e-6; gz += S) seg.push(GX0, 0, gz, GX1, 0, gz);
    for (gx = GX0; gx < GX1 - 1e-6; gx += S) for (gz = GZ0; gz < GZ1 - 1e-6; gz += S) seg.push(gx, 0, gz + S, gx + S, 0, gz);
    var gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    world.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x2E3845, transparent: true, opacity: 0.55 })));

    /* the two axes, with a tick at each step and each length of time */
    var ax = [AX_X - 0.4, 0.02, AX_Z, 13.6, 0.02, AX_Z, AX_X, 0.02, AX_Z, AX_X, 0.02, TIME_Z(3) - 2.3];
    for (var i = 0; i < 5; i++) ax.push(STAGE_X(i), 0.02, AX_Z, STAGE_X(i), 0.02, AX_Z + 0.45);
    for (i = 0; i < 4; i++) ax.push(AX_X, 0.02, TIME_Z(i), AX_X - 0.45, 0.02, TIME_Z(i));
    var axGeo = new THREE.BufferGeometry();
    axGeo.setAttribute('position', new THREE.Float32BufferAttribute(ax, 3));
    world.add(new THREE.LineSegments(axGeo, new THREE.LineBasicMaterial({ color: 0x6A778A, transparent: true, opacity: 0.95 })));

    /* each tool: its shape, standing upright, and its strip of lit floor */
    var SHRINK = 0.86;
    var tri = [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]];
    tools.forEach(function (tl) {
      var paint = PAINT[tl.shape] || PAINT.chart, pos = [], col = [], x0, y0, k, cx, cy, c, f, p;
      for (y0 = 0; y0 < SH - 1e-6; y0 += T) for (x0 = -SW - T; x0 < SW + 1e-6; x0 += T) for (k = 0; k < 2; k++) {
        cx = x0 + (tri[k][0][0] + tri[k][1][0] + tri[k][2][0]) * T / 3;
        cy = y0 + (tri[k][0][1] + tri[k][1][1] + tri[k][2][1]) * T / 3;
        c = paint(cx, cy);
        if (!c) continue;
        f = (k === 1 ? 1.06 : 0.86) * (0.94 + rand() * 0.12);     /* lit from the upper left, with a little variety */
        for (p = 0; p < 3; p++) {
          pos.push(cx + (x0 + tri[k][p][0] * T - cx) * SHRINK, BASE + cy + (y0 + tri[k][p][1] * T - cy) * SHRINK, 0);
          col.push(Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f));
        }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      tl.mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true });
      tl.group = new THREE.Group();
      tl.group.add(new THREE.Mesh(g, tl.mat));
      tl.group.position.set(tl.x, 0, tl.z);
      tl.group.scale.setScalar(SIZE);
      world.add(tl.group);

      /* the strip: floor triangles from where the tool stands back to its longest session */
      var rgb = hex(TOOLCOL[tl.shape] || '#75AADB'), sp = [], sc = [], zA = Math.min(tl.z, tl.z1) - S * 0.5, zB = Math.max(tl.z, tl.z1) + S * 1.5;
      for (gx = GX0; gx < GX1 - 1e-6; gx += S) for (gz = GZ0; gz < GZ1 - 1e-6; gz += S) {
        if (Math.abs(gx + S / 2 - tl.x) > 0.9 || gz + S / 2 < zA || gz + S / 2 > zB) continue;
        var sq = [[[gx, gz + S], [gx + S, gz + S], [gx + S, gz]], [[gx, gz + S], [gx + S, gz], [gx, gz]]];
        for (k = 0; k < 2; k++) {
          var mx = (sq[k][0][0] + sq[k][1][0] + sq[k][2][0]) / 3, mz = (sq[k][0][1] + sq[k][1][1] + sq[k][2][1]) / 3;
          f = 0.22 + rand() * 0.22;
          for (p = 0; p < 3; p++) {
            sp.push(mx + (sq[k][p][0] - mx) * 0.9, 0.015, mz + (sq[k][p][1] - mz) * 0.9);
            sc.push(rgb[0] * f, rgb[1] * f, rgb[2] * f);
          }
        }
      }
      var sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
      tl.strip = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      world.add(new THREE.Mesh(sg, tl.strip));
    });
  };

  /* ---- the camera's stops: the whole chart, each tool, and the whole chart again ---- */
  var W = 1, H = 1, narrow = false, phone = false, lower = 0;
  var heroView = function () {
    var v = heroBase();
    v.off = [v.off[0], v.off[1] + lower];
    return v;
  };
  var heroBase = function () {
    if (phone) return { pos: [29, 28, -3.9], tgt: [-0.5, 0, -3.9], off: [0.06, 0.2], fov: 50 };   /* on a phone, the steps run up the screen */
    if (narrow) return { pos: [2, 25, 34], tgt: [0.5, 0, -6.5], off: [0.05, 0.16], fov: 44 };
    return { pos: [3.5, 19, 26], tgt: [0.8, 0, -6.8], off: [0.07, 0.13], fov: 36 };
  };
  var toolView = function (tl) {
    var t = [tl.x, 1.9, tl.z];
    if (narrow) return { pos: [t[0] - 1.5, t[1] + 3.5, t[2] + 11], tgt: t, off: [0, -0.24], fov: 40 };
    return { pos: [t[0] - 4.2, t[1] + 4, t[2] + 13], tgt: t, off: [0.27, 0.03], fov: 36 };
  };
  var endView = function () { var v = heroBase(); return { pos: [v.pos[0] * 0.5, v.pos[1] + 5, v.pos[2] + 5], tgt: v.tgt, off: [v.off[0], 0.04], fov: v.fov }; };

  /* point the camera along a view, with a little sway and lean */
  var aim = function (v, sx, lx, ly) {
    camera.position.set(v.pos[0] + sx + lx * 2.2, v.pos[1] - ly * 1.2, v.pos[2]);
    camera.lookAt(v.tgt[0], v.tgt[1], v.tgt[2]);
    camera.fov = v.fov;
    camera.setViewOffset(W, H, -v.off[0] * W, -v.off[1] * H, W, H);
    camera.updateProjectionMatrix();
  };

  var stops = [];
  var layout = function () {
    W = stage.clientWidth || window.innerWidth; H = stage.clientHeight || window.innerHeight;
    narrow = W < 900; phone = W < 600;
    if (builtFor !== phone) { builtFor = phone; TS = phone ? 2.9 : 5.5; build(); }
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    tools.forEach(function (tl) { tl.textH = tl.n.offsetTop + tl.n.offsetHeight + 6; });
    /* on a short screen, lower the chart until its labels clear the scroll hint under the title */
    lower = 0;
    var cue = hero.querySelector('.scroll-cue');
    if (cue) {
      var cr = cue.getBoundingClientRect(), cueBottom = cr.bottom + window.scrollY, minTop = Infinity;
      aim(heroView(), 0, 0, 0);
      tools.forEach(function (tl) {
        var p = project(tl.x, (BASE + SH + 0.35) * SIZE, tl.z);
        if (p.x - 92 < cr.right + 30) minTop = Math.min(minTop, p.y - tl.textH);
      });
      if (minTop < Infinity) lower = clamp((cueBottom + 16 - minTop) / H, 0, 0.16);
    }
    var sy = window.scrollY, top = function (el) { return el.getBoundingClientRect().top + sy; };
    stops = [{ view: heroView(), a: 0, b: H * 0.12, tool: -1, hero: 1 }];
    tools.slice().filter(function (tl) { return tl.sec; })
      .sort(function (p, q) { return top(p.sec) - top(q.sec); })
      .forEach(function (tl) {
        var t0 = top(tl.sec), a = t0 - H * 0.35, b = Math.max(a, t0 + tl.sec.offsetHeight - H * 0.8);
        stops.push({ view: toolView(tl), a: a, b: b, tool: tools.indexOf(tl), hero: 0 });
      });
    var end = document.querySelector('.pr-end');
    if (end) { var e0 = top(end) - H * 0.55; stops.push({ view: endView(), a: e0, b: e0 + 1e6, tool: -1, hero: 0 }); }
    if (reduce) draw();
  };

  /* where the camera is at scroll position s: a stop, or part way between two */
  var weights = [];
  var viewAt = function (s) {
    if (reduce) s = 0;
    weights = stops.map(function () { return 0; });
    for (var k = 0; k < stops.length; k++) {
      var st = stops[k], nx = stops[k + 1];
      if (s <= st.b || !nx) { weights[k] = 1; return st.view; }
      if (s < nx.a) {
        var u = smooth(st.b, nx.a, s);
        weights[k] = 1 - u; weights[k + 1] = u;
        var A = st.view, B = nx.view;
        return {
          pos: [lerp(A.pos[0], B.pos[0], u), lerp(A.pos[1], B.pos[1], u), lerp(A.pos[2], B.pos[2], u)],
          tgt: [lerp(A.tgt[0], B.tgt[0], u), lerp(A.tgt[1], B.tgt[1], u), lerp(A.tgt[2], B.tgt[2], u)],
          off: [lerp(A.off[0], B.off[0], u), lerp(A.off[1], B.off[1], u)],
          fov: lerp(A.fov, B.fov, u)
        };
      }
    }
    weights[stops.length - 1] = 1;
    return stops[stops.length - 1].view;
  };

  /* the chart leans a little toward the mouse */
  var mx = 0, my = 0, tx = 0, ty = 0;
  if (!reduce) window.addEventListener('pointermove', function (e) {
    tx = e.clientX / window.innerWidth - 0.5; ty = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  /* pointing at a tool's label lifts its shape */
  tools.forEach(function (tl) {
    var on = function () { tl.hovTo = 1; }, off = function () { tl.hovTo = 0; };
    tl.el.addEventListener('pointerenter', on); tl.el.addEventListener('pointerleave', off);
    tl.el.addEventListener('focus', on); tl.el.addEventListener('blur', off);
  });

  var v3 = new THREE.Vector3();
  var project = function (x, y, z) {
    v3.set(x, y, z).project(camera);
    return { x: (v3.x * 0.5 + 0.5) * W, y: (-v3.y * 0.5 + 0.5) * H, vis: v3.z < 1 };
  };
  var place = function (el, p, dx, dy) {
    el.style.transform = 'translate3d(' + (p.x + dx).toFixed(1) + 'px,' + (p.y + dy).toFixed(1) + 'px,0)';
  };

  var clock = 0, last = 0;
  var draw = function (now) {
    var dt = last ? Math.min(0.05, ((now || 0) - last) / 1000) : 0.016;
    last = now || 0; clock += reduce ? 0 : dt;
    var v = viewAt(window.scrollY);
    var heroW = 0, focusOf = tools.map(function () { return 0; });
    stops.forEach(function (st, k) { heroW += st.hero * weights[k]; if (st.tool >= 0) focusOf[st.tool] += weights[k]; });
    if (reduce) heroW = 1 - smooth(H * 0.05, H * 0.45, window.scrollY);   /* the chart stands still; only its labels fade as the page moves on */

    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    var sway = reduce ? 0 : Math.sin(clock * 0.22) * 0.5;
    aim(v, sway, mx, my);

    var anyFocus = Math.max.apply(null, focusOf);
    tools.forEach(function (tl, k) {
      tl.hov += (tl.hovTo - tl.hov) * (reduce ? 1 : 0.12);
      var h = Math.max(focusOf[k], tl.hov * heroW);
      var dim = 1 - 0.6 * Math.max(0, anyFocus - focusOf[k]);
      var bob = tl.feat && !reduce ? Math.sin(clock * 1.6) * 0.08 * heroW : 0;
      tl.group.position.y = 0.35 * h + bob;
      tl.group.rotation.y = Math.atan2(camera.position.x - tl.x, camera.position.z - tl.z);
      tl.mat.color.setScalar((0.72 + 0.38 * h + (tl.feat ? 0.08 * heroW : 0)) * dim);
      tl.strip.opacity = (0.55 + 0.45 * h) * dim;
    });

    renderer.render(scene, camera);

    /* the labels follow the chart while it is the whole picture */
    var lab = heroW;
    nav.style.opacity = lab.toFixed(3);
    nav.style.visibility = lab > 0.02 ? 'visible' : 'hidden';
    if (axes) { axes.style.opacity = (lab * 0.95).toFixed(3); axes.style.visibility = lab > 0.02 ? 'visible' : 'hidden'; }
    var shade = stage.querySelector('.pr-shade');
    if (shade) shade.style.opacity = Math.max(0, 1 - heroW - (reduce ? 0 : (weights[stops.length - 1] || 0) * 0.7)).toFixed(3);
    if (lab > 0.02) {
      tools.forEach(function (tl) {
        var topP = project(tl.x, (BASE + SH + 0.35) * SIZE + tl.group.position.y, tl.z), base = project(tl.x, 0, tl.z);
        tl.el.style.setProperty('--hit', Math.max(30, base.y - topP.y).toFixed(0) + 'px');
        place(tl.el, topP, 0, -tl.textH);
        tl.px = topP.x; tl.py = topP.y;
      });
      var boxes = tools.map(function (tl) {
        var q = tl.q.offsetWidth && tl.q.offsetParent ? tl.q : tl.n, w = Math.max(q.offsetWidth, tl.n.offsetWidth);
        return { x0: tl.px - w / 2 - 6, x1: tl.px + w / 2 + 6, y0: tl.py - tl.textH, y1: tl.py };
      });
      labels.forEach(function (el) {
        var a = el.getAttribute('data-ax'), at = parseFloat(el.getAttribute('data-at')) || 0, p, dx = 0, dy = 0;
        if (phone) {   /* the steps run up the left side, and the times across the top */
          if (a === 'x') { p = project(STAGE_X(at), 0, AX_Z + 0.5); dx = -el.offsetWidth; dy = -8; }
          else if (a === 'xt') { el.style.opacity = '0'; return; }
          else { p = project(AX_X - 0.6, 0, TIME_Z(at)); dx = -el.offsetWidth / 2; dy = -el.offsetHeight - 2; }
        }
        else if (a === 'x') { p = project(STAGE_X(at), 0, AX_Z + 0.7); dx = -el.offsetWidth / 2; }
        else if (a === 'xt') { p = project(13.6, 0, AX_Z + 2.1); dx = -el.offsetWidth; }
        else { p = project(AX_X - 0.7, 0, TIME_Z(at)); dx = -el.offsetWidth; dy = -8; }
        place(el, p, dx, dy);
        /* an axis label that would sit under a tool's words steps aside */
        var r = { x0: p.x + dx, x1: p.x + dx + el.offsetWidth, y0: p.y + dy, y1: p.y + dy + el.offsetHeight };
        var hit = boxes.some(function (b) { return r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0; });
        el.style.opacity = hit ? '0' : '';
      });
    }
  };

  layout();
  window.addEventListener('resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  window.addEventListener('load', layout);

  if (reduce) {
    draw(0);
    window.addEventListener('scroll', function () { draw(0); }, { passive: true });
  } else {
    var loop = function (now) {
      requestAnimationFrame(loop);
      if (document.hidden) return;
      draw(now);
    };
    requestAnimationFrame(loop);
  }
})();
