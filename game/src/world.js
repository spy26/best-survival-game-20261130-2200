// EMBERWOOD VALLEY — world.js
// The valley itself: seeded placement of trees, rocks, bushes and herb
// patches, a pre-rendered ground canvas (painted once, blitted every
// frame), the creek band, collision against trunks and structures, and
// the zone lookup the journal uses to discover lore by walking.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var W = {};

  // -------------------------------------------------------------- generation
  // Deterministic from the seed: the same seed always grows the same
  // valley. Density varies by zone — the Pinewood is thick, the Clearing
  // is open, the Den is ringed with deadfall.
  W.generate = function generate(seed) {
    var rng = U.mulberry32(U.deriveSeed(seed, 101));
    var world = {
      seed: seed,
      trees: [],        // {x, y, kind: 'pine'|'burnt', hp, maxHp, scale, sway}
      rocks: [],        // {x, y, hp, maxHp, scale}
      bushes: [],       // {x, y, hp, maxHp, scale}
      herbs: [],        // {x, y, hp, maxHp, scale}
      flowers: [],      // decorative, Hidden Grove
      creek: { x0: C.CREEK.x0, y0: C.CREEK.y0, x1: C.CREEK.x1, y1: C.CREEK.y1 },
      ground: null,     // offscreen canvas, built by buildGround
      groundCtx: null
    };

    // Keep the campfire clearing and the creek mouth open.
    function clearOfCamp(x, y, pad) {
      if (U.dist(x, y, C.FIRE_POS.x, C.FIRE_POS.y) < 190 + pad) return false;
      if (U.dist(x, y, C.SHELTER_POS.x, C.SHELTER_POS.y) < 90 + pad) return false;
      return true;
    }
    function inZone(x, y, z) {
      return x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
    }
    function scatter(count, place, guard) {
      var made = 0, tries = 0;
      while (made < count && tries < count * 12) {
        tries++;
        var x = U.rand(rng, 60, C.WORLD_W - 60);
        var y = U.rand(rng, 60, C.WORLD_H - 60);
        if (!clearOfCamp(x, y, 0)) continue;
        if (guard && !guard(x, y)) continue;
        place(x, y);
        made++;
      }
      return made;
    }

    // Pines: thick in the Pinewood and the Grove, sparse elsewhere.
    scatter(150, function (x, y) {
      var inPine = inZone(x, y, C.ZONES[1]);
      var inGrove = inZone(x, y, C.ZONES[8]);
      var kind = (inPine || inGrove) ? (U.chance(rng, 0.55) ? 'pine' : 'burnt')
        : (U.chance(rng, 0.45) ? 'burnt' : 'pine');
      world.trees.push({
        x: x, y: y, kind: kind,
        hp: 3, maxHp: 3,
        scale: U.rand(rng, 0.8, 1.25),
        sway: U.rand(rng, 0, Math.PI * 2)
      });
    });
    // Extra charred trunks ringing the Wolf Den.
    scatter(26, function (x, y) {
      world.trees.push({ x: x, y: y, kind: 'burnt', hp: 3, maxHp: 3, scale: U.rand(rng, 0.9, 1.3), sway: U.rand(rng, 0, Math.PI * 2) });
    }, function (x, y) { return inZone(x, y, C.ZONES[5]); });

    scatter(70, function (x, y) {
      world.rocks.push({ x: x, y: y, hp: 3, maxHp: 3, scale: U.rand(rng, 0.8, 1.4) });
    }, function (x, y) { return true; });
    // Stone Ridge is richer in rock.
    scatter(22, function (x, y) {
      world.rocks.push({ x: x, y: y, hp: 3, maxHp: 3, scale: U.rand(rng, 0.9, 1.5) });
    }, function (x, y) { return inZone(x, y, C.ZONES[4]); });

    scatter(46, function (x, y) {
      world.bushes.push({ x: x, y: y, hp: 2, maxHp: 2, scale: U.rand(rng, 0.85, 1.2) });
    });
    // The Berry Thicket lives up to its name.
    scatter(20, function (x, y) {
      world.bushes.push({ x: x, y: y, hp: 2, maxHp: 2, scale: U.rand(rng, 0.9, 1.3) });
    }, function (x, y) { return inZone(x, y, C.ZONES[3]); });

    scatter(38, function (x, y) {
      world.herbs.push({ x: x, y: y, hp: 2, maxHp: 2, scale: U.rand(rng, 0.85, 1.2) });
    });
    // Herbs cluster in the Hidden Grove, the one green place left.
    scatter(16, function (x, y) {
      world.herbs.push({ x: x, y: y, hp: 2, maxHp: 2, scale: U.rand(rng, 0.9, 1.3) });
    }, function (x, y) { return inZone(x, y, C.ZONES[8]); });

    // Pale flowers, Grove only, purely decorative.
    for (var f = 0; f < 60; f++) {
      world.flowers.push({
        x: U.rand(rng, C.ZONES[8].x + 10, C.ZONES[8].x + C.ZONES[8].w - 10),
        y: U.rand(rng, C.ZONES[8].y + 10, C.ZONES[8].y + C.ZONES[8].h - 10),
        hue: U.pick(rng, ['#d8c9e8', '#e8d8c9', '#c9d8e8', '#f0e6d2']),
        r: U.rand(rng, 2, 4)
      });
    }

    return world;
  };

  // ------------------------------------------------------------ ground canvas
  // The terrain is painted once onto a 2400x1800 offscreen canvas: dirt
  // base, ash drifts, scorched patches, moss, the creek bed and the
  // stone circle of the campfire. The main renderer blits the visible
  // window of it, so per-frame terrain cost is one drawImage.
  W.buildGround = function buildGround(world) {
    var cv = document.createElement('canvas');
    cv.width = C.WORLD_W;
    cv.height = C.WORLD_H;
    var g = cv.getContext('2d');
    var rng = U.mulberry32(U.deriveSeed(world.seed, 202));

    // Dirt base with a slow vertical gradient: darker north, warmer south.
    var base = g.createLinearGradient(0, 0, 0, C.WORLD_H);
    base.addColorStop(0, '#3a2f24');
    base.addColorStop(0.5, '#43372a');
    base.addColorStop(1, '#3d3226');
    g.fillStyle = base;
    g.fillRect(0, 0, C.WORLD_W, C.WORLD_H);

    // Mottled ground texture: thousands of soft dots, cheap and organic.
    var i;
    for (i = 0; i < 5200; i++) {
      var x = U.rand(rng, 0, C.WORLD_W), y = U.rand(rng, 0, C.WORLD_H);
      var r = U.rand(rng, 2, 9);
      var shade = U.pick(rng, ['#2e251b', '#4a3d2e', '#55452f', '#38301f', '#51402c']);
      g.globalAlpha = U.rand(rng, 0.12, 0.3);
      g.fillStyle = shade;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    // Scorched patches: big soft black-brown blobs where the fire ran.
    for (i = 0; i < 46; i++) {
      var sx = U.rand(rng, 0, C.WORLD_W), sy = U.rand(rng, 0, C.WORLD_H);
      var sr = U.rand(rng, 60, 220);
      var scorch = g.createRadialGradient(sx, sy, 0, sx, sy, sr);
      scorch.addColorStop(0, 'rgba(12,10,8,0.55)');
      scorch.addColorStop(1, 'rgba(12,10,8,0)');
      g.fillStyle = scorch;
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }

    // Ash drifts: pale grey smudges, heaviest near the Pinewood.
    for (i = 0; i < 130; i++) {
      var ax = U.rand(rng, 0, C.WORLD_W), ay = U.rand(rng, 0, C.WORLD_H);
      g.globalAlpha = U.rand(rng, 0.05, 0.16);
      g.fillStyle = '#b8b0a4';
      g.beginPath(); g.ellipse(ax, ay, U.rand(rng, 14, 60), U.rand(rng, 8, 30), U.rand(rng, 0, 3), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    // Moss and surviving green, mostly south and in the Grove.
    for (i = 0; i < 90; i++) {
      var mx = U.rand(rng, 0, C.WORLD_W), my = U.rand(rng, 700, C.WORLD_H);
      g.globalAlpha = U.rand(rng, 0.08, 0.2);
      g.fillStyle = '#4a5a33';
      g.beginPath(); g.ellipse(mx, my, U.rand(rng, 20, 70), U.rand(rng, 12, 40), 0, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    // Zone tint washes: a whisper of colour per named zone, so the map
    // reads as places, not noise.
    var tints = {
      camp: 'rgba(255,170,60,0.05)', forest: 'rgba(40,60,30,0.10)',
      water: 'rgba(60,110,140,0.10)', food: 'rgba(120,60,90,0.08)',
      stone: 'rgba(140,140,150,0.08)', danger: 'rgba(120,20,20,0.10)',
      ruin: 'rgba(90,70,50,0.10)'
    };
    C.ZONES.forEach(function (z) {
      g.fillStyle = tints[z.kind] || 'rgba(0,0,0,0)';
      g.fillRect(z.x, z.y, z.w, z.h);
      // A thin, low-contrast border so zones read at a glance.
      g.strokeStyle = 'rgba(220,200,160,0.10)';
      g.lineWidth = 2;
      g.strokeRect(z.x, z.y, z.w, z.h);
    });

    // The creek: a dark water band with a lighter centre line.
    var cr = world.creek;
    g.fillStyle = '#1d3038';
    g.fillRect(cr.x0, cr.y0, cr.x1 - cr.x0, cr.y1 - cr.y0);
    g.fillStyle = '#274b5c';
    g.fillRect(cr.x0, cr.y0 + 14, cr.x1 - cr.x0, (cr.y1 - cr.y0) - 28);
    g.strokeStyle = 'rgba(160,210,230,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cr.x0, cr.y0 + (cr.y1 - cr.y0) / 2);
    for (var cx = cr.x0; cx <= cr.x1; cx += 60) {
      g.lineTo(cx, cr.y0 + (cr.y1 - cr.y0) / 2 + Math.sin(cx * 0.02) * 8);
    }
    g.stroke();

    // The campfire stone circle, always at the same spot.
    var fx = C.FIRE_POS.x, fy = C.FIRE_POS.y;
    g.fillStyle = '#241c14';
    g.beginPath(); g.arc(fx, fy, 46, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#171310';
    g.beginPath(); g.arc(fx, fy, 34, 0, Math.PI * 2); g.fill();
    for (var s = 0; s < 10; s++) {
      var a = (s / 10) * Math.PI * 2;
      var px = fx + Math.cos(a) * 40, py = fy + Math.sin(a) * 40;
      g.fillStyle = s % 2 ? '#6e6a66' : '#8a8580';
      g.beginPath(); g.arc(px, py, 7, 0, Math.PI * 2); g.fill();
    }

    // The Old Mill waterwheel pit and the cabin foundation, drawn faintly.
    g.fillStyle = 'rgba(20,16,12,0.5)';
    g.fillRect(2120, 1390, 120, 60);
    g.fillStyle = 'rgba(20,16,12,0.4)';
    g.fillRect(1780, 850, 90, 60);

    // The old valley road: a worn dirt track from the campfire clearing
    // east to the cabin, then south to the mill. Cart ruts, faint now.
    g.strokeStyle = 'rgba(90,70,50,0.35)';
    g.lineWidth = 26;
    g.beginPath();
    g.moveTo(C.FIRE_POS.x + 90, C.FIRE_POS.y + 10);
    g.lineTo(1650, C.FIRE_POS.y - 40);
    g.lineTo(1800, 870);
    g.stroke();
    g.beginPath();
    g.moveTo(1800, 870);
    g.lineTo(2050, 1150);
    g.lineTo(2150, 1390);
    g.stroke();
    // Cart ruts: two darker parallel lines along the road.
    g.strokeStyle = 'rgba(40,30,20,0.3)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(C.FIRE_POS.x + 90, C.FIRE_POS.y - 2);
    g.lineTo(1650, C.FIRE_POS.y - 52);
    g.stroke();
    g.beginPath();
    g.moveTo(C.FIRE_POS.x + 90, C.FIRE_POS.y + 22);
    g.lineTo(1650, C.FIRE_POS.y - 28);
    g.stroke();

    // Animal tracks: paw prints wandering from the den toward the creek,
    // and deer slots near the thicket. Small, easy to miss, always there.
    g.fillStyle = 'rgba(20,16,12,0.4)';
    for (i = 0; i < 26; i++) {
      var tx = U.rand(rng, 1000, 1450);
      var ty = 300 + (tx - 1000) * 1.9 + U.rand(rng, -30, 30);
      g.beginPath(); g.ellipse(tx, ty, 4, 5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(tx + 9, ty + 7, 3, 4, 0, 0, Math.PI * 2); g.fill();
    }
    for (i = 0; i < 18; i++) {
      var dx = U.rand(rng, 1750, 2150);
      var dy = U.rand(rng, 300, 550);
      g.beginPath(); g.ellipse(dx, dy, 3, 5, 0.4, 0, Math.PI * 2); g.fill();
    }

    world.ground = cv;
    world.groundCtx = g;
    return world;
  };

  // -------------------------------------------------------------- queries
  // The nearest living gatherable within range, or null. Rabbits and the
  // creek are handled by the player module; this covers the static nodes.
  W.nearestGatherable = function nearestGatherable(world, x, y, range) {
    var best = null, bestD = range;
    function scan(list, kind) {
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (n.hp <= 0) continue;
        var d = U.dist(x, y, n.x, n.y);
        if (d < bestD) { bestD = d; best = { node: n, kind: kind }; }
      }
    }
    scan(world.trees, 'tree');
    scan(world.rocks, 'rock');
    scan(world.bushes, 'bush');
    scan(world.herbs, 'herb');
    return best;
  };

  W.inCreek = function inCreek(world, x, y) {
    var cr = world.creek;
    return x >= cr.x0 && x <= cr.x1 && y >= cr.y0 && y <= cr.y1;
  };

  W.nearCreek = function nearCreek(world, x, y, range) {
    var cr = world.creek;
    var nx = U.clamp(x, cr.x0, cr.x1);
    var ny = U.clamp(y, cr.y0, cr.y1);
    return U.dist(x, y, nx, ny) <= range;
  };

  // Circle collision against tree trunks, the cabin, the mill and the
  // campfire ring. Barricades are added by the caller via extraRects.
  // Returns the corrected position {x, y}.
  W.collide = function collide(world, x, y, r, extraRects) {
    var out = { x: x, y: y };
    // World bounds.
    out.x = U.clamp(out.x, 24, C.WORLD_W - 24);
    out.y = U.clamp(out.y, 24, C.WORLD_H - 24);
    // Tree trunks are small solid circles.
    var i, t;
    for (i = 0; i < world.trees.length; i++) {
      t = world.trees[i];
      if (t.hp <= 0) continue;
      var d = U.dist(out.x, out.y, t.x, t.y);
      var min = r + 9 * t.scale;
      if (d < min && d > 0.01) {
        var push = (min - d) / d;
        out.x += (out.x - t.x) * push;
        out.y += (out.y - t.y) * push;
      }
    }
    // Rocks are solid too, but only while they still stand.
    for (i = 0; i < world.rocks.length; i++) {
      var rk = world.rocks[i];
      if (rk.hp <= 0) continue;
      var dr = U.dist(out.x, out.y, rk.x, rk.y);
      var minR = r + 13 * rk.scale;
      if (dr < minR && dr > 0.01) {
        var pr = (minR - dr) / dr;
        out.x += (out.x - rk.x) * pr;
        out.y += (out.y - rk.y) * pr;
      }
    }
    // Static rects: cabin, mill, fire ring, barricades.
    var rects = [
      { x: 1780, y: 850, w: 90, h: 60 },
      { x: 2120, y: 1390, w: 120, h: 60 }
    ];
    if (extraRects) rects = rects.concat(extraRects);
    for (i = 0; i < rects.length; i++) {
      var rc = rects[i];
      if (U.circleHitsRect(out.x, out.y, r, rc.x, rc.y, rc.w, rc.h)) {
        var fixed = U.resolveCircleRect(out.x, out.y, r, rc.x, rc.y, rc.w, rc.h);
        out.x = fixed.x; out.y = fixed.y;
      }
    }
    return out;
  };

  // Barricades as collision rects for the player and the wolves.
  W.barricadeRects = function barricadeRects(G) {
    var rects = [];
    for (var i = 0; i < G.barricades.length; i++) {
      var b = G.barricades[i];
      if (b.hp <= 0) continue;
      rects.push({ x: b.x - 22, y: b.y - 10, w: 44, h: 20, barricade: b });
    }
    return rects;
  };

  // Which named zone contains this point, if any.
  W.zoneAt = function zoneAt(x, y) {
    for (var i = 0; i < C.ZONES.length; i++) {
      var z = C.ZONES[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return null;
  };

  // How many gatherables of each kind are still standing, for the
  // debug handle and for the bench's regrowth checks.
  W.gatherableCounts = function gatherableCounts(world) {
    function alive(list) {
      var n = 0;
      for (var i = 0; i < list.length; i++) if (list[i].hp > 0) n++;
      return n;
    }
    return {
      trees: alive(world.trees),
      rocks: alive(world.rocks),
      bushes: alive(world.bushes),
      herbs: alive(world.herbs)
    };
  };

  // Is this point walkable: inside the world and not inside a tree
  // trunk or a rock? Used by spawns that must land on open ground.
  W.isOpen = function isOpen(world, x, y) {
    if (x < 30 || x > C.WORLD_W - 30 || y < 30 || y > C.WORLD_H - 30) return false;
    for (var i = 0; i < world.trees.length; i++) {
      var t = world.trees[i];
      if (t.hp > 0 && U.dist(x, y, t.x, t.y) < 14 * t.scale) return false;
    }
    for (var j = 0; j < world.rocks.length; j++) {
      var r = world.rocks[j];
      if (r.hp > 0 && U.dist(x, y, r.x, r.y) < 16) return false;
    }
    return true;
  };

  // A random open point inside a named zone, for spawning and staging.
  W.randomPointInZone = function randomPointInZone(rng, zoneName, pad) {
    var z = null;
    for (var i = 0; i < C.ZONES.length; i++) {
      if (C.ZONES[i].name === zoneName) { z = C.ZONES[i]; break; }
    }
    if (!z) return { x: C.FIRE_POS.x, y: C.FIRE_POS.y };
    var p = pad || 20;
    return {
      x: U.rand(rng, z.x + p, z.x + z.w - p),
      y: U.rand(rng, z.y + p, z.y + z.h - p)
    };
  };

  // The nearest open point to (x, y) that is not inside a tree trunk or
  // a rock: used when a spawn would otherwise land inside a collider.
  W.findOpenSpot = function findOpenSpot(world, x, y, radius) {
    var r = radius || 30;
    for (var tries = 0; tries < 12; tries++) {
      var a = Math.random() * Math.PI * 2;
      var d = r + tries * 12;
      var nx = U.clamp(x + Math.cos(a) * d, 40, C.WORLD_W - 40);
      var ny = U.clamp(y + Math.sin(a) * d, 40, C.WORLD_H - 40);
      var blocked = false;
      for (var i = 0; i < world.trees.length; i++) {
        var t = world.trees[i];
        if (t.hp > 0 && U.dist(nx, ny, t.x, t.y) < 14 * t.scale) { blocked = true; break; }
      }
      if (!blocked) return { x: nx, y: ny };
    }
    return { x: x, y: y };
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.World = W;
  }
  if (typeof module !== 'undefined') module.exports = W;
})();
