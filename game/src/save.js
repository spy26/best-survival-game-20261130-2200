// EMBERWOOD VALLEY — save.js
// Best runs and run history in localStorage, guarded at every step:
// storage may be denied (private mode, file://, an embedded frame), and
// the game must never crash because a save failed. Keys are namespaced
// so the rebuild does not inherit the old build's records.
(function () {
  'use strict';

  var SV = {};
  var PREFIX = 'emberwood-valley-v2:';

  SV.readJson = function readJson(key, fallback) {
    try {
      var raw = window.localStorage.getItem(PREFIX + key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  };

  SV.writeJson = function writeJson(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  };

  // The best single run: {score, day, days, won, when}.
  SV.best = function best() {
    return SV.readJson('best', null);
  };

  // The last 10 runs, newest first.
  SV.history = function history() {
    return SV.readJson('history', []);
  };

  // Record a finished run. Returns {newBest, best}.
  SV.recordRun = function recordRun(G) {
    var score = G.stats.score;
    var rec = {
      score: score, day: G.day, days: G.day, won: !!G.won,
      when: new Date().toISOString().slice(0, 10),
      playSeconds: Math.round(G.elapsed)
    };
    var best = SV.best();
    var newBest = !best || score > best.score;
    if (newBest) SV.writeJson('best', rec);
    var hist = SV.history();
    hist.unshift(rec);
    if (hist.length > 10) hist.length = 10;
    SV.writeJson('history', hist);
    return { newBest: newBest, best: newBest ? rec : best };
  };

  // Lifetime totals across all runs on this machine.
  SV.totals = function totals() {
    var t = SV.readJson('totals', { runs: 0, wins: 0, bestDay: 0, wolves: 0 });
    return t;
  };

  SV.bumpTotals = function bumpTotals(G) {
    var t = SV.totals();
    t.runs++;
    if (G.won) t.wins++;
    t.bestDay = Math.max(t.bestDay, G.day);
    t.wolves += G.stats.wolvesDriven || 0;
    SV.writeJson('totals', t);
    return t;
  };

  // One line for the title screen: the best run so far, if any.
  SV.titleLine = function titleLine() {
    var best = SV.best();
    if (!best) return 'No runs yet — the valley is waiting.';
    var tail = best.won ? ' — RESCUED on day 7' : ' — fell on day ' + best.day;
    return 'Best run: ' + best.score + ' pts' + tail + '.';
  };

  SV.historyRows = function historyRows() {
    var hist = SV.history();
    return hist.map(function (r) {
      return {
        score: r.score, day: r.day, won: r.won,
        when: r.when, seconds: r.playSeconds
      };
    });
  };

  // One line summarising all runs on this machine, for the title screen.
  SV.summaryLine = function summaryLine() {
    var t = SV.totals();
    if (!t.runs) return '';
    var best = SV.best();
    return t.runs + ' ' + (t.runs === 1 ? 'run' : 'runs') + ' on this machine' +
      ' · ' + t.wins + ' rescued · best day ' + t.bestDay +
      (best ? ' · best score ' + best.score : '') + '.';
  };

  // Export one run as a JSON string (for sharing a run report).
  SV.exportRun = function exportRun(G) {
    var summary = window.Ember.Systems.runSummary(G);
    summary.when = new Date().toISOString();
    summary.game = 'Emberwood Valley';
    summary.version = '2.0.0-rebuild';
    return JSON.stringify(summary);
  };

  // Migrate an old save record (v1) to the current shape (v2): v1
  // stored the score inside the player object and had no counters.
  SV.migrate = function migrate(rec) {
    if (!rec) return null;
    if (rec.version === 2) return rec;
    var out = {
      version: 2,
      day: rec.day || 1,
      score: (rec.player && rec.player.score) || rec.score || 0,
      counters: rec.counters || { crafted: 0, fishCaught: 0, wolvesRepelled: 0 },
      when: rec.when || new Date().toISOString()
    };
    return out;
  };

  SV.clearAll = function clearAll() {
    try {
      var keys = [];
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0) keys.push(k);
      }
      keys.forEach(function (k) { window.localStorage.removeItem(k); });
      return true;
    } catch (e) { return false; }
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Save = SV;
  }
  if (typeof module !== 'undefined') module.exports = SV;
})();
