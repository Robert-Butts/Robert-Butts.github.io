/* ============================================================
   PRACTICE WARM-UPS (practice.js)
   Runs the one-question warm-up in each tool's section of
   practice.html:
     data-wu="choice"  pick an answer; the button marked data-right
                       is the correct one. The answers are shuffled.
     data-wu="flip"    the recall() flashcard: show the answer, then
                       rate how well you knew it.
   After a warm-up, its section gets the class pr-done, and the
   tool's button gives a small nudge.

   It also fills the quiet progress line under some buttons, for
   people who have used a tool before in this browser. It reads
   the progress each tool already saves; nothing new is stored.
   ============================================================ */
(function () {
  'use strict';

  var shuffle = function (list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  };
  var show = function (el, on) { if (el) el.hidden = !on; };
  var done = function (wu) { var s = wu.closest('.pr-warm'); if (s) s.classList.add('pr-done'); };

  /* ---- pick an answer ---- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-wu="choice"]'), function (wu) {
    var box = wu.querySelector('.wu-opts');
    var opts = Array.prototype.slice.call(box.querySelectorAll('.wu-opt'));
    shuffle(opts.slice()).forEach(function (b) { box.appendChild(b); });
    opts.forEach(function (b) {
      b.addEventListener('click', function () {
        var right = b.hasAttribute('data-right');
        opts.forEach(function (o) {
          o.disabled = true;
          if (o.hasAttribute('data-right')) o.classList.add('is-right');
          else if (o === b) o.classList.add('is-wrong');
          else o.classList.add('is-out');
        });
        show(wu.querySelector('[data-fb="right"]'), right);
        show(wu.querySelector('[data-fb="wrong"]'), !right);
        show(wu.querySelector('.wu-after'), true);
        done(wu);
      });
    });
  });

  /* ---- the recall() flashcard ---- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-wu="flip"]'), function (wu) {
    var card = wu.querySelector('.fc'), btn = wu.querySelector('.wu-show');
    var front = wu.querySelector('.fc-front'), back = wu.querySelector('.fc-back');
    btn.addEventListener('click', function () {
      card.classList.add('flipped');
      front.setAttribute('aria-hidden', 'true');
      back.removeAttribute('aria-hidden');
      btn.hidden = true;
      show(wu.querySelector('.wu-after'), true);
      var first = wu.querySelector('[data-rate]');
      if (first) first.focus({ preventScroll: true });
    });
    var rates = Array.prototype.slice.call(wu.querySelectorAll('[data-rate]'));
    rates.forEach(function (b) {
      b.addEventListener('click', function () {
        rates.forEach(function (o) { o.classList.toggle('is-pick', o === b); });
        Array.prototype.forEach.call(wu.querySelectorAll('.wu-fb [data-fb]'), function (p) {
          show(p, p.getAttribute('data-fb') === b.getAttribute('data-rate'));
        });
        done(wu);
      });
    });
  });

  /* ---- progress from earlier visits ----
     Each tool's own saved progress, read only. A tool that has
     never been used in this browser shows no line at all. */
  var read = function (key) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  };
  var countRight = function (stats) {
    if (!stats || !stats.perChart) return 0;
    return Object.keys(stats.perChart).filter(function (k) { return (stats.perChart[k].correct || 0) > 0; }).length;
  };
  var real = function () {
    var out = {};
    var fg = read('vizGuideStats'), mf = read('methodFinderStats'), rc = read('recall_progress_v1'), vv = read('dvvc_progress_v1');
    if (fg && fg.gamesPlayed) out.fg = countRight(fg);
    if (mf && mf.gamesPlayed) out.mf = countRight(mf);
    if (rc && Object.keys(rc).length) out.rc = Object.keys(rc).filter(function (k) { return rc[k] >= 3; }).length;
    if (vv && Object.keys(vv).length) out.vv = Object.keys(vv).filter(function (k) { return vv[k]; }).length;
    return out;
  };
  var LINES = {
    fg: function (n) { return 'Welcome back. You have gotten <b>' + n + ' of 66</b> charts right in Chart Sense.'; },
    rc: function (n) { return 'Welcome back. You have learned <b>' + n.toLocaleString() + ' of 1,568</b> cards.'; },
    mf: function (n) { return 'Welcome back. You have matched <b>' + n + ' of 18</b> tests correctly.'; },
    vv: function (n) { return 'Welcome back. You have built <b>' + n + ' of 9</b> families.'; }
  };
  var fill = function (data) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-progress]'), function (el) {
      var k = el.getAttribute('data-progress');
      if (data[k] === undefined) { el.hidden = true; return; }
      el.innerHTML = LINES[k](data[k]);
      el.hidden = false;
    });
  };
  fill(real());
})();
