// EMBERWOOD VALLEY — util.js
// Small pure helpers shared by every module: seeded randomness, math,
// geometry (cones, line of sight, circle-vs-rect) and DOM/format helpers.
// Nothing here touches game state.
(function () {
  'use strict';

  var U = {};

  // ------------------------------------------------------------ seeded random
  // mulberry32: a tiny deterministic PRNG. The world, the staging and the
  // bench all derive their streams from the run seed, so the same seed
  // always builds the same valley.
  U.mulberry32 = function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Mix a salt into the run seed so each system gets its own stream.
  U.deriveSeed = function deriveSeed(seed, salt) {
    var h = (seed ^ Math.imul(salt | 0, 2654435761)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  };

  U.rand = function rand(rng, a, b) { return a + rng() * (b - a); };
  U.randInt = function randInt(rng, a, b) { return Math.floor(U.rand(rng, a, b + 1)); };
  U.pick = function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; };
  U.chance = function chance(rng, p) { return rng() < p; };

  // Pick one weighted entry from [{w, ...}, ...]; falls back to the last.
  U.weighted = function weighted(rng, table) {
    var total = 0;
    var i;
    for (i = 0; i < table.length; i++) total += table[i].w || 0;
    if (total <= 0) return table[table.length - 1];
    var roll = rng() * total;
    for (i = 0; i < table.length; i++) {
      roll -= table[i].w || 0;
      if (roll <= 0) return table[i];
    }
    return table[table.length - 1];
  };

  // Fisher-Yates shuffle, in place, on the caller's stream.
  U.shuffle = function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  };

  U.sum = function sum(arr) {
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += arr[i];
    return s;
  };

  // A short "x days ago" string for a run timestamp, for the history
  // panel. Pure formatting — no side effects.
  U.timeAgo = function timeAgo(iso) {
    if (!iso) return '';
    var then = Date.parse(iso);
    if (isNaN(then)) return '';
    var mins = Math.floor((Date.now() - then) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    var days = Math.floor(hours / 24);
    return days + (days === 1 ? ' day ago' : ' days ago');
  };

  // -------------------------------------------------------------------- math
  U.clamp = function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  U.lerp = function lerp(a, b, t) { return a + (b - a) * t; };
  // Smoothstep: eases 0->1 with zero slope at both ends.
  U.smooth = function smooth(t) {
    t = U.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Move v toward target by at most rate*dt, without overshooting.
  U.approach = function approach(v, target, rate, dt) {
    var d = target - v;
    var step = rate * dt;
    if (Math.abs(d) <= step) return target;
    return v + (d > 0 ? step : -step);
  };

  U.dist = function dist(ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // Smallest signed difference between two angles, in (-PI, PI].
  U.angleDiff = function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d <= -Math.PI) d += Math.PI * 2;
    return d;
  };

  U.angleLerp = function angleLerp(a, b, t) {
    return a + U.angleDiff(b, a) * U.clamp(t, 0, 1);
  };

  // --------------------------------------------------------------- geometry
  // Is point (px,py) inside the vision cone from (ox,oy), facing `facing`,
  // with half-angle `half` and range `range`?
  U.inCone = function inCone(ox, oy, facing, half, range, px, py) {
    var d = U.dist(ox, oy, px, py);
    if (d > range) return false;
    if (d < 1) return true;
    var a = Math.atan2(py - oy, px - ox);
    return Math.abs(U.angleDiff(a, facing)) <= half;
  };

  // Does segment (ax,ay)-(bx,by) pass within r of circle centre (cx,cy)?
  U.segmentHitsCircle = function segmentHitsCircle(ax, ay, bx, by, cx, cy, r) {
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = 0;
    if (len2 > 0) {
      t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
      t = U.clamp(t, 0, 1);
    }
    var px = ax + dx * t, py = ay + dy * t;
    return U.dist(px, py, cx, cy) <= r;
  };

  // Line of sight: true when no blocker circle stands between the points.
  // Blockers are {x, y, r} (tree trunks). A short step sample keeps the
  // check cheap; trees are sparse enough that 24 samples never tunnel.
  U.hasLineOfSight = function hasLineOfSight(ax, ay, bx, by, blockers) {
    if (!blockers || blockers.length === 0) return true;
    var steps = 24;
    for (var s = 1; s < steps; s++) {
      var t = s / steps;
      var x = U.lerp(ax, bx, t), y = U.lerp(ay, by, t);
      for (var i = 0; i < blockers.length; i++) {
        var b = blockers[i];
        if (U.dist(x, y, b.x, b.y) < b.r) return false;
      }
    }
    return true;
  };

  U.circleHitsRect = function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
    var nx = U.clamp(cx, rx, rx + rw);
    var ny = U.clamp(cy, ry, ry + rh);
    return U.dist(cx, cy, nx, ny) <= r;
  };

  // Push a circle out of a rect; returns the corrected centre.
  U.resolveCircleRect = function resolveCircleRect(cx, cy, r, rx, ry, rw, rh) {
    var nx = U.clamp(cx, rx, rx + rw);
    var ny = U.clamp(cy, ry, ry + rh);
    var dx = cx - nx, dy = cy - ny;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d >= r || d === 0) {
      // Centre inside the rect: shove out along the smallest penetration.
      if (d === 0) {
        var left = cx - rx, right = rx + rw - cx;
        var top = cy - ry, bottom = ry + rh - cy;
        var m = Math.min(left, right, top, bottom);
        if (m === left) return { x: rx - r, y: cy };
        if (m === right) return { x: rx + rw + r, y: cy };
        if (m === top) return { x: cx, y: ry - r };
        return { x: cx, y: ry + rh + r };
      }
      return { x: cx, y: cy };
    }
    var push = (r - d) / d;
    return { x: cx + dx * push, y: cy + dy * push };
  };

  // ----------------------------------------------------------------- format
  // 13:05 from minutes since midnight.
  U.clockString = function clockString(min) {
    var h = Math.floor(min / 60) % 24;
    var m = Math.floor(min % 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  };

  // A 0-100 meter as a rounded percent string, clamped first.
  U.pct = function pct(v) { return Math.round(U.clamp(v, 0, 100)) + '%'; };

  // Thousands separator for the score line.
  U.num = function num(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  // 3723 real seconds -> "1:02:03".
  U.playTime = function playTime(sec) {
    var s = Math.floor(sec);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  };

  U.plural = function plural(n, one, many) {
    return n === 1 ? one : many;
  };

  // Colour helpers: hex + alpha -> rgba string; mix two hex colours.
  U.hexA = function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + U.clamp(a, 0, 1) + ')';
  };

  U.mixHex = function mixHex(a, b, t) {
    var pa = a.replace('#', ''), pb = b.replace('#', '');
    var out = '#';
    for (var i = 0; i < 3; i++) {
      var va = parseInt(pa.slice(i * 2, i * 2 + 2), 16);
      var vb = parseInt(pb.slice(i * 2, i * 2 + 2), 16);
      var v = Math.round(U.lerp(va, vb, U.clamp(t, 0, 1)));
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  };

  // ---------------------------------------------------------------------- DOM
  U.el = function el(id) { return document.getElementById(id); };
  U.setText = function setText(id, text) {
    var n = U.el(id);
    if (n) n.textContent = text;
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Util = U;
  }
  if (typeof module !== 'undefined') module.exports = U;
})();
