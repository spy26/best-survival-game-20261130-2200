// EMBERWOOD VALLEY — player.js
// The survivor: movement (walk / sprint / sneak), gathering, fishing,
// eating and using items, lighting and feeding the fire, building, and
// sleeping through the night. Every action the keyboard can trigger
// funnels through here.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var P = {};

  // ------------------------------------------------------------------- update
  P.update = function update(G, world, dt) {
    var p = G.player;
    var input = G.input;

    // Movement keys: WASD plus arrows.
    var mx = 0, my = 0;
    if (input.keys.KeyW || input.keys.ArrowUp) my -= 1;
    if (input.keys.KeyS || input.keys.ArrowDown) my += 1;
    if (input.keys.KeyA || input.keys.ArrowLeft) mx -= 1;
    if (input.keys.KeyD || input.keys.ArrowRight) mx += 1;
    p.moving = (mx !== 0 || my !== 0);
    p.sneaking = !!(input.keys.KeyC);
    var wantSprint = !!(input.keys.ShiftLeft || input.keys.ShiftRight);

    var speed = p.sneaking ? C.PLAYER_SNEAK : C.PLAYER_WALK;
    p.sprinting = false;
    if (wantSprint && p.moving && !p.sneaking && p.stamina > 1) {
      speed = C.PLAYER_SPRINT;
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - C.SPRINT_DRAIN * dt * (1 - 0.2 * (p.upgrades.boots || 0)));
    } else {
      p.stamina = Math.min(100, p.stamina + C.STAMINA_REGEN * dt);
    }
    speed *= 1 + 0.12 * (p.upgrades.boots || 0);
    if (world && window.Ember.World.inCreek(world, p.x, p.y)) speed *= 0.55; // wading

    if (p.moving) {
      var len = Math.sqrt(mx * mx + my * my);
      var nx = p.x + (mx / len) * speed * dt;
      var ny = p.y + (my / len) * speed * dt;
      var fixed = window.Ember.World.collide(world, nx, ny, C.PLAYER_RADIUS,
        window.Ember.World.barricadeRects(G));
      p.x = fixed.x; p.y = fixed.y;
      p.facing = Math.atan2(my, mx);
      window.Ember.Audio.footstep(p.sprinting, world && window.Ember.World.inCreek(world, p.x, p.y) ? 'creek' : 'ground');
      // Footprints: a fading trail of where the survivor walked.
      if (!G.footprints) G.footprints = [];
      G._footT = (G._footT || 0) + dt;
      if (G._footT > 0.28) {
        G._footT = 0;
        G.footprints.push({ x: p.x, y: p.y, a: p.facing, t: 0 });
        if (G.footprints.length > 24) G.footprints.shift();
      }
      // Walking discovers the valley: lore unlocks by zone.
      window.Ember.Codex.discoverZone(G, p.x, p.y);
    }
    // Footprints age out even when the player stands still.
    if (G.footprints) {
      for (var fi = G.footprints.length - 1; fi >= 0; fi--) {
        G.footprints[fi].t += dt;
        if (G.footprints[fi].t > 8) G.footprints.splice(fi, 1);
      }
    }

    // Swing cooldown and the bandage's slow heal tick.
    p.swingT = Math.max(0, p.swingT - dt);
    if (p.sharpenT > 0) p.sharpenT -= dt;
    if (p.bandageHealT > 0) {
      p.bandageHealT -= dt;
      p.hp = Math.min(p.maxHp, p.hp + (35 / 5) * dt);
      if (p.bandageHealT <= 0) p.hp = Math.min(p.maxHp, p.hp);
    }

    // Torch burns down while lit.
    if (p.torchLit) {
      p.torchFuel -= dt;
      if (p.torchFuel <= 0) { p.torchLit = false; p.torchFuel = 0; }
    }

    // Gathering and fishing run while E is held.
    if (input.keys.KeyE) {
      P.updateGather(G, world, dt);
      P.updateFishing(G, dt);
    } else {
      p.gatherT = 0;
      p.gatherTarget = null;
      p.fishT = 0;
    }

    // Drinking at the creek: holding E near water also sips.
    if (input.keys.KeyE && world && window.Ember.World.nearCreek(world, p.x, p.y, 40)) {
      P.drinkTick(G, dt);
    }

    // Smoke cloud and bait timers decay.
    if (G.smokeT > 0) G.smokeT -= dt;
    if (G.bait) {
      G.bait.t -= dt;
      if (G.bait.t <= 0) G.bait = null;
    }

    // A live cache underfoot can be looted with E as well.
    if (input.keys.KeyE) window.Ember.Events.tryLootCache(G);

    // Rabbits, deer and wolves update through the entity module.
    for (var i = 0; i < G.rabbits.length; i++) window.Ember.Entities.updateRabbit(G, world, G.rabbits[i], dt);
    for (var j = 0; j < G.deer.length; j++) window.Ember.Entities.updateDeer(G, world, G.deer[j], dt);
    for (var k = 0; k < G.wolves.length; k++) window.Ember.Entities.updateWolf(G, world, G.wolves[k], dt);
    window.Ember.Entities.updateSpears(G, world, dt);
    // Prune the dead so the threat list stays honest.
    G.wolves = G.wolves.filter(function (w) { return w.state !== 'DEAD'; });
    G.deer = G.deer.filter(function (d) { return d.hp > 0; });
    G.rabbits = G.rabbits.filter(function (r) { return r.hp > 0; });

    // Floating damage numbers and particles age out.
    for (var f = G.floaters.length - 1; f >= 0; f--) {
      G.floaters[f].t += dt;
      G.floaters[f].y -= 26 * dt;
      if (G.floaters[f].t > 1.1) G.floaters.splice(f, 1);
    }
    for (var q = G.particles.length - 1; q >= 0; q--) {
      var pt = G.particles[q];
      pt.t += dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy -= 12 * dt;
      if (pt.t > pt.life) G.particles.splice(q, 1);
    }
  };

  // -------------------------------------------------------------- gathering
  // The nearest gatherable in range, or a rabbit close enough to catch by
  // hand (they mostly flee; the snare is the reliable way). Fishing has
  // priority at the creek when the player owns a rod.
  P.nearestTarget = function nearestTarget(G, world) {
    if (!world) return null;
    var p = G.player;
    if (p.gear.rod && window.Ember.World.nearCreek(world, p.x, p.y, 56)) {
      return { kind: 'fish', node: null };
    }
    return window.Ember.World.nearestGatherable(world, p.x, p.y, C.INTERACT_RANGE);
  };

  P.updateGather = function updateGather(G, world, dt) {
    var p = G.player;
    // Fishing takes the E key at the creek; gather does not run there.
    if (p.gear.rod && world && window.Ember.World.nearCreek(world, p.x, p.y, 56)) return;
    var target = P.nearestTarget(G, world);
    if (!target) { p.gatherT = 0; p.gatherTarget = null; return; }
    if (p.gatherTarget !== target.node) {
      p.gatherTarget = target.node;
      p.gatherT = 0;
    }
    var rate = 1 + 0.3 * (p.upgrades.axe || 0);
    p.gatherT += dt * rate;
    if (p.gatherT >= C.GATHER_TIME) {
      p.gatherT = 0;
      P.finishGather(G, target);
    }
  };

  P.finishGather = function finishGather(G, target) {
    var p = G.player;
    var yields = C.YIELD[target.kind === 'tree' && target.node.kind === 'burntTree' ? 'burntTree' : target.kind];
    // Trees know their own kind: a burnt pine gives charcoal, not fibre.
    if (target.kind === 'tree') {
      yields = target.node.kind === 'burnt' ? C.YIELD.burntTree : C.YIELD.tree;
    }
    var firstKey = Object.keys(yields)[0];
    var gained = {};
    var key;
    for (key in yields) {
      var n = yields[key];
      // Forager: half the time the first yield is one richer.
      if (key === firstKey && p.upgrades.forager && Math.random() < 0.5) n += 1;
      // Herbalist: every herb patch gives one herb more.
      if (key === 'herb' && p.upgrades.herbalist) n += p.upgrades.herbalist;
      // Sharpened axe: one extra of everything the node gives.
      if (p.upgrades.axe) n += 1;
      gained[key] = n;
      window.Ember.Systems.giveResource(G, key, n);
    }
    target.node.hp -= 1;
    G.counters.gathered = (G.counters.gathered || 0) + 1;
    G.stats.gathered++;
    G.stats.score += C.SCORE.gather;
    window.Ember.Systems.addXp(G, C.XP_GATHER);
    window.Ember.Audio.chop();
    if (target.kind === 'tree') G.counters.woodGathered += gained.wood || 0;
    if (target.kind === 'bush') G.counters.berriesGathered += gained.berry || 0;
    var label = Object.keys(gained).map(function (k2) {
      return '+' + gained[k2] + ' ' + C.RES_LABEL[k2];
    }).join(', ');
    window.Ember.Systems.spawnFloater(G, p.x, p.y - 22, label, '#cfe8a8');
    if (target.node.hp <= 0) P.removeGatherable(G, target);
  };

  P.removeGatherable = function removeGatherable(G, target) {
    var world = G.world;
    var list = target.kind === 'tree' ? world.trees
      : target.kind === 'rock' ? world.rocks
      : target.kind === 'bush' ? world.bushes : world.herbs;
    var i = list.indexOf(target.node);
    if (i >= 0) list.splice(i, 1);
    // A felled tree leaves a stump particle puff; regrowth comes at dawn.
    for (var k = 0; k < 6; k++) {
      G.particles.push({
        x: target.node.x, y: target.node.y, t: 0, life: 0.6,
        vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40,
        color: '#8a6a44', size: 2 + Math.random() * 2
      });
    }
  };

  // --------------------------------------------------------------- fishing
  // Hold E at the creek with a rod: the line soaks, then a catch rolls on
  // the weighted table. The bench drives this with a forced roll.
  P.updateFishing = function updateFishing(G, dt) {
    var p = G.player;
    if (!p.gear.rod) return;
    if (!G.world || !window.Ember.World.nearCreek(G.world, p.x, p.y, 56)) return;
    // A gatherable in range would win the E key instead — the bench
    // clears the spot; a real player steps to open water.
    if (P.nearestTarget(G, G.world) && P.nearestTarget(G, G.world).kind !== 'fish') return;
    p.fishT += dt;
    if (p.fishT >= 4) {
      p.fishT = 0;
      P.resolveCatch(G);
    }
  };

  P.resolveCatch = function resolveCatch(G, forced) {
    var roll = forced || U.weighted(Math.random, C.FISH_CATCH);
    var p = G.player;
    // A named fishing spot improves the catch: if the roll was a single
    // fish and the player stands in a spot, upgrade it to the spot's
    // bonus catch (a double haul, or a golden trout at the Grove Spring).
    if (!forced && roll.kind === 'fish' && roll.n === 1) {
      for (var i = 0; i < C.FISHING_SPOTS.length; i++) {
        var s = C.FISHING_SPOTS[i];
        if (U.dist(p.x, p.y, s.x, s.y) < s.r) {
          for (var j = 0; j < C.FISH_CATCH.length; j++) {
            var c = C.FISH_CATCH[j];
            if ((s.bonus === 'double' && c.kind === 'fish' && c.n === 2) ||
                (s.bonus === 'trout' && c.kind === 'trout')) {
              roll = c;
              break;
            }
          }
          window.Ember.Entities.log(G, s.name + ' — the water here is generous.');
          break;
        }
      }
    }
    window.Ember.Audio.catchFish();
    if (roll.kind === 'fish') {
      window.Ember.Systems.giveResource(G, 'fish', roll.n);
      G.counters.fishCaught += roll.n;
      window.Ember.Entities.log(G, roll.text);
      window.Ember.Systems.spawnFloater(G, p.x, p.y - 22, roll.text, '#8fd0e8');
    } else if (roll.kind === 'trout') {
      window.Ember.Systems.addXp(G, 25);
      G.stats.score += 25;
      G.flags.goldenTrout = true;
      window.Ember.Entities.log(G, roll.text);
      window.Ember.Systems.spawnFloater(G, p.x, p.y - 22, roll.text, '#ffd166');
      window.Ember.Achievements.unlock(G, 'angler');
    } else {
      window.Ember.Entities.log(G, roll.text);
      window.Ember.Systems.spawnFloater(G, p.x, p.y - 22, roll.text, '#b8b0a4');
    }
    return roll;
  };

  // ------------------------------------------------------------------ drink
  // Fill the waterskin at the creek: up to 6 water, one per call, so a
  // careful survivor carries water into the night. Called from the
  // drink tick whenever the skin has room.
  P.fillSkin = function fillSkin(G) {
    var p = G.player;
    if (!p.gear.waterskin) return false;
    if ((p.inv.water || 0) >= 6) return false;
    p.inv.water = (p.inv.water || 0) + 1;
    window.Ember.Entities.log(G, 'You fill the waterskin (' + p.inv.water + '/6).');
    return true;
  };

  P.drink = function drink(G) {
    var p = G.player;
    p.thirst = Math.min(100, p.thirst + 30);
    G.counters.drank++;
    G.flags.drank = true;
    window.Ember.Audio.drink();
    window.Ember.Entities.log(G, 'You drink from the creek. Cold and clean.');
  };

  // Sipping while holding E at the creek: slow, so it cannot be farmed.
  P.drinkTick = function drinkTick(G, dt) {
    var p = G.player;
    // Filling the skin comes first: water you carry is water you own.
    if (p.gear.waterskin && (p.inv.water || 0) < 6) {
      G._fillT = (G._fillT || 0) + dt;
      if (G._fillT >= 2) { G._fillT = 0; P.fillSkin(G); }
    }
    if (p.thirst >= 100) return;
    p.thirst = Math.min(100, p.thirst + 6 * dt);
    if (!G._drinkLogged) {
      G._drinkLogged = true;
      G.counters.drank++;
      G.flags.drank = true;
      window.Ember.Audio.drink();
    }
  };

  // -------------------------------------------------------------------- eat
  // Eating a crafted consumable. Returns true when something was eaten.
  // The effects table lives here, next to the action, so the bench can
  // verify hunger moves the way the recipe promises.
  P.eat = function eat(G, kind) {
    var p = G.player;
    var effects = {
      meal: { hunger: 45, hp: 10, warmth: 0, thirst: 0, stamina: 0 },
      jerky: { hunger: 25, hp: 0, warmth: 0, thirst: 0, stamina: 0 },
      stew: { hunger: 35, hp: 0, warmth: 15, thirst: 0, stamina: 0 },
      tea: { hunger: 0, hp: 0, warmth: 10, thirst: 20, stamina: 0 },
      roastfish: { hunger: 40, hp: 5, warmth: 0, thirst: 0, stamina: 0 },
      fishstew: { hunger: 60, hp: 0, warmth: 15, thirst: 0, stamina: 0 },
      smokedfish: { hunger: 45, hp: 0, warmth: 5, thirst: 0, stamina: 0 },
      wolfstew: { hunger: 80, hp: 15, warmth: 0, thirst: 0, stamina: 0 },
      salve: { hunger: 0, hp: 25, warmth: 0, thirst: 0, stamina: 0 },
      ration: { hunger: 50, hp: 0, warmth: 0, thirst: 0, stamina: 30 },
      smokedmeat: { hunger: 55, hp: 10, warmth: 0, thirst: 0, stamina: 0 }
    };
    var fx = effects[kind];
    if (!fx) return false;
    if ((p.inv[kind] || 0) <= 0) return false;
    p.inv[kind]--;
    p.hunger = Math.min(100, p.hunger + fx.hunger);
    p.hp = Math.min(p.maxHp, p.hp + fx.hp);
    p.warmth = Math.min(100, p.warmth + fx.warmth);
    p.thirst = Math.min(100, p.thirst + fx.thirst);
    p.stamina = Math.min(100, p.stamina + fx.stamina);
    G.counters.ate++;
    G.flags.ate = true;
    if (kind === 'stew') G.counters.stewsEaten++;
    if (kind === 'meal') G.flags.mealCooked = true;
    if (kind === 'wolfstew') G.flags.ateWolfstew = true;
    window.Ember.Audio.eat();
    var name = C.RECIPES[kind] ? C.RECIPES[kind].name : kind;
    window.Ember.Entities.log(G, 'You eat ' + name + '.');
    window.Ember.Achievements.unlock(G, 'full-belly');
    return true;
  };

  // Eating raw food straight from the bag (berries and raw meat, no fire).
  P.eatRaw = function eatRaw(G) {
    var p = G.player;
    if ((p.inv.berry || 0) > 0) {
      p.inv.berry--;
      p.hunger = Math.min(100, p.hunger + 12);
      G.counters.ate++;
      G.flags.ate = true;
      window.Ember.Audio.eat();
      window.Ember.Entities.log(G, 'You eat a handful of berries. Tart, but food.');
      return true;
    }
    if ((p.inv.meat || 0) > 0) {
      p.inv.meat--;
      p.hunger = Math.min(100, p.hunger + 8);
      p.hp = Math.max(1, p.hp - 2); // raw meat is a gamble
      G.counters.ate++;
      G.flags.ate = true;
      window.Ember.Audio.eat();
      window.Ember.Entities.log(G, 'You eat raw meat. It sits badly.');
      return true;
    }
    return false;
  };

  // ------------------------------------------------------------------ items
  P.useBandage = function useBandage(G) {
    var p = G.player;
    if ((p.inv.bandage || 0) <= 0) return false;
    if (p.hp >= p.maxHp) return false;
    p.inv.bandage--;
    p.bandageHealT = 5;
    window.Ember.Audio.craft();
    window.Ember.Entities.log(G, 'You bind your wounds. +35 HP over 5s.');
    return true;
  };

  P.useSmoke = function useSmoke(G) {
    var p = G.player;
    if ((p.inv.smoke || 0) <= 0) return false;
    p.inv.smoke--;
    G.smokeT = 8 + 6 * (p.upgrades.smokescreen || 0);
    G.smokeX = p.x; G.smokeY = p.y;
    G.counters.smokeUsed++;
    window.Ember.Audio.smokePuff();
    window.Ember.Entities.log(G, 'Smoke! The pack loses your scent.');
    window.Ember.Achievements.unlock(G, 'smokescreen');
    // Every wolf that was tracking you loses the trail.
    G.wolves.forEach(function (w) {
      if (w.state === 'ATTACK' || w.state === 'STALK') {
        w.suspicion = Math.max(0, w.suspicion - 0.6);
        if (w.suspicion < 0.4) w.state = 'PATROL';
      }
    });
    return true;
  };

  P.throwBait = function throwBait(G, wx, wy) {
    var p = G.player;
    if (p.tool !== 'bait') return false;
    if ((p.inv.wolfbait || 0) <= 0) {
      window.Ember.Entities.log(G, 'No wolf bait left — craft more with Q.');
      return false;
    }
    p.inv.wolfbait--;
    G.bait = { x: wx, y: wy, t: 10 };
    G.counters.baitsUsed++;
    window.Ember.Audio.toss();
    window.Ember.Entities.log(G, 'You toss the bait. The pack turns toward it.');
    return true;
  };

  // ------------------------------------------------------------------ combat
  P.swingAxe = function swingAxe(G) {
    var p = G.player;
    if (p.swingT > 0 || G.over) return false;
    p.swingT = C.AXE_SWING_TIME;
    window.Ember.Audio.chop();
    var dmg = C.AXE_DAMAGE + 6 * (p.upgrades.brawler || 0);
    if (p.sharpenT > 0) dmg += 4;
    var hitAny = false;
    G.wolves.forEach(function (w) {
      if (w.state === 'DEAD' || w.state === 'CAUGHT') return;
      if (U.dist(p.x, p.y, w.x, w.y) < C.AXE_RANGE + w.spec.radius) {
        window.Ember.Entities.damageWolf(G, w, dmg, 'your axe');
        hitAny = true;
      }
    });
    G.deer.forEach(function (d) {
      if (d.hp > 0 && U.dist(p.x, p.y, d.x, d.y) < C.AXE_RANGE + C.DEER.radius) {
        window.Ember.Entities.damageDeer(G, d, dmg, 'your axe');
        hitAny = true;
      }
    });
    // An axe swing also chops the nearest tree in range.
    if (!hitAny && G.world) {
      var t = window.Ember.World.nearestGatherable(G.world, p.x, p.y, C.AXE_RANGE + 10);
      if (t && t.kind === 'tree') P.finishGather(G, t);
    }
    return true;
  };

  P.throwSpearAt = function throwSpearAt(G, wx, wy) {
    return window.Ember.Entities.throwSpear(G, wx, wy);
  };

  // -------------------------------------------------------------------- fire
  P.lightFire = function lightFire(G) {
    var p = G.player;
    if (G.fire.lit) return false;
    var d = U.dist(p.x, p.y, G.fire.x, G.fire.y);
    if (d > 110) {
      window.Ember.Entities.log(G, 'Too far from the stone circle to light it.');
      return false;
    }
    // A tinderbox or starter kit lights it free; otherwise it costs wood.
    if (p.gear.tinderbox || p.gear.firestarter) {
      G.fire.lit = true;
      G.fire.fuel = 40;
    } else if ((p.inv.wood || 0) >= 2) {
      p.inv.wood -= 2;
      G.fire.lit = true;
      G.fire.fuel = 40;
    } else {
      window.Ember.Entities.log(G, 'You need 2 wood (or a tinderbox) to light the fire.');
      window.Ember.Audio.error();
      return false;
    }
    G.flags.fireLit = true;
    window.Ember.Audio.fireLit();
    window.Ember.Entities.banner(G, 'The fire catches. The valley is a little less dark.', 'good');
    window.Ember.Entities.log(G, 'The campfire is lit. Feed it with G.');
    window.Ember.Achievements.unlock(G, 'first-flame');
    window.Ember.Systems.checkObjectives(G);
    return true;
  };

  P.feedFire = function feedFire(G) {
    var p = G.player;
    if (!G.fire.lit) return false;
    if (U.dist(p.x, p.y, G.fire.x, G.fire.y) > 110) return false;
    if ((p.inv.wood || 0) < 1) {
      window.Ember.Entities.log(G, 'No wood to feed the fire.');
      return false;
    }
    p.inv.wood--;
    G.fire.fuel = Math.min(C.FIRE_FUEL_MAX, G.fire.fuel + C.FIRE_WOOD_VALUE);
    window.Ember.Audio.crackle(0.12);
    window.Ember.Audio.fireWhoosh();
    return true;
  };

  P.upgradeFire = function upgradeFire(G) {
    var p = G.player;
    var next = G.fire.level + 1;
    if (next >= C.FIRE_LEVELS.length) return false;
    var cost = C.FIRE_LEVELS[next].cost;
    if (!window.Ember.Systems.canAfford(G, cost)) {
      window.Ember.Entities.log(G, 'Not enough for ' + C.FIRE_LEVELS[next].name + ': ' + window.Ember.Systems.costString(cost));
      return false;
    }
    if (U.dist(p.x, p.y, G.fire.x, G.fire.y) > 140) {
      window.Ember.Entities.log(G, 'Stand by the fire to raise it.');
      return false;
    }
    window.Ember.Systems.payCost(G, cost);
    G.fire.level = next;
    if (next >= 2) G.flags.fireLevel2 = true;
    window.Ember.Audio.build();
    window.Ember.Audio.fireWhoosh();
    window.Ember.Entities.banner(G, 'The fire rises: ' + C.FIRE_LEVELS[next].name + '.', 'good');
    window.Ember.Systems.addXp(G, C.XP_BUILD);
    return true;
  };

  // ---------------------------------------------------------------- building
  P.buildShelter = function buildShelter(G) {
    var p = G.player;
    if (G.shelter.built) return false;
    if (!window.Ember.Systems.canAfford(G, C.SHELTER_COST)) {
      window.Ember.Entities.log(G, 'Shelter needs ' + window.Ember.Systems.costString(C.SHELTER_COST));
      return false;
    }
    if (U.dist(p.x, p.y, G.shelter.x, G.shelter.y) > 160) {
      window.Ember.Entities.log(G, 'Stand at the shelter frame (east of the fire) to build.');
      return false;
    }
    window.Ember.Systems.payCost(G, C.SHELTER_COST);
    G.shelter.built = true;
    G.shelter.level = 1;
    G.flags.shelterBuilt = true;
    G.counters.built++;
    window.Ember.Audio.build();
    window.Ember.Entities.banner(G, 'Shelter raised — a lean-to against the wind.', 'good');
    window.Ember.Systems.addXp(G, C.XP_BUILD);
    window.Ember.Achievements.unlock(G, 'builder');
    return true;
  };

  P.upgradeShelter = function upgradeShelter(G) {
    var p = G.player;
    if (!G.shelter.built) return false;
    var next = G.shelter.level + 1;
    if (next >= C.SHELTER_LEVELS.length) return false;
    var cost = C.SHELTER_LEVELS[next].cost;
    if (!window.Ember.Systems.canAfford(G, cost)) return false;
    window.Ember.Systems.payCost(G, cost);
    G.shelter.level = next;
    window.Ember.Audio.build();
    window.Ember.Entities.log(G, 'Shelter improved: ' + C.SHELTER_LEVELS[next].name + '.');
    return true;
  };

  P.placeBarricade = function placeBarricade(G) {
    var p = G.player;
    if (!window.Ember.Systems.canAfford(G, C.RECIPES.barricade.cost)) return false;
    window.Ember.Systems.payCost(G, C.RECIPES.barricade.cost);
    var a = p.facing;
    var bx = p.x + Math.cos(a) * 40, by = p.y + Math.sin(a) * 40;
    G.barricades.push({ x: bx, y: by, hp: C.BARRICADE_HP, maxHp: C.BARRICADE_HP, spiked: false });
    G.counters.barricadesBuilt++;
    G.flags.barricades = G.counters.barricadesBuilt;
    G.counters.built++;
    window.Ember.Audio.build();
    window.Ember.Systems.addXp(G, C.XP_BUILD);
    return true;
  };

  P.placeSpikeBarricade = function placeSpikeBarricade(G) {
    var p = G.player;
    if (!window.Ember.Systems.canAfford(G, C.RECIPES.spikebarricade.cost)) return false;
    window.Ember.Systems.payCost(G, C.RECIPES.spikebarricade.cost);
    var a = p.facing;
    var bx = p.x + Math.cos(a) * 40, by = p.y + Math.sin(a) * 40;
    G.barricades.push({ x: bx, y: by, hp: C.SPIKE_BARRICADE_HP, maxHp: C.SPIKE_BARRICADE_HP, spiked: true });
    G.counters.barricadesBuilt++;
    G.flags.barricades = G.counters.barricadesBuilt;
    G.counters.built++;
    window.Ember.Audio.build();
    window.Ember.Systems.addXp(G, C.XP_BUILD);
    return true;
  };

  P.placeTrap = function placeTrap(G) {
    var p = G.player;
    if (!window.Ember.Systems.canAfford(G, C.RECIPES.snare.cost)) return false;
    window.Ember.Systems.payCost(G, C.RECIPES.snare.cost);
    G.traps.push({ x: p.x + 30, y: p.y + 10, kind: 'snare', armed: true, sprung: false });
    G.counters.snaresSet++;
    G.flags.snaresSet = G.counters.snaresSet;
    window.Ember.Audio.snareSet();
    return true;
  };

  P.placeWolftrap = function placeWolftrap(G) {
    var p = G.player;
    if (!window.Ember.Systems.canAfford(G, C.RECIPES.wolftrap.cost)) return false;
    window.Ember.Systems.payCost(G, C.RECIPES.wolftrap.cost);
    G.traps.push({ x: p.x + 30, y: p.y + 10, kind: 'wolftrap', armed: true, sprung: false, strong: true });
    G.counters.snaresSet++;
    G.flags.snaresSet = G.counters.snaresSet;
    window.Ember.Audio.build();
    return true;
  };

  // ------------------------------------------------------------------- sleep
  // Sharpen the axe on a whetstone of creek rock: costs 1 stone, gives
  // the next 10 axe swings +4 damage. A small ritual for a long night.
  P.sharpen = function sharpen(G) {
    var p = G.player;
    if ((p.inv.stone || 0) < 1) {
      window.Ember.Entities.log(G, 'No stone to sharpen with.');
      return false;
    }
    p.inv.stone--;
    p.sharpenT = 60; // seconds of sharpened edge
    window.Ember.Audio.craft();
    window.Ember.Entities.log(G, 'You hone the axe on a flat stone. +4 damage for a minute.');
    return true;
  };

  // Drink from the waterskin: the water carried from the creek.
  P.drinkFromSkin = function drinkFromSkin(G) {
    var p = G.player;
    if (!p.gear.waterskin) {
      window.Ember.Entities.log(G, 'No waterskin — craft one with Q.');
      return false;
    }
    if ((p.inv.water || 0) <= 0) {
      window.Ember.Entities.log(G, 'The waterskin is empty. Fill it at the creek.');
      return false;
    }
    p.inv.water--;
    p.thirst = Math.min(100, p.thirst + 25);
    window.Ember.Audio.drink();
    window.Ember.Entities.log(G, 'You drink from the waterskin. +25 thirst.');
    return true;
  };

  // Rest by the fire: sit for a while, stamina and a little warmth come
  // back faster than walking. Not sleep — just a breather.
  P.rest = function rest(G) {
    var p = G.player;
    if (!G.fire.lit) {
      window.Ember.Entities.log(G, 'Nothing to rest by — the fire is out.');
      return false;
    }
    if (U.dist(p.x, p.y, G.fire.x, G.fire.y) > C.FIRE_WARMTH_RADIUS) {
      window.Ember.Entities.log(G, 'Rest by the fire, inside its light.');
      return false;
    }
    if (p.stamina >= 100) {
      window.Ember.Entities.log(G, 'You are already rested.');
      return false;
    }
    p.stamina = Math.min(100, p.stamina + 25);
    p.warmth = Math.min(100, p.warmth + 6);
    window.Ember.Entities.log(G, 'You sit by the fire and catch your breath. +25 stamina.');
    return true;
  };

  // Examine what is nearest: a tree, a wolf, the fire, a ruin. The
  // journal gets a line; the player gets information.
  P.examine = function examine(G) {
    var p = G.player;
    // Nearest wolf first — it matters most.
    var nearestWolf = null, nd = 200;
    G.wolves.forEach(function (w) {
      if (w.state === 'DEAD') return;
      var d = U.dist(p.x, p.y, w.x, w.y);
      if (d < nd) { nd = d; nearestWolf = w; }
    });
    if (nearestWolf) {
      window.Ember.Codex.discover(G, nearestWolf.alpha ? 'wolf-alpha' :
        nearestWolf.variant === 'matriarch' ? 'wolf-matriarch' :
        nearestWolf.variant === 'pup' ? 'wolf-pup' :
        nearestWolf.variant === 'lone' ? 'wolf-lone' :
        nearestWolf.variant === 'scout' ? 'wolf-scout' : 'wolf-grey');
      window.Ember.Entities.log(G, nearestWolf.name + ' — ' + nearestWolf.state +
        ', ' + Math.round(nearestWolf.hp) + ' HP, ' + Math.round(nd) + 'm away.');
      return true;
    }
    // Then the fire.
    if (U.dist(p.x, p.y, G.fire.x, G.fire.y) < 130) {
      var lvl = C.FIRE_LEVELS[G.fire.level];
      window.Ember.Entities.log(G, 'The fire: ' + lvl.name + ', fuel ' +
        Math.round(G.fire.fuel) + '/' + C.FIRE_FUEL_MAX +
        (G.fire.lit ? ', burning steady.' : ', cold and dark.'));
      return true;
    }
    // Then a gatherable.
    var target = window.Ember.World.nearestGatherable(G.world, p.x, p.y, 90);
    if (target) {
      var names = { tree: 'a pine', rock: 'a boulder', bush: 'a berry bush', herb: 'a herb patch' };
      window.Ember.Entities.log(G, 'You look at ' + (names[target.kind] || 'something') +
        ' — ' + target.node.hp + ' gathers left in it.');
      return true;
    }
    // Then the zone itself.
    var z = window.Ember.World.zoneAt(p.x, p.y);
    if (z) {
      window.Ember.Entities.log(G, z.name + ' — ' + (C.ZONE_NOTES[z.name] || 'part of the valley.'));
      return true;
    }
    window.Ember.Entities.log(G, 'Ash, dirt, and the smell of smoke. The valley, in short.');
    return true;
  };

  P.canSleep = function canSleep(G) {
    if (G.dayNight.phase !== 'night' && G.clockMin < 19 * 60) return false;
    if (!G.shelter.built && U.dist(G.player.x, G.player.y, G.fire.x, G.fire.y) > 120) return false;
    return true;
  };

  P.sleep = function sleep(G) {
    var p = G.player;
    if (G.over) return false;
    if (!P.canSleep(G)) {
      if (G.dayNight.phase !== 'night' && G.clockMin < 19 * 60) {
        window.Ember.Entities.log(G, 'Too early to sleep — the sun is still up.');
      } else {
        window.Ember.Entities.log(G, 'Sleep by the fire or your shelter.');
      }
      return false;
    }
    var lvl = G.shelter.built ? G.shelter.level : 0;
    var heal = lvl > 0 ? C.SHELTER_LEVELS[lvl].heal : 15;
    var food = lvl > 0 ? C.SHELTER_LEVELS[lvl].hunger : 6;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    p.hunger = Math.min(100, p.hunger + food);
    p.stamina = 100;
    window.Ember.Audio.sleep();
    window.Ember.Systems.advanceDay(G);
    return true;
  };

  // ------------------------------------------------------------------ search
  P.searchCabin = function searchCabin(G) {
    var p = G.player;
    if (U.dist(p.x, p.y, C.CABIN_POS.x, C.CABIN_POS.y) > 90) return false;
    if (G.flags.cabinSearched) {
      window.Ember.Entities.log(G, 'The cabin is picked clean already.');
      return false;
    }
    G.flags.cabinSearched = true;
    window.Ember.Systems.giveResource(G, 'fiber', 4);
    window.Ember.Systems.giveResource(G, 'herb', 2);
    window.Ember.Systems.giveResource(G, 'charcoal', 2);
    window.Ember.Entities.log(G, 'Old Cabin: +4 fiber, +2 herbs, +2 charcoal. Someone left in a hurry.');
    window.Ember.Codex.discover(G, 'cabin-note');
    return true;
  };

  P.searchMill = function searchMill(G) {
    var p = G.player;
    if (U.dist(p.x, p.y, 2150, 1420) > 110) return false;
    if (G.flags.millSearched) {
      window.Ember.Entities.log(G, 'The mill cellar is empty now.');
      return false;
    }
    G.flags.millSearched = true;
    window.Ember.Systems.giveResource(G, 'meat', 3);
    window.Ember.Systems.giveResource(G, 'berry', 4);
    window.Ember.Systems.giveResource(G, 'water', 2);
    G.counters.cachesLooted++;
    window.Ember.Entities.log(G, 'Mill cellar: winter stores! +3 meat, +4 berries, +2 water.');
    window.Ember.Codex.discover(G, 'mill-cellar');
    window.Ember.Achievements.unlock(G, 'treasure-hunter');
    return true;
  };

  // ------------------------------------------------------------- hotbar tools
  // Slots: 1 axe, 2 spear, 3 torch, 4 bandage, 5 eat raw, 6 smoke, 7 bait,
  // 8 rod, 9 smoke (alt), 0 bait (alt). Selecting a consumable uses it.
  P.selectTool = function selectTool(G, slot) {
    var p = G.player;
    var map = {
      1: 'axe', 2: 'spear', 3: 'torch', 4: 'bandage', 5: 'eat',
      6: 'smoke', 7: 'bait', 8: 'rod', 9: 'smoke', 10: 'bait'
    };
    var tool = map[slot];
    if (!tool) return;
    if (tool === 'bandage') { P.useBandage(G); return; }
    if (tool === 'eat') { P.eatRaw(G); return; }
    if (tool === 'smoke') { P.useSmoke(G); return; }
    if (tool === 'rod' && !p.gear.rod) {
      window.Ember.Entities.log(G, 'No fishing rod yet — craft one with Q.');
      return;
    }
    if (tool === 'torch' && (p.inv.torch || 0) <= 0 && !p.torchLit) {
      window.Ember.Entities.log(G, 'No torch — craft one at the fire with Q.');
      return;
    }
    if (tool === 'torch') {
      if (!p.torchLit && (p.inv.torch || 0) > 0) {
        p.inv.torch--;
        p.torchLit = true;
        p.torchFuel = 90;
        window.Ember.Audio.fireLit();
      }
    }
    if (tool === 'spear' && p.spears <= 0 && (p.inv.spear || 0) > 0) {
      p.inv.spear--;
      p.spears = 1;
    }
    p.tool = tool;
    window.Ember.Audio.uiClick();
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Player = P;
  }
  if (typeof module !== 'undefined') module.exports = P;
})();
