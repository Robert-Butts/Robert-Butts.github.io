/* ============================================================
   OHIO CHARTER SCHOOLS DEEP DIVE (ohio-charters/charts.js)
   Draws every chart on ohio-charters/index.html. No libraries.

   1. THE NUMBERS. Every figure the charts use is in D below,
      with where it comes from. To update a chart, change its
      numbers here. When the yearly spending files are ready,
      the two-point charts (mix, survival) take more points
      the same way: add rows to their lists.
   2. Shared helpers (SVG, tooltip, table view, reveal).
   3. One function per chart, matched to its container by
      data-chart="name" in the page.
   4. The opening dot field (the hero).

   Each chart redraws when its box changes width, so labels stay
   readable on phones. Charts animate in once, when they scroll
   into view, and are drawn at once for reduced motion.
============================================================ */
(function () {
  'use strict';

  /* ---------- 1. THE NUMBERS ---------- */
  var D = {
    /* Robert's spending files, FY26: community school enrollment, and the online share */
    hero: { total: 122000, online: 36000, per: 250 },

    /* Fordham report (Lavertu, Oct 13, 2026): growth of brick-and-mortar charter students
       compared with similar students in nearby district schools, grades 4 to 8, in standard deviations */
    growth: [{ label: '2006-07', v: -0.05 }, { label: '2024-25', v: 0.06 }],

    /* Fordham report: share of studied charters with significantly lower growth than nearby district schools, 2024-25 */
    lower: [{ subj: 'English', pct: 26 }, { subj: 'Math', pct: 40 }],

    /* Fordham report: third grade reading proficiency, 2024-25 */
    third: [{ who: 'Charter school students', pct: 45, c: 'pale' }, { who: 'All Ohio students', pct: 61, c: 'blue' }],

    /* Fordham report and commentary: active charter sponsors */
    sponsors: [{ yr: '2013', n: 66 }, { yr: '2022', n: 19 }, { yr: '2026', n: 18 }],

    /* Fordham report: the 340 charters it started from, and the ones it studied */
    schools: [
      { k: 'Studied (brick-and-mortar)', n: 251, c: 'green' },
      { k: 'Dropout recovery, left out', n: 82, c: 'pale' },
      { k: 'Online, left out', n: 7, c: 'violet' }
    ],
    /* Robert's spending files, FY26 (each square is 500 students) */
    students: [
      { k: 'Brick-and-mortar schools', n: 86000, c: 'green' },
      { k: 'Online schools', n: 36000, c: 'violet' }
    ],

    /* CREDO at Stanford: days of learning a year compared with similar district students.
       ns: no statistically significant difference. 2014 study: 2007-08 to 2012-13 (press release).
       2019 study: 2013-14 to 2016-17 (full report, figures 3, 8, and 12a). */
    credo: [
      { g: 'All Ohio charters', s: '2014 study', r: -14, m: -43 },
      { g: 'All Ohio charters', s: '2019 study', r: 0, rns: true, m: -41 },
      { g: 'Brick-and-mortar charters', s: '2019 study', r: 24, m: 0, mns: true },
      { g: 'Online charters', s: '2019 study', r: -47, m: -136 },
      { g: 'Black students in poverty', s: '2019 study, vs. Black peers', r: 47, m: 0, mns: true }
    ],

    /* Robert's per-pupil spending files, FY26 */
    spend: [
      { k: 'Traditional districts', v: 17739, c: 'blue' },
      { k: 'Brick-and-mortar community schools', v: 16310, c: 'green' },
      { k: 'All community schools', v: 14655, c: 'pale' },
      { k: 'Online schools', v: 10720, c: 'violet' }
    ],

    /* Share of money and share of students. Dyer, Nov 13, 2026; Robert's spending files, FY26 */
    share: [
      { k: 'Dyer: the state\'s funding for schools', money: 12, students: 7, note: 'Rounded figures from Dyer\'s post' },
      { k: 'My data: all operating spending, FY26', money: 6.30, students: 7.55, note: 'Includes local property taxes' }
    ],

    /* How much less per pupil than traditional districts, in percent.
       Fordham: the gap for high-performing charters that qualified for the support fund (commentary, foreword).
       Robert's data: FY26 spending per pupil, whole sectors, statewide (computed from spend above). */
    gap: [
      { grp: 'Fordham: support fund charters', k: 'Before the fund', v: 30, c: 'orange', o: 0.45, about: true },
      { grp: 'Fordham: support fund charters', k: 'After the fund', v: 10, c: 'orange', about: true },
      { grp: 'My data: FY26 spending per pupil', k: 'Brick-and-mortar', from: 16310, c: 'green' },
      { grp: 'My data: FY26 spending per pupil', k: 'All community schools', from: 14655, c: 'pale' },
      { grp: 'My data: FY26 spending per pupil', k: 'Online schools', from: 10720, c: 'violet' }
    ],
    districtPP: 17739,

    /* Robert's spending files: share of community school spending. District administration is about 13%.
       Management company fees are counted as administration. */
    mix: {
      admin: [{ yr: 'FY13', v: 23.5 }, { yr: 'FY26', v: 27.9 }],
      instr: [{ yr: 'FY13', v: 56.9 }, { yr: 'FY26', v: 53.1 }],
      districtAdmin: 13
    },

    /* Fordham report: charters that qualified for the Quality Community School Support Fund, 2025-26 */
    fund: { qualified: 116, total: 348 },
    /* Dyer, Sep 25, 2026 (not yet checked): support fund dollars since 2019-20, in millions */
    dyerFund: { total: 473, csi: 29 },

    /* Robert's spending files: community schools that appear from 2012-13 to 2024-25, and those that closed (a minimum) */
    closures: { total: 534, closed: 188 },
    /* Robert's spending files: schools that opened in 2013-14 or later, share still open after 5 and 10 years */
    survival: [{ yr: 0, v: 100 }, { yr: 5, v: 76 }, { yr: 10, v: 64 }],
    /* Robert's spending files: students enrolled at a school during its final year */
    finalYear: [{ k: 'ECOT', n: 14300, c: 'red' }, { k: 'Other closing schools', n: 28700, c: 'pale' }]
  };

  /* the site's colors (style.css), used as chart marks */
  var C = {
    blue: '#75AADB', green: '#7FD18C', violet: '#B79CFF', amber: '#F0B95A', red: '#F2716F',
    orange: '#FA934E', teal: '#46D6D1', pale: '#C9D3E6', slate: '#5A6678', grid: '#232B36', empty: '#2A3340', bg: '#161B23'
  };

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 2. SHARED HELPERS ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag), k;
    for (k in attrs) { if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]); }
    if (parent) parent.appendChild(e);
    return e;
  }
  function t(parent, x, y, str, cls, anchor) {
    var e = s('text', { x: x, y: y, 'class': cls || 'lb', 'text-anchor': anchor || 'start' }, parent);
    e.textContent = str;
    return e;
  }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }
  function money(n) { return '$' + num(n); }
  function pct(n, d) { return (d ? n.toFixed(d) : String(n)) + '%'; }
  function svgFor(box, w, h, label) {
    box.innerHTML = '';
    return s('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, role: 'img', 'aria-label': label }, box);
  }
  /* a bar that grows from the left, square at the baseline and rounded (4px) at its data end */
  function hbar(g, x, y, w, h, fill, i) {
    var r = Math.min(4, w / 2, h / 2);
    var d = w <= 0 ? '' : 'M' + x + ',' + y + 'h' + (w - r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r + 'v' + (h - 2 * r) +
      'a' + r + ',' + r + ' 0 0 1 ' + (-r) + ',' + r + 'h' + (-(w - r)) + 'z';
    return s('path', { d: d, fill: fill, 'class': 'gr', style: '--i:' + (i || 0) }, g);
  }
  /* a bar that grows to the left from x (for values below zero) */
  function hbarL(g, x, y, w, h, fill, i) {
    var r = Math.min(4, w / 2, h / 2);
    var d = w <= 0 ? '' : 'M' + x + ',' + y + 'h' + (-(w - r)) + 'a' + r + ',' + r + ' 0 0 0 ' + (-r) + ',' + r + 'v' + (h - 2 * r) +
      'a' + r + ',' + r + ' 0 0 0 ' + r + ',' + r + 'h' + (w - r) + 'z';
    return s('path', { d: d, fill: fill, 'class': 'gr gl', style: '--i:' + (i || 0) }, g);
  }
  function tip(el, value, label) { el.setAttribute('data-tv', value); el.setAttribute('data-tl', label); return el; }

  /* one tooltip for the page: the value first, then what it is */
  var tipEl = document.createElement('div');
  tipEl.className = 'oc-tip';
  tipEl.setAttribute('aria-hidden', 'true');
  tipEl.innerHTML = '<b></b><span></span>';
  document.body.appendChild(tipEl);
  function showTip(el, x, y) {
    tipEl.firstChild.textContent = el.getAttribute('data-tv');
    tipEl.lastChild.textContent = el.getAttribute('data-tl');
    tipEl.classList.add('on');
    var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var left = Math.min(window.innerWidth - w - 10, Math.max(10, x + 14));
    var top = y - h - 12 < 70 ? y + 18 : y - h - 12;
    tipEl.style.transform = 'translate(' + left + 'px,' + top + 'px)';
  }
  function hideTip() { tipEl.classList.remove('on'); }
  document.addEventListener('pointermove', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-tv]') : null;
    if (el) showTip(el, e.clientX, e.clientY); else hideTip();
  }, { passive: true });
  document.addEventListener('focusin', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-tv]') : null;
    if (el) { var r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); } else hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });

  /* the numbers behind a chart, in a table under it ("Show the numbers") */
  function tableView(fig, head, rows) {
    var old = fig.querySelector('.oc-tv');
    if (old) old.remove();
    var det = document.createElement('details'); det.className = 'oc-tv';
    var sum = document.createElement('summary'); sum.textContent = 'Show the numbers'; det.appendChild(sum);
    var wrap = document.createElement('div'); wrap.className = 'oc-tv-wrap';
    var tb = document.createElement('table'), tr = document.createElement('tr');
    head.forEach(function (h) { var th = document.createElement('th'); th.textContent = h; tr.appendChild(th); });
    var thead = document.createElement('thead'); thead.appendChild(tr); tb.appendChild(thead);
    var body = document.createElement('tbody');
    rows.forEach(function (r) {
      var row = document.createElement('tr');
      r.forEach(function (c) { var td = document.createElement('td'); td.textContent = c; row.appendChild(td); });
      body.appendChild(row);
    });
    tb.appendChild(body); wrap.appendChild(tb); det.appendChild(wrap);
    var src = fig.querySelector('.oc-src');
    fig.insertBefore(det, src || null);
  }

  /* squares in rows: a unit chart. cells: [{n, c, label}], returns the height used */
  function units(g, x0, y0, width, cells, size, gap, startI) {
    var pitch = size + gap, cols = Math.max(1, Math.floor((width + gap) / pitch));
    var i = 0, k = startI || 0;
    cells.forEach(function (cell) {
      for (var j = 0; j < cell.n; j++) {
        var cx = x0 + (i % cols) * pitch, cy = y0 + Math.floor(i / cols) * pitch;
        var r = s('rect', { x: cx, y: cy, width: size, height: size, rx: Math.min(2, size / 4), fill: C[cell.c] || cell.c,
          'class': 'u', style: '--i:' + (k++) }, g);
        if (cell.tip) tip(r, cell.tip[0], cell.tip[1]);
        i++;
      }
    });
    var total = i, rows = Math.ceil(total / cols);
    return { h: rows * pitch - gap, cols: cols, rows: rows };
  }

  /* x positions for a linear scale */
  function lin(d0, d1, r0, r1) { return function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); }; }

  /* legend chips (HTML, above the plot) */
  function legend(fig, items, kind) {
    var old = fig.querySelector('.oc-legend');
    if (old) return;
    var el = document.createElement('div'); el.className = 'oc-legend';
    items.forEach(function (it) {
      var sp = document.createElement('span'), i = document.createElement('i');
      i.style.background = C[it.c] || it.c;
      if (kind === 'line') i.className = 'ln';
      if (kind === 'dot') i.className = 'dt';
      sp.appendChild(i); sp.appendChild(document.createTextNode(it.k));
      el.appendChild(sp);
    });
    var box = fig.querySelector('.oc-chart');
    fig.insertBefore(el, box);
  }

  /* ---------- 3. THE CHARTS ---------- */
  var CH = {};

  /* Charter students moved from behind to ahead (a dumbbell on one scale) */
  CH.growth = function (box, W, fig) {
    var H = 178, L = 18, R = W - 18, mid = 92;
    var x = lin(-0.1, 0.1, L, R);
    var svg = svgFor(box, W, H, 'Brick-and-mortar charter students grew 0.05 standard deviations less than similar district students in 2006-07, and 0.06 more in 2024-25.');
    var g = s('g', {}, svg);
    [-0.1, -0.05, 0, 0.05, 0.1].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: 34, y2: 140, stroke: v === 0 ? '#5A6678' : C.grid, 'stroke-width': 1 }, g);
      t(g, x(v), 160, (v > 0 ? '+' : '') + v.toFixed(2), 'tk', 'middle');
    });
    t(g, x(0), 24, 'Similar district students', 'lb mu', 'middle');
    t(g, L, 176, 'Behind', 'tk', 'start');
    t(g, R, 176, 'Ahead', 'tk', 'end');
    var a = D.growth[0], b = D.growth[1];
    s('line', { x1: x(a.v), x2: x(b.v), y1: mid, y2: mid, stroke: C.green, 'stroke-width': 2, 'stroke-opacity': 0.55, 'class': 'ln', pathLength: 1 }, g);
    var d1 = s('circle', { cx: x(a.v), cy: mid, r: 7, fill: C.bg, stroke: C.green, 'stroke-width': 2.5, 'class': 'dot', style: '--i:0' }, g);
    var d2 = s('circle', { cx: x(b.v), cy: mid, r: 7, fill: C.green, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:3' }, g);
    tip(d1, '0.05 SD behind', a.label + ', brick-and-mortar charter students');
    tip(d2, '0.06 SD ahead', b.label + ', about 25 to 35 extra days of learning a year');
    var narrow = W < 460;
    t(g, x(a.v), mid - 20, a.label, 'lb', 'middle');
    t(g, x(a.v), mid + 30, narrow ? '-0.05' : '0.05 behind', 'lb mu', 'middle');
    t(g, x(b.v), mid - 20, b.label, 'lb', 'middle');
    t(g, x(b.v), mid + 30, narrow ? '+0.06' : '0.06 ahead', 'lb mu', 'middle');
    tableView(fig, ['School year', 'Growth vs. similar district students (SD)'], D.growth.map(function (r) { return [r.label, r.v.toFixed(2)]; }));
  };

  /* Many charters still trail nearby district schools (two 10 x 10 waffles) */
  CH.lower = function (box, W, fig) {
    var side = W >= 420, pw = side ? (W - 24) / 2 : W;
    var cell = Math.min(15, Math.floor((Math.min(pw, 260) - 9 * 3) / 10)), gap = 3, grid = cell * 10 + gap * 9;
    var blockH = 58 + grid + 10;
    var H = side ? blockH : blockH * 2 + 20;
    var svg = svgFor(box, W, H, 'In 2024-25, 26% of the charters studied had lower growth than nearby district schools in English, and 40% in math.');
    D.lower.forEach(function (row, k) {
      var ox = side ? k * (pw + 24) : 0, oy = side ? 0 : k * (blockH + 20);
      var g = s('g', { transform: 'translate(' + ox + ',' + oy + ')' }, svg);
      t(g, 0, 34, row.pct + '%', 'big', 'start');
      t(g, 0, 52, row.subj, 'lb mu', 'start');
      var gg = s('g', { transform: 'translate(0,64)' }, g);
      for (var i = 0; i < 100; i++) {
        var on = i < row.pct;
        var r = s('rect', { x: (i % 10) * (cell + gap), y: Math.floor(i / 10) * (cell + gap), width: cell, height: cell, rx: 2,
          fill: on ? C.red : C.empty, 'class': 'u', style: '--i:' + (on ? i * 6 : 0) }, gg);
        if (on) tip(r, row.pct + '% of charters', 'Lower growth than nearby district schools in ' + row.subj.toLowerCase());
      }
    });
    tableView(fig, ['Subject', 'Share of studied charters with lower growth'], D.lower.map(function (r) { return [r.subj, pct(r.pct)]; }));
  };

  /* Third grade reading (two bars) */
  CH.third = function (box, W, fig) {
    var H = 150, L = 0, R = W - 46;
    var x = lin(0, 100, L, R);
    var svg = svgFor(box, W, H, 'Third grade reading proficiency in 2024-25: 45% of charter school students and 61% of all Ohio students.');
    var g = s('g', {}, svg);
    [0, 25, 50, 75, 100].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: 6, y2: 126, stroke: C.grid }, g);
      t(g, x(v), 146, v + '%', 'tk', v === 0 ? 'start' : 'middle');
    });
    D.third.forEach(function (r, i) {
      var y = 12 + i * 58;
      t(g, 0, y + 12, r.who, 'lb', 'start');
      var b = hbar(g, x(0), y + 22, x(r.pct) - x(0), 20, C[r.c], i);
      tip(b, pct(r.pct), r.who + ', reading at grade level');
      t(g, x(r.pct) + 8, y + 37, pct(r.pct), 'val', 'start');
    });
    tableView(fig, ['Group', 'Third graders reading at grade level, 2024-25'], D.third.map(function (r) { return [r.who, pct(r.pct)]; }));
  };

  /* Sponsors: one square per sponsor */
  CH.sponsors = function (box, W, fig) {
    var labW = W < 420 ? 44 : 52, size = W < 420 ? 8 : 11, gap = W < 420 ? 2 : 3, avail = W - labW - 34;
    var y = 4, rows = [];
    var svg = svgFor(box, W, 10, '');
    D.sponsors.forEach(function (r, i) {
      var g = s('g', {}, svg);
      t(g, 0, y + 12, r.yr, 'tk', 'start');
      var u = units(g, labW, y, avail, [{ n: r.n, c: 'pale', tip: [r.n + ' sponsors', 'Active charter sponsors, ' + r.yr] }], size, gap, i * 40);
      var lastRowW = ((r.n - 1) % u.cols + 1) * (size + gap);
      t(g, labW + lastRowW + 6, y + u.h - 1, String(r.n), 'val', 'start');
      rows.push(u);
      y += u.h + 22;
    });
    var H = y - 14;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
    svg.setAttribute('aria-label', 'Active charter sponsors: 66 in 2013, 19 in 2022, and 18 in 2026.');
    tableView(fig, ['Year', 'Active sponsors'], D.sponsors.map(function (r) { return [r.yr, String(r.n)]; }));
  };

  /* Who the study left out: schools and students, side by side */
  CH.leftout = function (box, W, fig) {
    legend(fig, [{ k: 'Brick-and-mortar', c: 'green' }, { k: 'Dropout recovery', c: 'pale' }, { k: 'Online', c: 'violet' }]);
    var side = W >= 720, pw = side ? (W - 48) / 2 : W;
    var size = W < 420 ? 7 : 10, gap = W < 420 ? 2 : 3;
    var svg = svgFor(box, W, 10, '');
    var studentsPer = 500;
    var panels = [
      { h: '340 charter schools', sub: 'Fordham\'s count, 2024-25', cells: D.schools.map(function (r) {
        return { n: r.n, c: r.c, tip: [num(r.n) + ' schools', r.k] };
      }) },
      { h: '122,000 students', sub: 'FY26 (each square is 500 students)', cells: D.students.map(function (r) {
        return { n: Math.round(r.n / studentsPer), c: r.c, tip: [num(r.n) + ' students', r.k] };
      }) }
    ];
    var hs = [];
    panels.forEach(function (p, k) {
      var ox = side ? k * (pw + 48) : 0;
      var g = s('g', { 'data-panel': k }, svg);
      t(g, 0, 18, p.h, 'hd', 'start');
      t(g, 0, 38, p.sub, 'tk', 'start');
      var u = units(g, 0, 52, pw, p.cells, size, gap, 0);
      p.u = u; p.g = g; p.ox = ox;
      hs.push(52 + u.h);
    });
    /* the call-out numbers under each panel */
    var schoolsOnline = D.schools[2].n, schoolsAll = D.schools.reduce(function (a, r) { return a + r.n; }, 0);
    var stuOnline = D.students[1].n, stuAll = D.students[0].n + D.students[1].n;
    var notes = [
      [num(D.schools[0].n) + ' studied', num(D.schools[1].n) + ' dropout recovery', schoolsOnline + ' online (' + Math.round(schoolsOnline / schoolsAll * 100) + '%)'],
      [num(D.students[0].n) + ' brick-and-mortar', num(stuOnline) + ' online (' + Math.round(stuOnline / stuAll * 100) + '%)']
    ];
    var y = 0;
    panels.forEach(function (p, k) {
      var top = side ? Math.max(hs[0], hs[1]) : (k === 0 ? 0 : y);
      if (!side && k === 1) p.g.setAttribute('transform', 'translate(0,' + top + ')');
      if (side) p.g.setAttribute('transform', 'translate(' + p.ox + ',0)');
      var base = side ? hs[k] : hs[k];
      notes[k].forEach(function (n, i) { t(p.g, 0, base + 22 + i * 18, n, i === notes[k].length - 1 ? 'lb' : 'lb mu', 'start'); });
      var endY = base + 22 + (notes[k].length - 1) * 18 + 8;
      if (!side && k === 0) y = endY + 30;
      p.end = side ? endY : top + endY;
    });
    var H = Math.max(panels[0].end, panels[1].end) + 4;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
    svg.setAttribute('aria-label', 'Of 340 charter schools, Fordham studied 251 and left out 82 dropout recovery schools and 7 online schools. The online schools are 2% of the schools but enroll 36,000 of 122,000 community school students, about 30%.');
    tableView(fig, ['Group', 'Count', 'Share'],
      D.schools.map(function (r) { return ['Schools: ' + r.k, num(r.n), Math.round(r.n / schoolsAll * 100) + '%']; })
        .concat(D.students.map(function (r) { return ['Students: ' + r.k, num(r.n), Math.round(r.n / stuAll * 100) + '%']; })));
  };

  /* CREDO: days of learning, reading and math, on one diverging scale */
  CH.credo = function (box, W, fig) {
    legend(fig, [{ k: 'Reading', c: 'teal' }, { k: 'Math', c: 'amber' }]);
    var narrow = W < 640, labW = narrow ? 0 : 232, rowH = narrow ? 76 : 58, top = 26;
    var L = labW + (narrow ? 34 : 40), R = W - 44;
    var x = lin(-140, 60, L, R);
    var H = top + D.credo.length * rowH + 30;
    var svg = svgFor(box, W, H, 'CREDO days of learning compared with similar district students. 2014 study, all charters: reading minus 14, math minus 43. 2019 study, all charters: reading no clear difference, math minus 41. Brick-and-mortar: reading plus 24, math no clear difference. Online: reading minus 47, math minus 136. Black students in poverty: reading plus 47, math no clear difference.');
    var g = s('g', {}, svg);
    [-120, -80, -40, 0, 40].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: top - 6, y2: H - 26, stroke: v === 0 ? '#5A6678' : C.grid }, g);
      t(g, x(v), H - 8, (v > 0 ? '+' : '') + v, 'tk', 'middle');
    });
    t(g, x(0), 12, 'Similar district students', 'tk', 'middle');
    D.credo.forEach(function (r, i) {
      var y0 = top + i * rowH;
      var by = narrow ? y0 + 36 : y0 + 10;
      if (narrow) {
        t(g, 0, y0 + 14, r.g, 'lb', 'start');
        t(g, 0, y0 + 30, r.s, 'tk', 'start');
      } else {
        t(g, 0, y0 + 20, r.g, 'lb', 'start');
        t(g, 0, y0 + 37, r.s, 'tk', 'start');
      }
      [['r', 'rns', C.teal, 'Reading'], ['m', 'mns', C.amber, 'Math']].forEach(function (kk, j) {
        var v = r[kk[0]], ns = r[kk[1]], yy = by + j * 15, el;
        if (ns) {
          el = s('rect', { x: x(0) - 1, y: yy, width: 2, height: 13, fill: kk[2], 'class': 'dot', style: '--i:' + (i * 2 + j) }, g);
          s('rect', { x: x(0) - 10, y: yy - 2, width: 20, height: 17, fill: 'transparent' }, g);
          t(g, x(0) + 7, yy + 11, W - x(0) > 150 ? 'no clear difference' : 'no difference', 'tk', 'start');
          tip(el, 'No clear difference', kk[3] + ', ' + r.g + ' (' + r.s + ')');
        } else if (v === 0) {
          el = s('rect', { x: x(0) - 1, y: yy, width: 2, height: 13, fill: kk[2], 'class': 'dot' }, g);
        } else {
          el = v > 0 ? hbar(g, x(0), yy, x(v) - x(0), 13, kk[2], i * 2 + j) : hbarL(g, x(0), yy, x(0) - x(v), 13, kk[2], i * 2 + j);
          t(g, v > 0 ? x(v) + 6 : x(v) - 6, yy + 11, (v > 0 ? '+' : '') + v, 'val sm', v > 0 ? 'start' : 'end');
          tip(el, (v > 0 ? '+' : '') + v + ' days', kk[3] + ', ' + r.g + ' (' + r.s + ')');
        }
      });
    });
    tableView(fig, ['Group', 'Study', 'Reading (days)', 'Math (days)'], D.credo.map(function (r) {
      return [r.g, r.s, r.rns ? 'No clear difference' : String(r.r), r.mns ? 'No clear difference' : String(r.m)];
    }));
  };

  /* Spending per pupil, FY26 */
  CH.spend = function (box, W, fig) {
    var rowH = 54, H = D.spend.length * rowH + 28, R = W - 72;
    var x = lin(0, 20000, 0, R);
    var svg = svgFor(box, W, H, 'Spending per pupil in FY26: traditional districts $17,739, brick-and-mortar community schools $16,310, all community schools $14,655, online schools $10,720.');
    var g = s('g', {}, svg);
    [0, 5000, 10000, 15000, 20000].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: 4, y2: H - 24, stroke: C.grid }, g);
      t(g, x(v), H - 6, v ? '$' + v / 1000 + 'K' : '$0', 'tk', v === 0 ? 'start' : 'middle');
    });
    D.spend.forEach(function (r, i) {
      var y = 8 + i * rowH;
      t(g, 0, y + 12, r.k, 'lb', 'start');
      var b = hbar(g, 0, y + 20, x(r.v), 20, C[r.c], i);
      tip(b, money(r.v), r.k + ', spending per pupil, FY26');
      t(g, x(r.v) + 8, y + 35, money(r.v), 'val', 'start');
    });
    tableView(fig, ['Sector', 'Spending per pupil, FY26'], D.spend.map(function (r) { return [r.k, money(r.v)]; }));
  };

  /* Share of money vs. share of students: which money you count flips the story */
  CH.share = function (box, W, fig) {
    legend(fig, [{ k: 'Share of money', c: 'amber' }, { k: 'Share of students', c: 'pale' }], 'dot');
    var rowH = 74, H = D.share.length * rowH + 26, L = 14, R = W - 14;
    var x = lin(0, 14, L, R);
    var svg = svgFor(box, W, H, 'Dyer: charter students are 7% of students and receive 12% of the state\'s funding for schools. My data, all operating spending in FY26: community schools had 6.30% of spending and 7.55% of students.');
    var g = s('g', {}, svg);
    [0, 2, 4, 6, 8, 10, 12, 14].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: 4, y2: H - 22, stroke: C.grid }, g);
      t(g, x(v), H - 4, v + '%', 'tk', v === 0 ? 'start' : v === 14 ? 'end' : 'middle');
    });
    D.share.forEach(function (r, i) {
      var y = 10 + i * rowH, cy = y + 36;
      t(g, 0, y + 10, r.k, 'lb', 'start');
      s('line', { x1: x(Math.min(r.money, r.students)), x2: x(Math.max(r.money, r.students)), y1: cy, y2: cy, stroke: '#5A6678', 'stroke-width': 2 }, g);
      var dm = s('circle', { cx: x(r.money), cy: cy, r: 7, fill: C.amber, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:' + (i * 2 + 1) }, g);
      var ds = s('circle', { cx: x(r.students), cy: cy, r: 7, fill: C.pale, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:' + (i * 2) }, g);
      var dec = r.money % 1 ? 2 : 0;
      tip(dm, pct(r.money, dec), 'Share of money. ' + r.note);
      tip(ds, pct(r.students, dec), 'Share of students');
      var moneyRight = r.money > r.students;
      t(g, x(r.money) + (moneyRight ? 12 : -12), cy + 5, pct(r.money, dec), 'val', moneyRight ? 'start' : 'end');
      t(g, x(r.students) + (moneyRight ? -12 : 12), cy + 5, pct(r.students, dec), 'lb mu', moneyRight ? 'end' : 'start');
    });
    tableView(fig, ['Measure', 'Share of money', 'Share of students'], D.share.map(function (r) {
      var dec = r.money % 1 ? 2 : 0; return [r.k, pct(r.money, dec), pct(r.students, dec)];
    }));
  };

  /* The funding gap depends on the comparison */
  CH.gap = function (box, W, fig) {
    var rows = D.gap.map(function (r) {
      var v = r.v !== undefined ? r.v : (D.districtPP - r.from) / D.districtPP * 100;
      return { grp: r.grp, k: r.k, v: v, c: r.c, o: r.o || 1, about: r.about };
    });
    var R = W - 96, x = lin(0, 45, 0, R);
    var y = 4, items = [], last = '';
    rows.forEach(function (r) {
      if (r.grp !== last) { if (last) y += 16; items.push({ head: r.grp, y: y + 14 }); y += 28; last = r.grp; }
      items.push({ r: r, y: y }); y += 46;
    });
    var H = y + 22;
    var svg = svgFor(box, W, H, 'How much less per pupil than traditional districts. Fordham, support fund charters: about 30% before the fund and about 10% after. My FY26 spending data: brick-and-mortar community schools 8% less, all community schools 17% less, online schools 40% less.');
    var g = s('g', {}, svg);
    [0, 10, 20, 30, 40].forEach(function (v) {
      s('line', { x1: x(v), x2: x(v), y1: 4, y2: H - 20, stroke: C.grid }, g);
      t(g, x(v), H - 4, v + '%', 'tk', v === 0 ? 'start' : 'middle');
    });
    items.forEach(function (it, i) {
      if (it.head) { t(g, 0, it.y, it.head, 'hd sm', 'start'); return; }
      var r = it.r;
      t(g, 0, it.y + 12, r.k, 'lb mu', 'start');
      var b = hbar(g, 0, it.y + 19, x(r.v), 16, C[r.c], i);
      if (r.o < 1) { b.setAttribute('fill-opacity', 0.14); b.setAttribute('stroke', C[r.c]); b.setAttribute('stroke-width', 1.5); }
      var label = (r.about ? 'about ' : '') + Math.round(r.v) + '%';
      tip(b, label + ' less', r.grp + ': ' + r.k);
      t(g, x(r.v) + 8, it.y + 32, label, 'val', 'start');
    });
    tableView(fig, ['Comparison', 'Group', 'Less per pupil than districts'], rows.map(function (r) {
      return [r.grp, r.k, (r.about ? 'about ' : '') + (r.about ? Math.round(r.v) : r.v.toFixed(1)) + '%'];
    }));
  };

  /* Where community school money goes: two small multiples on one scale */
  CH.mix = function (box, W, fig) {
    var side = W >= 440, pw = side ? (W - 32) / 2 : W, ph = side ? 220 : 180;
    var H = side ? ph + 10 : ph * 2 + 40;
    var svg = svgFor(box, W, H, 'Share of community school spending. Administration rose from 23.5% in FY13 to 27.9% in FY26; districts spend about 13% on administration. Instruction fell from 56.9% to 53.1%.');
    var panels = [
      { h: 'Administration', pts: D.mix.admin, ref: D.mix.districtAdmin },
      { h: 'Instruction', pts: D.mix.instr }
    ];
    panels.forEach(function (p, k) {
      var ox = side ? k * (pw + 32) : 0, oy = side ? 0 : k * (ph + 40);
      var g = s('g', { transform: 'translate(' + ox + ',' + oy + ')' }, svg);
      var L = 34, Rr = pw - 30, T = 34, B = ph - 28;
      var x = lin(0, p.pts.length - 1, L + 16, Rr), y = lin(0, 70, B, T);
      t(g, 0, 14, p.h, 'hd', 'start');
      [0, 20, 40, 60].forEach(function (v) {
        s('line', { x1: L, x2: pw - 4, y1: y(v), y2: y(v), stroke: C.grid }, g);
        t(g, L - 8, y(v) + 4, v + '%', 'tk', 'end');
      });
      p.pts.forEach(function (pt, i) { t(g, x(i), B + 22, pt.yr, 'tk', 'middle'); });
      var d = p.pts.map(function (pt, i) { return (i ? 'L' : 'M') + x(i) + ',' + y(pt.v); }).join('');
      s('path', { d: d, fill: 'none', stroke: C.pale, 'stroke-width': 2, 'stroke-linecap': 'round', 'class': 'ln', pathLength: 1 }, g);
      p.pts.forEach(function (pt, i) {
        var c = s('circle', { cx: x(i), cy: y(pt.v), r: 5, fill: C.pale, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:' + (i * 3) }, g);
        tip(c, pct(pt.v, 1), p.h + ', share of community school spending, ' + pt.yr);
        t(g, x(i), y(pt.v) - 13, pct(pt.v, 1), i === p.pts.length - 1 ? 'val' : 'lb mu', 'middle');
      });
      if (p.ref) {
        var last = p.pts.length - 1;
        var rc = s('circle', { cx: x(last), cy: y(p.ref), r: 5, fill: C.blue, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:8' }, g);
        tip(rc, 'About ' + p.ref + '%', 'Traditional districts, share spent on administration');
        t(g, x(last) - 12, y(p.ref) + 4, 'Districts, about ' + p.ref + '%', 'lb mu', 'end');
      }
    });
    var rows = [];
    D.mix.admin.forEach(function (r, i) { rows.push([r.yr, pct(r.v, 1), pct(D.mix.instr[i].v, 1)]); });
    rows.push(['Districts (no year given)', 'about ' + D.mix.districtAdmin + '%', 'not in these files']);
    tableView(fig, ['Year', 'Administration', 'Instruction'], rows);
  };

  /* The support fund: 116 of 348 charters qualified */
  CH.fund = function (box, W, fig) {
    var size = W < 420 ? 8 : 11, gap = W < 420 ? 2 : 3;
    var svg = svgFor(box, W, 10, 'In 2025-26, 116 of 348 charters qualified for the Quality Community School Support Fund.');
    var g = s('g', {}, svg);
    var u = units(g, 0, 0, W, [
      { n: D.fund.qualified, c: 'orange', tip: [D.fund.qualified + ' charters', 'Qualified for the support fund, 2025-26'] },
      { n: D.fund.total - D.fund.qualified, c: C.empty, tip: [(D.fund.total - D.fund.qualified) + ' charters', 'Did not qualify, 2025-26'] }
    ], size, gap, 0);
    t(g, 0, u.h + 24, D.fund.qualified + ' of ' + D.fund.total + ' charters qualified (' + Math.round(D.fund.qualified / D.fund.total * 100) + '%)', 'lb', 'start');
    var H = u.h + 32;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
    tableView(fig, ['Group', 'Charters, 2025-26'], [['Qualified for the support fund', String(D.fund.qualified)], ['Did not qualify', String(D.fund.total - D.fund.qualified)], ['All charters', String(D.fund.total)]]);
  };

  /* A tall segmented bar: one whole split into parts, labels inside where they fit */
  function segBar(box, W, fig, parts, unit, label, tableHead) {
    var total = parts.reduce(function (a, p) { return a + p.n; }, 0);
    var H = 74, x = 0;
    var svg = svgFor(box, W, H, label);
    var g = s('g', {}, svg);
    parts.forEach(function (p, i) {
      var w = p.n / total * W - (i < parts.length - 1 ? 2 : 0);
      var r = s('rect', { x: x, y: 6, width: Math.max(1, w), height: 28, rx: 4, fill: C[p.c] || p.c, 'class': 'gr', style: '--i:' + i }, g);
      tip(r, unit(p.n), p.k + ' (' + Math.round(p.n / total * 100) + '%)');
      var str = unit(p.n), fits = w > str.length * 8 + 16;
      if (fits) t(g, x + 10, 25, str, p.c === C.empty ? 'in lt' : 'in', 'start');
      t(g, x, 58, fits ? p.k : p.k + ': ' + str, 'lb mu', 'start');
      x += w + 2;
    });
    /* the last part's name sits at the bar's right end, or on its own line when the names would touch */
    var names = [].slice.call(g.querySelectorAll('text.lb')), lastLab = names[names.length - 1];
    if (parts.length > 1) {
      lastLab.setAttribute('x', W); lastLab.setAttribute('text-anchor', 'end');
      var used = names.reduce(function (a, n) { return a + n.getComputedTextLength(); }, 0);
      if (used + 24 > W) {
        lastLab.setAttribute('y', 78);
        svg.setAttribute('viewBox', '0 0 ' + W + ' 86'); svg.setAttribute('height', 86);
      }
    }
    tableView(fig, tableHead, parts.map(function (p) { return [p.k, unit(p.n), Math.round(p.n / total * 100) + '%']; }).concat([['Total', unit(total), '100%']]));
  }

  CH.dyerfund = function (box, W, fig) {
    segBar(box, W, fig, [
      { k: 'On the lowest-performing list', n: D.dyerFund.csi, c: 'red' },
      { k: 'Other charters', n: D.dyerFund.total - D.dyerFund.csi, c: C.empty }
    ], function (n) { return '$' + n + ' million'; },
    'Dyer reports $473 million in support fund money since 2019-20, with about $29 million going to charters on the state\'s lowest-performing list.',
    ['Recipients (Dyer\'s figures)', 'Amount', 'Share']);
  };

  CH.finalyear = function (box, W, fig) {
    segBar(box, W, fig, D.finalYear, function (n) { return num(n); },
      'About 43,000 students were enrolled at a community school during its final year, including about 14,300 at ECOT.',
      ['School', 'Students in the final year', 'Share']);
  };

  /* Closures: one square per community school */
  CH.closures = function (box, W, fig) {
    legend(fig, [{ k: 'Closed by 2024-25', c: 'red' }, { k: 'Still open', c: 'slate' }]);
    var size = W < 420 ? 8 : 11, gap = W < 420 ? 2 : 3;
    var svg = svgFor(box, W, 10, 'Of 534 community schools that appear from 2012-13 to 2024-25, at least 188 closed.');
    var g = s('g', {}, svg);
    var open = D.closures.total - D.closures.closed;
    var u = units(g, 0, 0, W, [
      { n: D.closures.closed, c: 'red', tip: [D.closures.closed + ' schools', 'Closed between 2012-13 and 2024-25 (at least)'] },
      { n: open, c: 'slate', tip: [open + ' schools', 'Still open in 2024-25'] }
    ], size, gap, 0);
    t(g, 0, u.h + 24, D.closures.closed + ' of ' + D.closures.total + ' closed (' + Math.round(D.closures.closed / D.closures.total * 100) + '%)', 'lb', 'start');
    var H = u.h + 32;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
    tableView(fig, ['Status', 'Community schools'], [['Closed, 2012-13 to 2024-25 (at least)', String(D.closures.closed)], ['Still open in 2024-25', String(open)], ['All', String(D.closures.total)]]);
  };

  /* How long new schools last */
  CH.survival = function (box, W, fig) {
    var H = 230, L = 44, R = W - 30, T = 22, B = H - 34;
    var x = lin(0, 10, L + 6, R), y = lin(0, 100, B, T);
    var svg = svgFor(box, W, H, 'Of community schools that opened in 2013-14 or later, 76% were still open after five years and 64% after ten.');
    var g = s('g', {}, svg);
    [0, 25, 50, 75, 100].forEach(function (v) {
      s('line', { x1: L, x2: R + 10, y1: y(v), y2: y(v), stroke: C.grid }, g);
      t(g, L - 8, y(v) + 4, v + '%', 'tk', 'end');
    });
    [[0, 'Opened'], [5, '5 years'], [10, '10 years']].forEach(function (p, i) { t(g, x(p[0]), B + 22, p[1], 'tk', i === 0 ? 'start' : i === 2 ? 'end' : 'middle'); });
    var pts = D.survival;
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(p.yr) + ',' + y(p.v); }).join('');
    s('path', { d: line + 'L' + x(pts[pts.length - 1].yr) + ',' + y(0) + 'L' + x(pts[0].yr) + ',' + y(0) + 'Z', fill: C.pale, 'fill-opacity': 0.08, 'class': 'dot' }, g);
    s('path', { d: line, fill: 'none', stroke: C.pale, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'ln', pathLength: 1 }, g);
    pts.forEach(function (p, i) {
      var c = s('circle', { cx: x(p.yr), cy: y(p.v), r: 5, fill: C.pale, stroke: C.bg, 'stroke-width': 2, 'class': 'dot', style: '--i:' + (i * 3) }, g);
      s('circle', { cx: x(p.yr), cy: y(p.v), r: 13, fill: 'transparent' }, g);
      tip(c, pct(p.v), i === 0 ? 'Every school starts open' : 'Still open ' + p.yr + ' years after opening');
      if (i > 0) t(g, x(p.yr) + (i === pts.length - 1 ? -8 : 0), y(p.v) - 14, pct(p.v), i === pts.length - 1 ? 'val' : 'lb', i === pts.length - 1 ? 'end' : 'middle');
    });
    tableView(fig, ['Years after opening', 'Share still open'], pts.map(function (p) { return [String(p.yr), pct(p.v)]; }));
  };

  /* draw every chart now, again when its box changes width, and animate it in once */
  var boxes = [].slice.call(document.querySelectorAll('.oc-chart[data-chart]'));
  function draw(box) {
    var name = box.getAttribute('data-chart'), fn = CH[name];
    if (!fn) return;
    var W = Math.floor(box.clientWidth);
    if (!W || W === box._w) return;
    box._w = W;
    fn(box, W, box.closest('figure'));
  }
  boxes.forEach(draw);
  var rt = null;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { boxes.forEach(draw); }, 150); });
  if (reduce || !('IntersectionObserver' in window)) {
    boxes.forEach(function (b) { b.classList.add('on'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } });
    }, { threshold: 0.3 });
    boxes.forEach(function (b) { io.observe(b); });
  }

  /* the caveat trail fills in column by column as it scrolls into view */
  var trail = document.querySelector('.oc-trail');
  if (trail) {
    if (reduce || !('IntersectionObserver' in window)) trail.classList.add('on');
    else {
      var io2 = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { trail.classList.add('on'); io2.disconnect(); } });
      }, { threshold: 0.25 });
      io2.observe(trail);
    }
  }

  /* the scorecard filter: everyone, or one messenger at a time */
  var sc = document.querySelector('.oc-score');
  if (sc) {
    var btns = [].slice.call(document.querySelectorAll('.oc-filter button'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        sc.setAttribute('data-who', b.getAttribute('data-who'));
      });
    });
  }

  /* ---------- 4. THE OPENING DOT FIELD ----------
     Each dot is 250 of the 122,000 community school students (FY26). The dots drift in a cloud,
     gather into one block, and then the online school students (violet) pull away and sink back:
     the students the study behind the headline left out. Leans a little with the mouse. */
  (function hero() {
    var box = document.getElementById('ocHero');
    if (!box) return;
    var cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
    var labBM = box.querySelector('[data-lab="bm"]'), labON = box.querySelector('[data-lab="on"]');
    var nOn = Math.round(D.hero.online / D.hero.per), nBM = Math.round((D.hero.total - D.hero.online) / D.hero.per);
    var dots = [], W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), geo = null;
    var seed = 7, rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    var ease = function (v) { v = Math.max(0, Math.min(1, v)); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
    var mix = function (a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    var PALE = [201, 211, 230], GREEN = [127, 209, 140], VIOLET = [183, 156, 255];

    function layout() {
      W = box.clientWidth;
      box.classList.toggle('lab-stack', W < 600);   /* phones: labels under the field */
      H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var rows = W < 560 ? 18 : W < 900 ? 14 : 12;
      var cBM = Math.ceil(nBM / rows), cON = Math.ceil(nOn / rows), gapC = W < 560 ? 3 : 4.5;
      var cols = cBM + gapC + cON;
      var sp = Math.min(W * 0.9 / cols, H * 0.62 / rows);
      var x0 = -cols * sp / 2, y0 = -rows * sp / 2 - (W < 600 ? 0 : H * 0.04);
      geo = { rows: rows, sp: sp, x0: x0, y0: y0, cBM: cBM, cON: cON, gapC: gapC };
      seed = 7;
      dots = [];
      for (var i = 0; i < nBM + nOn; i++) {
        var on = i >= nBM, j = on ? i - nBM : i;
        var colJ = Math.floor(i / rows), rowJ = i % rows;               /* one block, all together */
        var colS = on ? cBM + gapC + Math.floor(j / rows) : colJ;       /* split: online moves right */
        var rowS = on ? j % rows : rowJ;
        var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        dots.push({
          on: on,
          sx: Math.cos(a) * rr * W * 0.55, sy: (rnd() - 0.5) * H * 0.9, sz: (rnd() - 0.4) * 900,
          jx: x0 + colJ * sp, jy: y0 + rowJ * sp,
          gx: x0 + colS * sp, gy: y0 + rowS * sp, gz: on ? 120 : 0,
          d1: (colJ / cols) * 0.55 + rnd() * 0.3,
          d2: on ? (Math.floor(j / rows) / cON) * 0.35 + rnd() * 0.12 : 0,
          ph: rnd() * Math.PI * 2, sp0: 0.6 + rnd() * 0.6
        });
      }
    }

    var lean = { x: 0, y: 0, tx: 0, ty: 0 }, t0 = null, raf = null, visible = true, settled = false;
    function project(x, y, z) {
      var ry = lean.x * 0.2, rx = -0.22 + lean.y * 0.12;
      var cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      var y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      var f = 1100, k = f / (f + z2);
      return { x: W / 2 + x1 * k, y: H / 2 + y1 * k, k: k, z: z2 };
    }

    function frame(now) {
      if (t0 === null) t0 = now;
      var tt = reduce ? 99 : (now - t0) / 1000;
      lean.x += (lean.tx - lean.x) * 0.05; lean.y += (lean.ty - lean.y) * 0.05;
      ctx.clearRect(0, 0, W, H);
      var split = ease((tt - 2.4) / 0.9), r0 = Math.max(1.6, geo.sp * 0.3), list = [];
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        var p1 = ease((tt - 0.25 - d.d1) / 1.5);
        var p2 = d.on ? ease((tt - 2.5 - d.d2) / 1.1) : 0;
        var drift = reduce ? 0 : Math.sin(tt * d.sp0 + d.ph);
        var cx0 = d.sx + drift * 14 * (1 - p1), cy0 = d.sy + Math.cos(tt * 0.5 + d.ph) * 10 * (1 - p1);
        var bx = cx0 + (d.jx - cx0) * p1, by = cy0 + (d.jy - cy0) * p1, bz = d.sz * (1 - p1);
        var x = bx + (d.gx - d.jx) * p2, y = by + (d.gy - d.jy) * p2 + Math.sin(p2 * Math.PI) * -geo.sp * 1.2, z = bz + d.gz * p2;
        if (!reduce && p1 >= 1) z += drift * 6;
        var pr = project(x, y, z);
        var col = d.on ? mix(PALE, VIOLET, p2) : mix(PALE, GREEN, split);
        var alpha = (0.28 + 0.5 * p1 + (d.on ? 0.18 * p2 : 0.22 * split)) * Math.min(1, pr.k * pr.k);
        list.push({ x: pr.x, y: pr.y, z: pr.z, r: r0 * pr.k, c: col, a: Math.min(1, alpha) });
      }
      list.sort(function (a, b) { return b.z - a.z; });
      for (var n = 0; n < list.length; n++) {
        var q = list[n];
        ctx.fillStyle = 'rgba(' + (q.c[0] | 0) + ',' + (q.c[1] | 0) + ',' + (q.c[2] | 0) + ',' + q.a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
      }
      placeLabels();
      if (tt > 3.3) box.classList.add('lab-on');
      if (tt > 4.6) settled = true;
      raf = null;
      if (!reduce && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    /* the two labels sit under their blocks, and move with them */
    function placeLabels() {
      if (W < 600) { labBM.style.transform = labON.style.transform = labBM.style.maxWidth = ''; return; }
      var g = geo, bottom = g.y0 + g.rows * g.sp + g.sp * 0.6;
      var a = project(g.x0 - g.sp * 0.3, bottom, 0);
      var bLeft = project(g.x0 + (g.cBM + g.gapC) * g.sp - g.sp * 0.3, bottom, 120);
      var bRight = project(g.x0 + (g.cBM + g.gapC + g.cON) * g.sp, bottom, 120);
      var aRight = project(g.x0 + g.cBM * g.sp, bottom, 0);
      labBM.style.maxWidth = Math.max(140, aRight.x - a.x - 16) + 'px';
      labBM.style.transform = 'translate(' + a.x.toFixed(1) + 'px,' + a.y.toFixed(1) + 'px)';
      var lw = labON.offsetWidth, lx = Math.min(W - lw - 2, Math.max(bLeft.x, bRight.x - lw));
      labON.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + bLeft.y.toFixed(1) + 'px)';
    }

    function start() { if (!raf && !reduce) raf = requestAnimationFrame(frame); }
    layout();
    if (reduce) { box.classList.add('lab-on'); frame(performance.now()); }
    else start();

    var rt2 = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt2);
      rt2 = setTimeout(function () { if (box.clientWidth !== W) { layout(); if (reduce) frame(performance.now()); else start(); } }, 120);
    });
    if (!reduce) {
      box.addEventListener('pointermove', function (e) {
        var r = box.getBoundingClientRect();
        lean.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        lean.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      });
      box.addEventListener('pointerleave', function () { lean.tx = 0; lean.ty = 0; });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); }).observe(box);
      }
      document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
    }
  })();
})();
