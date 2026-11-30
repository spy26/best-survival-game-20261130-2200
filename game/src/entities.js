// EMBERWOOD VALLEY — entities.js
// Everything that moves on its own: wolves (the threat), rabbits and deer
// (food), thrown spears, and the shared log / banner feeds the HUD reads.
// Wolf AI runs a small state machine — PATROL, SUSPICIOUS, STALK, ATTACK,
// FLEE, DEAD, CAUGHT — driven by vision cones, scent at night, suspicion
// that builds while the player is seen, and the firelight they fear.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var E = {};

  E.WOLF_STATES = ['PATROL', 'SUSPICIOUS', 'STALK', 'ATTACK', 'FLEE', 'DEAD', 'CAUGHT'];

  // ------------------------------------------------------------------ wolves
  // Pack tactics: when two or more wolves attack at once, they do not
  // both charge the front. One holds the player's attention while the
  // other circles to the flank. The flanker's stalk angle is offset by
  // 120 degrees from the leader's, so the player is pressed from two
  // sides at once.
  E.packTactics = function packTactics(G, w) {
    var attackers = G.wolves.filter(function (other) {
      return other !== w && other.state === 'ATTACK';
    });
    if (attackers.length === 0) return 0;
    // The first attacker is the leader; the rest flank.
    var idx = attackers.indexOf(w);
    if (idx < 0) idx = attackers.length;
    return (idx % 3) * (Math.PI * 2 / 3);
  };

  // Spawn one wolf. opts may pin a position, force a variant or make the
  // Alpha. The variant spec is always a COPY merged over the base table —
  // the shared C.WOLF table must never be mutated by a spawn.
  E.spawnWolf = function spawnWolf(G, world, opts) {
    opts = opts || {};
    var rng = U.mulberry32(U.deriveSeed(G.seed, 500 + G.wolves.length * 7 + (G.day * 13)));
    var spec = {};
    var base = opts.alpha ? C.ALPHA : C.WOLF;
    var k;
    for (k in base) spec[k] = base[k];
    if (opts.variant && C.WOLF_VARIANTS[opts.variant]) {
      var over = C.WOLF_VARIANTS[opts.variant];
      for (k in over) spec[k] = over[k];
    }
    var x, y;
    if (opts.x !== undefined && opts.y !== undefined) {
      x = opts.x; y = opts.y;
    } else {
      // Spawn at the den, then drift out along a random bearing.
      var a = U.rand(rng, 0, Math.PI * 2);
      var r = U.rand(rng, 60, 200);
      x = U.clamp(C.DEN_POS.x + Math.cos(a) * r, 40, C.WORLD_W - 40);
      y = U.clamp(C.DEN_POS.y + Math.sin(a) * r, 40, C.WORLD_H - 40);
    }
    var w = {
      id: 'w' + (G.wolves.length + 1) + '-' + G.day + '-' + Math.floor(rng() * 999),
      name: opts.alpha ? C.ALPHA_NAME : (opts.variant && C.WOLF_VARIANTS[opts.variant]
        ? C.WOLF_VARIANTS[opts.variant].label
        : U.pick(rng, C.WOLF_NAMES) + ' Wolf'),
      variant: opts.variant || null,
      alpha: !!opts.alpha,
      x: x, y: y,
      hp: spec.hp, maxHp: spec.hp,
      spec: spec,
      state: 'PATROL',
      suspicion: 0,
      facing: U.rand(rng, 0, Math.PI * 2),
      patrolTarget: null,
      patrolWait: U.rand(rng, 0, 2),
      biteT: 0,
      howlT: U.rand(rng, 6, 20),
      stalkAngle: U.rand(rng, 0, Math.PI * 2),
      fleeT: 0,
      caughtT: 0,
      denRun: false
    };
    G.wolves.push(w);
    return w;
  };

  E.spawnRabbit = function spawnRabbit(G, world, rng) {
    var x, y;
    if (world) {
      x = U.rand(rng, 120, C.WORLD_W - 120);
      y = U.rand(rng, 120, C.WORLD_H - 120);
    } else {
      x = C.FIRE_POS.x + U.rand(rng, -300, 300);
      y = C.FIRE_POS.y + U.rand(rng, -300, 300);
    }
    var r = {
      x: U.clamp(x, 40, C.WORLD_W - 40), y: U.clamp(y, 40, C.WORLD_H - 40),
      hp: 6, state: 'graze', facing: U.rand(rng, 0, Math.PI * 2),
      waitT: U.rand(rng, 0, 3), hopT: 0, fleeT: 0
    };
    G.rabbits.push(r);
    return r;
  };

  // Spawn a small deer herd near a point (used by the deer-herd event
  // and the thunder herd): 3-4 deer, grazing, skittish.
  E.spawnDeerHerd = function spawnDeerHerd(G, cx, cy, n) {
    var made = [];
    for (var i = 0; i < (n || 3); i++) {
      var d = {
        x: U.clamp(cx + (Math.random() - 0.5) * 260, 40, C.WORLD_W - 40),
        y: U.clamp(cy + (Math.random() - 0.5) * 260, 40, C.WORLD_H - 40),
        hp: 30, state: 'graze', facing: Math.random() * Math.PI * 2,
        waitT: 1 + Math.random() * 2
      };
      G.deer.push(d);
      made.push(d);
    }
    return made;
  };

  // Does this wolf currently see the player? Vision needs the cone, the
  // range, line of sight past tree trunks, and the player not hidden by
  // smoke or by sneaking in cover. Fog shortens the range hard.
  E.wolfSeesPlayer = function wolfSeesPlayer(G, world, w) {
    var p = G.player;
    if (p.hp <= 0 || G.over) return false;
    var vis = C.WEATHER[G.weather.kind].vis;
    var range = w.spec.visionRange * vis;
    if (p.sneaking) range *= 0.55;
    if (G.smokeT > 0 && U.dist(p.x, p.y, G.smokeX, G.smokeY) < 120) return false;
    if (!U.inCone(w.x, w.y, w.facing, w.spec.visionAngle / 2, range, p.x, p.y)) return false;
    var blockers = [];
    for (var i = 0; i < world.trees.length; i++) {
      var t = world.trees[i];
      if (t.hp > 0) blockers.push({ x: t.x, y: t.y, r: 9 * t.scale });
    }
    return U.hasLineOfSight(w.x, w.y, p.x, p.y, blockers);
  };

  // At night wolves smell the player (and the fire) from far away, even
  // without seeing them. Fog carries scent further; a lit fire masks it.
  E.wolfSmellsPlayer = function wolfSmellsPlayer(G, w) {
    var p = G.player;
    if (G.dayNight.phase !== 'night') return false;
    var range = w.spec.scentRange;
    if (G.weather.kind === 'fog') range *= 1.35;
    var d = U.dist(w.x, w.y, p.x, p.y);
    if (d > range) return false;
    // A strong fire between wolf and player dulls the scent.
    if (G.fire.lit && G.fire.level >= 2) {
      var fireD = U.dist(w.x, w.y, G.fire.x, G.fire.y);
      if (fireD < 240 && d > 140) return false;
    }
    return true;
  };

  // One wolf, one tick. Suspicion builds while the player is seen or
  // smelled, decays otherwise; crossing thresholds flips the state.
  // The fire repels: a wolf in ATTACK that reaches the firelight edge
  // hesitates, circles, and may give up entirely.
  E.updateWolf = function updateWolf(G, world, w, dt) {
    if (w.state === 'DEAD' || w.state === 'CAUGHT') return;
    var p = G.player;
    var spec = w.spec;
    w.biteT = Math.max(0, w.biteT - dt);

    // Traps first: a live trap under a moving wolf snaps.
    E.checkTraps(G, w);

    var sees = E.wolfSeesPlayer(G, world, w);
    var smells = E.wolfSmellsPlayer(G, w);
    var pressure = window.Ember.Systems.dayPressure(G).suspicion;
    if (sees || smells) {
      w.suspicion = Math.min(1, w.suspicion + spec.suspicionRate * pressure * dt * (sees ? 1 : 0.6));
    } else {
      w.suspicion = Math.max(0, w.suspicion - spec.suspicionDecay * dt);
    }

    // A scout that has seen you runs for the den to bring the pack.
    if (spec.runner && w.state !== 'FLEE' && w.suspicion > 0.6 && !w.denRun) {
      w.denRun = true;
      w.state = 'PATROL';
      w.patrolTarget = { x: C.DEN_POS.x, y: C.DEN_POS.y };
      E.log(G, 'A scout wolf saw you — it is sprinting for the den!');
      window.Ember.Audio.yip();
    }

    var dPlayer = U.dist(w.x, w.y, p.x, p.y);
    var dFire = U.dist(w.x, w.y, G.fire.x, G.fire.y);
    var fireLight = G.fire.lit ? C.FIRE_LEVELS[G.fire.level].light : 0;

    switch (w.state) {
      case 'PATROL': {
        if (w.suspicion >= 0.85) { E.setWolfState(G, w, 'ATTACK'); break; }
        if (w.suspicion >= 0.4) { E.setWolfState(G, w, 'STALK'); break; }
        if (w.suspicion >= 0.15) { E.setWolfState(G, w, 'SUSPICIOUS'); break; }
        w.patrolWait -= dt;
        if (!w.patrolTarget || w.patrolWait <= 0) {
          if (w.patrolTarget && U.dist(w.x, w.y, w.patrolTarget.x, w.patrolTarget.y) < 30) {
            w.patrolTarget = null;
            w.patrolWait = U.rand(Math.random, 1, 3);
          } else if (!w.patrolTarget) {
            var rng = Math.random;
            var a = rng() * Math.PI * 2;
            var r = 80 + rng() * 220;
            var tx = U.clamp(w.x + Math.cos(a) * r, 40, C.WORLD_W - 40);
            var ty = U.clamp(w.y + Math.sin(a) * r, 40, C.WORLD_H - 40);
            // Patrols drift toward the camp at night, away by day.
            if (G.dayNight.phase === 'night' && rng() < 0.5) {
              tx = U.clamp(G.fire.x + (rng() - 0.5) * 500, 40, C.WORLD_W - 40);
              ty = U.clamp(G.fire.y + (rng() - 0.5) * 500, 40, C.WORLD_H - 40);
            }
            w.patrolTarget = { x: tx, y: ty };
          }
        }
        if (w.patrolTarget) {
          E.moveToward(G, world, w, w.patrolTarget.x, w.patrolTarget.y, spec.patrolSpeed, dt);
        }
        break;
      }
      case 'SUSPICIOUS': {
        if (w.suspicion >= 0.85) { E.setWolfState(G, w, 'ATTACK'); break; }
        if (w.suspicion < 0.1) { E.setWolfState(G, w, 'PATROL'); break; }
        // Creep closer, ears up, watching.
        w.facing = U.angleLerp(w.facing, Math.atan2(p.y - w.y, p.x - w.x), dt * 3);
        E.moveToward(G, world, w, p.x, p.y, spec.patrolSpeed * 0.6, dt);
        break;
      }
      case 'STALK': {
        if (w.suspicion >= 0.95 || dPlayer < 90) { E.setWolfState(G, w, 'ATTACK'); break; }
        if (w.suspicion < 0.25) { E.setWolfState(G, w, 'PATROL'); break; }
        // Circle the player at stalk range, just outside the firelight.
        w.stalkAngle += dt * 0.5;
        var sx = p.x + Math.cos(w.stalkAngle) * spec.stalkRange;
        var sy = p.y + Math.sin(w.stalkAngle) * spec.stalkRange;
        E.moveToward(G, world, w, sx, sy, spec.stalkSpeed, dt);
        w.facing = Math.atan2(p.y - w.y, p.x - w.x);
        break;
      }
      case 'ATTACK': {
        if (w.hp <= spec.fleeHp && !w.alpha) { E.setWolfState(G, w, 'FLEE'); break; }
        if (w.suspicion < 0.2 && dPlayer > 320) { E.setWolfState(G, w, 'STALK'); break; }
        // The firelight is a wall: wolves stop at its edge and circle
        // unless the fire is out or the player steps out of it.
        var atFireEdge = G.fire.lit && dFire < fireLight + 30 && dPlayer > 60;
        if (atFireEdge && !w.alpha) {
          // Pack tactics: flankers take an offset angle around the fire.
          var flank = E.packTactics(G, w);
          w.stalkAngle += dt * 0.9;
          var cx = G.fire.x + Math.cos(w.stalkAngle + flank) * (fireLight + 40);
          var cy = G.fire.y + Math.sin(w.stalkAngle + flank) * (fireLight + 40);
          E.moveToward(G, world, w, cx, cy, spec.stalkSpeed, dt);
          w.facing = Math.atan2(p.y - w.y, p.x - w.x);
          // Circling too long without a bite wears the wolf down.
          w.suspicion = Math.max(0.3, w.suspicion - dt * 0.05);
          break;
        }
        // Bait overrides the player: the wolf goes for the meat.
        var tx2 = p.x, ty2 = p.y;
        if (G.bait && G.bait.t > 0) { tx2 = G.bait.x; ty2 = G.bait.y; }
        E.moveToward(G, world, w, tx2, ty2, spec.attackSpeed, dt);
        w.facing = Math.atan2(ty2 - w.y, tx2 - w.x);
        if (U.dist(w.x, w.y, p.x, p.y) < w.spec.radius + C.PLAYER_RADIUS + 4) {
          E.wolfBite(G, w);
        }
        break;
      }
      case 'FLEE': {
        w.fleeT += dt;
        var fa = Math.atan2(w.y - p.y, w.x - p.x);
        E.moveToward(G, world, w, w.x + Math.cos(fa) * 100, w.y + Math.sin(fa) * 100, spec.attackSpeed * 0.9, dt);
        if (w.fleeT > 4 || dPlayer > 420) {
          G.counters.wolvesRepelled++;
          G.stats.wolvesDriven++;
          window.Ember.Systems.addXp(G, C.XP_WOLF_REPEL);
          G.stats.score += C.SCORE.wolf;
          E.log(G, w.name + ' breaks and flees into the dark.');
          w.state = 'DEAD'; // removed from the field; counted as repelled
          w.hp = 0;
        }
        break;
      }
    }

    // The Matriarch howls and pulls nearby pups to her side.
    w.howlT -= dt;
    if (w.howlT <= 0) {
      w.howlT = U.rand(Math.random, 14, 30);
      if (w.state === 'STALK' || w.state === 'ATTACK') {
        window.Ember.Audio.howl(U.dist(w.x, w.y, p.x, p.y));
        if (spec.callsPack) {
          G.wolves.forEach(function (other) {
            if (other !== w && other.state === 'PATROL' && U.dist(other.x, other.y, w.x, w.y) < 500) {
              other.suspicion = Math.max(other.suspicion, 0.5);
            }
          });
          E.log(G, 'The Grey Matriarch howls — the pack answers.');
        }
      }
    }
  };

  // Move a wolf toward a point, sliding around trunks and barricades.
  E.moveToward = function moveToward(G, world, w, tx, ty, speed, dt) {
    var dx = tx - w.x, dy = ty - w.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) return;
    var step = Math.min(d, speed * dt);
    var nx = w.x + (dx / d) * step;
    var ny = w.y + (dy / d) * step;
    var fixed = window.Ember.World.collide(world, nx, ny, w.spec.radius,
      window.Ember.World.barricadeRects(G));
    w.x = fixed.x; w.y = fixed.y;
    w.facing = Math.atan2(dy, dx);
  };

  // The Alpha's arrival howl: every wolf in the valley turns toward camp.
  E.alphaHowl = function alphaHowl(G) {
    E.banner(G, 'EMBERMAW HAS COME. The Ash Alpha stalks the firelight.', 'danger');
    window.Ember.Audio.denHowl(300);
    G.wolves.forEach(function (w) {
      if (!w.alpha && w.state === 'PATROL') {
        w.suspicion = Math.max(w.suspicion, 0.6);
        w.state = 'STALK';
      }
    });
  };

  E.setWolfState = function setWolfState(G, w, state) {
    if (w.state === state) return;
    w.state = state;
    if (state === 'ATTACK') {
      E.log(G, w.name + ' is attacking!');
      window.Ember.Audio.yip();
    } else if (state === 'STALK') {
      E.log(G, w.name + ' is circling, just beyond the firelight.');
    } else if (state === 'FLEE') {
      w.fleeT = 0;
    }
  };

  E.wolfBite = function wolfBite(G, w) {
    if (w.biteT > 0 || G.over) return;
    w.biteT = w.spec.biteCooldown;
    var dmg = w.spec.biteDamage;
    // A lit torch in hand keeps the bite glancing.
    if (G.player.torchLit) dmg = Math.max(2, dmg - 3);
    window.Ember.Systems.damagePlayer(G, dmg, w.name + ' bite');
    window.Ember.Audio.wolfBite();
    window.Ember.Systems.spawnFloater(G, G.player.x, G.player.y - 24, '-' + dmg + ' HP', '#ff6b5e');
  };

  // Damage a wolf from axe, spear or trap. Death pays XP and score; the
  // Alpha's death (or flight) completes the day 7 objective.
  E.damageWolf = function damageWolf(G, w, dmg, source) {
    if (w.state === 'DEAD' || w.state === 'CAUGHT') return;
    w.hp -= dmg;
    window.Ember.Systems.spawnFloater(G, w.x, w.y - 20, '-' + dmg, '#ffd166');
    if (w.hp <= 0) {
      w.hp = 0;
      w.state = 'DEAD';
      window.Ember.Systems.addXp(G, w.spec.xp);
      G.stats.score += C.SCORE.wolf;
      G.counters.wolvesRepelled++;
      G.stats.wolvesDriven++;
      window.Ember.Audio.wolfDie();
      E.log(G, w.name + ' is driven off' + (source ? ' by ' + source : '') + '.');
      if (w.alpha) {
        G.flags.alphaDone = true;
        E.banner(G, 'EMBERMAW IS DOWN. The valley goes quiet.', 'good');
        window.Ember.Achievements.unlock(G, 'alpha-slayer');
      }
      if (w.variant === 'matriarch') {
        G.flags.matriarchDown = true;
        window.Ember.Achievements.unlock(G, 'matriarch-down');
      }
    } else if (w.hp <= w.spec.fleeHp && !w.alpha) {
      E.setWolfState(G, w, 'FLEE');
    } else if (w.state === 'PATROL' || w.state === 'SUSPICIOUS') {
      w.suspicion = 1;
      E.setWolfState(G, w, 'ATTACK');
    }
  };

  // A wolf stepping on an armed trap: snares catch, wolf traps wound hard.
  E.checkTraps = function checkTraps(G, w) {
    for (var i = 0; i < G.traps.length; i++) {
      var t = G.traps[i];
      if (!t.armed || t.sprung) continue;
      if (U.dist(w.x, w.y, t.x, t.y) < 26) {
        t.sprung = true;
        t.armed = false;
        window.Ember.Audio.trapSnap();
        if (t.kind === 'wolftrap') {
          E.damageWolf(G, w, C.WOLFTRAP_DAMAGE, 'a wolf trap');
          E.log(G, w.name + ' steps on a wolf trap — 60 damage!');
        } else {
          E.damageWolf(G, w, C.SNARE_WOLF_DAMAGE, 'a snare');
          E.log(G, w.name + ' is caught in a snare!');
        }
      }
    }
  };

  // ------------------------------------------------------------------ rabbits
  E.updateRabbit = function updateRabbit(G, world, r, dt) {
    if (r.hp <= 0) return;
    var p = G.player;
    var d = U.dist(r.x, r.y, p.x, p.y);
    r.waitT -= dt;
    if (r.fleeT > 0) {
      r.fleeT -= dt;
      var fa = Math.atan2(r.y - p.y, r.x - p.x);
      r.x += Math.cos(fa) * 190 * dt;
      r.y += Math.sin(fa) * 190 * dt;
      r.facing = fa;
    } else if (d < 90) {
      r.fleeT = 1.2;
    } else if (r.waitT <= 0) {
      // Hop to a nearby grazing spot.
      var a = Math.random() * Math.PI * 2;
      var hop = 30 + Math.random() * 50;
      r.x = U.clamp(r.x + Math.cos(a) * hop, 40, C.WORLD_W - 40);
      r.y = U.clamp(r.y + Math.sin(a) * hop, 40, C.WORLD_H - 40);
      r.facing = a;
      r.waitT = 1.5 + Math.random() * 2.5;
    }
    // Snares catch rabbits that hop into them.
    for (var i = 0; i < G.traps.length; i++) {
      var t = G.traps[i];
      if (t.armed && !t.sprung && t.kind === 'snare' && U.dist(r.x, r.y, t.x, t.y) < 24) {
        if (Math.random() < C.SNARE_RABBIT_CHANCE) {
          t.sprung = true; t.armed = false;
          r.hp = 0;
          G.counters.rabbitsCaught++;
          window.Ember.Systems.addXp(G, C.XP_RABBIT);
          G.stats.score += C.SCORE.rabbit;
          window.Ember.Systems.giveResource(G, 'meat', C.YIELD.rabbit.meat);
          window.Ember.Systems.giveResource(G, 'hide', C.YIELD.rabbit.hide);
          E.log(G, 'A snare caught a rabbit! +2 meat, +1 hide.');
          window.Ember.Achievements.unlock(G, 'rabbit-keeper');
        }
      }
    }
  };

  // --------------------------------------------------------------------- deer
  E.updateDeer = function updateDeer(G, world, d, dt) {
    if (d.hp <= 0) return;
    var p = G.player;
    var dist = U.dist(d.x, d.y, p.x, p.y);
    d.waitT -= dt;
    if (dist < C.DEER.fleeRange) {
      var fa = Math.atan2(d.y - p.y, d.x - p.x);
      d.x += Math.cos(fa) * C.DEER.boltSpeed * dt;
      d.y += Math.sin(fa) * C.DEER.boltSpeed * dt;
      d.facing = fa;
      d.state = 'bolt';
      if (d.waitT < -0.5) window.Ember.Audio.deerSnort();
    } else if (d.waitT <= 0) {
      d.state = 'graze';
      var a = Math.random() * Math.PI * 2;
      d.x = U.clamp(d.x + Math.cos(a) * 24, 40, C.WORLD_W - 40);
      d.y = U.clamp(d.y + Math.sin(a) * 24, 40, C.WORLD_H - 40);
      d.facing = a;
      d.waitT = 2 + Math.random() * 3;
    }
  };

  E.damageDeer = function damageDeer(G, d, dmg, source) {
    if (d.hp <= 0) return;
    d.hp -= dmg;
    if (d.hp <= 0) {
      d.hp = 0;
      G.counters.deerTaken++;
      window.Ember.Systems.addXp(G, C.DEER.xp);
      G.stats.score += C.SCORE.rabbit * 2;
      window.Ember.Systems.giveResource(G, 'meat', C.DEER.meat);
      window.Ember.Systems.giveResource(G, 'hide', C.DEER.hide);
      E.log(G, 'You bring down a deer. +4 meat, +2 hide.');
      window.Ember.Achievements.unlock(G, 'deer-hunter');
    } else {
      var fa = Math.atan2(d.y - G.player.y, d.x - G.player.x);
      d.x += Math.cos(fa) * 60;
      d.y += Math.sin(fa) * 60;
    }
  };

  // ------------------------------------------------------------------- spears
  E.throwSpear = function throwSpear(G, tx, ty) {
    var p = G.player;
    if (p.spears <= 0) return false;
    p.spears--;
    window.Ember.Audio.toss();
    var a = Math.atan2(ty - p.y, tx - p.x);
    G.spearsThrown.push({
      x: p.x, y: p.y, vx: Math.cos(a) * C.SPEAR_SPEED, vy: Math.sin(a) * C.SPEAR_SPEED,
      dist: 0, maxDist: C.SPEAR_RANGE, returning: false
    });
    p.facing = a;
    return true;
  };

  E.updateSpears = function updateSpears(G, world, dt) {
    for (var i = G.spearsThrown.length - 1; i >= 0; i--) {
      var s = G.spearsThrown[i];
      if (!s.returning) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.dist += C.SPEAR_SPEED * dt;
        var hit = false;
        for (var w = 0; w < G.wolves.length; w++) {
          var wolf = G.wolves[w];
          if (wolf.state === 'DEAD' || wolf.state === 'CAUGHT') continue;
          if (U.dist(s.x, s.y, wolf.x, wolf.y) < wolf.spec.radius + 6) {
            var dmg = C.SPEAR_DAMAGE * (1 + 0.5 * (G.player.upgrades.sharpshooter || 0));
            E.damageWolf(G, wolf, Math.round(dmg), 'a spear');
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (var d = 0; d < G.deer.length; d++) {
            var deer = G.deer[d];
            if (deer.hp > 0 && U.dist(s.x, s.y, deer.x, deer.y) < C.DEER.radius + 6) {
              E.damageDeer(G, deer, Math.round(C.SPEAR_DAMAGE), 'a spear');
              hit = true;
              break;
            }
          }
        }
        if (hit || s.dist >= s.maxDist) {
          s.returning = true;
          // The spear flies back to the player's hand.
          var p = G.player;
          var a = Math.atan2(p.y - s.y, p.x - s.x);
          s.vx = Math.cos(a) * C.SPEAR_SPEED * 1.4;
          s.vy = Math.sin(a) * C.SPEAR_SPEED * 1.4;
        }
      } else {
        var p2 = G.player;
        var a2 = Math.atan2(p2.y - s.y, p2.x - s.x);
        s.vx = Math.cos(a2) * C.SPEAR_SPEED * 1.4;
        s.vy = Math.sin(a2) * C.SPEAR_SPEED * 1.4;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (U.dist(s.x, s.y, p2.x, p2.y) < 24) {
          p2.spears++;
          G.spearsThrown.splice(i, 1);
        }
      }
    }
  };

  // -------------------------------------------------------------- log/banner
  // The event log keeps the last 8 lines for the sidebar; banners are the
  // big centre-top callouts that fade after a few seconds.
  E.log = function log(G, text) {
    G.log.push(text);
    if (G.log.length > 8) G.log.shift();
  };

  E.banner = function banner(G, text, kind) {
    G.banners.push({ text: text, kind: kind || 'info', t: 0, life: 5 });
    if (G.banners.length > 2) G.banners.shift();
  };

  // ------------------------------------------------- stray dog & ember fox
  // The stray dog (once fed) follows the player at a distance and barks
  // when wolves close in. The ember fox is ambient: it darts across the
  // clearing at dusk and vanishes into the brush.
  E.spawnStrayDog = function spawnStrayDog(G) {
    if (G.strayDog) return G.strayDog;
    G.strayDog = {
      x: G.player.x + 80, y: G.player.y + 60,
      facing: 0, barkT: 0, state: 'follow'
    };
    return G.strayDog;
  };

  E.updateStrayDog = function updateStrayDog(G, dt) {
    var dog = G.strayDog;
    if (!dog || !G.flags.strayFed) return;
    var p = G.player;
    var d = U.dist(dog.x, dog.y, p.x, p.y);
    if (d > 130) {
      // Trot back toward the player, keeping a little distance.
      var a = Math.atan2(p.y - dog.y, p.x - dog.x);
      dog.x += Math.cos(a) * 120 * dt;
      dog.y += Math.sin(a) * 120 * dt;
      dog.facing = a;
      dog.state = 'follow';
    } else {
      dog.state = 'sit';
    }
    // Bark at the nearest close wolf; the bark shaves its suspicion.
    dog.barkT -= dt;
    var nearest = null, nd = 200;
    G.wolves.forEach(function (w) {
      if (w.state === 'DEAD') return;
      var wd = U.dist(w.x, w.y, dog.x, dog.y);
      if (wd < nd) { nd = wd; nearest = w; }
    });
    if (nearest && dog.barkT <= 0) {
      dog.barkT = 3;
      nearest.suspicion = Math.max(0, nearest.suspicion - 0.25);
      window.Ember.Audio.yip();
    }
  };

  E.spawnFox = function spawnFox(G) {
    if (G.fox) return G.fox;
    G.fox = {
      x: G.player.x + 300, y: G.player.y - 100,
      tx: G.player.x - 300, ty: G.player.y + 120,
      t: 0, life: 8
    };
    return G.fox;
  };

  E.updateFox = function updateFox(G, dt) {
    if (!G.fox) return;
    var fox = G.fox;
    fox.t += dt;
    var k = Math.min(1, fox.t / fox.life);
    fox.x = U.lerp(fox.x, fox.tx, dt * 0.5);
    fox.y = U.lerp(fox.y, fox.ty, dt * 0.5);
    if (k >= 1 || fox.t > fox.life) G.fox = null;
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Entities = E;
  }
  if (typeof module !== 'undefined') module.exports = E;
})();
