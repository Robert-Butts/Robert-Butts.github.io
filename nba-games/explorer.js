/* ============================================================
   NBA GAME EXPLORER (nba-games/explorer.js)

   1. settings
   2. loading the season and a game
   3. pickers (team, game, earlier and later)
   4. runs and the biggest swing
   5. scoreboard and summary numbers
   6. the chart
   7. hover, touch, and keyboard
   8. lists, CSV download, copy link
   9. small helpers

   No libraries. The chart is plain SVG, redrawn when the page
   is resized. Anyone who prefers reduced motion sees the line
   without the drawing animation.
   ============================================================ */
(function () {
  'use strict';

  /* ---- 1. settings ------------------------------------------ */
  /* EDIT: the seasons, newest first. To add a season, build its folder (data/<season>/) with
     build_games.py, then add one line here with the team and game the explorer opens on. */
  var SEASONS = [
    { id: '2025-26', team: 'NY', game: 401859967 },    // NBA Finals, Game 5: the Knicks win the title
    { id: '2024-25', team: 'OKC', game: 401766128 },   // NBA Finals, Game 7: the Thunder win the title
    { id: '2023-24', team: 'BOS', game: 401656363 },   // NBA Finals, Game 5: the Celtics win the title
    { id: '2022-23', team: 'DEN', game: 401544850 },   // NBA Finals, Game 5: the Nuggets win the title
    { id: '2021-22', team: 'GS', game: 401442535 }     // NBA Finals, Game 6: the Warriors win the title
  ];
  var OLD_LINKS = '2024-25';         // links made before there was a season choice (#OKC/401766128) are 2024-25 games
  var GROUPS = ['Playoffs', 'Play-In Tournament', 'NBA Cup Championship', 'In-Season Tournament Championship', 'Regular season'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* EDIT: runs. The page works runs out from the plays, so changing these needs no new data files.
     Unanswered runs: the points one team scores in a row (like 10-0).
     All runs: any stretch of RUN_WINDOW seconds or less in which one team outscores the other by at
     least the chosen margin (like 12-4). It starts and ends with that team's baskets, and when two
     overlap, the bigger one is kept (the same margin: the one with fewer points against).
     Both kinds stop at the end of each quarter, since the break works like a timeout. */
  var RUN_SIZES = [6, 7, 8, 9, 10];      // the size buttons
  var RUN_START = { u: 6, a: 8 };        // the size each kind starts at
  var RUN_WINDOW = 240;                  // all runs: 4 minutes of game time
  var SWING = 8;                         // the biggest swing ends when the other team answers with this many points

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    team: $('geTeam'), game: $('geGame'), prev: $('gePrev'), next: $('geNext'),
    season: $('geSeason'), board: $('geBoard'), stats: $('geStats'), plot: $('gePlot'), tip: $('geTip'),
    legend: $('geLegend'), summary: $('geSummary'), note: $('geNote'), lists: $('geLists'),
    csv: $('geCsv'), copy: $('geCopy'), copied: $('geCopied'),
    showTo: $('geShowTo'), chartTitle: $('geChartTitle'),
    runType: document.querySelectorAll('input[name="geRunType"]'), runSize: document.querySelectorAll('input[name="geRunSize"]')
  };

  /* runType: 'u' (unanswered) or 'a' (all runs). runSize: the smallest run each kind shades. runsOn: false when Off is picked. */
  var S = { season: null, ix: null, ixCache: {}, seasonToken: 0, team: null, gameId: null, g: null, v: null, R: null, cache: {}, cursor: -1, drawn: false, token: 0,
    runType: 'u', runSize: { u: RUN_START.u, a: RUN_START.a }, runsOn: true };

  /* ---- 2. loading ------------------------------------------- */
  /* Each season is its own folder. The page loads one season's game list, then one game at a time. */
  function seasonInfo(id) {
    for (var k = 0; k < SEASONS.length; k++) if (SEASONS[k].id === id) return SEASONS[k];
    return null;
  }
  function loadIndex(season) {
    if (S.ixCache[season]) return Promise.resolve(S.ixCache[season]);
    return fetch('data/' + season + '/games.json')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (ix) {
        ix.byId = {};
        ix.games.forEach(function (g) { ix.byId[g.id] = g; });
        S.ixCache[season] = ix;
        return ix;
      });
  }
  function loadGame(id) {
    var key = S.season + '/' + id;
    if (S.cache[key]) return Promise.resolve(S.cache[key]);
    return fetch('data/' + S.season + '/g/' + id + '.json')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (g) { S.cache[key] = g; return g; });
  }

  /* Open a season, then a team and game in it (the season's opening game when none is given). */
  function openSeason(season, team, gid) {
    var info = seasonInfo(season) || SEASONS[0];
    S.season = info.id;
    el.season.value = info.id;
    var tok = ++S.seasonToken;
    S.token++;   // a game still loading from another season is no longer wanted
    loadIndex(info.id).then(function (ix) {
      if (tok !== S.seasonToken) return;      // a newer choice arrived while loading
      S.ix = ix;
      el.team.innerHTML = Object.keys(ix.teams).map(function (a) {
        return '<option value="' + a + '">' + esc(ix.teams[a].name) + '</option>';
      }).join('');
      var t = team && ix.teams[team] ? team : info.team;
      var g = gid && ix.byId[gid] && involves(ix.byId[gid], t) ? gid : (t === info.team ? info.game : null);
      setTeam(t, g);
    }).catch(function () {
      if (tok !== S.seasonToken) return;
      el.board.innerHTML = '<p class="ge-msg" style="grid-column:1 / -1">The ' + esc(info.id) + ' season could not be loaded. Please refresh the page to try again.</p>';
    });
  }

  init();

  function init() {
    el.season.innerHTML = SEASONS.map(function (x) { return '<option value="' + x.id + '">' + x.id + '</option>'; }).join('');
    var h = parseHash();
    openSeason(h.season, h.team, h.game);

    el.season.addEventListener('change', function () { openSeason(el.season.value, S.team, null); });
    el.team.addEventListener('change', function () { setTeam(el.team.value, null); });
    el.game.addEventListener('change', function () { showGame(+el.game.value); });
    el.prev.addEventListener('click', function () { step(-1); });
    el.next.addEventListener('click', function () { step(1); });
    el.showTo.addEventListener('change', function () { draw(false); });
    Array.prototype.forEach.call(el.runType, function (r) {
      r.addEventListener('change', function () { if (r.checked) { S.runType = r.value; syncRunButtons(); redrawRuns(); } });
    });
    Array.prototype.forEach.call(el.runSize, function (r) {
      r.addEventListener('change', function () {
        if (!r.checked) return;
        var n = +r.value;
        if (n) { S.runsOn = true; S.runSize[S.runType] = n; } else S.runsOn = false;
        redrawRuns();
      });
    });
    syncRunButtons();
    window.addEventListener('hashchange', function () {
      var h2 = parseHash();
      if (h2.season && h2.season !== S.season) { openSeason(h2.season, h2.team, h2.game); return; }
      if (h2.team && S.ix && S.ix.teams[h2.team]) {
        if (h2.team !== S.team || h2.game !== S.gameId) setTeam(h2.team, h2.game);
      } else {
        writeHash();      // not a team we know: keep showing the current game
      }
    });
    el.csv.addEventListener('click', downloadCsv);
    el.copy.addEventListener('click', copyLink);
    if (window.ResizeObserver) {
      var lastW = 0;
      new ResizeObserver(function () {
        var w = el.plot.clientWidth;
        if (S.v && Math.abs(w - lastW) > 2) { lastW = w; draw(false); }
      }).observe(el.plot);
    }
    bindPointer();
  }

  /* ---- 3. pickers ------------------------------------------- */
  function involves(g, a) { return g.h === a || g.a === a; }

  function teamGames(a) {
    return S.ix.games.filter(function (g) { return involves(g, a); })
      .sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.id - y.id; });
  }

  function groupOf(g) {
    if (g.stage === 'Playoffs') return 'Playoffs';
    if (g.stage === 'Play-In Tournament') return 'Play-In Tournament';
    if (g.stage === 'NBA Cup Championship') return 'NBA Cup Championship';
    if (g.stage === 'In-Season Tournament Championship') return 'In-Season Tournament Championship';   // 2023-24
    return 'Regular season';
  }

  function setTeam(a, gid) {
    S.team = a;
    el.team.value = a;
    var list = teamGames(a);
    var html = '';
    GROUPS.forEach(function (grp) {
      var rows = list.filter(function (g) { return groupOf(g) === grp; }).reverse();   // newest first
      if (!rows.length) return;
      html += '<optgroup label="' + grp + ' (' + rows.length + ')">' + rows.map(function (g) {
        return '<option value="' + g.id + '">' + esc(gameLabel(g, a)) + '</option>';
      }).join('') + '</optgroup>';
    });
    el.game.innerHTML = html;
    if (!gid || !list.some(function (g) { return g.id === gid; })) gid = list[list.length - 1].id;
    showGame(gid);
  }

  function gameLabel(g, a) {
    var home = g.h === a, opp = home ? g.a : g.h;
    var my = home ? g.hs : g.as, their = home ? g.as : g.hs;
    var d = g.date.split('-');
    var s = MONTHS[+d[1] - 1] + ' ' + (+d[2]) + '  ·  ' + (home ? 'vs ' : 'at ') + opp + '  ·  ' + (my > their ? 'W ' : 'L ') + my + '-' + their;
    if (g.ot) s += g.ot === 1 ? ' (OT)' : ' (' + g.ot + 'OT)';
    if (g.stage === 'Playoffs' || g.stage === 'Play-In Tournament') s += '  ·  ' + g.detail.replace(/^(East|West) /, '').replace('NBA Finals, ', 'Finals, ');
    else if (g.detail && /(NBA Cup|In-Season Tournament) (quarter|semi)/.test(g.detail)) s += '  ·  ' + g.detail;
    return s;
  }

  function step(dir) {
    var list = teamGames(S.team);
    var i = list.findIndex(function (g) { return g.id === S.gameId; });
    var j = i + dir;
    if (j >= 0 && j < list.length) showGame(list[j].id);
  }

  function updateSteps() {
    var list = teamGames(S.team);
    var i = list.findIndex(function (g) { return g.id === S.gameId; });
    el.prev.disabled = i <= 0;
    el.next.disabled = i >= list.length - 1;
  }

  function showGame(id) {
    S.gameId = id;
    el.game.value = String(id);
    updateSteps();
    writeHash();
    var token = ++S.token;
    loadGame(id).then(function (g) {
      if (token !== S.token) return;      // a newer choice arrived while loading
      S.g = g;
      S.v = view(g, S.team);
      S.R = runsOf(g);
      S.cursor = -1;
      renderBoard();
      renderStats();
      renderNote();
      draw(true);
      renderLists();
    }).catch(function () {
      if (token !== S.token) return;
      el.plot.innerHTML = '<p class="ge-msg">This game could not be loaded. Please try another game or refresh the page.</p>';
    });
  }

  /* A link to one game: #2025-26/NY/401859967 (season, team, game). Links from before there was a
     season choice (#OKC/401766128) open that game in OLD_LINKS; a team alone (#OKC) opens the newest season. */
  function parseHash() {
    var m = (location.hash || '').replace('#', '').split('/').map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
    var season = null;
    if (/^\d{4}-\d{2}$/.test(m[0] || '')) season = m.shift();
    var team = m[0] ? m[0].toUpperCase() : null, game = m[1] ? +m[1] : null;
    if (!season && game) season = OLD_LINKS;
    if (season && !seasonInfo(season)) season = null;
    return { season: season, team: team, game: game };
  }
  function writeHash() {
    var h = '#' + S.season + '/' + S.team + '/' + S.gameId;
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  /* The game from the chosen team's point of view. */
  function view(g, a) {
    var selHome = g.home.abbr === a;
    var sel = selHome ? g.home : g.away, opp = selHome ? g.away : g.home;
    var sign = selHome ? 1 : -1;
    var T = S.ix.teams;
    var end = 2880 + Math.max(0, g.periods - 4) * 300;
    var ev = [{ i: -1, t: 0, m: 0 }];
    var ph = 0, pa = 0;
    g.plays.forEach(function (p, i) {
      if (p[3] !== ph || p[4] !== pa) {
        ev.push({ i: i, t: p[0], m: sign * (p[3] - p[4]) });
        ph = p[3]; pa = p[4];
      }
    });
    // time in the lead
    var lead = { sel: 0, opp: 0, tie: 0 };
    for (var k = 0; k < ev.length; k++) {
      var t1 = k + 1 < ev.length ? ev[k + 1].t : end;
      var dur = Math.max(0, t1 - ev[k].t);
      if (ev[k].m > 0) lead.sel += dur; else if (ev[k].m < 0) lead.opp += dur; else lead.tie += dur;
    }
    var selKey = selHome ? 'home' : 'away', oppKey = selHome ? 'away' : 'home';
    return {
      selHome: selHome, sign: sign, end: end, ev: ev, lead: lead,
      sel: { abbr: sel.abbr, color: sel.color, name: T[sel.abbr].name, short: T[sel.abbr].short, side: selHome ? 1 : 2, key: selKey },
      opp: { abbr: opp.abbr, color: opp.color, name: T[opp.abbr].name, short: T[opp.abbr].short, side: selHome ? 2 : 1, key: oppKey }
    };
  }

  /* ---- 4. runs and the biggest swing ------------------------- */
  /* Every made basket or free throw, with the points each team scored on it. */
  function scoringEvents(g) {
    var out = [], ph = 0, pa = 0;
    g.plays.forEach(function (p, i) {
      if (p[3] === ph && p[4] === pa) return;
      var dh = Math.max(0, p[3] - ph), da = Math.max(0, p[4] - pa);
      out.push({ i: i, t: p[0], per: p[1], dh: dh, da: da, side: dh > 0 && !da ? 1 : da > 0 && !dh ? 2 : 0 });
      ph = p[3]; pa = p[4];
    });
    return out;
  }

  /* Worked out once per game: every unanswered run, every stretch that could count as a run,
     and the biggest swing. Each run is { side, a, b, us, them }, where a and b are its first
     and last scoring events. */
  function runsOf(g) {
    if (g._runs) return g._runs;
    var E = scoringEvents(g);
    // unanswered runs, of any size
    var u = [], cur = null;
    E.forEach(function (e, k) {
      if (cur && (e.side !== cur.side || e.per !== E[cur.b].per)) { u.push(cur); cur = null; }
      if (!e.side) return;
      var pts = e.side === 1 ? e.dh : e.da;
      if (cur) { cur.b = k; cur.us += pts; } else cur = { side: e.side, a: k, b: k, us: pts, them: 0 };
    });
    if (cur) u.push(cur);
    // every stretch within RUN_WINDOW, in one quarter, that starts and ends with the same team's
    // baskets and that team wins by at least the smallest button
    var c = [];
    for (var a = 0; a < E.length; a++) {
      var ea = E[a];
      if (!ea.side) continue;
      var h = 0, w = 0;
      for (var b = a; b < E.length; b++) {
        var eb = E[b];
        if (eb.per !== ea.per || eb.t - ea.t > RUN_WINDOW) break;
        h += eb.dh; w += eb.da;
        if (eb.side !== ea.side) continue;
        var us = ea.side === 1 ? h : w, them = ea.side === 1 ? w : h;
        if (us - them >= RUN_SIZES[0]) c.push({ side: ea.side, a: a, b: b, us: us, them: them });
      }
    }
    // biggest margin first; for the same margin, fewer points against, then the shorter stretch
    c.sort(function (x, y) {
      return (y.us - y.them) - (x.us - x.them) || x.them - y.them || (E[x.b].t - E[x.a].t) - (E[y.b].t - E[y.a].t) || x.a - y.a;
    });
    g._runs = { E: E, u: u, cands: c, picked: {}, swing: biggestSwing(E) };
    return g._runs;
  }

  /* The runs to show for the kind and size picked. */
  function currentRuns() {
    var R = S.R, n = S.runSize[S.runType];
    if (!R) return [];
    if (S.runType === 'u') return R.u.filter(function (r) { return r.us >= n; });
    if (R.picked[n]) return R.picked[n];
    var used = [], out = [];
    R.cands.forEach(function (r) {
      if (r.us - r.them < n) return;
      for (var k = r.a; k <= r.b; k++) if (used[k]) return;
      for (k = r.a; k <= r.b; k++) used[k] = 1;
      out.push(r);
    });
    out.sort(function (x, y) { return x.a - y.a; });
    R.picked[n] = out;
    return out;
  }

  /* The biggest swing: follow the score difference from each low point to the next high point.
     A swing ends only when the other team answers with SWING points of its own, so it can last
     many minutes and cross quarters. The biggest one is often the stretch that decided the game. */
  function biggestSwing(E) {
    var m = [0], P = [{ h: 0, w: 0 }], h = 0, w = 0;
    E.forEach(function (e) { h += e.dh; w += e.da; m.push(h - w); P.push({ h: h, w: w }); });
    var dir = 0, start = 0, ext = 0, lo = 0, hi = 0, best = null;
    var done = function (s0, e0) {
      var net = Math.abs(m[e0] - m[s0]);
      if (!best || net > best.net) best = { s: s0, e: e0, net: net, side: m[e0] > m[s0] ? 1 : 2,
        home: P[e0].h - P[s0].h, away: P[e0].w - P[s0].w };
    };
    for (var i = 1; i < m.length; i++) {
      if (!dir) {
        if (m[i] - m[lo] >= SWING) { dir = 1; start = lo; ext = i; }
        else if (m[hi] - m[i] >= SWING) { dir = -1; start = hi; ext = i; }
        else { if (m[i] < m[lo]) lo = i; if (m[i] > m[hi]) hi = i; }
        continue;
      }
      if (dir === 1) {
        if (m[i] > m[ext]) ext = i;
        else if (m[ext] - m[i] >= SWING) { done(start, ext); start = ext; ext = i; dir = -1; }
      } else {
        if (m[i] < m[ext]) ext = i;
        else if (m[i] - m[ext] >= SWING) { done(start, ext); start = ext; ext = i; dir = 1; }
      }
    }
    if (dir && Math.abs(m[ext] - m[start]) >= SWING) done(start, ext);
    return best;   // s and e count scoring events from 1 (0 is the opening tip)
  }

  /* The buttons show the kind and size picked; Off shows when shading is turned off. */
  function syncRunButtons() {
    Array.prototype.forEach.call(el.runType, function (r) { r.checked = r.value === S.runType; });
    Array.prototype.forEach.call(el.runSize, function (r) { r.checked = S.runsOn ? +r.value === S.runSize[S.runType] : r.value === '0'; });
  }
  function redrawRuns() { if (!S.v) return; draw(false); renderLists(); }

  /* ---- 5. scoreboard and summary numbers --------------------- */
  function renderBoard() {
    var g = S.g, v = S.v, T = S.ix.teams;
    function side(key) {
      var t = g[key], other = g[key === 'home' ? 'away' : 'home'];
      var isSel = t.abbr === v.sel.abbr;
      return '<div class="ge-side ' + key + (isSel ? ' sel' : '') + (t.score > other.score ? ' won' : '') + '" style="--tc:' + t.color + '">' +
        '<div class="ge-badge" aria-hidden="true">' + esc(t.abbr) + '</div>' +
        '<div class="ge-tname">' + esc(T[t.abbr].name) + '</div>' +
        '<div class="ge-ha">' + (key === 'home' ? 'Home' : 'Away') + (isSel ? ' · <b>Following</b>' : '') + '</div>' +
        '<div class="ge-score"><span class="ge-sr">' + esc(T[t.abbr].short) + ' </span>' + t.score + '</div>' +
        '</div>';
    }
    var d = g.date.split('-');
    var dt = new Date(+d[0], +d[1] - 1, +d[2]);
    var dateStr = DAYS[dt.getDay()] + ', ' + MONTHS_LONG[dt.getMonth()] + ' ' + dt.getDate() + ', ' + dt.getFullYear();
    var tip = tipoff(g.start);
    var place = esc(g.venue || '') + (g.city ? ', ' + esc(g.city) + (g.state && g.state.length <= 3 ? ', ' + esc(g.state) : '') : '');
    var heads = '', ra = '', rh = '';
    var n = Math.max(g.home.lines.length, g.away.lines.length);
    for (var q = 0; q < n; q++) {
      heads += '<th scope="col">' + (q < 4 ? 'Q' + (q + 1) : (q === 4 ? 'OT' : (q - 3) + 'OT')) + '</th>';
      ra += '<td>' + (g.away.lines[q] != null ? g.away.lines[q] : '') + '</td>';
      rh += '<td>' + (g.home.lines[q] != null ? g.home.lines[q] : '') + '</td>';
    }
    var lines = n ? '<table class="ge-lines"><caption class="ge-sr">Points by quarter</caption><thead><tr><th></th>' + heads + '<th scope="col">T</th></tr></thead><tbody>' +
      '<tr><th scope="row">' + esc(g.away.abbr) + '</th>' + ra + '<td class="t">' + g.away.score + '</td></tr>' +
      '<tr><th scope="row">' + esc(g.home.abbr) + '</th>' + rh + '<td class="t">' + g.home.score + '</td></tr></tbody></table>' : '';
    el.board.innerHTML = side('away') +
      '<div class="ge-mid">' +
        '<div><div class="ge-stage">' + esc(g.stage) + '</div>' + (g.detail ? '<div class="ge-detail">' + esc(g.detail) + '</div>' : '') + '</div>' +
        '<div class="ge-facts"><span><b>' + dateStr + '</b>' + (tip ? ', ' + tip : '') + '</span><span>' + place + '</span>' +
          (g.attendance ? '<span>Attendance ' + g.attendance.toLocaleString('en-US') + '</span>' : '') + '</div>' +
        lines +
        '<button class="ge-swap" type="button" id="geSwap">Follow the ' + esc(v.opp.short) + ' instead</button>' +
      '</div>' +
      side('home');
    $('geSwap').addEventListener('click', function () { setTeam(v.opp.abbr, g.id); });
    el.chartTitle.textContent = v.sel.short + ' and ' + v.opp.short + ': score difference throughout the game';
  }

  function renderStats() {
    var g = S.g, v = S.v;
    function pair(selVal, oppVal) {
      return '<div class="ge-pair">' +
        '<div style="--tc:' + v.sel.color + '"><span><i></i>' + esc(v.sel.short) + '</span><b>' + selVal + '</b></div>' +
        '<div style="--tc:' + v.opp.color + '"><span><i></i>' + esc(v.opp.short) + '</span><b>' + oppVal + '</b></div></div>';
    }
    var R = S.R, best = { 1: 0, 2: 0 };
    R.u.forEach(function (r) { best[r.side] = Math.max(best[r.side], r.us); });
    function run(side) { return best[side] ? best[side] + '-0' : 'None'; }
    var sw = R.swing, swing = '<div class="ge-stat-v">None</div>';
    if (sw) {
      var t = sw.side === v.sel.side ? v.sel : v.opp;
      var us = sw.side === 1 ? sw.home : sw.away, them = sw.side === 1 ? sw.away : sw.home;
      var from = sw.s ? clockLabel(g.plays[R.E[sw.s - 1].i]) : 'Q1 12:00', to = clockLabel(g.plays[R.E[sw.e - 1].i]);
      swing = '<div class="ge-pair"><div style="--tc:' + t.color + '"><span><i></i>' + esc(t.short) + '</span><b>' + us + '-' + them + '</b></div></div>' +
        '<div class="ge-stat-t">' + from + ' to ' + to + '</div>';
    }
    el.stats.innerHTML =
      '<div class="ge-stat"><div class="ge-stat-k">Lead changes</div><div class="ge-stat-v">' + g.leadChanges.length + '</div></div>' +
      '<div class="ge-stat"><div class="ge-stat-k">Times tied</div><div class="ge-stat-v">' + g.ties + '</div></div>' +
      '<div class="ge-stat"><div class="ge-stat-k">Largest lead</div>' + pair(g.largest[v.sel.key], g.largest[v.opp.key]) + '</div>' +
      '<div class="ge-stat"><div class="ge-stat-k">Biggest run</div>' + pair(run(v.sel.side), run(v.opp.side)) + '</div>' +
      '<div class="ge-stat"><div class="ge-stat-k">Biggest swing</div>' + swing + '</div>' +
      '<div class="ge-stat"><div class="ge-stat-k">Time in the lead</div>' + pair(mmss(v.lead.sel), mmss(v.lead.opp)) + '</div>';
  }

  function renderNote() {
    el.note.innerHTML = S.g.dataNote ? '<p class="ge-note"><b>About this game’s data.</b> ' + esc(S.g.dataNote) + '</p>' : '';
  }

  /* ---- 6. the chart ------------------------------------------ */
  var geo = null;   // sizes and scales from the last drawing, used by hover

  function draw(animate) {
    var g = S.g, v = S.v;
    if (!g) return;
    var W = Math.max(280, el.plot.clientWidth);
    var small = W < 620;
    var showTo = el.showTo.checked, showRuns = S.runsOn;
    var L = small ? 34 : 50, R = 10, T = 28;
    var PH = small ? 230 : 330;
    var H = T + PH + 10;
    var x = function (t) { return L + (t / v.end) * (W - L - R); };
    // each side gets the room it needs (at least 10 points), so a blowout
    // does not squeeze the line into half of the chart
    var up = 0, dn = 0;
    v.ev.forEach(function (e) { up = Math.max(up, e.m); dn = Math.max(dn, -e.m); });
    var big = Math.max(up, dn);
    var stepV = big <= 12 ? 5 : big <= 32 ? 10 : 20;
    var top = Math.max(10, Math.ceil((up + 2) / stepV) * stepV);
    var bot = Math.max(10, Math.ceil((dn + 2) / stepV) * stepV);
    var y = function (m) { return T + (top - m) / (top + bot) * PH; };
    var y0 = y(0);
    var id = 'g' + (++uid);
    var o = [];

    // the summary goes in aria-label, not a <title>: browsers show an SVG title as a tooltip on hover,
    // on top of the chart's own hover box. Screen readers read either one.
    o.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(chartSummary()) + '">');
    o.push('<defs>' +
      '<clipPath id="' + id + 'up"><rect x="0" y="0" width="' + W + '" height="' + y0 + '"/></clipPath>' +
      '<clipPath id="' + id + 'dn"><rect x="0" y="' + y0 + '" width="' + W + '" height="' + (H - y0) + '"/></clipPath>' +
      '<clipPath id="' + id + 'rv"><rect id="' + id + 'rvr" x="0" y="0" width="' + (animate && !reduce ? L : W) + '" height="' + H + '"/></clipPath>' +
      '</defs>');

    // quarter bands, lines, and labels
    for (var p = 1; p <= g.periods; p++) {
      var a = p <= 4 ? (p - 1) * 720 : 2880 + (p - 5) * 300;
      var b = p <= 4 ? p * 720 : a + 300;
      if (p % 2 === 0) o.push('<rect x="' + x(a) + '" y="' + T + '" width="' + (x(b) - x(a)) + '" height="' + PH + '" fill="rgba(255,255,255,.018)"/>');
      if (p > 1) o.push('<line x1="' + x(a) + '" x2="' + x(a) + '" y1="' + (T - 6) + '" y2="' + (H - 2) + '" stroke="rgba(255,255,255,.12)" stroke-dasharray="3 4"/>');
      var lab = p <= 4 ? 'Q' + p : (p === 5 ? 'OT' : (p - 4) + 'OT');
      o.push('<text class="q-lab" x="' + ((x(a) + x(b)) / 2) + '" y="' + (T - 10) + '" text-anchor="middle">' + lab + '</text>');
    }

    // y grid and labels
    for (var m = -bot; m <= top; m += stepV) {
      if (m === 0) continue;
      o.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(m) + '" y2="' + y(m) + '" stroke="rgba(255,255,255,.05)"/>');
      o.push('<text x="' + (L - 8) + '" y="' + (y(m) + 3.5) + '" text-anchor="end">' + Math.abs(m) + '</text>');
    }
    o.push('<text x="' + (L - 8) + '" y="' + (y0 + 3.5) + '" text-anchor="end">0</text>');
    o.push('<text class="lead-lab" x="' + (L + 8) + '" y="' + (T + 14) + '" style="fill:' + v.sel.color + '">' + esc(v.sel.short.toUpperCase()) + ' LEAD</text>');
    o.push('<text class="lead-lab" x="' + (L + 8) + '" y="' + (T + PH - 8) + '" style="fill:' + v.opp.color + '">' + esc(v.opp.short.toUpperCase()) + ' LEAD</text>');

    // runs: shaded from the first basket to the last, labeled with the score of the run (like 9-0 or 12-4)
    if (showRuns) {
      var E = S.R.E;
      currentRuns().forEach(function (r) {
        var isSel = r.side === v.sel.side, c = isSel ? v.sel.color : v.opp.color;
        var x1 = x(E[r.a].t), x2 = Math.max(x(E[r.b].t), x1 + 3), lab = r.us + '-' + r.them;
        o.push('<rect x="' + x1 + '" y="' + T + '" width="' + (x2 - x1) + '" height="' + PH + '" fill="' + c + '" fill-opacity=".1"/>');
        o.push('<rect x="' + x1 + '" y="' + (isSel ? T : T + PH - 3) + '" width="' + (x2 - x1) + '" height="3" fill="' + c + '" fill-opacity=".8"/>');
        if (x2 - x1 >= lab.length * 6.4 + 4) o.push('<text class="run-lab" x="' + ((x1 + x2) / 2) + '" y="' + (isSel ? T + 30 : T + PH - 24) + '" text-anchor="middle" style="fill:' + c + '">' + lab + '</text>');
      });
    }

    // zero line
    o.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y0 + '" y2="' + y0 + '" stroke="rgba(255,255,255,.32)"/>');

    // the stepped line and its fill
    var d = 'M' + x(0) + ',' + y0;
    for (var k = 1; k < v.ev.length; k++) d += 'H' + x(v.ev[k].t).toFixed(1) + 'V' + y(v.ev[k].m).toFixed(1);
    d += 'H' + x(v.end).toFixed(1);
    var area = d + 'V' + y0 + 'H' + x(0) + 'Z';
    o.push('<g clip-path="url(#' + id + 'rv)">');
    o.push('<g clip-path="url(#' + id + 'up)"><path d="' + area + '" fill="' + v.sel.color + '" fill-opacity=".16"/><path d="' + d + '" fill="none" stroke="' + v.sel.color + '" stroke-width="2" stroke-linejoin="round"/></g>');
    o.push('<g clip-path="url(#' + id + 'dn)"><path d="' + area + '" fill="' + v.opp.color + '" fill-opacity=".16"/><path d="' + d + '" fill="none" stroke="' + v.opp.color + '" stroke-width="2" stroke-linejoin="round"/></g>');

    // timeouts: on the line, at the moment and score of each one, in the color of the team that
    // called it (a ring for a mandatory timeout). Two at the same moment sit side by side.
    var spots = [];
    if (showTo) {
      var seen = {};
      g.timeouts.forEach(function (to) {
        var pl = g.plays[to[0]], c = pl[5] === v.sel.side ? v.sel.color : v.opp.color;
        var cx = x(pl[0]), cy = y(v.sign * (pl[3] - pl[4])), key = Math.round(cx / 4) + ':' + Math.round(cy);
        seen[key] = (seen[key] || 0) + 1;
        cx += (seen[key] - 1) * (small ? 7 : 9);
        spots.push({ to: to, x: cx, y: cy });
        var rr = small ? 4.2 : 5.6;   // smaller on phones, where the chart is small
        if (to[1]) o.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + (rr - 0.6) + '" fill="#161B23" stroke="' + c + '" stroke-width="' + (small ? 1.8 : 2.2) + '"/>');
        else o.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + rr + '" fill="' + c + '" stroke="#161B23" stroke-width="' + (small ? 1.5 : 2) + '"/>');
      });
    }
    o.push('</g>');

    // hover marks (moved by the pointer code)
    o.push('<line id="' + id + 'hx" x1="0" x2="0" y1="' + T + '" y2="' + (H - 2) + '" stroke="rgba(255,255,255,.35)" stroke-width="1" visibility="hidden"/>');
    o.push('<circle id="' + id + 'hd" r="5" fill="#E8EDF4" stroke="#161B23" stroke-width="2" visibility="hidden"/>');
    o.push('</svg>');
    el.plot.innerHTML = o.join('');

    geo = { W: W, H: H, L: L, R: R, T: T, PH: PH, x: x, y: y, spots: spots, id: id, small: small };
    renderLegend(showRuns, showTo);
    el.summary.textContent = chartSummary();
    hideHover();

    if (animate && !reduce) {
      var rect = document.getElementById(id + 'rvr'), t0 = null, dur = 900;
      var tick = function (now) {
        if (!rect.isConnected) return;
        if (t0 === null) t0 = now;
        var k = Math.min(1, (now - t0) / dur);
        k = 1 - Math.pow(1 - k, 3);
        rect.setAttribute('width', L + k * (W - L));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  var uid = 0;

  function runWords() {
    var n = S.runSize[S.runType];
    return S.runType === 'u' ? 'Unanswered run of ' + n + ' or more points' : 'Run: outscored the other team by ' + n + ' or more within ' + (RUN_WINDOW / 60) + ' minutes';
  }

  function renderLegend(runs, to) {
    var out = [];
    if (runs) out.push('<span><svg width="14" height="12"><rect x="0" y="0" width="14" height="12" fill="#8B97A7" fill-opacity=".25"/><rect x="0" y="0" width="14" height="3" fill="#8B97A7"/></svg>' + runWords() + '</span>');
    if (to) {
      out.push('<span><svg width="12" height="12"><circle cx="6" cy="6" r="4.6" fill="#8B97A7"/></svg>Timeout called by the team</span>');
      out.push('<span><svg width="12" height="12"><circle cx="6" cy="6" r="4.2" fill="none" stroke="#8B97A7" stroke-width="1.6"/></svg>Mandatory timeout</span>');
    }
    el.legend.innerHTML = out.join('');
  }

  function chartSummary() {
    var g = S.g, v = S.v;
    var selS = g[v.sel.key].score, oppS = g[v.opp.key].score;
    var winner = selS > oppS ? v.sel.short : v.opp.short;
    var s = 'The ' + winner + ' won ' + Math.max(selS, oppS) + ' to ' + Math.min(selS, oppS) + '. ';
    s += 'The ' + v.sel.short + ' led for ' + mmss(v.lead.sel) + ' and the ' + v.opp.short + ' led for ' + mmss(v.lead.opp) + '. ';
    s += 'The ' + poss(v.sel.short) + ' largest lead was ' + g.largest[v.sel.key] + ' points, and the ' + poss(v.opp.short) + ' largest lead was ' + g.largest[v.opp.key] + ' points. ';
    s += 'The lead changed hands ' + g.leadChanges.length + (g.leadChanges.length === 1 ? ' time' : ' times') + ', and the score was tied ' + g.ties + (g.ties === 1 ? ' time.' : ' times.');
    if (S.runsOn) {
      var n = currentRuns().length, k = S.runSize[S.runType];
      s += ' The chart shades ' + n + (S.runType === 'u' ? ' unanswered' : '') + (n === 1 ? ' run' : ' runs') + ' of ' + k + ' or more points.';
    }
    return s;
  }

  /* ---- 7. hover, touch, and keyboard ------------------------- */
  function bindPointer() {
    var p = el.plot;
    p.addEventListener('pointermove', onPoint);
    p.addEventListener('pointerdown', onPoint);
    p.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideHover(); });
    p.addEventListener('keydown', function (e) {
      if (!S.v) return;
      var n = S.v.ev.length - 1, c = S.cursor < 0 ? 0 : S.cursor;
      if (e.key === 'ArrowRight') c = Math.min(n, c + 1);
      else if (e.key === 'ArrowLeft') c = Math.max(1, c - 1);
      else if (e.key === 'Home') c = 1;
      else if (e.key === 'End') c = n;
      else if (e.key === 'Escape') { hideHover(); return; }
      else return;
      e.preventDefault();
      if (c < 1) c = 1;
      S.cursor = c;
      showScore(c);
    });
    p.addEventListener('blur', hideHover);
  }

  function onPoint(e) {
    if (!geo || !S.v) return;
    var r = el.plot.getBoundingClientRect();
    var scale = geo.W / r.width;
    var px = (e.clientX - r.left) * scale, py = (e.clientY - r.top) * scale;
    if (px < geo.L - 4 || px > geo.W) { hideHover(); return; }
    var t = (px - geo.L) / (geo.W - geo.L - geo.R) * S.v.end;
    // over a timeout dot? (a little more room for a finger)
    var reach = e.pointerType === 'touch' ? 16 : 10, best = null, bd = 1e9;
    geo.spots.forEach(function (sp) {
      var dd = Math.hypot(sp.x - px, sp.y - py);
      if (dd < bd) { bd = dd; best = sp; }
    });
    if (best && bd <= reach) { showTimeout(best); return; }
    // nearest scoring play at or before this moment
    var ev = S.v.ev, lo = 1, hi = ev.length - 1, c = 1;
    if (hi < 1) return;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (ev[mid].t <= t) { c = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (c + 1 < ev.length && Math.abs(ev[c + 1].t - t) < Math.abs(ev[c].t - t) && geo.x(ev[c + 1].t) - px < 6) c = c + 1;
    S.cursor = c;
    showScore(c);
  }

  function showScore(c) {
    var g = S.g, v = S.v, e = v.ev[c], pl = g.plays[e.i];
    var selS = v.selHome ? pl[3] : pl[4], oppS = v.selHome ? pl[4] : pl[3];
    var lead = e.m > 0 ? v.sel.short + ' lead by ' + e.m : e.m < 0 ? v.opp.short + ' lead by ' + (-e.m) : 'Tied';
    var color = e.m > 0 ? v.sel.color : e.m < 0 ? v.opp.color : '#8B97A7';
    var isLc = g.leadChanges.indexOf(e.i) >= 0;
    el.tip.innerHTML = '<div class="k">' + clockLabel(pl) + (isLc ? ' · Lead change' : '') + '</div>' +
      '<div class="s">' + esc(v.sel.short) + ' ' + selS + ', ' + esc(v.opp.short) + ' ' + oppS + '</div>' +
      '<div class="m" style="color:' + color + '">' + esc(lead) + '</div>' +
      '<div class="d">' + esc(playText(e.i)) + '</div>';
    placeHover(geo.x(e.t), geo.y(e.m), true);
  }

  /* Points scored on play i: {side: 1 home, 2 away, 0 unclear, pts} */
  function pointsOn(i) {
    var pl = S.g.plays[i], pr = prevScore(i), dh = pl[3] - pr[3], da = pl[4] - pr[4];
    return { side: dh > 0 && !da ? 1 : da > 0 && !dh ? 2 : 0, pts: Math.max(dh, 0) + Math.max(da, 0) };
  }

  /* This page's own line for any play, written from the facts in the data file:
       Andrew Nembhard: pull-up jump shot from 14 feet (2 points)
       Nic Claxton: missed cutting dunk from 7 feet. Block: Giannis Antetokounmpo
       Bad pass turnover: Joe Harris. Steal: Jrue Holiday
     Each play is [seconds, period, clock, home score, away score, side, type,
     player, second player, feet, extra]; build_games.py explains the last four. */
  function playText(i) {
    var g = S.g, pl = g.plays[i], type = g.types[pl[6]], t = String(type || '').toLowerCase();
    var who = pl[7] || (pl[5] ? teamShort(pl[5]) : ''), second = pl[8] || '', feet = pl[9] || 0, extra = pl[10] || '';
    var pr = i ? g.plays[i - 1] : [0, 1, '12:00', 0, 0];
    var scored = pl[3] !== pr[3] || pl[4] !== pr[4], got = scored ? pointsOn(i) : { side: 0, pts: 0 };
    var shot = shotName(type), free = /free throw/.test(t);
    if (shot) {
      var made = scored || extra === 'made';
      if (!free && (extra === 3 || (made && got.pts === 3))) shot = /jump shot$/.test(shot) ? shot.replace(/jump shot$/, 'three-pointer') : 'three-point ' + shot;
      return (who ? who + ': ' : '') + (made ? '' : 'missed ') + shot + (feet ? ' from ' + feet + (feet === 1 ? ' foot' : ' feet') : '') +
        (got.side ? ' (' + got.pts + (got.pts === 1 ? ' point' : ' points') + ')' : '') +
        (second ? (made ? '. Assist: ' : '. Block: ') + second : '');
    }
    if (t === 'substitution') return 'Substitution' + (pl[7] || second ? ': ' : '') + [pl[7] ? pl[7] + ' in' : '', second ? second + ' out' : ''].filter(Boolean).join(', ');
    if (t === 'jumpball') return 'Jump ball' + (pl[7] ? ': ' + pl[7] + ' against ' + second : '') + (extra ? '. Possession: ' + extra : '');
    if (t === 'end period') return 'End of ' + (pl[1] <= 4 ? 'Q' + pl[1] : 'overtime' + (pl[1] > 5 ? ' ' + (pl[1] - 4) : ''));
    if (t === 'end game') return 'End of the game';
    var label = playLabel(t);
    if (/rebound/.test(t) && !pl[7]) label = 'Team ' + label.toLowerCase();
    if (/^double/.test(t) && second) return label + ' on ' + who + ' and ' + second;
    var tail = !second ? '' : /turnover|traveling/.test(t) ? '. Steal: ' + second : '. Fouled: ' + second;
    return label + (who ? ': ' + who : '') + tail;
  }
  function teamShort(side) {
    var v = S.v;
    return (side === v.sel.side ? v.sel : v.opp).short;
  }

  /* Play type labels turned into everyday words: "Layup Driving Reverse" to "driving reverse layup" */
  function shotName(type) {
    var t = String(type || '').toLowerCase(), m = /^free throw - (.+)$/.exec(t);
    if (m) {
      var k = /^(.*?)\s*(\d of \d)?$/.exec(m[1]);
      return (k[1] ? k[1] + ' ' : '') + 'free throw' + (k[2] ? ', ' + k[2] : '');
    }
    if (/default/.test(t)) return 'shot';
    if (/turnover|foul|violation|clock/.test(t) || !/shot|layup|dunk|hook/.test(t)) return '';
    t = t.replace('pullup', 'pull-up').replace('step back', 'step-back').replace('fade away', 'fadeaway').replace('alley oop', 'alley-oop');
    if (t === 'tip shot') return 'tip-in';
    var kind = /layup/.test(t) ? 'layup' : /dunk/.test(t) ? 'dunk' : /hook/.test(t) ? 'hook shot' : 'jump shot';
    var rest = t.replace(/\b(jump|shot|layup|dunk|hook)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return (rest ? rest + ' ' : '') + kind;
  }
  function playLabel(t) {
    var m = /^out of bounds - (.+) turnover$/.exec(t), n = /^(coach's challenge|ref-initiated review) \((.+)\)$/.exec(t);
    if (m) t = (m[1] === 'step' ? 'stepped' : m[1] + ',') + ' out of bounds turnover';
    else if (n) t = (n[1] === "coach's challenge" ? n[1] : 'referee review') + ', ' + (n[2] === 'overturned' ? 'call overturned' : n[2] === 'replaycenter' ? 'sent to the replay center' : 'call ' + n[2]);
    else t = { 'full timeout': 'timeout', 'challenge': "coach's challenge", 'disc dribble turnover': 'discontinued dribble turnover', 'no turnover': 'turnover', 'no foul': 'foul', 'no violation': 'violation', 'lane': 'lane violation', 'double lane': 'double lane violation', 'jump ball': 'jump ball violation', 'kicked ball': 'kicked ball violation', 'not available': 'play not listed' }[t] || t;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function showTimeout(sp) {
    var g = S.g, v = S.v, to = sp.to, pl = g.plays[to[0]];
    var who = pl[5] === v.sel.side ? v.sel : v.opp;
    var selS = v.selHome ? pl[3] : pl[4], oppS = v.selHome ? pl[4] : pl[3];
    var why = to[1] === 1 ? 'Mandatory timeout. No team called a timeout before 6:59, so the rules charge this one to the home team.'
      : to[1] === 2 ? 'Mandatory timeout. No other timeout came before 2:59, so the rules charge this one to the team not yet charged.'
      : 'Called by the ' + who.short + '.';
    el.tip.innerHTML = '<div class="k">' + clockLabel(pl) + ' · Timeout</div>' +
      '<div class="s">' + esc(who.short) + ' timeout</div>' +
      '<div class="m" style="color:#8B97A7">Score: ' + esc(v.sel.short) + ' ' + selS + ', ' + esc(v.opp.short) + ' ' + oppS + '</div>' +
      '<div class="d">' + esc(why) + '</div>';
    placeHover(sp.x, sp.y, false);
  }

  function placeHover(px, py, dot) {
    var hx = document.getElementById(geo.id + 'hx'), hd = document.getElementById(geo.id + 'hd');
    if (hx) { hx.setAttribute('x1', px); hx.setAttribute('x2', px); hx.setAttribute('visibility', 'visible'); }
    if (hd) { hd.setAttribute('cx', px); hd.setAttribute('cy', py); hd.setAttribute('visibility', dot ? 'visible' : 'hidden'); }
    el.tip.classList.add('on');
    if (geo.small) return;               // on phones the box sits under the chart
    var r = el.plot.getBoundingClientRect(), k = r.width / geo.W;
    var tw = el.tip.offsetWidth, th = el.tip.offsetHeight;
    var left = px * k + 16;
    if (left + tw > r.width) left = px * k - tw - 16;
    var top = Math.max(0, Math.min(py * k - th / 2, r.height - th));
    el.tip.style.left = Math.max(0, left) + 'px';
    el.tip.style.top = top + 'px';
  }

  function hideHover() {
    if (!geo) return;
    var hx = document.getElementById(geo.id + 'hx'), hd = document.getElementById(geo.id + 'hd');
    if (hx) hx.setAttribute('visibility', 'hidden');
    if (hd) hd.setAttribute('visibility', 'hidden');
    el.tip.classList.remove('on');
    el.tip.innerHTML = '<div class="d">' + (geo.small ? 'Tap or drag across the chart to see each scoring play.' : 'Move across the chart to see each scoring play.') + '</div>';
  }

  /* ---- 8. lists, CSV download, copy link --------------------- */
  function renderLists() {
    var g = S.g, v = S.v;
    function who(side) { return side === v.sel.side ? v.sel : v.opp; }
    function scoreText(pl) {
      var selS = v.selHome ? pl[3] : pl[4], oppS = v.selHome ? pl[4] : pl[3];
      return v.sel.short + ' ' + selS + ', ' + v.opp.short + ' ' + oppS;
    }
    function block(title, items, empty, open, key) {
      return '<details class="ge-list" data-k="' + key + '"' + (open ? ' open' : '') + '><summary>' + title + ' (' + items.length + ')</summary>' +
        (items.length ? '<ol>' + items.join('') + '</ol>' : '<p class="none">' + empty + '</p>') + '</details>';
    }
    var E = S.R.E, n = S.runSize[S.runType];
    var runs = currentRuns().map(function (r) {
      var t = who(r.side), other = r.side === v.sel.side ? v.opp : v.sel;
      var ia = E[r.a].i, ib = E[r.b].i, a = g.plays[ia], b = g.plays[ib];
      var what = r.them ? esc(t.short) + ' outscore the ' + esc(other.short) + ' ' + r.us + '-' + r.them : esc(t.short) + ' score ' + r.us + ' straight points';
      // timeouts called during the run (a preview of the coaches study)
      var tos = g.timeouts.filter(function (to) { return to[0] > ia && to[0] <= ib; }).map(function (to) {
        var p = g.plays[to[0]];
        return (to[1] ? 'a mandatory timeout' : 'a ' + who(p[5]).short + ' timeout') + ' at ' + clockLabel(p);
      });
      return '<li style="--tc:' + t.color + '"><span class="t">' + clockLabel(a) + '</span><span><i></i><b>' + what + '</b> through ' + clockLabel(b) +
        (r.them ? ' (' + mmss(b[0] - a[0]) + ')' : '') + '. The score went from ' + esc(scoreText(prevScore(ia))) + ' to ' + esc(scoreText(b)) + '.' +
        (tos.length ? ' It included ' + esc(tos.join(' and ')) + '.' : '') + '</span></li>';
    });
    var title = S.runType === 'u' ? 'Unanswered runs of ' + n + ' or more points' : 'Runs of ' + n + ' or more points within ' + (RUN_WINDOW / 60) + ' minutes';
    var none = S.runType === 'u' ? 'Neither team scored ' + n + ' or more points in a row.' : 'Neither team outscored the other by ' + n + ' or more points within ' + (RUN_WINDOW / 60) + ' minutes.';
    var tos = g.timeouts.map(function (to) {
      var pl = g.plays[to[0]], t = who(pl[5]);
      var kind = to[1] ? 'Mandatory timeout, charged to the ' + t.short : t.short + ' timeout';
      return '<li style="--tc:' + t.color + '"><span class="t">' + clockLabel(pl) + '</span><span><i class="' + (to[1] ? 'hollow' : '') + '"></i><b>' + esc(kind) + '.</b> ' + esc(scoreText(pl)) + '.</span></li>';
    });
    var openRuns = (el.lists.querySelector('details[data-k="runs"]') || {}).open, openTos = (el.lists.querySelector('details[data-k="tos"]') || {}).open;
    el.lists.innerHTML = block(title, runs, none, !!openRuns, 'runs') + block('Timeouts', tos, 'No timeouts were recorded for this game.', !!openTos, 'tos');
  }

  function prevScore(i) {
    var g = S.g;
    for (var k = i - 1; k >= 0; k--) if (g.plays[k][3] !== g.plays[i][3] || g.plays[k][4] !== g.plays[i][4]) return g.plays[k];
    return [0, 1, '12:00', 0, 0, 0, 0, ''];
  }

  function downloadCsv() {
    var g = S.g;
    if (!g) return;
    var rows = [['game_id', 'date', 'period', 'clock', 'seconds_elapsed', 'home_team', 'away_team', 'home_score', 'away_score', 'team', 'event_type', 'points', 'player', 'second_player', 'shot_feet', 'description']];
    g.plays.forEach(function (p, i) {
      var pr = i ? g.plays[i - 1] : [0, 1, '12:00', 0, 0], got = p[3] !== pr[3] || p[4] !== pr[4] ? pointsOn(i) : null;
      rows.push([g.id, g.date, p[1], p[2], p[0], g.home.abbr, g.away.abbr, p[3], p[4], p[5] === 1 ? g.home.abbr : p[5] === 2 ? g.away.abbr : '', g.types[p[6]], got && got.side ? got.pts : '', p[7] || '', p[8] || '', p[9] || '', playText(i)]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nba-' + g.date + '-' + g.away.abbr.toLowerCase() + '-at-' + g.home.abbr.toLowerCase() + '-play-by-play.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function copyLink() {
    var url = location.href;
    var done = function () { el.copied.textContent = 'Link copied'; setTimeout(function () { el.copied.textContent = ''; }, 2400); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { el.copied.textContent = url; });
    } else {
      el.copied.textContent = url;
    }
  }

  /* ---- 9. small helpers -------------------------------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function poss(name) { return /s$/.test(name) ? name + '\u2019' : name + '\u2019s'; }
  function mmss(sec) {
    sec = Math.round(sec);
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }
  function clockLabel(pl) {
    var p = pl[1], c = String(pl[2]);
    if (c.indexOf(':') < 0) { var sec = parseFloat(c); c = '0:' + (sec < 10 ? '0' : '') + sec.toFixed(1); }
    var q = p <= 4 ? 'Q' + p : (p === 5 ? 'OT' : (p - 4) + 'OT');
    return q + ' ' + c;
  }
  function tipoff(iso) {
    var m = /T(\d\d):(\d\d)/.exec(iso || '');
    if (!m) return '';
    var h = +m[1], mi = m[2];
    return (h % 12 || 12) + ':' + mi + (h < 12 ? ' AM' : ' PM') + ' ET';
  }
})();
