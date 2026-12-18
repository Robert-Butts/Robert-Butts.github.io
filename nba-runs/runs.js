/* ============================================================
   NBA SCORING RUNS WORKING PAPER (nba-runs/runs.js)

   1. settings and helpers
   2. figures 1 to 10 and tables 1 to 3 (from data/story-2025-26.json)
   3. figure 2, the rules at work (runs counted live in the browser)
   4. appendix A, every team (from data/2025-26.json)
   5. CSV downloads

   No libraries. Every chart is plain SVG, drawn at the width of its
   box and drawn again when the page is resized.
   ============================================================ */
(function () {
  'use strict';

  /* ---- 1. settings and helpers ----------------------------- */
  var SEASON = '2025-26';
  var C = { ink: '#E8EDF4', body: '#C9D2DD', cap: '#8B97A7', faint: '#5C6878', grid: 'rgba(255,255,255,.07)', axis: '#8B97A7',
            made: '#75AADB', given: '#8B97A7', timeout: '#F0B95A', bg: '#0E1116' };
  var SIZES = ['6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16+'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var $ = function (id) { return document.getElementById(id); };
  var MINUS = '\u2212';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function fx(v, d) {                       // fixed decimals, rounding half away from zero, with a true minus sign
    var p = Math.pow(10, d), r = Math.round(Math.abs(v) * p + 1e-9) / p;
    var s = r.toFixed(d);
    return (v < 0 && r > 0 ? MINUS : '') + s;
  }
  function sg(v, d) { var s = fx(v, d); return (v > 0 && +s.replace(MINUS, '-') !== 0 ? '+' : '') + s; }
  function pct(v) { return Math.round(v * 100) + '%'; }
  function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function qOf(t) { return t < 2880 ? Math.min(4, Math.floor(t / 720) + 1) : 5 + Math.floor((t - 2880) / 300); }
  function qStart(p) { return p <= 4 ? (p - 1) * 720 : 2880 + (p - 5) * 300; }
  function qLen(p) { return p <= 4 ? 720 : 300; }
  function qLabel(p) { return p <= 4 ? 'Q' + p : (p === 5 ? 'OT' : (p - 4) + 'OT'); }
  function clockAt(t) { var p = qOf(t); if (t === qStart(p) && t > 0) { p -= 1; } return qLabel(p) + ' ' + mmss(qLen(p) - (t - qStart(p))); }
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function ticks(a, b, n) {
    var step = niceStep((b - a) / n), out = [];
    for (var v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) out.push(Math.round(v / step) * step + 0);
    return out;
  }
  function tickText(v, d) { return fx(v, d === undefined ? (Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1) : d); }
  function niceDate(iso) { var p = iso.split('-'); return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; }

  /* A box that redraws when its width changes. */
  var boxes = [];
  function chart(id, draw) {
    var el = $(id); if (!el) return null;
    var c = { el: el, draw: draw, w: 0 };
    c.run = function (force) {
      var w = el.clientWidth; if (!w || (!force && w === c.w)) return;
      c.w = w; try { draw(el, w); } catch (e) { el.innerHTML = '<p class="rp-readout">This figure could not be drawn.</p>'; if (window.console) console.error(e); }
    };
    boxes.push(c); c.run(true);
    return c;
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () { boxes.forEach(function (c) { c.run(false); }); }).observe(document.querySelector('.rp-col'));
  } else {
    window.addEventListener('resize', function () { boxes.forEach(function (c) { c.run(false); }); });
  }

  /* One tooltip per figure. */
  function tip(el) {
    var wrap = el.parentNode, t = wrap.querySelector('.rp-tip');
    if (!t) { t = document.createElement('div'); t.className = 'rp-tip'; t.setAttribute('role', 'status'); wrap.appendChild(t); }
    return {
      show: function (html, x, y) {
        t.innerHTML = html; t.classList.add('on');
        var W = wrap.clientWidth, w = t.offsetWidth, h = t.offsetHeight;
        var left = x + 14; if (left + w > W) left = Math.max(0, x - w - 14);
        var top = y - h - 10; if (top < 0) top = y + 14;
        t.style.left = left + 'px'; t.style.top = top + 'px';
      },
      hide: function () { t.classList.remove('on'); }
    };
  }
  /* Map a pointer event to the SVG's own units. */
  function svgPoint(svg, ev) {
    var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    return { x: (ev.clientX - r.left) * vb.width / r.width, y: (ev.clientY - r.top) * vb.height / r.height, sx: r.width / vb.width, sy: r.height / vb.height,
             px: ev.clientX - r.left, py: ev.clientY - r.top };
  }
  function open(W, H, label) {
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">';
  }

  /* ---- 2. the figures ---------------------------------------- */
  var S = null;
  fetch('data/story-' + SEASON + '.json')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { S = d; drawStory(); })
    .catch(function () {
      ['fig1a', 'fig1b', 'fig2plot', 'fig3plot', 'fig4plot', 'fig5plot', 'fig6plot', 'fig7plot', 'fig8plot', 'fig9plot', 'fig10plot', 'fig11plot', 'fig12plot', 'fig13plot'].forEach(function (id) {
        var el = $(id); if (el) el.innerHTML = '<p class="rp-readout">The figures could not be loaded. Please refresh the page to try again.</p>';
      });
    });

  function team(abbr) { for (var i = 0; i < S.teams.length; i++) if (S.teams[i].abbr === abbr) return S.teams[i]; return null; }

  function drawStory() {
    chart('fig1a', function (el, W) { drawFlow(el, W, S.opening[0], 'Magic'); });
    chart('fig1b', function (el, W) { drawFlow(el, W, S.opening[1], 'Suns'); });
    demoInit();
    chart('fig3plot', drawGivenPerGame);
    chart('fig4plot', drawWinning);
    chart('fig5plot', function (el, W) {
      var t = team('WSH');
      var avg = S.league.sizes.map(function (v) { return v / 2 * t.g; });
      backToBack(el, W, t.sizes_made, t.sizes_given, avg, { team: t.short, games: t.g, kind: 1 });
    });
    chart('fig6plot', drawStrength);
    chart('fig7plot', drawLeadBins);
    chart('fig8plot', drawMonths);
    chart('fig9plot', drawSplit);
    chart('fig10plot', drawCalMonths);
    chart('fig11plot', drawCalTeams);
    chart('fig12plot', drawCalChange);
    chart('fig13plot', drawCalPredict);
    tables();
  }

  /* Figure 1: one game's score line from Houston's point of view. */
  function drawFlow(el, W, g, oppShort) {
    var narrow = W < 420, H = narrow ? 230 : 250, L = 34, R = 10, T = 26, B = 26, PW = W - L - R, PH = H - T - B;
    var pts = g.points, end = pts[pts.length - 1][0];
    var lo = 0, hi = 0; pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });
    lo = Math.floor((lo - 2) / 10) * 10; hi = Math.ceil((hi + 2) / 10) * 10;
    var X = function (t) { return L + t / end * PW; }, Y = function (m) { return T + (hi - m) / (hi - lo) * PH; };
    var mAt = function (t) { var m = 0; for (var i = 0; i < pts.length && pts[i][0] <= t; i++) m = pts[i][1]; return m; };
    var o = [open(W, H, 'Houston Rockets lead or deficit over the game against the ' + (g.home === 'HOU' ? g.away : g.home) + ', with the ' + g.label + ' run shaded.')];
    var clipA = el.id + 'A', clipB = el.id + 'B';
    o.push('<defs><clipPath id="' + clipA + '"><rect x="' + L + '" y="' + T + '" width="' + PW + '" height="' + (Y(0) - T) + '"/></clipPath>' +
      '<clipPath id="' + clipB + '"><rect x="' + L + '" y="' + Y(0) + '" width="' + PW + '" height="' + (T + PH - Y(0)) + '"/></clipPath></defs>');
    ticks(lo, hi, 4).forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.32)' : C.grid) + '"/>');
      o.push('<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + (v > 0 ? '+' : '') + tickText(v, 0) + '</text>');
    });
    var qs = [720, 1440, 2160]; for (var q = 2880; q < end - 1; q += 300) qs.push(q);
    qs.forEach(function (q) { if (q < end) o.push('<path d="M' + X(q) + ' ' + T + 'V' + (T + PH) + '" stroke="' + C.grid + '"/>'); });
    var bounds = [0].concat(qs.filter(function (q) { return q < end; })).concat([end]);
    for (var k = 0; k < bounds.length - 1; k++) o.push('<text x="' + ((X(bounds[k]) + X(bounds[k + 1])) / 2) + '" y="' + (H - 7) + '" text-anchor="middle">' + qLabel(k + 1) + '</text>');
    var mine = g.run_side === 'team';
    var rx0 = X(g.run[0]) - 3, rx1 = X(g.run[1]) + 3;
    o.push('<rect x="' + rx0 + '" y="' + T + '" width="' + (rx1 - rx0) + '" height="' + PH + '" fill="' + (mine ? 'rgba(117,170,219,.24)' : 'rgba(139,151,167,.26)') + '"/>');
    var lab = (mine ? 'Rockets ' : oppShort + ' ') + g.label, lx = (rx0 + rx1) / 2, anchor = 'middle';
    if (lx < L + 40) { lx = rx0; anchor = 'start'; } else if (lx > L + PW - 40) { lx = rx1; anchor = 'end'; }
    o.push('<text class="strong" x="' + lx + '" y="' + (T - 9) + '" text-anchor="' + anchor + '" style="fill:' + (mine ? C.made : C.body) + '">' + esc(lab) + '</text>');
    var d = 'M' + X(0) + ' ' + Y(0), area = d;
    for (var i = 1; i < pts.length; i++) { var seg = 'H' + X(pts[i][0]).toFixed(1) + 'V' + Y(pts[i][1]).toFixed(1); d += seg; area += seg; }
    area += 'V' + Y(0) + 'Z';
    o.push('<path d="' + area + '" fill="rgba(117,170,219,.18)" clip-path="url(#' + clipA + ')"/>');
    o.push('<path d="' + area + '" fill="rgba(139,151,167,.16)" clip-path="url(#' + clipB + ')"/>');
    o.push('<path d="' + d + '" fill="none" stroke="' + C.ink + '" stroke-width="1.6" stroke-linejoin="round"/>');
    g.timeouts.forEach(function (to) {
      var cx = X(to[0]), cy = Y(mAt(to[0]));
      o.push('<circle cx="' + cx + '" cy="' + cy + '" r="5.5" fill="' + C.bg + '" stroke="' + C.timeout + '" stroke-width="2"/>');
      var who = to[1] === 'team' ? 'Rockets' : oppShort, label = who + ' timeout';
      // place the label just right of the run, at the height where the score line stays clear of it
      var lx0 = rx1 + 7, lw = label.length * 6.8, t0 = (lx0 - L) / PW * end, t1 = (lx0 + lw - L) / PW * end, best = null;
      [0, 16, -16, 30, -30, 44, -44].forEach(function (dy) {
        var top = cy + dy - 9, bot = cy + dy + 5, hit = 0;
        for (var k = 0; k < pts.length; k++) {
          var a0 = pts[k][0], a1 = k + 1 < pts.length ? pts[k + 1][0] : end;
          if (a1 < t0 || a0 > t1) continue;
          var yy = Y(pts[k][1]); if (yy > top - 3 && yy < bot + 3) hit++;
        }
        if (top < T || bot > T + PH) hit += 99;
        if (!best || hit < best.hit) best = { dy: dy, hit: hit };
      });
      var ly = cy + best.dy;
      o.push('<path d="M' + (cx + 5) + ' ' + cy + 'L' + (rx1 + 4) + ' ' + (ly - 2) + '" stroke="' + C.timeout + '" stroke-width="1"/>');
      o.push('<text class="lab" x="' + lx0 + '" y="' + (ly + 2) + '">' + label + '</text>');
    });
    o.push('<line class="xh" x1="0" x2="0" y1="' + T + '" y2="' + (T + PH) + '" stroke="rgba(255,255,255,.4)" visibility="hidden"/>');
    o.push('<rect class="hit" x="' + L + '" y="' + T + '" width="' + PW + '" height="' + PH + '" fill="transparent"/>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var svg = el.querySelector('svg'), xh = svg.querySelector('.xh'), tp = tip(el), opp = g.home === 'HOU' ? g.away : g.home;
    function move(ev) {
      var p = svgPoint(svg, ev), t = Math.max(0, Math.min(end, (p.x - L) / PW * end)), m = mAt(t);
      xh.setAttribute('x1', X(t)); xh.setAttribute('x2', X(t)); xh.setAttribute('visibility', 'visible');
      var s = m > 0 ? 'Rockets lead by <b>' + m + '</b>' : m < 0 ? 'Rockets trail by <b>' + (-m) + '</b>' : 'Tied';
      tp.show('<b>' + clockAt(Math.floor(t)) + '</b><br>' + s, p.px, p.py);
    }
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', function () { xh.setAttribute('visibility', 'hidden'); tp.hide(); });
  }

  /* Figure 3: runs given up per team-game. */
  function drawGivenPerGame(el, W) {
    var data = S.league.given_per_tg, narrow = W < 480, H = narrow ? 240 : 270, L = 50, R = 8, T = 14, B = 46, PW = W - L - R, PH = H - T - B;
    var mx = 0; data.forEach(function (d) { mx = Math.max(mx, d[1]); });
    var tk = ticks(0, mx, 4), top = tk[tk.length - 1] < mx ? tk[tk.length - 1] + (tk[1] - tk[0]) : tk[tk.length - 1];
    if (tk[tk.length - 1] < top) tk.push(top);
    var Y = function (v) { return T + PH - v / top * PH; }, bw = PW / data.length;
    var total = data.reduce(function (s, d) { return s + d[1]; }, 0);
    var o = [open(W, H, 'Bar chart: runs given up by one team in one game. The most common count was 5, and no team-game had zero.')];
    tk.forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.32)' : C.grid) + '"/>');
      o.push('<text x="' + (L - 7) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toLocaleString() + '</text>');
    });
    data.forEach(function (d, i) {
      var x = L + bw * i + bw * .16, w = bw * .68;
      o.push('<rect x="' + x + '" y="' + Y(d[1]) + '" width="' + w + '" height="' + (Y(0) - Y(d[1])) + '" fill="' + C.made + '"/>');
      o.push('<text x="' + (L + bw * (i + .5)) + '" y="' + (T + PH + 17) + '" text-anchor="middle">' + d[0] + '</text>');
      o.push('<rect class="hit" data-i="' + i + '" x="' + (L + bw * i) + '" y="' + T + '" width="' + bw + '" height="' + PH + '" fill="transparent"/>');
    });
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Runs given up in one game</text>');
    o.push('<text transform="translate(12 ' + (T + PH / 2) + ') rotate(-90)" text-anchor="middle">Team-games</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var d = data[+h.getAttribute('data-i')], p = svgPoint(svg, ev);
        tp.show('<b>' + d[0] + ' run' + (d[0] === 1 ? '' : 's') + ' given up</b><br>' + d[1].toLocaleString() + ' team-games (' + (d[1] / total * 100).toFixed(1) + '%)', p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 4: share of games won by run difference. */
  function drawWinning(el, W) {
    var data = S.winning.diff, narrow = W < 480, H = narrow ? 270 : 300, L = 46, R = 14, T = 16, B = 62, PW = W - L - R, PH = H - T - B;
    var bw = PW / data.length, X = function (i) { return L + bw * (i + .5); }, Y = function (v) { return T + PH - v * PH; };
    var o = [open(W, H, 'Line chart: share of games won rises from 0 percent with 5 fewer runs than the opponent to 100 percent with 5 more, passing 50 percent at an even count.')];
    [0, .25, .5, .75, 1].forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === .5 ? 'rgba(255,255,255,.32)' : C.grid) + '"/>');
      o.push('<text x="' + (L - 7) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + Math.round(v * 100) + '%</text>');
    });
    var d = '';
    data.forEach(function (r, i) { d += (i ? 'L' : 'M') + X(i) + ' ' + Y(r[2]); });
    o.push('<path d="' + d + '" fill="none" stroke="' + C.made + '" stroke-width="2" stroke-linejoin="round"/>');
    data.forEach(function (r, i) {
      o.push('<circle cx="' + X(i) + '" cy="' + Y(r[2]) + '" r="5" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="2"/>');
      var lab = r[0] === -5 ? '\u2264' + MINUS + '5' : r[0] === 5 ? '\u2265+5' : (r[0] > 0 ? '+' : r[0] < 0 ? MINUS : '') + Math.abs(r[0]);
      o.push('<text x="' + X(i) + '" y="' + (T + PH + 17) + '" text-anchor="middle" style="fill:' + C.body + '">' + lab + '</text>');
      if (!narrow || i % 2 === 0) o.push('<text x="' + X(i) + '" y="' + (T + PH + 33) + '" text-anchor="middle" style="font-size:10.5px">' + r[1] + '</text>');
      if (r[0] >= 1 && r[0] <= 3) o.push('<text class="lab" x="' + (X(i) - 9) + '" y="' + (Y(r[2]) - 4) + '" text-anchor="end">' + pct(r[2]) + '</text>');
      o.push('<rect class="hit" data-i="' + i + '" x="' + (L + bw * i) + '" y="' + T + '" width="' + bw + '" height="' + PH + '" fill="transparent"/>');
    });
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Team\u2019s runs minus opponent\u2019s runs</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var r = data[+h.getAttribute('data-i')], p = svgPoint(svg, ev);
        var lab = r[0] === 0 ? 'The same number of runs' : (Math.abs(r[0]) + (Math.abs(r[0]) === 5 ? ' or more' : '') + (r[0] > 0 ? ' more' : ' fewer') + ' run' + (Math.abs(r[0]) === 1 ? '' : 's'));
        tp.show('<b>' + lab + '</b><br>Won ' + pct(r[2]) + ' of ' + r[1] + ' team-games', p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 5 and the appendix: runs made (up) and given up (down), by size. */
  function backToBack(el, W, made, given, avg, o2) {
    var narrow = W < 480, L = narrow ? 44 : 56, R = 8, T = 14, PH = narrow ? 260 : 300, B = 50, H = T + PH + B, PW = W - L - R;
    var mid = T + PH / 2, half = PH / 2 - 6, mx = 1;
    for (var i = 0; i < SIZES.length; i++) mx = Math.max(mx, made[i], given[i], avg[i]);
    var step = niceStep(mx / 4); mx = Math.ceil(mx / step) * step;
    var y = function (v) { return v / mx * half; }, bw = PW / SIZES.length;
    var kind = o2.kind === 0 ? 'unanswered runs' : 'all runs';
    var o = [open(W, H, 'Back-to-back bar chart of ' + kind + ' made and given up by the ' + o2.team + ' by run size, with the average team for comparison.')];
    for (var v = step; v <= mx + 1e-9; v += step) {
      [mid - y(v), mid + y(v)].forEach(function (yy) {
        o.push('<path d="M' + L + ' ' + yy + 'H' + (L + PW) + '" stroke="' + C.grid + '"/>');
        o.push('<text x="' + (L - 7) + '" y="' + (yy + 4) + '" text-anchor="end">' + tickText(v, 0) + '</text>');
      });
    }
    o.push('<rect class="hl" x="0" y="' + T + '" width="' + bw + '" height="' + PH + '" fill="rgba(255,255,255,.05)" visibility="hidden"/>');
    for (i = 0; i < SIZES.length; i++) {
      var cx = L + bw * (i + .5), w = Math.min(bw * .64, 52);
      if (made[i] > 0) o.push('<rect x="' + (cx - w / 2) + '" y="' + (mid - y(made[i])) + '" width="' + w + '" height="' + y(made[i]) + '" fill="' + C.made + '"/>');
      if (given[i] > 0) o.push('<rect x="' + (cx - w / 2) + '" y="' + mid + '" width="' + w + '" height="' + y(given[i]) + '" fill="' + C.given + '"/>');
      var aw = Math.min(bw * .82, 66);
      o.push('<path d="M' + (cx - aw / 2) + ' ' + (mid - y(avg[i])) + 'h' + aw + 'M' + (cx - aw / 2) + ' ' + (mid + y(avg[i])) + 'h' + aw + '" stroke="' + C.ink + '" stroke-width="2"/>');
      o.push('<text x="' + cx + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + SIZES[i] + '</text>');
    }
    o.push('<path d="M' + L + ' ' + mid + 'H' + (L + PW) + '" stroke="' + C.ink + '"/>');
    o.push('<path d="M' + L + ' ' + T + 'V' + (T + PH) + '" stroke="' + C.axis + '"/>');
    o.push('<text transform="translate(12 ' + (mid - half / 2) + ') rotate(-90)" text-anchor="middle">Made</text>');
    o.push('<text transform="translate(12 ' + (mid + half / 2) + ') rotate(-90)" text-anchor="middle">Given up</text>');
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Run size in points</text>');
    for (i = 0; i < SIZES.length; i++) o.push('<rect class="hit" data-i="' + i + '" x="' + (L + bw * i) + '" y="' + T + '" width="' + bw + '" height="' + PH + '" fill="transparent"/>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var svg = el.querySelector('svg'), hl = svg.querySelector('.hl'), tp = tip(el);
    function show(i, px, py) {
      hl.setAttribute('x', L + bw * i); hl.setAttribute('visibility', 'visible');
      var name = o2.kind === 0 ? (i === SIZES.length - 1 ? 'Runs of 16-0 or more' : SIZES[i] + '-0 runs') : (i === SIZES.length - 1 ? 'Runs of 16 points or more' : SIZES[i] + '-point runs');
      tp.show('<b>' + name + '</b><br>Made: ' + made[i] + '<br>Given up: ' + given[i] + '<br>Average team: ' + avg[i].toFixed(1) + ' of each in ' + o2.games + ' games', px, py);
    }
    function hide() { hl.setAttribute('visibility', 'hidden'); tp.hide(); }
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) { var p = svgPoint(svg, ev); show(+h.getAttribute('data-i'), p.px, p.py); });
      h.addEventListener('pointerleave', hide);
    });
    el._show = function (i) { if (i < 0) { hide(); return; } show(i, (L + bw * (i + .5)) * el.clientWidth / W, T * el.clientWidth / W + 20); };
  }

  /* Figure 6: runs given up against point differential. */
  function drawStrength(el, W) {
    var narrow = W < 520, H = narrow ? 330 : 420, L = 56, R = 16, T = 34, B = 46, PW = W - L - R, PH = H - T - B;
    var x0 = -15, x1 = 15, y0 = 4.0, y1 = 6.0;
    var X = function (v) { return L + (v - x0) / (x1 - x0) * PW; }, Y = function (v) { return T + (y1 - v) / (y1 - y0) * PH; };
    var F = S.fit, band = F.band;
    var o = [open(W, H, 'Scatter plot of runs given up per game against point differential for 30 teams. The fitted line slopes down; R squared is ' + F.r2.toFixed(2) + '.')];
    o.push('<defs><clipPath id="clip7"><rect x="' + L + '" y="' + T + '" width="' + PW + '" height="' + PH + '"/></clipPath></defs>');
    [-15, -10, -5, 0, 5, 10, 15].forEach(function (v) {
      if (narrow && Math.abs(v) % 10 === 5 && Math.abs(v) !== 5) return;
      o.push('<path d="M' + X(v) + ' ' + T + 'V' + (T + PH) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.18)' : C.grid) + '"/>');
      o.push('<text x="' + X(v) + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + (v > 0 ? '+' : '') + tickText(v, 0) + '</text>');
    });
    [4.0, 4.5, 5.0, 5.5, 6.0].forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + C.grid + '"/>');
      o.push('<text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text>');
    });
    var up = band.map(function (b) { return X(b[0]) + ',' + Y(b[3]); }).join(' '), dn = band.slice().reverse().map(function (b) { return X(b[0]) + ',' + Y(b[2]); }).join(' ');
    o.push('<g clip-path="url(#clip7)"><polygon points="' + up + ' ' + dn + '" fill="rgba(232,237,244,.12)"/>');
    o.push('<path d="M' + X(x0) + ' ' + Y(F.a + F.b * x0) + 'L' + X(x1) + ' ' + Y(F.a + F.b * x1) + '" stroke="' + C.ink + '" stroke-width="1.5"/></g>');
    var hl = { WSH: 1, OKC: 1 }, labs = { WSH: [10, 4, 'start', 'Wizards'], OKC: [-10, 4, 'end', 'Thunder'], MIA: [9, -6, 'start', 'Heat'], LAL: [0, 19, 'middle', 'Lakers'] };
    S.teams.forEach(function (t) {
      if (hl[t.abbr]) return;
      o.push('<circle cx="' + X(t.pd) + '" cy="' + Y(t.given) + '" r="4.5" fill="' + C.bg + '" stroke="' + C.given + '" stroke-width="1.6"/>');
    });
    S.teams.forEach(function (t) {
      if (!hl[t.abbr]) return;
      o.push('<circle cx="' + X(t.pd) + '" cy="' + Y(t.given) + '" r="6" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="2"/>');
    });
    S.teams.forEach(function (t) {
      var lb = labs[t.abbr]; if (!lb) return;
      o.push('<text class="' + (hl[t.abbr] ? 'strong' : 'lab') + '" x="' + (X(t.pd) + lb[0]) + '" y="' + (Y(t.given) + lb[1]) + '" text-anchor="' + lb[2] + '"' + (hl[t.abbr] ? ' style="fill:' + C.made + '"' : '') + '>' + lb[3] + '</text>');
    });
    o.push('<text class="lab" x="' + (L + PW - 4) + '" y="' + (T - 12) + '" text-anchor="end">y = ' + F.a.toFixed(2) + ' ' + MINUS + ' ' + fx(Math.abs(F.b), 3) + 'x, R\u00b2 = ' + fx(F.r2, 2) + ', n = ' + F.n + '</text>');
    o.push('<path d="M' + L + ' ' + T + 'V' + (T + PH) + 'H' + (L + PW) + '" fill="none" stroke="' + C.axis + '"/>');
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Point differential per game</text>');
    o.push('<text transform="translate(13 ' + (T + PH / 2) + ') rotate(-90)" text-anchor="middle">Runs given up per game</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    nearest(el, W, S.teams.map(function (t) { return { x: X(t.pd), y: Y(t.given), t: t }; }), function (q) {
      var t = q.t;
      return '<b>' + esc(t.name) + '</b><br>' + t.given.toFixed(2) + ' runs given up per game<br>Point differential ' + sg(t.pd, 1) +
        '<br>Expected ' + t.exp.toFixed(2) + ', so ' + fx(Math.abs(t.resid), 2) + (t.resid >= 0 ? ' more' : ' fewer') + ' than expected';
    });
  }

  /* Hover the nearest point within reach. */
  function nearest(el, W, pts, html) {
    var svg = el.querySelector('svg'), tp = tip(el);
    svg.addEventListener('pointermove', function (ev) {
      var p = svgPoint(svg, ev), best = null, bd = 18 / p.sx;
      pts.forEach(function (q) { var d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } });
      if (best) tp.show(html(best), best.x * p.sx, best.y * p.sy); else tp.hide();
    });
    svg.addEventListener('pointerleave', tp.hide);
  }

  /* Figure 7: runs given up by the score when each run began. */
  function drawLeadBins(el, W) {
    var rows = ['OKC', 'BOS', 'DET', 'SA', 'CHA', 'AVG', 'WSH'].map(function (a) {
      if (a === 'AVG') return { name: 'Average team', bins: S.league.lead_bins, avg: true };
      var t = team(a); return { name: t.name, bins: t.lead_bins };
    });
    var narrow = W < 560, labW = narrow ? 0 : 168, rowH = narrow ? 50 : 34, T = 6, B = 40, L = labW + 4, R = 46, PW = W - L - R, H = T + rows.length * rowH + B;
    var mx = 6, X = function (v) { return L + v / mx * PW; };
    var colors = [C.made, '#C9D2DD', C.faint], order = [1, 2, 0];   // within 9, leading by 10+, trailing by 10+
    var names = ['Began while trailing by 10+', 'Began within 9 points', 'Began while leading by 10+'];
    var o = [open(W, H, 'Stacked bar chart of runs given up per game by the score when each run began, for the Thunder, Celtics, Pistons, Spurs, Hornets, the average team, and the Wizards.')];
    [0, 1, 2, 3, 4, 5, 6].forEach(function (v) {
      o.push('<path d="M' + X(v) + ' ' + T + 'V' + (T + rows.length * rowH) + '" stroke="' + C.grid + '"/>');
      o.push('<text x="' + X(v) + '" y="' + (T + rows.length * rowH + 17) + '" text-anchor="middle">' + v + '</text>');
    });
    var segs = [];
    rows.forEach(function (r, i) {
      var yTop = T + i * rowH, bh = narrow ? 18 : 20, by = narrow ? yTop + 22 : yTop + (rowH - bh) / 2;
      if (narrow) o.push('<text class="lab" x="0" y="' + (yTop + 15) + '"' + (r.avg ? ' style="font-style:italic"' : '') + '>' + esc(r.name) + '</text>');
      else o.push('<text class="lab" x="' + labW + '" y="' + (by + bh / 2 + 4) + '" text-anchor="end"' + (r.avg ? ' style="font-style:italic"' : '') + '>' + esc(r.name) + '</text>');
      var acc = 0;
      order.forEach(function (k) {
        var v = r.bins[k], x = X(acc), w = X(acc + v) - x;
        o.push('<rect x="' + x + '" y="' + by + '" width="' + Math.max(0, w - 1.5) + '" height="' + bh + '" fill="' + colors[order.indexOf(k)] + '"/>');
        if (w > 30) o.push('<text x="' + (x + w / 2) + '" y="' + (by + bh / 2 + 4) + '" text-anchor="middle" style="fill:' + (k === 0 ? C.ink : '#0E1116') + ';font-size:11.5px;font-weight:600">' + v.toFixed(1) + '</text>');
        segs.push({ x: x, y: by, w: w, h: bh, r: r, k: k });
        acc += v;
      });
      o.push('<text class="lab" x="' + (X(acc) + 6) + '" y="' + (by + bh / 2 + 4) + '">' + acc.toFixed(2) + '</text>');
    });
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Runs given up per game</text>');
    segs.forEach(function (s, i) { o.push('<rect class="hit" data-i="' + i + '" x="' + s.x + '" y="' + s.y + '" width="' + Math.max(s.w, 1) + '" height="' + s.h + '" fill="transparent"/>'); });
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var s = segs[+h.getAttribute('data-i')], p = svgPoint(svg, ev), tot = s.r.bins[0] + s.r.bins[1] + s.r.bins[2];
        tp.show('<b>' + esc(s.r.name) + '</b><br>' + names[s.k] + ': ' + s.r.bins[s.k].toFixed(2) + ' per game (' + Math.round(s.r.bins[s.k] / tot * 100) + '% of its runs given up)', p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 8: runs given up per game by month. */
  function drawMonths(el, W) {
    var months = S.league.months, n = months.length, narrow = W < 520, H = narrow ? 270 : 300, L = 44, R = narrow ? 62 : 74, T = 14, B = 34, PW = W - L - R, PH = H - T - B;
    var y0 = 3.0, y1 = 6.0, X = function (i) { return L + i / (n - 1) * PW; }, Y = function (v) { return T + (y1 - v) / (y1 - y0) * PH; };
    var others = ['BOS', 'DET', 'SA', 'CHA'].map(team), okc = team('OKC');
    var o = [open(W, H, 'Line chart of runs given up per game by month. The Thunder stay below the league average every month.')];
    [3, 3.5, 4, 4.5, 5, 5.5, 6].forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + C.grid + '"/>');
      o.push('<text x="' + (L - 7) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text>');
    });
    months.forEach(function (m, i) { o.push('<text x="' + X(i) + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + MONTHS[+m.slice(5) - 1] + '</text>'); });
    function line(vals, color, w) {
      var d = ''; vals.forEach(function (v, i) { if (v === null) return; d += (d ? 'L' : 'M') + X(i) + ' ' + Y(v); });
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    others.forEach(function (t) { o.push(line(t.months, C.faint, 1.4)); });
    o.push(line(S.league.month_avg, C.ink, 1.8));
    o.push(line(okc.months, C.made, 2.6));
    okc.months.forEach(function (v, i) { o.push('<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="4" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="1.5"/>'); });
    var lastL = S.league.month_avg[n - 1], lastO = okc.months[n - 1];
    o.push('<text class="lab" x="' + (X(n - 1) + 8) + '" y="' + (Y(lastL) + 4) + '">League</text>');
    o.push('<text class="strong" x="' + (X(n - 1) + 8) + '" y="' + (Y(lastO) + 4) + '" style="fill:' + C.made + '">Thunder</text>');
    o.push('<path d="M' + L + ' ' + T + 'V' + (T + PH) + '" stroke="' + C.axis + '"/>');
    for (var i = 0; i < n; i++) o.push('<rect class="hit" data-i="' + i + '" x="' + (X(i) - PW / (n - 1) / 2) + '" y="' + T + '" width="' + (PW / (n - 1)) + '" height="' + PH + '" fill="transparent"/>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var i = +h.getAttribute('data-i'), p = svgPoint(svg, ev), m = months[i];
        var lines = ['<b>' + LONG_MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4) + '</b>', 'Thunder: ' + okc.months[i].toFixed(2), 'League average: ' + S.league.month_avg[i].toFixed(2)];
        others.forEach(function (t) { if (t.months[i] !== null) lines.push(esc(t.short) + ': ' + t.months[i].toFixed(2)); });
        tp.show(lines.join('<br>'), p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 9: odd games against even games, beyond team strength. */
  function drawSplit(el, W) {
    var narrow = W < 520, H = narrow ? 320 : 380, L = 52, R = 16, T = 24, B = 48, PW = W - L - R, PH = H - T - B;
    var lim = 0.6, X = function (v) { return L + (v + lim) / (2 * lim) * PW; }, Y = function (v) { return T + (lim - v) / (2 * lim) * PH; };
    var o = [open(W, H, 'Scatter plot of each team\u2019s runs given up beyond team strength in odd games against even games. The correlation is ' + fx(S.split.r_adjusted, 2) + '.')];
    [-0.6, -0.3, 0, 0.3, 0.6].forEach(function (v) {
      o.push('<path d="M' + X(v) + ' ' + T + 'V' + (T + PH) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.28)' : C.grid) + '"/>');
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.28)' : C.grid) + '"/>');
      o.push('<text x="' + X(v) + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + sg(v, 1) + '</text>');
      o.push('<text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + sg(v, 1) + '</text>');
    });
    S.teams.forEach(function (t) {
      var ok = t.abbr === 'OKC';
      o.push('<circle cx="' + X(t.odd) + '" cy="' + Y(t.even) + '" r="' + (ok ? 6 : 4.5) + '" fill="' + (ok ? C.made : C.bg) + '" stroke="' + (ok ? C.bg : C.given) + '" stroke-width="' + (ok ? 2 : 1.6) + '"/>');
    });
    var okc = team('OKC');
    o.push('<text class="strong" x="' + (X(okc.odd) + 10) + '" y="' + (Y(okc.even) + 4) + '" style="fill:' + C.made + '">Thunder</text>');
    o.push('<text class="lab" x="' + (L + PW - 6) + '" y="' + (T - 8) + '" text-anchor="end">r = ' + fx(S.split.r_adjusted, 2) + ', n = 30</text>');
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Odd-numbered games: runs given up vs. expected</text>');
    o.push('<text transform="translate(13 ' + (T + PH / 2) + ') rotate(-90)" text-anchor="middle">Even-numbered games</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    nearest(el, W, S.teams.map(function (t) { return { x: X(t.odd), y: Y(t.even), t: t }; }), function (q) {
      return '<b>' + esc(q.t.name) + '</b><br>Odd games: ' + sg(q.t.odd, 2) + '<br>Even games: ' + sg(q.t.even, 2);
    });
  }

  /* ---- Section 8: the time of year ---- */
  var CAL_MONTHS = ['10', '11', '12', '01', '02', '03', '04'];
  var CAL_NAMES = { '10': 'October', '11': 'November', '12': 'December', '01': 'January', '02': 'February', '03': 'March', '04': 'April' };

  /* Figure 10: runs per team per game by month, one line per season. */
  function drawCalMonths(el, W) {
    var CS = S.calendar.seasons, main = CS[CS.length - 1], narrow = W < 520;
    var H = narrow ? 270 : 310, L = 46, R = 14, T = 14, B = 34, PW = W - L - R, PH = H - T - B;
    var y0 = 4.6, y1 = 5.4, n = CAL_MONTHS.length;
    var X = function (i) { return L + (i + 0.5) / n * PW; }, Y = function (v) { return T + (y1 - v) / (y1 - y0) * PH; };
    var at = function (season, m) { for (var k = 0; k < season.months.length; k++) if (season.months[k][0] === m) return season.months[k]; return null; };
    var o = [open(W, H, 'Line chart of runs per team per game by month for five regular seasons. The lines stay close together and no month is highest every season.')];
    [4.6, 4.8, 5.0, 5.2, 5.4].forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + C.grid + '"/>');
      o.push('<text x="' + (L - 7) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text>');
    });
    CAL_MONTHS.forEach(function (m, i) { o.push('<text x="' + X(i) + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + MONTHS[+m - 1] + '</text>'); });
    function line(vals, color, w, dash) {
      var d = ''; vals.forEach(function (v, i) { if (v === null) return; d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
    }
    CS.slice(0, -1).forEach(function (season) { o.push(line(CAL_MONTHS.map(function (m) { var r = at(season, m); return r ? r[1] : null; }), C.faint, 1.5)); });
    var all = CAL_MONTHS.map(function (m) { for (var k = 0; k < S.calendar.all_months.length; k++) if (S.calendar.all_months[k][0] === m) return S.calendar.all_months[k][1]; return null; });
    o.push(line(all, C.ink, 1.8));
    CAL_MONTHS.forEach(function (m, i) {
      var r = at(main, m); if (!r) return;
      o.push('<path d="M' + X(i) + ' ' + Y(r[1] - r[2]) + 'V' + Y(r[1] + r[2]) + 'M' + (X(i) - 4) + ' ' + Y(r[1] - r[2]) + 'h8M' + (X(i) - 4) + ' ' + Y(r[1] + r[2]) + 'h8" stroke="' + C.made + '" stroke-opacity=".55" stroke-width="1.4"/>');
    });
    o.push(line(CAL_MONTHS.map(function (m) { var r = at(main, m); return r ? r[1] : null; }), C.made, 2.4));
    CAL_MONTHS.forEach(function (m, i) { var r = at(main, m); if (r) o.push('<circle cx="' + X(i) + '" cy="' + Y(r[1]) + '" r="4" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="1.5"/>'); });
    o.push('<path d="M' + L + ' ' + T + 'V' + (T + PH) + '" stroke="' + C.axis + '"/>');
    o.push('<text transform="translate(12 ' + (T + PH / 2) + ') rotate(-90)" text-anchor="middle">Runs per team per game</text>');
    for (var i = 0; i < n; i++) o.push('<rect class="hit" data-i="' + i + '" x="' + (L + i / n * PW) + '" y="' + T + '" width="' + (PW / n) + '" height="' + PH + '" fill="transparent"/>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var m = CAL_MONTHS[+h.getAttribute('data-i')], p = svgPoint(svg, ev), lines = ['<b>' + CAL_NAMES[m] + '</b>'];
        CS.slice().reverse().forEach(function (season) {
          var r = at(season, m); if (!r) return;
          lines.push(season.season + ': ' + r[1].toFixed(2) + (season === main ? ' (95% range ' + (r[1] - r[2]).toFixed(2) + ' to ' + (r[1] + r[2]).toFixed(2) + ')' : '') + ', ' + r[3] + ' games');
        });
        lines.push('All five seasons: ' + all[+h.getAttribute('data-i')].toFixed(2));
        tp.show(lines.join('<br>'), p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 11: one small panel per team, its runs given up over its last 20 games. */
  function drawCalTeams(el, W) {
    var M = S.calendar.main, teams = M.teams.slice().sort(function (a, b) { return a.change - b.change || (a.name < b.name ? -1 : 1); });
    var cols = W >= 720 ? 6 : W >= 480 ? 5 : 3, rows = Math.ceil(teams.length / cols);
    var LM = 30, GX = cols >= 5 ? 12 : 10, TOP = 20, GY = 12, BOT = 22;
    var pw = (W - LM - GX * (cols - 1) - 2) / cols, ph = Math.max(54, Math.min(90, pw * 0.58));
    var y0 = 3.5, y1 = 6.7, gmax = 82;
    var H = rows * (TOP + ph + GY) - GY + BOT;
    var o = [open(W, H, 'Thirty small line charts, one per team, showing each team\u2019s runs given up per game over its last 20 games through the 2025-26 season, sorted by how much its runs given up changed.')];
    var boxes = [], useAbbr = teams.some(function (t) { return t.short.length * 6.9 + 40 > pw; });   /* narrow panels: every team by its abbreviation */
    teams.forEach(function (t, k) {
      var c = k % cols, r = Math.floor(k / cols), x0 = LM + c * (pw + GX), yt = r * (TOP + ph + GY), y0p = yt + TOP;
      var X = function (g) { return x0 + (g - 1) / (gmax - 1) * pw; }, Y = function (v) { return y0p + (y1 - v) / (y1 - y0) * ph; };
      boxes.push({ t: t, x: x0, y: yt, w: pw, h: TOP + ph });
      o.push('<text class="strong" x="' + x0 + '" y="' + (yt + 13) + '" style="font-size:12px">' + esc(useAbbr ? t.abbr : t.short) + '</text>');
      o.push('<text x="' + (x0 + pw) + '" y="' + (yt + 13) + '" text-anchor="end" style="font-size:11.5px;fill:' + (t.change <= -0.4 ? C.made : t.change >= 0.4 ? C.body : C.cap) + '">' + sg(t.change, 2) + '</text>');
      [4, 5, 6].forEach(function (v) {
        o.push('<path d="M' + x0 + ' ' + Y(v) + 'h' + pw + '" stroke="' + C.grid + '"/>');
        if (c === 0) o.push('<text x="' + (x0 - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" style="font-size:10.5px">' + v + '</text>');
      });
      var xs = X(M.roll), xe = X(t.g);
      o.push('<rect x="' + xs + '" y="' + Y(t.avg + M.band) + '" width="' + (xe - xs) + '" height="' + (Y(t.avg - M.band) - Y(t.avg + M.band)) + '" fill="rgba(232,237,244,.10)"/>');
      o.push('<path d="M' + x0 + ' ' + Y(M.league_avg) + 'h' + pw + '" stroke="' + C.cap + '" stroke-dasharray="3 3"/>');
      var d = ''; t.roll.forEach(function (v, j) { d += (j ? 'L' : 'M') + X(M.roll + j).toFixed(1) + ' ' + Y(v).toFixed(1); });
      o.push('<path d="' + d + '" fill="none" stroke="' + C.made + '" stroke-width="1.7" stroke-linejoin="round"/>');
      o.push('<path d="M' + x0 + ' ' + (y0p + ph) + 'h' + pw + '" stroke="rgba(255,255,255,.22)"/>');
      if (r === rows - 1 || k + cols >= teams.length) {
        o.push('<text x="' + X(M.roll) + '" y="' + (y0p + ph + 15) + '" text-anchor="middle" style="font-size:10.5px">' + M.roll + '</text>');
        o.push('<text x="' + xe + '" y="' + (y0p + ph + 15) + '" text-anchor="end" style="font-size:10.5px">' + t.g + '</text>');
      }
    });
    boxes.forEach(function (b, i) { o.push('<rect class="hit" data-i="' + i + '" x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" fill="transparent"/>'); });
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var t = boxes[+h.getAttribute('data-i')].t, p = svgPoint(svg, ev);
        tp.show('<b>' + esc(t.name) + '</b><br>First half: ' + t.first.toFixed(2) + ' runs given up per game<br>Second half: ' + t.second.toFixed(2) +
          ' (' + sg(t.change, 2) + ')<br>Point differential: ' + sg(t.pd_first, 1) + ' to ' + sg(t.pd_second, 1), p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Figure 12: change in runs given up against change in point differential. */
  function drawCalChange(el, W) {
    var M = S.calendar.main, F = M.change_fit, narrow = W < 520, H = narrow ? 320 : 380, L = 66, R = 16, T = 28, B = 46, PW = W - L - R, PH = H - T - B;
    var xm = 0, ym = 0; M.teams.forEach(function (t) { xm = Math.max(xm, Math.abs(t.pd_change)); ym = Math.max(ym, Math.abs(t.change)); });
    xm = Math.ceil(xm / 4) * 4; ym = Math.ceil(ym * 4) / 4;
    var X = function (v) { return L + (v + xm) / (2 * xm) * PW; }, Y = function (v) { return T + (ym - v) / (2 * ym) * PH; };
    var o = [open(W, H, 'Scatter plot of 30 teams: change in runs given up against change in point differential from the first half of the season to the second. The dots fall along a line sloping down; the correlation is ' + fx(F.r, 2) + '.')];
    o.push('<defs><clipPath id="clip12"><rect x="' + L + '" y="' + T + '" width="' + PW + '" height="' + PH + '"/></clipPath></defs>');
    ticks(-xm, xm, narrow ? 4 : 6).forEach(function (v) {
      o.push('<path d="M' + X(v) + ' ' + T + 'V' + (T + PH) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.28)' : C.grid) + '"/>');
      o.push('<text x="' + X(v) + '" y="' + (T + PH + 18) + '" text-anchor="middle">' + sg(v, 0) + '</text>');
    });
    ticks(-ym, ym, 4).forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.28)' : C.grid) + '"/>');
      o.push('<text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + sg(v, 2) + '</text>');
    });
    o.push('<path clip-path="url(#clip12)" d="M' + X(-xm) + ' ' + Y(F.a + F.b * -xm) + 'L' + X(xm) + ' ' + Y(F.a + F.b * xm) + '" stroke="' + C.ink + '" stroke-width="1.5"/>');
    var hl = { CHA: 'Hornets', MEM: 'Grizzlies' };
    M.teams.forEach(function (t) { if (!hl[t.abbr]) o.push('<circle cx="' + X(t.pd_change) + '" cy="' + Y(t.change) + '" r="4.5" fill="' + C.bg + '" stroke="' + C.given + '" stroke-width="1.6"/>'); });
    M.teams.forEach(function (t) {
      var lb = hl[t.abbr]; if (!lb) return;
      var px = X(t.pd_change), py = Y(t.change), wl = lb.length * 7.5, right = px + 10 + wl <= L + PW;   /* label on whichever side has room */
      o.push('<circle cx="' + px + '" cy="' + py + '" r="6" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="2"/>');
      o.push('<text class="strong" x="' + (right ? px + 10 : px - 10) + '" y="' + (py + 4) + '" text-anchor="' + (right ? 'start' : 'end') + '" style="fill:' + C.made + '">' + lb + '</text>');
    });
    o.push('<text class="lab" x="' + (L + PW - 4) + '" y="' + (T - 10) + '" text-anchor="end">r = ' + fx(F.r, 2) + ', n = 30</text>');
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Change in point differential per game</text>');
    o.push('<text transform="translate(13 ' + (T + PH / 2) + ') rotate(-90)" text-anchor="middle">Change in runs given up per game</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    nearest(el, W, M.teams.map(function (t) { return { x: X(t.pd_change), y: Y(t.change), t: t }; }), function (q) {
      var t = q.t;
      return '<b>' + esc(t.name) + '</b><br>Runs given up: ' + t.first.toFixed(2) + ' to ' + t.second.toFixed(2) + ' (' + sg(t.change, 2) + ')<br>Point differential: ' +
        sg(t.pd_first, 1) + ' to ' + sg(t.pd_second, 1) + ' (' + sg(t.pd_change, 1) + ')';
    });
  }

  /* Figure 13: how far off each way of predicting the second half was. */
  function drawCalPredict(el, W) {
    var CS = S.calendar.seasons.slice().reverse(), narrow = W < 520, L = 74, R = 18, T = 8, RH = 40, B = 44, PW = W - L - R, H = T + CS.length * RH + B;
    var x0 = 0.2, x1 = 0.5, X = function (v) { return L + (v - x0) / (x1 - x0) * PW; };
    var o = [open(W, H, 'Dot plot of the average miss for three ways of predicting each team\u2019s second-half runs given up, five seasons. The league average misses the most.')];
    [0.2, 0.3, 0.4, 0.5].forEach(function (v) {
      o.push('<path d="M' + X(v) + ' ' + T + 'V' + (T + CS.length * RH) + '" stroke="' + C.grid + '"/>');
      o.push('<text x="' + X(v) + '" y="' + (T + CS.length * RH + 18) + '" text-anchor="middle">' + v.toFixed(2) + '</text>');
    });
    CS.forEach(function (c, i) {
      var y = T + i * RH + RH / 2, vals = [c.err_avg, c.err_team, c.err_pd];
      o.push('<text x="' + (L - 12) + '" y="' + (y + 4) + '" text-anchor="end" style="fill:' + C.body + '">' + c.season + '</text>');
      o.push('<path d="M' + X(Math.min.apply(null, vals)) + ' ' + y + 'H' + X(Math.max.apply(null, vals)) + '" stroke="rgba(255,255,255,.18)" stroke-width="2"/>');
      o.push('<circle cx="' + X(c.err_avg) + '" cy="' + y + '" r="5.5" fill="' + C.bg + '" stroke="' + C.given + '" stroke-width="2"/>');
      o.push('<circle cx="' + X(c.err_team) + '" cy="' + y + '" r="5.5" fill="' + C.ink + '" stroke="' + C.bg + '" stroke-width="1.5"/>');
      o.push('<circle cx="' + X(c.err_pd) + '" cy="' + y + '" r="5.5" fill="' + C.made + '" stroke="' + C.bg + '" stroke-width="1.5"/>');
      o.push('<rect class="hit" data-i="' + i + '" x="0" y="' + (T + i * RH) + '" width="' + W + '" height="' + RH + '" fill="transparent"/>');
    });
    o.push('<text x="' + (L + PW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Average miss, runs given up per game (lower is better)</text>');
    o.push('</svg>');
    el.innerHTML = o.join('');
    var tp = tip(el), svg = el.querySelector('svg');
    Array.prototype.forEach.call(svg.querySelectorAll('.hit'), function (h) {
      h.addEventListener('pointerenter', function (ev) {
        var c = CS[+h.getAttribute('data-i')], p = svgPoint(svg, ev);
        tp.show('<b>' + c.season + '</b><br>League\u2019s first-half average: ' + c.err_avg.toFixed(2) + '<br>Team\u2019s first-half runs: ' + c.err_team.toFixed(2) +
          '<br>Team\u2019s first-half point differential: ' + c.err_pd.toFixed(2), p.px, p.py);
      });
      h.addEventListener('pointerleave', tp.hide);
    });
  }

  /* Tables 1 to 3. */
  function tables() {
    var byGiven = S.teams.slice().sort(function (a, b) { return b.given - a.given; });
    var L = S.league, avgMade = L.runs_ptg;
    var h1 = '<thead><tr><th scope="col">Team</th><th scope="col">Made</th><th scope="col">Given up</th><th scope="col">Net</th><th scope="col">Point differential</th><th scope="col">Expected</th><th scope="col">Difference</th></tr></thead><tbody>';
    byGiven.slice(0, 8).forEach(function (t) {
      h1 += '<tr><td class="n">' + esc(t.name) + '</td><td>' + t.made.toFixed(2) + '</td><td>' + t.given.toFixed(2) + '</td><td>' + sg(t.net, 2) + '</td><td>' + sg(t.pd, 1) + '</td><td>' + t.exp.toFixed(2) + '</td><td>' + sg(t.resid, 2) + '</td></tr>';
    });
    h1 += '<tr class="avg"><td>Average team</td><td>' + avgMade.toFixed(2) + '</td><td>' + avgMade.toFixed(2) + '</td><td>0.00</td><td>0.0</td><td>' + avgMade.toFixed(2) + '</td><td>0.00</td></tr></tbody>';
    $('table1').innerHTML = h1;

    var few = S.teams.slice().sort(function (a, b) { return a.given - b.given; }).slice(0, 5);
    var h2 = '<thead><tr><th scope="col">Team</th><th scope="col">Record</th><th scope="col">Given up</th><th scope="col">Large given up</th><th scope="col">Games with no large run</th><th scope="col">Close-game rate</th><th scope="col">Leading by 10+</th></tr></thead><tbody>';
    few.forEach(function (t) {
      h2 += '<tr><td class="n">' + esc(t.name) + '</td><td>' + t.w + '-' + t.l + '</td><td>' + t.given.toFixed(2) + '</td><td>' + t.large.toFixed(2) + '</td><td>' + t.zero_large + '</td><td>' + t.close_rate.toFixed(2) + '</td><td>' + pct(t.lead10_share) + '</td></tr>';
    });
    var zl = S.teams.reduce(function (s, t) { return s + t.zero_large; }, 0) / S.teams.length;
    h2 += '<tr class="avg"><td>Average team</td><td>41-41</td><td>' + avgMade.toFixed(2) + '</td><td>' + L.large_given_pg.toFixed(2) + '</td><td>' + zl.toFixed(1) + '</td><td>' + L.close_rate.toFixed(2) + '</td><td>' + pct(L.lead10_share) + '</td></tr></tbody>';
    $('table2').innerHTML = h2;

    var st = S.stability;
    var h3 = '<thead><tr><th scope="col">Comparison</th><th scope="col">Runs given up</th><th scope="col">Beyond strength</th></tr></thead><tbody>';
    h3 += '<tr class="panel"><td colspan="3">Within a season: odd games vs. even games</td></tr>';
    st.seasons.slice().reverse().forEach(function (s) { h3 += '<tr><td>' + s.season + '</td><td>' + fx(s.split_raw, 2) + '</td><td>' + fx(s.split_adjusted, 2) + '</td></tr>'; });
    h3 += '<tr class="panel"><td colspan="3">From one season to the next</td></tr>';
    st.years.slice().reverse().forEach(function (y) { h3 += '<tr><td>' + y.seasons + '</td><td>' + fx(y.raw, 2) + '</td><td>' + fx(y.adjusted, 2) + '</td></tr>'; });
    h3 += '</tbody>';
    $('table3').innerHTML = h3;
  }

  /* ---- 3. figure 2, the rules at work -------------------------- */
  /* The run rules, the same as build_runs.py and the NBA Game Explorer. */
  function eventsFrom(baskets) {
    return baskets.map(function (b, i) { return { i: i, t: b[0], per: 1, dh: b[1] === 1 ? b[2] : 0, da: b[1] === 2 ? b[2] : 0, side: b[1] }; });
  }
  function unanswered(E, n) {
    var res = [], cur = null;
    for (var k = 0; k < E.length; k++) {
      var e = E[k];
      if (cur && (e.side !== cur[0] || e.per !== E[cur[2]].per)) { res.push(cur); cur = null; }
      if (!e.side) continue;
      var pts = e.side === 1 ? e.dh : e.da;
      if (cur) { cur[2] = k; cur[3] += pts; } else cur = [e.side, k, k, pts];
    }
    if (cur) res.push(cur);
    return res.filter(function (r) { return r[3] >= n; }).map(function (r) { return { side: r[0], a: r[1], b: r[2], us: r[3], them: 0, m: r[3] }; });
  }
  function allruns(E, n, win) {
    var c = [];
    for (var a = 0; a < E.length; a++) {
      var ea = E[a]; if (!ea.side) continue;
      var h = 0, w = 0;
      for (var b = a; b < E.length; b++) {
        var eb = E[b];
        if (eb.per !== ea.per || eb.t - ea.t > win) break;
        h += eb.dh; w += eb.da;
        if (eb.side !== ea.side) continue;
        var us = ea.side === 1 ? h : w, them = ea.side === 1 ? w : h;
        if (us - them >= n) c.push({ m: us - them, them: them, secs: eb.t - ea.t, a: a, b: b, side: ea.side, us: us });
      }
    }
    c.sort(function (x, y) { return y.m - x.m || x.them - y.them || x.secs - y.secs || x.a - y.a; });
    var used = {}, out = [];
    c.forEach(function (r) {
      for (var k = r.a; k <= r.b; k++) if (used[k]) return;
      for (k = r.a; k <= r.b; k++) used[k] = 1;
      out.push(r);
    });
    return out.sort(function (x, y) { return x.a - y.a; });
  }

  var D = { kind: 1, size: 6, baskets: null, chart: null };
  function demoInit() {
    D.baskets = S.demo.baskets;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="demoKind"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { D.kind = +r.value; D.chart.run(true); } });
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="demoSize"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { D.size = +r.value; D.chart.run(true); } });
    });
    D.chart = chart('fig2plot', drawDemo);
  }
  function findRuns(baskets) {
    var E = eventsFrom(baskets);
    return { E: E, runs: D.kind === 1 ? allruns(E, D.size, 240) : unanswered(E, D.size) };
  }
  function drawDemo(el, W) {
    var narrow = W < 520, L = 40, R = 10, T = 24, LH = narrow ? 96 : 110, GAP = 18, SH = narrow ? 92 : 104, B = 30, PW = W - L - R;
    var H = T + LH + GAP + SH + B, X = function (t) { return L + t / 720 * PW; };
    var home = S.demo.home === 'PHX' ? 'Suns' : S.demo.home, away = S.demo.away === 'HOU' ? 'Rockets' : S.demo.away;
    var R0 = findRuns(D.baskets), E = R0.E, runs = R0.runs;
    var pts = [[0, 0]], h = 0, a = 0;
    E.forEach(function (e) { h += e.dh; a += e.da; pts.push([e.t, h - a]); });
    var lo = 0, hi = 0; pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });
    lo = Math.floor((lo - 1) / 10) * 10; hi = Math.ceil((hi + 1) / 10) * 10; if (hi - lo < 20) hi = lo + 20;
    var Y = function (m) { return T + (hi - m) / (hi - lo) * LH; };
    var mid = T + LH + GAP + SH / 2, unit = (SH / 2 - 6) / 4.5;
    var o = [open(W, H, 'Every basket of the first quarter of Rockets at Suns, with the runs found under the chosen rule shaded.')];
    runs.forEach(function (r) {
      var x0 = X(E[r.a].t) - 5, x1 = X(E[r.b].t) + 5, mineH = r.side === 1;
      o.push('<rect x="' + x0 + '" y="' + T + '" width="' + (x1 - x0) + '" height="' + (LH + GAP + SH) + '" fill="' + (mineH ? 'rgba(117,170,219,.2)' : 'rgba(139,151,167,.22)') + '"/>');
      var lab = (mineH ? home : away) + ' ' + r.us + '-' + r.them, lx = (x0 + x1) / 2, an = 'middle';
      if (lx < L + 34) { lx = x0; an = 'start'; } else if (lx > L + PW - 34) { lx = x1; an = 'end'; }
      o.push('<text class="strong" x="' + lx + '" y="' + (T - 9) + '" text-anchor="' + an + '" style="fill:' + (mineH ? C.made : C.body) + '">' + lab + '</text>');
    });
    ticks(lo, hi, 3).forEach(function (v) {
      o.push('<path d="M' + L + ' ' + Y(v) + 'H' + (L + PW) + '" stroke="' + (v === 0 ? 'rgba(255,255,255,.3)' : C.grid) + '"/>');
      o.push('<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + (v > 0 ? '+' : '') + tickText(v, 0) + '</text>');
    });
    var d = 'M' + X(0) + ' ' + Y(0);
    for (var i = 1; i < pts.length; i++) d += 'H' + X(pts[i][0]).toFixed(1) + 'V' + Y(pts[i][1]).toFixed(1);
    d += 'H' + X(720);
    o.push('<path d="' + d + '" fill="none" stroke="' + C.ink + '" stroke-width="1.6"/>');
    o.push('<path d="M' + L + ' ' + mid + 'H' + (L + PW) + '" stroke="rgba(255,255,255,.3)"/>');
    o.push('<text x="' + (L - 6) + '" y="' + (mid - SH / 4 + 4) + '" text-anchor="end" style="fill:' + C.made + '">' + esc(S.demo.home) + '</text>');
    o.push('<text x="' + (L - 6) + '" y="' + (mid + SH / 4 + 4) + '" text-anchor="end">' + esc(S.demo.away) + '</text>');
    var stack = {};
    E.forEach(function (e) {
      var key = e.t + ':' + e.side, off = stack[key] || 0, p = e.dh + e.da, hgt = p * unit, x = X(e.t) - 2.5;
      if (e.side === 1) o.push('<rect x="' + x + '" y="' + (mid - off - hgt) + '" width="5" height="' + (hgt - 1) + '" fill="' + C.made + '"/>');
      else o.push('<rect x="' + x + '" y="' + (mid + off + 1) + '" width="5" height="' + (hgt - 1) + '" fill="' + C.given + '"/>');
      stack[key] = off + hgt;
    });
    S.demo.timeouts.forEach(function (to) {
      if (to[2] !== 0) return;
      var cx = X(to[0]);
      o.push('<circle cx="' + cx + '" cy="' + mid + '" r="5" fill="' + C.bg + '" stroke="' + C.timeout + '" stroke-width="2"/>');
      o.push('<text class="lab" x="' + (cx + 8) + '" y="' + (mid + SH / 2 - 2) + '">' + (to[1] === 2 ? away : home) + ' timeout</text>');
    });
    [0, 180, 360, 540, 720].forEach(function (t) { o.push('<text x="' + X(t) + '" y="' + (H - 8) + '" text-anchor="' + (t === 0 ? 'start' : t === 720 ? 'end' : 'middle') + '">' + mmss(720 - t) + '</text>'); });
    o.push('</svg>');
    el.innerHTML = o.join('');
    var list = runs.map(function (r) {
      return '<b>' + (r.side === 1 ? home : away) + ' ' + r.us + '-' + r.them + '</b> (' + mmss(720 - E[r.a].t) + ' to ' + mmss(720 - E[r.b].t) + ')';
    });
    var rule = D.kind === 1 ? 'The all runs rule' : 'The unanswered rule', many = function (n) { return n + ' run' + (n === 1 ? '' : 's'); };
    var txt = runs.length ? rule + ' finds ' + many(runs.length) + ' of ' + D.size + ' or more points: ' + list.join('; ') + '.' : rule + ' finds no runs of ' + D.size + ' or more points in this quarter.';
    $('demoReadout').innerHTML = txt;
  }

  /* ---- 4. appendix A, every team -------------------------------- */
  var A = { d: null, games: 'r', kind: 1, team: 'OKC', sort: { key: 'givenPG', dir: -1 }, C: null, bin: -1 };
  var COLS = [
    { key: 'name', label: 'Team', dir: 1 }, { key: 'games', label: 'Games', dir: -1 }, { key: 'madePG', label: 'Made', dir: -1 },
    { key: 'givenPG', label: 'Given up', dir: -1 }, { key: 'net', label: 'Net', dir: -1 }, { key: 'largePG', label: 'Large given up', dir: -1 },
    { key: 'resid', label: 'Given up vs. expected', dir: -1 }, { key: 'pd', label: 'Point differential', dir: -1 }];
  var hashTeam = (location.hash.match(/^#team\/([A-Z]{2,4})$/) || [])[1];
  if (hashTeam) A.team = hashTeam;
  fetch('data/' + SEASON + '.json')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { A.d = d; apInit(); })
    .catch(function () { $('apCard').innerHTML = '<p>The season could not be loaded. Please refresh the page to try again.</p>'; });

  function apInit() {
    var d = A.d, abbrs = Object.keys(d.teams).sort(function (a, b) { return d.teams[a].name < d.teams[b].name ? -1 : 1; });
    if (!d.teams[A.team]) A.team = 'OKC';
    $('apTeam').innerHTML = abbrs.map(function (a) { return '<option value="' + a + '">' + esc(d.teams[a].name) + '</option>'; }).join('');
    $('apTeam').value = A.team;
    $('apTeam').addEventListener('change', function () { setTeam($('apTeam').value); });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="apGames"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { A.games = r.value; recount(); } });
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="apKind"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { A.kind = +r.value; recount(); } });
    });
    $('apCsvTeams').addEventListener('click', downloadTeams);
    $('apCsvRuns').addEventListener('click', downloadRuns);
    var plot = $('apPlot');
    plot.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      A.bin = A.bin < 0 ? 0 : Math.max(0, Math.min(SIZES.length - 1, A.bin + (e.key === 'ArrowRight' ? 1 : -1)));
      if (plot._show) plot._show(A.bin);
    });
    plot.addEventListener('blur', function () { A.bin = -1; if (plot._show) plot._show(-1); });
    A.chart = chart('apPlot', function (el, W) {
      var t = A.C && A.C.teams[A.team]; if (!t || !t.games) { el.innerHTML = ''; return; }
      backToBack(el, W, t.made, t.given, A.C.avgBins.map(function (v) { return v * t.games; }), { team: t.short, games: t.games, kind: A.kind });
    });
    recount();
    if (hashTeam) setTimeout(function () { $('appendix').scrollIntoView(); }, 50);
  }
  function recount() {
    A.C = count();
    $('apNote').textContent = A.games === 'p' ? 'Playoff games come against stronger opponents, so teams that played in the playoffs can look a little worse in this view.' : '';
    renderTeam(); renderTable();
  }
  function setTeam(a) {
    A.team = a; $('apTeam').value = a;
    if (history.replaceState) history.replaceState(null, '', '#team/' + a);
    renderTeam(); markTable();
  }
  function count() {
    var d = A.d, G = d.games, R = d.runs, kind = A.kind;
    var inc = G.stage.map(function (s) { return A.games === 'r' ? s === 0 : s <= 2; });
    var T = {};
    Object.keys(d.teams).forEach(function (a) {
      T[a] = { abbr: a, name: d.teams[a].name, short: d.teams[a].short, games: 0, w: 0, l: 0, pts: 0, opp: 0, madeN: 0, givenN: 0, largeN: 0,
               made: SIZES.map(function () { return 0; }), given: SIZES.map(function () { return 0; }), rec: {} };
    });
    for (var i = 0; i < G.id.length; i++) {
      if (!inc[i]) continue;
      var hT = T[G.h[i]], aT = T[G.a[i]];
      hT.games++; aT.games++; hT.pts += G.hs[i]; hT.opp += G.as[i]; aT.pts += G.as[i]; aT.opp += G.hs[i];
      if (G.hs[i] > G.as[i]) { hT.w++; aT.l++; } else { aT.w++; hT.l++; }
    }
    function better(x, y, keys) {
      if (!y) return true;
      for (var k = 0; k < keys.length; k++) { var a = keys[k](x), b = keys[k](y); if (a !== b) return a < b; }
      return false;
    }
    var allKeys = [function (r) { return -r.m; }, function (r) { return r.o; }, function (r) { return r.len; }, function (r) { return r.j; }];
    var unKeys = [function (r) { return -r.m; }, function (r) { return r.len; }, function (r) { return r.j; }];
    var longKeys = [function (r) { return -r.len; }, function (r) { return -r.m; }, function (r) { return r.j; }];
    for (var j = 0; j < R.g.length; j++) {
      var gi = R.g[j]; if (!inc[gi]) continue;
      var by = T[R.s[j] === 1 ? G.h[gi] : G.a[gi]], ag = T[R.s[j] === 1 ? G.a[gi] : G.h[gi]];
      var run = { j: j, g: gi, m: R.m[j], o: R.o[j], t0: R.t0[j], t1: R.t1[j], p: R.p[j], len: R.t1[j] - R.t0[j] };
      if (R.k[j] === kind) {
        var b = Math.min(run.m, 16) - 6;
        by.made[b]++; by.madeN++; ag.given[b]++; ag.givenN++;
        if (run.m >= 10) ag.largeN++;
      }
      if (R.k[j] === 1) {
        if (better(run, by.rec.allBy, allKeys)) by.rec.allBy = run;
        if (better(run, ag.rec.allAg, allKeys)) ag.rec.allAg = run;
      } else {
        if (better(run, by.rec.unBy, unKeys)) by.rec.unBy = run;
        if (better(run, ag.rec.unAg, unKeys)) ag.rec.unAg = run;
        if (better(run, by.rec.longBy, longKeys)) by.rec.longBy = run;
        if (better(run, ag.rec.longAg, longKeys)) ag.rec.longAg = run;
      }
    }
    var list = Object.keys(T).map(function (a) { return T[a]; }).filter(function (t) { return t.games > 0; });
    var games = 0, given = 0, large = 0, bins = SIZES.map(function () { return 0; });
    list.forEach(function (t) {
      t.madePG = t.madeN / t.games; t.givenPG = t.givenN / t.games; t.net = t.madePG - t.givenPG; t.largePG = t.largeN / t.games; t.pd = (t.pts - t.opp) / t.games;
      games += t.games; given += t.givenN; large += t.largeN;
      for (var b = 0; b < SIZES.length; b++) bins[b] += t.given[b];
    });
    var xs = list.map(function (t) { return t.pd; }), ys = list.map(function (t) { return t.givenPG; });
    var mx = xs.reduce(function (s, v) { return s + v; }, 0) / xs.length, my = ys.reduce(function (s, v) { return s + v; }, 0) / ys.length, sxx = 0, sxy = 0;
    for (var k = 0; k < xs.length; k++) { sxx += (xs[k] - mx) * (xs[k] - mx); sxy += (xs[k] - mx) * (ys[k] - my); }
    var slope = sxx ? sxy / sxx : 0, icpt = my - slope * mx;
    list.forEach(function (t) { t.exp = icpt + slope * t.pd; t.resid = t.givenPG - t.exp; });
    return { teams: T, list: list, avgPG: given / games, avgLargePG: large / games, avgBins: bins.map(function (v) { return v / games; }) };
  }
  function rank(t, key) { var r = 1; A.C.list.forEach(function (o) { if (o[key] > t[key] + 1e-9) r++; }); return r; }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function rankText(r, n, hi, lo) {
    if (r === 1) return 'the ' + hi + ' in the NBA';
    if (r === n) return 'the ' + lo + ' in the NBA';
    if (r <= Math.ceil(n / 2)) return ord(r) + ' ' + hi + ' in the NBA';
    return ord(n - r + 1) + ' ' + lo + ' in the NBA';
  }
  function gamesWords() { return A.games === 'r' ? 'regular season' : 'regular season and playoffs'; }
  function kindWords() { return A.kind === 1 ? 'all runs' : 'unanswered runs'; }
  function renderTeam() {
    var t = A.C.teams[A.team], n = A.C.list.length;
    if (!t || !t.games) { $('apCard').innerHTML = '<p>No games for this team with these choices.</p>'; $('apStats').innerHTML = ''; $('apRecWrap').innerHTML = ''; return; }
    $('apCard').innerHTML = '<h3>' + esc(t.name) + '</h3><p>' + SEASON + ' ' + gamesWords() + ': <b>' + t.games + '</b> games, <b>' + t.w + '-' + t.l + '</b>, point differential <b>' + sg(t.pd, 1) + '</b> per game</p>';
    var stat = function (k, v, txt) { return '<div class="rp-stat"><div class="rp-stat-k">' + k + '</div><div class="rp-stat-v">' + v + '</div><div class="rp-stat-t">' + txt + '</div></div>'; };
    $('apStats').innerHTML =
      stat('Runs made per game', t.madePG.toFixed(2), rankText(rank(t, 'madePG'), n, 'most', 'fewest')) +
      stat('Runs given up per game', t.givenPG.toFixed(2), rankText(rank(t, 'givenPG'), n, 'most', 'fewest')) +
      stat('Net runs per game', sg(t.net, 2), rankText(rank(t, 'net'), n, 'best', 'worst')) +
      stat('Given up vs. expected', sg(t.resid, 2), (t.resid >= 0 ? 'more' : 'fewer') + ' than its point differential predicts');
    $('apCaption').innerHTML = '<b>Figure A1.</b> ' + esc(t.name) + ', ' + kindWords() + ' by size, ' + SEASON + ' ' + gamesWords() + '. Runs made rise above the center line and runs given up hang below it. The white marks show an average team over the same ' + t.games + ' games.';
    A.bin = -1;
    if (A.chart) A.chart.run(true);
    renderRecords(t);
    markTable();
  }
  function renderRecords(t) {
    var G = A.d.games;
    var rows = [
      { h: 'Biggest margin', s: 'All runs', by: t.rec.allBy, ag: t.rec.allAg, v: function (r) { return (r.m + r.o) + '-' + r.o; } },
      { h: 'Most points in a row', s: 'Unanswered runs', by: t.rec.unBy, ag: t.rec.unAg, v: function (r) { return r.m + '-0'; } },
      { h: 'Longest unanswered run', s: 'Game time, first basket to last', by: t.rec.longBy, ag: t.rec.longAg, v: function (r) { return mmss(r.len); }, x: function (r) { return r.m + '-0, '; } }
    ];
    function cell(r, row) {
      if (!r) return '<td class="v">None</td><td></td>';
      var gi = r.g, home = G.h[gi] === t.abbr, opp = home ? G.a[gi] : G.h[gi];
      return '<td class="v">' + row.v(r) + '</td><td>' + (row.x ? row.x(r) : '') + (home ? 'vs. ' : 'at ') + esc(A.d.teams[opp].short) + ', ' + niceDate(G.date[gi]) +
        '<small>' + qLabel(r.p) + ' ' + mmss(qLen(r.p) - (r.t0 - qStart(r.p))) + ' to ' + mmss(qLen(r.p) - (r.t1 - qStart(r.p))) + ' &middot; <a href="../nba-games/#' + SEASON + '/' + t.abbr + '/' + G.id[gi] + '">Open the game</a></small></td>';
    }
    var h = '<p class="rp-table-t"><b>Table A1.</b> The ' + esc(t.short) + '\u2019s longest runs, ' + SEASON + ' ' + gamesWords() + '</p><table class="rp-recs"><thead><tr><th scope="col">Measure</th><th scope="col" colspan="2">Made</th><th scope="col" colspan="2">Given up</th></tr></thead><tbody>';
    rows.forEach(function (row) { h += '<tr><td><b style="color:#E8EDF4">' + row.h + '</b><small>' + row.s + '</small></td>' + cell(row.by, row) + cell(row.ag, row) + '</tr>'; });
    $('apRecWrap').innerHTML = h + '</tbody></table>';
  }
  function sortedRows() {
    var key = A.sort.key;
    return A.C.list.slice().sort(function (x, y) {
      var a = x[key], b = y[key]; if (a === b) return x.name < y.name ? -1 : 1;
      return (a < b ? -1 : 1) * A.sort.dir;
    });
  }
  function renderTable() {
    $('apTableT').innerHTML = '<b>Table A2.</b> Runs per game for all ' + A.C.list.length + ' teams, ' + kindWords() + ', ' + SEASON + ' ' + gamesWords();
    var h = '<thead><tr>' + COLS.map(function (c) {
      var on = A.sort.key === c.key;
      return '<th scope="col"' + (on ? ' aria-sort="' + (A.sort.dir < 0 ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-k="' + c.key + '">' + c.label + (on ? (A.sort.dir < 0 ? ' \u2193' : ' \u2191') : '') + '</button></th>';
    }).join('') + '</tr></thead><tbody>';
    sortedRows().forEach(function (t) {
      h += '<tr data-t="' + t.abbr + '"><td class="t"><button type="button" data-t="' + t.abbr + '">' + esc(t.name) + '</button></td><td>' + t.games + '</td><td>' + t.madePG.toFixed(2) + '</td><td>' + t.givenPG.toFixed(2) + '</td><td>' + sg(t.net, 2) + '</td><td>' + t.largePG.toFixed(2) + '</td><td>' + sg(t.resid, 2) + '</td><td>' + sg(t.pd, 1) + '</td></tr>';
    });
    $('apTable').innerHTML = h + '</tbody>';
    $('apTableNote').textContent = 'Note: An average team made and gave up ' + A.C.avgPG.toFixed(2) + ' runs per game, ' + A.C.avgLargePG.toFixed(2) + ' of them large. Given up vs. expected compares each team with a line fitted to these ' + A.C.list.length + ' teams, as in Figure 6. Select a team to show it above.';
    Array.prototype.forEach.call($('apTable').querySelectorAll('th button'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-k'), col = COLS.filter(function (c) { return c.key === k; })[0];
        A.sort = A.sort.key === k ? { key: k, dir: -A.sort.dir } : { key: k, dir: col.dir };
        renderTable();
        var nb = $('apTable').querySelector('th button[data-k="' + k + '"]'); if (nb) nb.focus();
      });
    });
    Array.prototype.forEach.call($('apTable').querySelectorAll('td.t button'), function (b) {
      b.addEventListener('click', function () { setTeam(b.getAttribute('data-t')); $('apCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    });
    markTable();
  }
  function markTable() {
    Array.prototype.forEach.call($('apTable').querySelectorAll('tbody tr'), function (tr) { tr.classList.toggle('sel', tr.getAttribute('data-t') === A.team); });
  }

  /* ---- 5. CSV downloads ------------------------------------------ */
  function csv(v) { v = String(v).replace(/\u2212/g, '-'); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function save(text, name) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function downloadTeams() {
    var lines = [['season', 'games_included', 'run_kind', 'team', 'team_name', 'games', 'wins', 'losses', 'runs_made', 'runs_given_up', 'runs_made_per_game',
      'runs_given_up_per_game', 'net_runs_per_game', 'large_runs_given_up_per_game', 'expected_given_up_per_game', 'given_up_vs_expected', 'point_differential_per_game'].join(',')];
    sortedRows().forEach(function (t) {
      lines.push([SEASON, A.games === 'r' ? 'Regular season' : 'Regular season plus playoffs', A.kind === 1 ? 'All runs' : 'Unanswered runs', t.abbr, t.name, t.games, t.w, t.l,
        t.madeN, t.givenN, t.madePG.toFixed(3), t.givenPG.toFixed(3), t.net.toFixed(3), t.largePG.toFixed(3), t.exp.toFixed(3), t.resid.toFixed(3), t.pd.toFixed(2)].map(csv).join(','));
    });
    save(lines.join('\n'), 'nba-runs-' + SEASON + '-' + (A.games === 'r' ? 'regular-season' : 'with-playoffs') + '-' + (A.kind === 1 ? 'all-runs' : 'unanswered') + '.csv');
  }
  function downloadRuns() {
    var d = A.d, G = d.games, R = d.runs, stages = ['Regular season', 'Play-In Tournament', 'Playoffs', 'NBA Cup Championship'];
    var notes = ['', 'Some plays out of order', 'Plays do not add up to the official score'];
    var lines = [['season', 'game_id', 'date', 'stage', 'home', 'away', 'run_kind', 'team', 'opponent', 'run_size', 'points_for', 'points_against', 'quarter',
      'first_basket_clock', 'last_basket_clock', 'seconds_first_to_last', 'data_note'].join(',')];
    for (var j = 0; j < R.g.length; j++) {
      var gi = R.g[j], by = R.s[j] === 1 ? G.h[gi] : G.a[gi], ag = R.s[j] === 1 ? G.a[gi] : G.h[gi], p = R.p[j];
      lines.push([SEASON, G.id[gi], G.date[gi], stages[G.stage[gi]], G.h[gi], G.a[gi], R.k[j] === 1 ? 'All runs' : 'Unanswered', by, ag, R.m[j], R.m[j] + R.o[j], R.o[j],
        qLabel(p), mmss(qLen(p) - (R.t0[j] - qStart(p))), mmss(qLen(p) - (R.t1[j] - qStart(p))), R.t1[j] - R.t0[j], notes[G.note[gi]]].map(csv).join(','));
    }
    save(lines.join('\n'), 'nba-runs-' + SEASON + '-every-run.csv');
  }
})();
