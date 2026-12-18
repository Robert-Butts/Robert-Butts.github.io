/* ============================================================
   CHART SENSE (chart-sense.js)
   The games, and the engine that runs them.

   1. THE CHARTS      read from gallery-data.js, the Chart Gallery's data
   2. QUESTIONS       one function for each kind of question
   3. GAMES           every way to practice; add a new game here
   4. THE ENGINE      runs any game, round by round
   5. GLOSSARY, PROGRESS, AND WIRING

   Every game works in two views, chosen on the start screen:
   Pictures (the chart images) or Text only (words, no images).
   ============================================================ */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const G = window.GALLERY, D = window.CHART_SENSE_DATA;
  if (!G || !D) return;

  /* ============================================================
     1. THE CHARTS
     ============================================================ */
  const HEX = { red: '#F2716F', violet: '#B79CFF', blue: '#75AADB', green: '#7FD18C', amber: '#F0B95A', pink: '#F38ABE', orange: '#FA934E', lime: '#C1E069', teal: '#46D6D1' };
  const FAMS = G.families.map(f => ({ key: f.key, name: f.name, color: HEX[f.color] || '#A9B4C2', about: f.about }));
  const FAM = {};
  FAMS.forEach(f => { FAM[f.key] = f; });
  const CHARTS = G.charts.filter(c => FAM[c.family]).map(c => ({
    key: c.key, name: c.name, fam: c.family, family: FAM[c.family].name, color: FAM[c.family].color,
    alt: c.alt || [], level: c.level, rarity: c.rarity,
    traits: c.needs || [], serves: c.serves, watch: c.watch, pairs: c.pairs, question: c.question, hint: c.hint
  }));
  const byKey = k => CHARTS.find(c => c.key === k);

  /* small helpers */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const lower = name => name.toLowerCase().replace(/\b(venn|gantt|nightingale)\b/g, w => w.charAt(0).toUpperCase() + w.slice(1));
  /* a few chart names are plural (Error Bars, Small Multiples, Parallel Coordinates) */
  const plural = c => /s$/.test(c.name);
  const aChart = c => plural(c) ? lower(c.name) : (/^[aeiou]/i.test(c.name) ? 'an ' : 'a ') + lower(c.name);
  const thisIs = c => (plural(c) ? 'These are ' : 'This is ') + aChart(c);
  const is = c => plural(c) ? ' are' : ' is';
  const fits = c => plural(c) ? ' fit' : ' fits';
  const looks = c => plural(c) ? ' look' : ' looks';
  const has = c => plural(c) ? ' have' : ' has';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const unCap = s => s.charAt(0).toLowerCase() + s.slice(1);
  const img = (c, alt) => '<img src="images/charts/' + c.key + '.png" alt="' + (alt === undefined ? 'Example ' + c.name : alt) + '" loading="lazy">';
  const ICON_RIGHT = '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_MISS = '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  /* other charts to use as wrong answers */
  const lookAlike = (a, b) => (D.lookAlikes || []).some(p => p.includes(a.key) && p.includes(b.key));
  const sameFamily = c => CHARTS.filter(x => x.fam === c.fam && x.key !== c.key && !lookAlike(x, c));
  /* "far" keeps out charts that could also fit, so there is only one right answer */
  const otherFamily = (c, far) => CHARTS.filter(x => x.fam !== c.fam && (!far || (!c.alt.includes(x.fam) && !x.alt.includes(c.fam))));
  const take = (list, n) => shuffle(list).slice(0, n);

  /* ---------- the deck, from Customize the deck ---------- */
  const RARITIES = ['Common', 'Uncommon', 'Rare'];
  const focus = () => $('f-focus').value;
  function deckCharts() {
    const fam = $('f-family').value, lvl = $('f-level').value, f = focus();
    return CHARTS.filter(c => (fam === 'all' || c.fam === fam) && (lvl === 'all' || c.level === lvl) && (!RARITIES.includes(f) || c.rarity === f));
  }

  /* ---------- how a game picks its charts ----------
     Most practice goes to the common charts, so people know them well.
     MIX: out of every 12 rounds, about 8 common, 3 uncommon, and 1 rare.
     need(): a chart someone has not mastered comes up more often than
     one they already know from every angle, and one they keep missing
     comes up most.
     PULL: wrong answer choices lean toward common charts too, so players
     learn to tell the common charts apart. */
  const MIX = { Common: 8, Uncommon: 3, Rare: 1 };
  const PULL = { Common: 4, Uncommon: 2, Rare: 1 };
  function need(c) {
    const a = read(ANGLE_KEY, {})[c.key] || {};
    if (ANGLES.every(x => a[x] && a[x][1] > 0)) return 1;
    const p = loadStats().perChart[c.key];
    if (p && p.seen >= 2 && p.correct / p.seen < 0.6) return 4;
    return 2.5;
  }
  function weightedTake(list, n, weight) {
    return list.map(x => ({ x: x, k: Math.pow(Math.random(), 1 / Math.max(weight(x), 0.001)) }))
      .sort((p, q) => q.k - p.k).slice(0, n).map(o => o.x);
  }
  function drawCharts(list, n, chartOf) {
    chartOf = chartOf || (x => x);
    const w = x => need(chartOf(x));
    if (focus() !== 'mostly') return weightedTake(list, n, w);
    const total = MIX.Common + MIX.Uncommon + MIX.Rare;
    const want = RARITIES.map(t => Math.round(n * MIX[t] / total));
    want[0] += n - want.reduce((a, b) => a + b, 0);
    const picks = [];
    let carry = 0;
    RARITIES.forEach((t, i) => {
      const got = weightedTake(list.filter(x => chartOf(x).rarity === t), want[i] + carry, w);
      carry = want[i] + carry - got.length;
      picks.push.apply(picks, got);
    });
    if (carry > 0) picks.push.apply(picks, weightedTake(list.filter(x => !picks.includes(x)), carry, w));
    return shuffle(picks);
  }
  /* wrong answer choices: lean toward common charts unless the focus is uncommon or rare charts */
  const takeCharts = (list, n) => (focus() === 'Uncommon' || focus() === 'Rare') ? take(list, n) : weightedTake(list, n, c => PULL[c.rarity] || 1);
  const deckScenarios = () => {
    const ok = new Set(deckCharts().map(c => c.key));
    return D.scenarios.filter(s => ok.has(s.key) && byKey(s.key));
  };
  const deckTerms = shelf => D.terms.filter(t => !shelf || shelf === 'all' || t.shelf === shelf);

  /* ============================================================
     2. QUESTIONS
     Each returns a round: { chart, spec, steps }.
       spec   what shows on the left (a picture or a card of words)
       steps  one or more questions, each with:
              ask, options [{ label, chart, right }], layout
              ("names", "pics", or "list"), clues, angle (which of
              the three angles it counts toward), and feedback(right, pick)
     o.text is true in the Text only view.
     ============================================================ */
  const say = (lead, inner, c) => '<div class="say" id="say"' + (c ? ' style="--fc:' + c.color + '"' : '') + '><p class="s-lead">' + lead + '</p>' + inner + '</div>';
  const big = t => '<p class="s-big">' + t + '</p>';
  function picFrame(c, hideName) {
    return '<div class="pic" id="pic" style="--fc:' + c.color + '">' + img(c, hideName ? 'The chart to identify' : undefined) + '</div>' +
      (hideName ? '' : '<p class="spec-name">' + c.name + '</p><p class="spec-meta">' + c.level + ' &middot; ' + c.rarity + '</p>');
  }
  const showChart = (c, o) => o.text ? say('The chart', big(c.name), c) : picFrame(c, false);
  const opt = (x, c) => ({ label: x.name, chart: x, right: x === c });

  const Q = {
    /* NAME IT: see the chart (or read how it looks) and pick its name */
    name(c, o) {
      const near = takeCharts(sameFamily(c), 2);
      const options = shuffle([c].concat(near, takeCharts(otherFamily(c), 3 - near.length))).map(x => opt(x, c));
      return {
        chart: c, tagName: true,
        spec: o.text ? say('How it looks', big(c.hint), c) : picFrame(c, true),
        steps: [{
          ask: o.text ? 'Which chart is this?' : 'What is this chart called?', layout: 'names', options: options,
          clues: c.traits.slice(), angle: 'name', chart: c,
          feedback: (right, p) => right
            ? '<b class="good">Nice spotting.</b> ' + thisIs(c) + '. ' + c.serves
            : '<b class="bad">Not quite.</b> ' + thisIs(c) + '. ' + c.serves + ' ' + cap(aChart(p.chart)) + looks(p.chart) + ' different: ' +
              p.chart.traits.slice(0, 2).map(unCap).join(' and ') + '.'
        }]
      };
    },

    /* KNOW ITS TRAITS: field marks, best use, or common mistake */
    traits(c, o) {
      const kind = shuffle(['marks', 'use', 'mistake'])[0];
      if (kind === 'marks') {
        const options = shuffle([c].concat(takeCharts(sameFamily(c), 1), takeCharts(otherFamily(c, true), 2))).map(x => opt(x, c));
        return {
          chart: c,
          spec: say('Its field marks', '<ul>' + c.traits.map(t => '<li>' + t + '</li>').join('') + '</ul>', c),
          steps: [{
            ask: 'Which chart has these field marks?', layout: 'pics', options: options, clues: [c.hint], angle: 'traits', chart: c,
            feedback: (right, p) => right
              ? '<b class="good">Right.</b> Those are the field marks of ' + aChart(c) + '.'
              : '<b class="bad">Not quite.</b> Those belong to ' + aChart(c) + '. ' + cap(aChart(p.chart)) + has(p.chart) + ' its own: ' +
                p.chart.traits.slice(0, 2).map(unCap).join(' and ') + '.'
          }]
        };
      }
      const field = kind === 'use' ? 'serves' : 'watch';
      const others = takeCharts(otherFamily(c, true).filter(x => x[field] && x[field] !== c[field]), 3);
      const options = shuffle([c].concat(others)).map(x => ({ label: x[field], chart: x, right: x === c }));
      return {
        chart: c,
        spec: showChart(c, o),
        steps: [{
          ask: kind === 'use' ? 'What' + is(c) + ' ' + aChart(c) + ' best for?' : 'What is a common mistake with ' + aChart(c) + '?',
          layout: 'list', options: options, angle: 'traits', chart: c,
          clues: kind === 'use' ? ['Often seen with: ' + unCap(c.pairs)] : ['It is best for ' + unCap(c.serves)],
          feedback: right => kind === 'use'
            ? (right ? '<b class="good">Right.</b> ' : '<b class="bad">Not quite.</b> ') + cap(aChart(c)) + is(c) + ' best for ' + unCap(c.serves)
            : (right ? '<b class="good">Right.</b> ' : '<b class="bad">Not quite.</b> ') + 'The common mistake with ' + aChart(c) + ': ' + unCap(c.watch)
        }]
      };
    },

    /* ANSWER THE QUESTION: read a question, pick the chart that answers it */
    question(c, o) {
      const options = shuffle([c].concat(takeCharts(otherFamily(c, true), 3))).map(x => opt(x, c));
      return {
        chart: c,
        spec: say('The question', big(c.question), c),
        steps: [{
          ask: 'Which chart answers it best?', layout: 'pics', options: options, angle: 'question', chart: c,
          clues: ['Look for a chart that is best for ' + unCap(c.serves)],
          feedback: right => right
            ? '<b class="good">Right call.</b> ' + cap(aChart(c)) + fits(c) + ' this question. ' + c.serves
            : '<b class="bad">The better fit is ' + aChart(c) + '.</b> ' + c.serves
        }]
      };
    },

    /* SORT THE FAMILIES */
    sort(c, o) {
      const wrong = take(FAMS.filter(f => f.key !== c.fam && !c.alt.includes(f.key)), 3);
      const options = shuffle([FAM[c.fam]].concat(wrong)).map(f => ({ label: f.name, color: f.color, right: f.key === c.fam }));
      const alt = c.alt.length ? ' It also shows up under ' + c.alt.map(k => FAM[k].name).join(' and ') + '.' : '';
      return {
        chart: c,
        spec: showChart(c, o),
        steps: [{
          ask: 'Which family does it belong to?', layout: 'names', options: options, clues: ['It is best for ' + unCap(c.serves)], chart: c,
          feedback: right => (right ? '<b class="good">Well sorted.</b> ' : '<b class="bad">Not quite.</b> ') +
            'The ' + lower(c.name) + ' lives under <span class="fam" style="--fc:' + c.color + '">' + c.family + '</span>. ' + FAM[c.fam].about + alt
        }]
      };
    },

    /* READY THE DATA: pick the chart, then the prep (two steps) */
    prep(s, o) {
      const c = byKey(s.key);
      const charts = shuffle([s.key].concat(s.distractors)).map(byKey).filter(Boolean);
      return {
        chart: c,
        spec: '<p class="goal">' + s.goal + '</p><div class="tbl"><table class="data-table"><thead><tr>' +
          s.cols.map(h => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
          s.rows.map(r => '<tr>' + r.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') +
          '</tbody></table></div><p class="note">' + s.note + '</p>',
        steps: [{
          ask: 'Which chart answers this question?', layout: 'pics', options: charts.map(x => opt(x, c)), clues: [c.hint], angle: 'question', chart: c,
          feedback: right => right
            ? '<b class="good">Right call.</b> ' + cap(aChart(c)) + fits(c) + ' this question. Now plan the prep.'
            : '<b class="bad">The better fit is ' + aChart(c) + '.</b> ' + c.serves + ' Now plan the prep for it.'
        }, {
          ask: 'What does the data need first?', layout: 'names', options: shuffle(s.prepOptions).map(p => ({ label: p, right: p === s.prep })),
          clues: [s.prepHint],
          feedback: right => (right ? '<b class="good">Good prep.</b> ' : '<b class="bad">The prep this chart needs: ' + s.prep.toLowerCase() + '.</b> ') + s.prepWhy
        }]
      };
    },

    /* KNOW THE TERMS: read a definition, pick the term */
    term(t, o) {
      let wrong = take(D.terms.filter(x => x.shelf === t.shelf && x.term !== t.term), 3);
      if (wrong.length < 3) wrong = wrong.concat(take(D.terms.filter(x => x.term !== t.term && !wrong.includes(x)), 3 - wrong.length));
      return {
        term: t,
        spec: say('The definition', big(t.def)),
        steps: [{
          ask: 'Which term matches this definition?', layout: 'names',
          options: shuffle([t].concat(wrong)).map(x => ({ label: x.term, right: x === t })), clues: ['It is in the ' + t.shelf + ' section.'],
          feedback: right => (right ? '<b class="good">Spotted.</b> ' : '<b class="bad">Not quite.</b> The term is ' + t.term + '. ') + 'Example: ' + t.ex
        }]
      };
    }
  };

  /* ============================================================
     3. GAMES
     Every way to practice. The start screen builds its cards from
     this list, in this order. To add a game, add an entry:
       id       short name; also names its saved best score
       group    "one" (Start with one angle) or "all" (Put it all together)
       title, blurb       the card's name and description
       textBlurb          (optional) the description in the Text only view
       preview  which small moving picture the card shows (see PREVIEW)
       rounds   how many rounds (12 if left out)
       deck()   the list of things it can ask about
       chartOf  (optional) which chart an item is about, so the draw can
                favor common charts (see MIX)
       round(item, o, i, run)   builds one round, usually with a QUESTION
       bestKey  (optional) where its best score is saved
     ============================================================ */
  const ANGLES = ['name', 'traits', 'question'];
  const ANGLE_LABEL = { name: 'Name it', traits: 'Know its traits', question: 'Answer the question' };
  const GAMES = [
    { id: 'nameit', group: 'one', title: 'Name it', preview: 'name',
      blurb: 'See a chart and pick its name. Clues show you how to spot it.',
      textBlurb: 'Read how a chart looks and pick its name. Clues list its field marks.',
      deck: deckCharts, round: (c, o) => Q.name(c, o) },
    { id: 'traits', group: 'one', title: 'Know its traits', preview: 'traits',
      blurb: 'Match a chart to its field marks, what it is best for, and the mistakes people make with it.',
      deck: deckCharts, round: (c, o) => Q.traits(c, o) },
    { id: 'question', group: 'one', title: 'Answer the question', preview: 'question',
      blurb: 'Read a question someone might ask and pick the chart that answers it best.',
      deck: deckCharts, round: (c, o) => Q.question(c, o) },
    { id: 'terms', group: 'one', title: 'Know the terms', preview: 'terms', rounds: 10,
      blurb: 'Read a definition from the glossary and pick the term it describes.',
      bestKey: 'vizGuideGlossaryBestScore', unit: 'terms', deck: shelf => deckTerms(shelf), round: (t, o) => Q.term(t, o) },
    { id: 'full', group: 'all', title: 'The full test', preview: 'full',
      blurb: 'Twelve rounds that mix all three angles: name it, know its traits, and answer the question.',
      deck: deckCharts,
      setup: run => { run.plan = shuffle([].concat(ANGLES, ANGLES, ANGLES, ANGLES)); },
      round: (c, o, i, run) => Q[run.plan[i % run.plan.length]](c, o) },
    { id: 'prep', group: 'all', title: 'Ready the Data', preview: 'prep',
      blurb: 'Read a question and a peek at the data. Pick the chart, then the prep the data needs.',
      bestKey: 'vizGuidePrepBestScore', deck: deckScenarios, chartOf: s => byKey(s.key), round: (s, o) => Q.prep(s, o) },
    { id: 'sort', group: 'all', title: 'Sort the Families', preview: 'sort',
      blurb: 'Every chart belongs to one of nine families. Place each chart where it lives.',
      bestKey: 'vizGuideSortBestScore', deck: () => deckCharts().filter(c => !D.noSort.includes(c.key)), round: (c, o) => Q.sort(c, o) },
    /* not on the start screen: three questions about one chart, one from each angle.
       The Chart Gallery links here with chart-sense.html?chart=<key>. */
    { id: 'one', hidden: true, title: 'Practice one chart', rounds: 3, keepOrder: true,
      deck: key => { const c = byKey(key); return c ? [c, c, c] : []; },
      round: (c, o, i) => Q[ANGLES[i]](c, o) }
  ];
  const GAME = {};
  GAMES.forEach(g => { GAME[g.id] = g; });
  const GROUPS = [['one', 'Start with one angle'], ['all', 'Put it all together']];

  /* the small moving picture on each card */
  const chip = (t, ok) => '<span class="chipx' + (ok ? ' ok' : '') + '">' + t + '</span>';
  const thumb = k => '<img src="images/charts/' + k + '.png" alt="">';
  const PREVIEW = {
    name: () => '<span class="pv pv-name"><span class="pv-pad"><span class="pic-s">' + thumb('slope') + '<span class="q">?</span></span>' +
      '<span class="chips">' + chip('Bump Chart') + chip('Slope Chart', true) + chip('Line Chart') + '</span></span></span>',
    traits: () => {
      const c = byKey('histogram') || CHARTS[0];
      return '<span class="pv pv-traits"><span class="pv-pad"><span class="list">' + c.traits.slice(0, 3).map(t => chip(t)).join('') + '</span>' +
        '<span class="thumb" style="--fc:' + c.color + '">' + thumb(c.key) + '</span></span></span>';
    },
    question: () => {
      const c = byKey('bar') || CHARTS[0];
      return '<span class="pv pv-question"><span class="pv-pad"><span class="pv-say">' + c.question + '</span><span class="row3">' +
        '<span>' + thumb('pie') + '</span><span class="ok" style="--fc:' + c.color + '">' + thumb(c.key) + '</span><span>' + thumb('line') + '</span></span></span></span>';
    },
    terms: () => {
      const t = D.terms.find(x => x.term === 'Outlier') || D.terms[0];
      return '<span class="pv pv-terms"><span class="pv-pad"><span class="def">' + t.def + '</span><span class="chips">' +
        chip('Baseline') + chip(t.term, true) + chip('Scale') + '</span></span></span>';
    },
    full: () => {
      const cols = ['#F0B95A', '#75AADB', '#7FD18C', '#F2716F', '#B79CFF', '#46D6D1', '#F38ABE', '#FA934E', '#C1E069', '#75AADB', '#F0B95A', '#7FD18C'];
      return '<span class="pv pv-full"><span class="pv-pad"><span class="angles">' + chip('Name it') + chip('Traits') + chip('Question') + '</span>' +
        '<span class="dots">' + cols.map((c, i) => '<i style="--fc:' + c + '; animation-delay:' + (i * 0.32).toFixed(2) + 's"></i>').join('') + '</span></span></span>';
    },
    prep: () => '<span class="pv pv-prep"><svg viewBox="0 0 360 150" preserveAspectRatio="xMidYMid meet"><g>' +
      [16, 36, 56, 76, 96].map((y, i) => '<g class="row"><rect x="26" y="' + y + '" width="40" height="12" rx="3" fill="' + (i ? '#3A4656' : '#2E3845') + '"/><rect x="72" y="' + y + '" width="58" height="12" rx="3" fill="' + (i ? '#75AADB' : '#2E3845') + '"/><rect x="136" y="' + y + '" width="28" height="12" rx="3" fill="' + (i ? '#3A4656' : '#2E3845') + '"/></g>').join('') +
      '</g><path class="arrow" d="M182 62h30m-8-7l8 7-8 7" stroke="#A9B4C2" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<line x1="232" y1="12" x2="232" y2="112" stroke="#3A4656" stroke-width="1.5"/>' +
      [[18, 98], [42, 78], [66, 62], [90, 40]].map(b => '<rect class="bar" x="233" y="' + b[0] + '" width="' + b[1] + '" height="16" rx="3" fill="#F38ABE"/>').join('') +
      '<text x="26" y="136" fill="#8B97A7" font-family="IBM Plex Mono, monospace" font-size="11">one row per student</text>' +
      '<text x="232" y="136" fill="#8B97A7" font-family="IBM Plex Mono, monospace" font-size="11">one bar per group</text></svg></span>',
    sort: () => '<span class="pv pv-sort"><span class="card">' + thumb('scatter') + '</span><span class="bins">' +
      '<span class="bin land" style="--fc:#B79CFF">Correlation</span><span class="bin" style="--fc:#75AADB">Ranking</span><span class="bin" style="--fc:#46D6D1">Flow</span></span></span>'
  };

  /* ============================================================
     4. THE ENGINE
     ============================================================ */
  /* ---------- saved progress (the same names as the old Field Guide, plus the angles) ---------- */
  const STATS_KEY = 'vizGuideStats', ANGLE_KEY = 'chartSenseAngles', VIEW_KEY = 'chartSenseView';
  const OLD_LABELS = { name: 'Name the Chart', build: 'Match the Traits', prep: 'Ready the Data', sort: 'Sort the Families' };
  const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const blankStats = () => ({ v: 1, gamesPlayed: 0, totalDecisions: 0, totalCorrect: 0, longestStreak: 0, perChart: {}, history: [] });
  const loadStats = () => Object.assign(blankStats(), read(STATS_KEY, {}));
  const bestKey = g => g.bestKey || 'chartSenseBest_' + g.id;
  const getBest = g => { try { return parseInt(localStorage.getItem(bestKey(g)) || '0', 10) || 0; } catch (e) { return 0; } };
  const setBest = (g, v) => { try { localStorage.setItem(bestKey(g), String(v)); } catch (e) {} };

  function recordAnswer(right, step) {
    const s = loadStats();
    s.totalDecisions += 1;
    if (right) s.totalCorrect += 1;
    if (step.chart) {
      const c = s.perChart[step.chart.key] || { seen: 0, correct: 0 };
      c.seen += 1; if (right) c.correct += 1;
      s.perChart[step.chart.key] = c;
    }
    write(STATS_KEY, s);
    if (step.chart && step.angle) {
      const a = read(ANGLE_KEY, {});
      const row = a[step.chart.key] || {};
      const cell = row[step.angle] || [0, 0];
      cell[0] += 1; if (right) cell[1] += 1;
      row[step.angle] = cell; a[step.chart.key] = row;
      write(ANGLE_KEY, a);
    }
    run.decisions += 1; if (right) run.correct += 1;
  }
  function recordGameEnd() {
    if (!run.decisions || run.game.hidden) return;
    const s = loadStats();
    s.gamesPlayed += 1;
    s.history.unshift({ date: new Date().toISOString(), mode: run.game.id, score: run.score, decisions: run.decisions, correct: run.correct });
    s.history = s.history.slice(0, 20);
    if (run.longest > s.longestStreak) s.longestStreak = run.longest;
    write(STATS_KEY, s);
  }

  /* ---------- Pictures or Text only ---------- */
  let view = read(VIEW_KEY, 'pictures') === 'text' ? 'text' : 'pictures';
  function setView(v) {
    view = v;
    write(VIEW_KEY, v);
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    renderStart();
  }

  /* ---------- the start screen ---------- */
  function renderStart() {
    $('groups').innerHTML = GROUPS.map(gr => '<section class="group"><h3>' + gr[1] + '</h3><div class="modes">' +
      GAMES.filter(g => g.group === gr[0] && !g.hidden).map(g => {
        const n = g.deck().length;
        const rounds = Math.min(g.rounds || 12, n);
        const meta = !n ? 'No charts match the choices in Customize the deck.'
          : rounds + ' rounds' + (g.id === 'prep' ? ', two steps each' : '') + ' &middot; Your best: <b>' + getBest(g) + '</b>';
        return '<button class="mode" type="button" data-game="' + g.id + '"' + (n ? '' : ' disabled') + '>' + (PREVIEW[g.preview] ? PREVIEW[g.preview]() : '') +
          '<span class="mode-body"><span class="m-t">' + g.title + '</span><span class="m-d">' + (view === 'text' && g.textBlurb ? g.textBlurb : g.blurb) + '</span>' +
          '<span class="m-meta">' + meta + '</span></span></button>';
      }).join('') + '</div></section>').join('');
    const FOCUS_SAY = { mostly: 'mostly common charts', Common: 'common charts only', all: 'all charts equally', Uncommon: 'uncommon charts only', Rare: 'rare charts only' };
    const bits = [FOCUS_SAY[focus()]];
    if ($('f-family').value !== 'all') bits.push(FAM[$('f-family').value].name);
    if ($('f-level').value !== 'all') bits.push($('f-level').value);
    $('custom-sum').textContent = bits.length ? '(' + bits.join(', ') + ')' : '';
  }

  /* ---------- running a game ---------- */
  let run = null;
  function showScreen(name) { ['start', 'round', 'results'].forEach(n => { $('scr-' + n).hidden = n !== name; }); }
  function toTop() {
    const top = $('view-play').getBoundingClientRect().top + window.scrollY - 70;
    if (window.scrollY > top) window.scrollTo({ top: top });
  }

  function startGame(id, extra) {
    const g = GAME[id];
    const items = g.deck(extra);
    if (!items.length) return;
    run = {
      game: g, o: { text: view === 'text' },
      items: g.keepOrder ? items : g.unit === 'terms' ? shuffle(items).slice(0, Math.min(g.rounds || 12, items.length))
        : drawCharts(items, Math.min(g.rounds || 12, items.length), g.chartOf),
      i: 0, score: 0, maxPts: 0, streak: 0, longest: 0, best: getBest(g), results: [], decisions: 0, correct: 0, extra: extra
    };
    if (g.setup) g.setup(run);
    $('hud-mode').textContent = g.id === 'one' ? 'Practice: ' + items[0].name : g.title;
    switchTab('play');
    showScreen('round');
    nextRound();
  }

  function renderHud() {
    $('hud-score').textContent = run.score;
    $('hud-streak').textContent = run.streak;
    $('hud-best').textContent = run.best;
    $('track').innerHTML = run.items.map((_, i) => {
      const r = run.results[i];
      if (r) return '<li class="' + r.res + '" style="--fc:' + (r.color || '#E8EDF4') + '"><span class="sr-only">Round ' + (i + 1) + ': ' +
        (r.res === 'right' ? 'right' : r.res === 'half' ? 'one of two right' : 'missed') + '</span></li>';
      return '<li' + (i === run.i - 1 ? ' class="now" aria-current="step"' : '') + '><span class="sr-only">Round ' + (i + 1) + '</span></li>';
    }).join('');
  }

  function nextRound() {
    if (run.i >= run.items.length) { finishGame(); return; }
    run.round = run.game.round(run.items[run.i], run.o, run.i, run);
    run.i += 1; run.step = 0; run.marks = [];
    run.maxPts += run.round.steps.length;
    $('spec').innerHTML = run.round.spec || '';
    $('stage').classList.toggle('solo', !run.round.spec);
    $('steps').innerHTML = '';
    $('fb').innerHTML = '';
    $('card').hidden = true; $('card').innerHTML = '';
    $('ask-n').textContent = 'Round ' + run.i + ' of ' + run.items.length;
    $('next-btn').disabled = true;
    $('next-btn').textContent = run.i >= run.items.length ? 'See your results' : 'Next round';
    renderHud();
    renderStep();
    toTop();
  }

  function renderStep() {
    const st = run.round.steps[run.step];
    const h = document.createElement(run.step ? 'h3' : 'h2');
    h.className = run.step ? 'ask-q2' : 'ask-q';
    h.tabIndex = -1;
    h.textContent = st.ask;
    const box = document.createElement('div');
    const pics = st.layout === 'pics' && !run.o.text;
    box.className = 'opts' + (pics ? ' pics' : st.layout === 'list' ? ' list' : '');
    box.innerHTML = st.options.map((p, i) => pics && p.chart
      ? '<button class="opt pic-opt" type="button" data-i="' + i + '">' + img(p.chart, '') + '<span>' + p.label + '</span></button>'
      : '<button class="opt" type="button" data-i="' + i + '">' + (p.color ? '<span class="dot" style="--fc:' + p.color + '"></span>' : '') + p.label + '</button>').join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('.opt');
      if (b && !b.disabled) answer(st, box, +b.dataset.i);
    });
    $('steps').appendChild(h);
    $('steps').appendChild(box);
    st.shown = 0;
    $('clues').hidden = true; $('clues').innerHTML = '';
    $('clue-btn').disabled = !(st.clues && st.clues.length);
    $('clue-btn').textContent = 'Show a clue';
    h.focus({ preventScroll: true });
  }

  function answer(st, box, i) {
    if (st.done) return;
    st.done = true;
    const pick = st.options[i], right = !!pick.right;
    box.querySelectorAll('.opt').forEach((b, k) => {
      b.disabled = true;
      b.classList.add(st.options[k].right ? 'right' : k === i ? 'wrong' : 'out');
    });
    if (right) run.score += 1;
    recordAnswer(right, st);
    run.marks.push(right);
    $('fb').innerHTML = st.feedback(right, pick);
    if (run.score > run.best) { run.best = run.score; setBest(run.game, run.best); }
    if (run.step < run.round.steps.length - 1) { run.step += 1; renderHud(); renderStep(); return; }
    endRound();
  }

  function endRound() {
    const all = run.marks.every(Boolean), some = run.marks.some(Boolean);
    const res = all ? 'right' : some ? 'half' : 'miss';
    run.streak = all ? run.streak + 1 : 0;
    run.longest = Math.max(run.longest, run.streak);
    const c = run.round.chart;
    run.results.push({ res: res, chart: c, term: run.round.term, color: c ? c.color : '#E8EDF4' });
    const pic = $('pic'), card = $('say');
    if (pic && c) {
      pic.classList.add('done');
      pic.querySelector('img').alt = 'Example ' + c.name;
      if (run.round.tagName) pic.insertAdjacentHTML('beforeend', '<span class="pic-tag" style="--fc:' + c.color + '">' + c.name + '</span>');
    }
    if (card && c) card.classList.add('done');
    renderHud();
    $('clue-btn').disabled = true;
    $('next-btn').disabled = false;
    if (c) {
      $('card').innerHTML = cardHTML(c, true);
      $('card').style.setProperty('--fc', c.color);
      $('card').hidden = false;
    }
  }

  function showClue() {
    const st = run.round.steps[run.step];
    if (!st || !st.clues || st.shown >= st.clues.length) return;
    $('clues').hidden = false;
    $('clues').insertAdjacentHTML('beforeend', '<li>' + st.clues[st.shown] + '</li>');
    st.shown += 1;
    const left = st.clues.length - st.shown;
    $('clue-btn').disabled = !left;
    $('clue-btn').textContent = left ? 'Show another clue' : 'No clues left';
  }

  function finishGame() {
    recordGameEnd();
    $('res-title').textContent = 'You scored ' + run.score + ' of ' + run.maxPts + '.';
    $('res-sub').textContent = run.game.hidden ? 'Open a card below to review, or practice another way.'
      : run.score > 0 && run.score >= run.best ? 'That ties or sets your best score for this game in this browser.'
        : 'Your best score for this game in this browser is ' + run.best + '.';
    $('res-tiles').innerHTML = run.results.map(r => {
      const label = r.res === 'right' ? 'Right' : r.res === 'half' ? 'One of two right' : 'Missed';
      const res = '<span class="t-res ' + r.res + '">' + (r.res === 'miss' ? ICON_MISS : ICON_RIGHT) + label + '</span>';
      if (r.term) return '<div class="tile" style="--fc:#E8EDF4"><span class="t-body"><span class="t-name">' + r.term.term + '</span><span class="t-meta">' + r.term.shelf + '</span>' + res + '</span></div>';
      const c = r.chart;
      return '<button class="tile" type="button" data-key="' + c.key + '" style="--fc:' + c.color + '">' + (run.o.text ? '' : img(c, '')) +
        '<span class="t-body"><span class="t-name">' + c.name + '</span><span class="t-meta"><span class="dot"></span>' + c.family + '</span>' + res + '</span></button>';
    }).join('');
    showScreen('results');
    toTop();
    $('res-title').focus({ preventScroll: true });
  }

  /* ---------- a chart's short card, with a link to its full lesson ---------- */
  function cardHTML(c, newTab) {
    return '<div class="c-head"><div><h3 class="c-name">' + c.name + '</h3>' +
      '<p class="c-meta"><span class="fam" style="--fc:' + c.color + '">' + c.family + '</span><span>' + c.level + ' &middot; ' + c.rarity + '</span></p></div>' +
      '<a class="lesson" href="chart?c=' + encodeURIComponent(c.key) + '"' + (newTab ? ' target="_blank" rel="noopener"' : '') + '>' +
      'Full lesson in the Chart Gallery <span aria-hidden="true">&rarr;</span>' + (newTab ? '<span class="sr-only"> (opens in a new tab)</span>' : '') + '</a></div>' +
      '<div class="c-grid">' +
        '<section><h4>How to spot it</h4><ul>' + c.traits.map(t => '<li>' + t + '</li>').join('') + '</ul></section>' +
        '<section><h4>Best for</h4><p>' + c.serves + '</p></section>' +
        '<section><h4>Common mistake</h4><p class="burn">' + c.watch + '</p></section>' +
      '</div>';
  }
  function openCard(key) {
    const c = byKey(key);
    if (!c) return;
    $('dr-body').innerHTML = (view === 'text' ? '' : '<div class="pic done" style="--fc:' + c.color + '">' + img(c) + '</div>') +
      '<div class="card">' + cardHTML(c, false) + '</div>' +
      '<div class="dr-acts"><button class="btn primary" type="button" data-practice="' + c.key + '">Practice this chart</button></div>';
    const d = $('drawer');
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
    $('dr-close').focus();
  }
  function closeCard() { const d = $('drawer'); if (d.close) d.close(); else d.removeAttribute('open'); }

  /* ============================================================
     5. GLOSSARY, PROGRESS, AND WIRING
     ============================================================ */
  function renderGlossary() {
    const q = $('gl-q').value.trim().toLowerCase(), shelf = $('gl-shelf').value;
    const hits = deckTerms(shelf).filter(t => !q || (t.term + ' ' + t.shelf + ' ' + t.def + ' ' + t.ex + ' ' + (t.kitchen || '')).toLowerCase().includes(q));
    $('gl-grid').innerHTML = hits.length ? hits.map(t =>
      '<article class="term panel"><h3>' + t.term + '</h3><p class="t-shelf">' + t.shelf + '</p>' +
      '<h4>Definition</h4><p>' + t.def + '</p><h4>Example</h4><p>' + t.ex + '</p>' +
      (t.kitchen ? '<h4>Field note</h4><p>' + t.kitchen + '</p>' : '') + '</article>').join('')
      : '<p class="empty">No terms match. Try a broader word, or pick a section.</p>';
    $('gl-play').textContent = shelf === 'all' ? 'Practice these terms' : 'Practice the ' + shelf + ' terms';
  }

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
    catch (e) { return iso; }
  }
  function renderProgress() {
    const s = loadStats(), a = read(ANGLE_KEY, {});
    const knows = (k, ang) => a[k] && a[k][ang] && a[k][ang][1] > 0;
    const seen = k => !!(s.perChart[k] && s.perChart[k].seen) || !!a[k];
    const allThree = k => ANGLES.every(ang => knows(k, ang));
    const N = CHARTS.length, nAll = CHARTS.filter(c => allThree(c.key)).length;
    const COMMON = CHARTS.filter(c => c.rarity === 'Common'), NC = COMMON.length;
    const nCommon = COMMON.filter(c => allThree(c.key)).length;
    const acc = s.totalDecisions ? Math.round(100 * s.totalCorrect / s.totalDecisions) + '%' : '--';
    let h = '<div class="pg-stats">' + [[nCommon + ' of ' + NC, 'Common charts you know from every angle'], [nAll + ' of ' + N, 'All charts you know from every angle'], [acc, 'Lifetime accuracy'], [s.gamesPlayed, 'Games finished']]
      .map(x => '<div class="pg-stat panel"><div class="big">' + x[0] + '</div><div class="lbl">' + x[1] + '</div></div>').join('') + '</div>';

    /* how many charts from each angle */
    /* the bars measure the common charts; the count after them covers every chart */
    const rows = ANGLES.map(ang => [ANGLE_LABEL[ang], COMMON.filter(c => knows(c.key, ang)).length, CHARTS.filter(c => knows(c.key, ang)).length, ''])
      .concat([['All three', nCommon, nAll, ' all']]);
    h += '<section class="pg-sec"><h3>The common charts, from every angle</h3><div class="angles panel">' + rows.map(r =>
      '<div class="a-row' + r[3] + '"><span>' + r[0] + '</span><span class="a-bar"><i style="width:' + (100 * r[1] / NC).toFixed(1) + '%"></i></span>' +
      '<span class="a-n"><b>' + r[1] + ' of ' + NC + '</b> common &middot; ' + r[2] + ' of ' + N + ' in all</span></div>').join('') + '</div></section>';

    /* every chart: three checks each */
    h += '<section class="pg-sec"><h3>Your ' + N + ' charts</h3><div class="unit panel">' + FAMS.map(f => {
      const list = CHARTS.filter(c => c.fam === f.key).sort((p, q) => RARITIES.indexOf(p.rarity) - RARITIES.indexOf(q.rarity));
      return '<div class="u-row" style="--fc:' + f.color + '"><span class="u-lab"><span class="dot"></span>' + f.name + '</span><div class="u-sq">' +
        list.map(c => {
          const marks = ANGLES.map(ang => knows(c.key, ang));
          const desc = c.name + ' (' + c.rarity.toLowerCase() + '): ' + ANGLES.map((ang, i) => ANGLE_LABEL[ang] + (marks[i] ? ' done' : ' not yet')).join(', ');
          return '<button type="button" class="' + (allThree(c.key) ? 'all' : seen(c.key) ? 'seen' : '') + (c.rarity === 'Common' ? '' : ' less') + '" data-key="' + c.key + '" title="' + desc + '" aria-label="' + desc + '">' +
            marks.map(m => '<i' + (m ? ' class="on"' : '') + '></i>').join('') + '</button>';
        }).join('') + '</div><span class="u-n">' + list.filter(c => allThree(c.key)).length + ' of ' + list.length + '</span></div>';
    }).join('') +
      '<div class="legend"><span><span class="k"><i class="on"></i><i></i><i></i></span>Each tile has three checks: name it, know its traits, answer the question</span>' +
      '<span><span class="k" style="background:#B79CFF"></span>Known from every angle</span><span>In each family, the common charts come first. Uncommon and rare charts are smaller.</span></div></div></section>';

    h += '<section class="pg-sec"><h3>Best scores</h3><div class="rows">' + GAMES.filter(g => !g.hidden).map(g =>
      '<div class="srow"><span>' + g.title + '</span><span class="d"></span><span class="p">' + getBest(g) + '</span></div>').join('') + '</div></section>';

    const review = Object.keys(s.perChart).map(k => {
      const x = s.perChart[k], c = byKey(k);
      return c && x.seen ? { c: c, seen: x.seen, correct: x.correct, pct: x.correct / x.seen } : null;
    }).filter(x => x && x.pct < 1).sort((p, q) => p.pct - q.pct || q.seen - p.seen).slice(0, 12);
    h += '<section class="pg-sec"><h3>Charts to review</h3>';
    if (!s.totalDecisions) h += '<p class="sub">Play a few rounds, and the charts you miss most will collect here.</p>';
    else if (!review.length) h += '<p class="sub">No misses yet.</p>';
    else h += '<div class="rows">' + review.map(x => '<div class="srow"><button type="button" data-key="' + x.c.key + '">' + x.c.name + '</button><span class="d">' +
      x.correct + ' of ' + x.seen + ' right</span><span class="p low">' + Math.round(100 * x.pct) + '%</span></div>').join('') + '</div>';
    h += '</section><section class="pg-sec"><h3>Recent games</h3>';
    if (!s.history.length) h += '<p class="sub">Finished games will appear here, newest first.</p>';
    else h += '<div class="rows">' + s.history.map(g => {
      const pct = g.decisions ? Math.round(100 * g.correct / g.decisions) : 0;
      const label = GAME[g.mode] ? GAME[g.mode].title : (OLD_LABELS[g.mode] || g.mode);
      return '<div class="srow"><span>' + label + ' <span class="d">&middot; ' + fmtDate(g.date) + '</span></span><span class="d">' + g.correct + ' of ' + g.decisions + ' right</span><span class="p">' + pct + '%</span></div>';
    }).join('') + '</div>';
    h += '</section><div class="reset"><button class="btn danger" type="button" id="reset-btn">Reset all progress and best scores</button></div>';
    $('pg-body').innerHTML = h;
  }
  let resetArmed = false;
  function resetProgress() {
    if (!resetArmed) {
      resetArmed = true;
      $('reset-btn').textContent = 'Select again to erase everything';
      setTimeout(() => { resetArmed = false; if ($('reset-btn')) $('reset-btn').textContent = 'Reset all progress and best scores'; }, 4000);
      return;
    }
    try {
      [STATS_KEY, ANGLE_KEY, 'vizGuideBestScore', 'vizGuideBuildBestScore'].concat(GAMES.map(bestKey)).forEach(k => localStorage.removeItem(k));
    } catch (e) {}
    resetArmed = false;
    renderProgress();
    renderStart();
  }

  /* ---------- tabs ---------- */
  const VIEWS = ['play', 'glossary', 'progress'];
  function switchTab(name) {
    VIEWS.forEach(v => {
      $('tab-' + v).setAttribute('aria-selected', String(v === name));
      $('tab-' + v).tabIndex = v === name ? 0 : -1;
      $('view-' + v).hidden = v !== name;
    });
    if (name === 'glossary') renderGlossary();
    if (name === 'progress') renderProgress();
    if (name === 'play' && !$('scr-start').hidden) renderStart();
  }
  VIEWS.forEach((v, i) => {
    const t = $('tab-' + v);
    t.addEventListener('click', () => switchTab(v));
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = VIEWS[(i + (e.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length];
      switchTab(n); $('tab-' + n).focus();
    });
  });

  /* ---------- wiring ---------- */
  $('f-family').insertAdjacentHTML('beforeend', FAMS.map(f => '<option value="' + f.key + '">' + f.name + '</option>').join(''));
  ['f-family', 'f-level', 'f-focus'].forEach(id => $(id).addEventListener('change', renderStart));
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  $('groups').addEventListener('click', e => { const m = e.target.closest('.mode'); if (m && !m.disabled) startGame(m.dataset.game); });
  $('back-btn').addEventListener('click', () => { showScreen('start'); renderStart(); toTop(); });
  $('again-btn').addEventListener('click', () => startGame(run.game.id, run.extra));
  $('other-btn').addEventListener('click', () => { showScreen('start'); renderStart(); toTop(); });
  $('clue-btn').addEventListener('click', showClue);
  $('next-btn').addEventListener('click', nextRound);
  $('res-tiles').addEventListener('click', e => { const t = e.target.closest('button.tile'); if (t) openCard(t.dataset.key); });
  $('gl-q').addEventListener('input', renderGlossary);
  $('gl-shelf').addEventListener('change', renderGlossary);
  $('gl-play').addEventListener('click', () => startGame('terms', $('gl-shelf').value));
  $('pg-body').addEventListener('click', e => {
    if (e.target.id === 'reset-btn') { resetProgress(); return; }
    const b = e.target.closest('[data-key]');
    if (b) openCard(b.dataset.key);
  });
  $('dr-close').addEventListener('click', closeCard);
  $('drawer').addEventListener('click', e => {
    if (e.target === $('drawer')) { closeCard(); return; }
    const p = e.target.closest('[data-practice]');
    if (p) { closeCard(); startGame('one', p.dataset.practice); }
  });

  /* start: the saved view, then any link from the Gallery
     (?chart=slope or #chart-slope, ?family=deviation or #family-deviation) */
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  const params = new URLSearchParams(location.search);
  const hash = location.hash.replace('#', '');
  const fam = params.get('family') || (hash.indexOf('family-') === 0 ? hash.slice(7) : '');
  const chart = params.get('chart') || (hash.indexOf('chart-') === 0 ? hash.slice(6) : '');
  if (fam && FAM[fam]) $('f-family').value = fam;
  renderStart();
  if (chart && byKey(chart)) startGame('one', chart);
})();
