/* ============================================================
   PRACTICE PROGRESS (practice.js)
   Fills the quiet progress line under some buttons on
   practice.html, for people who have used a tool before in this
   browser. It reads the progress each tool already saves; nothing
   new is stored.
   ============================================================ */
(function () {
  'use strict';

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
    fg: function (n) { return 'Welcome back. You have gotten <b>' + n + ' of 71</b> charts right in Chart Sense.'; },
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
