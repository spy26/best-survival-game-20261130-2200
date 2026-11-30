// EMBERWOOD VALLEY — systems.js
// The rules that tie the game together: the inventory economy, crafting,
// XP and upgrades, the five needs, the campfire, the day/night clock,
// weather, night wolf spawns, the seven day-objectives, and the ambient
// lines that keep the log alive. update() is called once per tick.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var S = {};

  // ---------------------------------------------------------------- economy
  S.carryUsed = function carryUsed(G) {
    var total = 0;
    var inv = G.player.inv;
    for (var k in inv) total += inv[k] || 0;
    return total;
  };

  S.carryMax = function carryMax(G) {
    return C.CARRY_BASE + 20 * (G.player.upgrades.pack || 0);
  };

  // Score one action from the C.SCORE table. Returns the points paid,
  // so callers can show it in a floater.
  S.scoreFor = function scoreFor(G, action, n) {
    var pts = (C.SCORE[action] || 0) * (n || 1);
    G.stats.score += pts;
    return pts;
  };

  // Give resources, respecting the carry cap (excess is lost with a log).
  S.giveResource = function giveResource(G, res, n) {
    if (!n) return 0;
    var room = S.carryMax(G) - S.carryUsed(G);
    if (room <= 0) {
      window.Ember.Entities.log(G, 'Your pack is full — the ' + (C.RES_LABEL[res] || res) + ' is left behind.');
      return 0;
    }
    var given = Math.min(n, room);
    G.player.inv[res] = (G.player.inv[res] || 0) + given;
    return given;
  };

  S.canAfford = function canAfford(G, cost) {
    if (!cost) return true;
    for (var k in cost) {
      if ((G.player.inv[k] || 0) < cost[k]) return false;
    }
    return true;
  };

  S.payCost = function payCost(G, cost) {
    if (!cost) return;
    for (var k in cost) G.player.inv[k] = (G.player.inv[k] || 0) - cost[k];
  };

  S.costString = function costString(cost) {
    if (!cost) return 'free';
    var parts = [];
    for (var k in cost) parts.push(cost[k] + ' ' + (C.RES_LABEL[k] || k));
    return parts.join(', ');
  };

  // ----------------------------------------------------------------- crafting
  // Craft by recipe id. Returns true on success. Fire recipes need a lit
  // fire nearby; 'place' recipes become a structure via the player module;
  // 'gear' recipes set a permanent flag; the rest land in the inventory.
  S.craft = function craft(G, id) {
    var recipe = C.RECIPES[id];
    if (!recipe) return false;
    var p = G.player;
    if (!S.canAfford(G, recipe.cost)) {
      window.Ember.Entities.log(G, 'Not enough for ' + recipe.name + ': ' + S.costString(recipe.cost));
      window.Ember.Audio.error();
      return false;
    }
    if (recipe.needsFire) {
      if (!G.fire.lit) {
        window.Ember.Entities.log(G, recipe.name + ' needs a lit fire. Light it with F first.');
        window.Ember.Audio.error();
        return false;
      }
      if (U.dist(p.x, p.y, G.fire.x, G.fire.y) > 150) {
        window.Ember.Entities.log(G, 'Stand by the fire to craft ' + recipe.name + '.');
        window.Ember.Audio.error();
        return false;
      }
    }
    S.payCost(G, recipe.cost);
    if (recipe.kind === 'place') {
      // The place functions pay their own cost and check affordability,
      // so the cost paid above is refunded first and the place call owns
      // the transaction. (Paying twice was a bug: an exact-cost craft
      // would fail the second check and place nothing.)
      for (var k in recipe.cost) p.inv[k] = (p.inv[k] || 0) + recipe.cost[k];
      var placed = false;
      if (id === 'snare') placed = window.Ember.Player.placeTrap(G);
      else if (id === 'barricade') placed = window.Ember.Player.placeBarricade(G);
      else if (id === 'spikebarricade') placed = window.Ember.Player.placeSpikeBarricade(G);
      else if (id === 'wolftrap') placed = window.Ember.Player.placeWolftrap(G);
      if (!placed) return false;
    } else if (recipe.kind === 'gear') {
      p.gear[id] = true;
      if (id === 'coat') G.flags.coatCrafted = true;
      if (id === 'rod') p.gear.rod = true;
      window.Ember.Entities.log(G, 'Crafted ' + recipe.name + ' — equipped.');
    } else if (recipe.kind === 'tool') {
      if (id === 'spear') p.spears++;
      else p.inv[id] = (p.inv[id] || 0) + 1;
      window.Ember.Entities.log(G, 'Crafted ' + recipe.name + '.');
    } else {
      p.inv[id] = (p.inv[id] || 0) + 1;
      window.Ember.Entities.log(G, 'Crafted ' + recipe.name + '.');
      if (id === 'meal') G.flags.mealCooked = true;
    }
    G.counters.crafted++;
    G.stats.crafted++;
    G.stats.score += C.SCORE.craft;
    S.addXp(G, C.XP_CRAFT);
    window.Ember.Audio.craft();
    window.Ember.Achievements.check(G);
    S.checkObjectives(G);
    return true;
  };

  // ---------------------------------------------------------------------- XP
  S.addXp = function addXp(G, n) {
    var p = G.player;
    p.xp += n;
    var next = p.level + 1;
    if (next < C.XP_LEVELS.length && p.xp >= C.XP_LEVELS[next - 1]) {
      p.level = next;
      p.maxHp += 5;
      p.hp = Math.min(p.maxHp, p.hp + 10);
      G.levelUpPending = S.rollUpgradeChoices(G);
      if (G.staging) {
        // Staging shots must stay clean: take the first upgrade silently
        // instead of leaving a level-up panel open over the scene.
        S.applyUpgrade(G, 0);
        window.Ember.Entities.log(G, 'Level ' + p.level + ' reached (staging auto-pick).');
      } else {
        window.Ember.Audio.levelUp();
        window.Ember.Entities.banner(G, 'LEVEL ' + p.level + '! Choose an upgrade — press 1, 2 or 3.', 'good');
        window.Ember.Entities.log(G, 'Level ' + p.level + ' reached. Pick an upgrade (1/2/3).');
      }
    }
  };

  S.rollUpgradeChoices = function rollUpgradeChoices(G) {
    var pool = [];
    var i;
    for (i = 0; i < C.UPGRADES.length; i++) {
      var up = C.UPGRADES[i];
      var have = G.player.upgrades[up.id] || 0;
      if (have < up.max) pool.push(up);
    }
    U.shuffle(Math.random, pool);
    return pool.slice(0, 3);
  };

  S.applyUpgrade = function applyUpgrade(G, idx) {
    if (!G.levelUpPending || !G.levelUpPending[idx]) return false;
    var up = G.levelUpPending[idx];
    G.player.upgrades[up.id] = (G.player.upgrades[up.id] || 0) + 1;
    if (up.id === 'hands') G.player.maxHp += 10;
    window.Ember.Entities.log(G, 'Upgrade: ' + up.name + ' (rank ' + G.player.upgrades[up.id] + '/' + up.max + ').');
    G.levelUpPending = null;
    return true;
  };

  // ------------------------------------------------------------------- damage
  S.damagePlayer = function damagePlayer(G, n, source) {
    var p = G.player;
    var reduced = n * (1 - 0.15 * (p.upgrades.ironhide || 0));
    p.hp = Math.max(0, p.hp - reduced);
    if (p.hp < 25) G.flags.lowHp = true;
    window.Ember.Audio.hurt();
    if (p.hp <= 0) S.die(G, source || 'the valley');
  };

  S.die = function die(G, source) {
    if (G.over) return;
    G.over = true;
    G.won = false;
    G.deathCause = source;
    G.deathLine = (C.DEATH_LINES && (C.DEATH_LINES[source] || C.DEATH_LINES.default)) || 'The valley keeps what it catches.';
    window.Ember.Audio.lose();
    window.Ember.Entities.banner(G, 'You did not survive the valley.', 'danger');
    window.Ember.Entities.log(G, 'Death: ' + source + '. ' + G.deathLine);
    window.Ember.Save.bumpTotals(G);
  };

  S.winGame = function winGame(G) {
    if (G.over) return;
    G.over = true;
    G.won = true;
    G.stats.score += 500;
    window.Ember.Audio.win();
    window.Ember.Entities.banner(G, 'RESCUED! The truck comes over the ridge at dawn.', 'good');
    window.Ember.Entities.log(G, 'Seven days. You lived. The valley lets you go.');
    window.Ember.Save.bumpTotals(G);
  };

  // ------------------------------------------------------------ floaters
  S.spawnFloater = function spawnFloater(G, x, y, text, color) {
    G.floaters.push({ x: x, y: y, text: text, color: color || '#fff', t: 0 });
    if (G.floaters.length > 12) G.floaters.shift();
  };

  // ------------------------------------------------------------------- needs
  S.updateNeeds = function updateNeeds(G, dt) {
    var p = G.player;
    if (G.over) return;
    var weather = C.WEATHER[G.weather.kind];
    var isNight = G.dayNight.phase === 'night';
    var warmthDrain = isNight ? C.WARMTH_DRAIN_NIGHT : C.WARMTH_DRAIN_DAY;
    if (G.weather.kind === 'rain') warmthDrain = C.WARMTH_DRAIN_RAIN;
    if (G.weather.kind === 'storm') warmthDrain = C.WARMTH_DRAIN_STORM;
    warmthDrain *= weather.warmth;
    if (p.gear.coat) warmthDrain *= 0.55;
    if (p.gear.raincloak && (G.weather.kind === 'rain' || G.weather.kind === 'storm')) warmthDrain *= 0.6;
    warmthDrain *= 1 - 0.2 * (p.upgrades.coat2 || 0);
    if (G.flags.coldSnap) warmthDrain *= 1.5;
    if (G.frozen) warmthDrain *= 2;
    if (G.flags.goldenHour) warmthDrain *= 0.4;

    p.hunger = Math.max(0, p.hunger - C.HUNGER_DRAIN * dt);
    p.thirst = Math.max(0, p.thirst - C.THIRST_DRAIN * dt);
    p.warmth = Math.max(0, p.warmth - warmthDrain * dt);

    // The fire warms you back when you stand in its light.
    if (G.fire.lit && G.fire.fuel > 0) {
      var dFire = U.dist(p.x, p.y, G.fire.x, G.fire.y);
      if (dFire < C.FIRE_WARMTH_RADIUS) {
        p.warmth = Math.min(100, p.warmth + C.FIRE_WARMTH_RATE * dt);
      }
    }
    // Golden hour sun warms a little too.
    if (G.flags.goldenHour) p.warmth = Math.min(100, p.warmth + 1.2 * dt);

    // Empty meters hurt.
    if (p.hunger <= 0) S.damagePlayer(G, C.STARVE_DAMAGE * dt, 'starvation');
    if (p.thirst <= 0) S.damagePlayer(G, C.DEHYDRATE_DAMAGE * dt, 'thirst');
    if (p.warmth <= 0) S.damagePlayer(G, C.FREEZE_DAMAGE * dt, 'the cold');

    // Fed, watered and warm near the fire: slow healing.
    if (p.hunger > 40 && p.thirst > 40 && p.warmth > 50) {
      var nearFire = G.fire.lit && U.dist(p.x, p.y, G.fire.x, G.fire.y) < C.FIRE_WARMTH_RADIUS;
      p.hp = Math.min(p.maxHp, p.hp + (nearFire ? C.HEALTH_REGEN_FED : C.HEALTH_REGEN_IDLE) * dt);
    }
  };

  // -------------------------------------------------------------------- fire
  S.updateFire = function updateFire(G, dt) {
    if (!G.fire.lit) return;
    var weather = C.WEATHER[G.weather.kind];
    var burn = C.FIRE_FUEL_BURN * weather.fireBurn;
    burn *= S.dayPressure(G).fireBurn;
    burn *= 1 - 0.25 * (G.player.upgrades.keeper || 0);
    G.fire.fuel -= burn * dt;
    if (G.fire.fuel <= 0) {
      G.fire.fuel = 0;
      G.fire.lit = false;
      window.Ember.Audio.fireOut();
      window.Ember.Entities.banner(G, 'THE FIRE IS OUT. The dark leans in.', 'danger');
      window.Ember.Entities.log(G, 'The fire dies. Light it again — quickly, before the wolves notice.');
    }
    // Embers drift off a lit fire for the renderer to draw.
    if (Math.random() < dt * 6) {
      G.particles.push({
        x: G.fire.x + (Math.random() - 0.5) * 24, y: G.fire.y - 6,
        t: 0, life: 0.8 + Math.random() * 0.8,
        vx: (Math.random() - 0.5) * 14, vy: -34 - Math.random() * 30,
        color: Math.random() < 0.6 ? '#ff9a3c' : '#ffd166', size: 1.5 + Math.random() * 1.5
      });
    }
  };

  // ------------------------------------------------------------------- clock
  S.updateClock = function updateClock(G, dt) {
    // dt seconds of real time advance the clock by a proportional slice
    // of the 24-hour day.
    G.clockMin += (dt / C.DAY_SECONDS) * 1440;
    var hour = Math.floor(G.clockMin / 60) % 24;
    var wasPhase = G.dayNight.phase;
    var darkness = 0, phase = 'day';
    if (hour >= C.NIGHT_START || hour < C.NIGHT_END) {
      phase = 'night';
      darkness = 0.82;
    } else if (hour >= C.DUSK_HOUR) {
      phase = 'dusk';
      darkness = U.smooth((hour - C.DUSK_HOUR) / (C.NIGHT_START - C.DUSK_HOUR)) * 0.82;
    } else if (hour >= C.DAWN_HOUR - 1 && hour < C.DAWN_HOUR) {
      phase = 'dawn';
      darkness = 0.82 * (1 - U.smooth((hour - (C.DAWN_HOUR - 1)) / 1));
    } else if (hour < C.DAWN_HOUR) {
      phase = 'night';
      darkness = 0.82;
    } else {
      phase = 'day';
      darkness = 0;
    }
    // Fog and storms darken the day a little more.
    if (G.weather.kind === 'fog') darkness = Math.max(darkness, 0.25);
    if (G.weather.kind === 'storm') darkness = Math.max(darkness, 0.35);
    if (G.weather.kind === 'ashfall') darkness = Math.max(darkness, 0.2);
    // The moon lightens the night: a full moon is worth 0.08 of light.
    if (phase === 'night') {
      var moon = S.moonPhase(G);
      darkness = Math.max(0.55, darkness - moon.brightness * 0.08);
    }
    G.dayNight.darkness = darkness;
    G.dayNight.phase = phase;

    // Phase transitions get a banner: dusk warns, dawn relieves.
    if (phase !== wasPhase) {
      if (phase === 'dusk') {
        window.Ember.Entities.banner(G, 'Dusk. The wolves will come out soon.', 'warn');
      } else if (phase === 'dawn') {
        window.Ember.Entities.banner(G, 'Dawn breaks. You survived the night.', 'good');
        S.onNewDay(G);
      } else if (phase === 'night') {
        window.Ember.Entities.banner(G, 'Night. Stay in the firelight.', 'danger');
        window.Ember.Audio.howl(500);
      }
    }

    // Midnight on day 7: the Alpha arrives.
    if (G.day === 7 && hour === 0 && G.clockMin - (dt / C.DAY_SECONDS) * 1440 < 24 * 60) {
      if (!G.flags.alphaSpawned) {
        G.flags.alphaSpawned = true;
        var alpha = window.Ember.Entities.spawnWolf(G, G.world, { alpha: true });
        alpha.x = U.clamp(G.fire.x + 320, 40, C.WORLD_W - 40);
        alpha.y = U.clamp(G.fire.y - 200, 40, C.WORLD_H - 40);
        window.Ember.Entities.alphaHowl(G);
      }
    }

    // 06:00 on day 7 after the Alpha is done: rescue.
    if (G.day === 7 && hour >= 6 && G.flags.alphaDone && !G.over) {
      G.flags.rescued = true;
      S.winGame(G);
    }
  };

  // Dawn bookkeeping: objectives, regrowth, the day's XP.
  S.onNewDay = function onNewDay(G) {
    if (G.day >= 4) G.flags.survivedNight = true;
    if (G.day === 5 && G.fire.fuel >= 30) G.flags.fuelKept = true;
    S.addXp(G, C.XP_DAY_SURVIVED);
    G.stats.score += C.SCORE.day;
    window.Ember.Entities.log(G, 'Day ' + G.day + ' survived. +' + C.XP_DAY_SURVIVED + ' XP.');
    S.regrow(G);
    window.Ember.Achievements.check(G);
  };

  // Each dawn, some gathered nodes grow back.
  S.regrow = function regrow(G) {
    var world = G.world;
    if (!world) return;
    function regrowList(list, chance, maxHp) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].hp < maxHp && Math.random() < chance) list[i].hp = maxHp;
      }
    }
    regrowList(world.bushes, 0.6, 2);
    regrowList(world.herbs, 0.6, 2);
    regrowList(world.trees, 0.25, 3);
    regrowList(world.rocks, 0.2, 3);
  };

  // Sleeping advances to the next day at 06:00.
  S.advanceDay = function advanceDay(G) {
    G.day++;
    G.clockMin = 6 * 60;
    G.dayNight.phase = 'day';
    G.dayNight.darkness = 0;
    G.frozen = false;
    G.flags.coldSnap = false;
    G.dayBannerT = 3;
    if (G.day > 7) { G.day = 7; return; }
    var day = C.DAYS[G.day - 1];
    window.Ember.Entities.banner(G, day.title + ' — ' + day.objective, 'info');
    window.Ember.Entities.log(G, day.intro);
    S.addXp(G, C.XP_DAY_SURVIVED);
    G.stats.score += C.SCORE.day;
    S.regrow(G);
    window.Ember.Achievements.check(G);
    S.checkObjectives(G);
  };

  // ----------------------------------------------------------------- weather
  S.updateWeather = function updateWeather(G, dt) {
    G.weather.t -= dt;
    if (G.weather.t > 0) return;
    var table = [];
    for (var k in C.WEATHER) table.push({ kind: k, w: C.WEATHER[k].weight });
    var next = U.weighted(Math.random, table).kind;
    // Day 5 is scripted to storm: the objective demands it.
    if (G.day === 5 && G.weather.kind !== 'storm' && !G.flags.stormSeen) {
      next = 'storm';
      G.flags.stormSeen = true;
    }
    G.weather.kind = next;
    G.weather.t = U.rand(Math.random, C.WEATHER_MIN_SECONDS, C.WEATHER_MAX_SECONDS);
    var w = C.WEATHER[next];
    G.weather.intensity = next === 'storm' ? 1 : next === 'rain' ? 0.7 : next === 'fog' ? 0.5 : next === 'ashfall' ? 0.8 : 0;
    window.Ember.Entities.log(G, 'Weather: ' + w.label + '. ' + (C.WEATHER_FLAVOR[next] || ''));
    if (next === 'storm') {
      window.Ember.Audio.thunder();
      window.Ember.Entities.banner(G, 'STORM! Rain hammers down — the fire is in danger.', 'danger');
    } else if (next === 'fog') {
      window.Ember.Entities.banner(G, 'Thick fog rolls in — you can barely see the treeline.', 'warn');
    } else if (next === 'ashfall') {
      window.Ember.Entities.banner(G, 'ASHFALL — hot embers drift down from the ridge.', 'warn');
      G.flags.ashfallSeen = true;
    }
  };

  // -------------------------------------------------------------- wolf spawns
  // At dusk the night's pack walks in from the den. Count grows with the
  // day; weather adds bold extras. The Alpha only comes on day 7.
  S.updateWolfSpawns = function updateWolfSpawns(G, dt) {
    if (G.dayNight.phase !== 'night') return;
    if (G.flags.packSpawnedDay === G.day) return;
    var hour = Math.floor(G.clockMin / 60) % 24;
    if (hour < C.NIGHT_START && hour >= C.DAWN_HOUR) return;
    G.flags.packSpawnedDay = G.day;
    var count = C.PACK_NIGHT_COUNT[G.day - 1] || 0;
    count += C.WEATHER[G.weather.kind].wolves || 0;
    var alive = G.wolves.filter(function (w) { return w.state !== 'DEAD'; }).length;
    count = Math.max(0, count - alive);
    for (var i = 0; i < count; i++) {
      var variant = null;
      if (G.day >= 3) variant = U.pick(Math.random, ['pup', 'lone', 'scout']);
      if (G.day >= 5 && i === 0) variant = 'matriarch';
      window.Ember.Entities.spawnWolf(G, G.world, { variant: variant });
    }
    if (count > 0) {
      window.Ember.Entities.banner(G, count + ' ' + U.plural(count, 'wolf', 'wolves') + ' slip out of the dark.', 'danger');
      window.Ember.Audio.howl(600);
    }
    // Storm nights count toward the day 5 objective.
    if (G.weather.kind === 'storm' && G.day === 5) {
      G.flags.stormEndured = true;
      G.counters.stormEndured = 1;
      window.Ember.Achievements.check(G);
    }
  };

  // -------------------------------------------------------------- objectives
  S.currentDayDef = function currentDayDef(G) {
    return C.DAYS[Math.min(G.day, 7) - 1];
  };

  // The current value of one checklist item, clamped to its target by the
  // caller in the HUD. Raw values here may exceed the target (a player can
  // gather 12 wood against a need of 8); the HUD clamps for display.
  S.checkProgress = function checkProgress(G, check) {
    if (check.res) {
      if (check.res === 'wood') return G.counters.woodGathered;
      if (check.res === 'berry') return G.counters.berriesGathered;
      return G.player.inv[check.res] || 0;
    }
    if (check.flag) {
      var v = G.flags[check.flag];
      if (typeof v === 'number') return v;
      return v ? 1 : 0;
    }
    return 0;
  };

  S.objectivesDone = function objectivesDone(G) {
    var day = S.currentDayDef(G);
    for (var i = 0; i < day.checks.length; i++) {
      if (S.checkProgress(G, day.checks[i]) < day.checks[i].need) return false;
    }
    return true;
  };

  S.checkObjectives = function checkObjectives(G) {
    if (G.objectivesComplete) return;
    if (S.objectivesDone(G)) {
      G.objectivesComplete = true;
      S.addXp(G, C.XP_OBJECTIVE);
      G.stats.score += C.SCORE.objective;
      window.Ember.Audio.objective();
      window.Ember.Entities.banner(G, 'Objective complete! +' + C.XP_OBJECTIVE + ' XP.', 'good');
      window.Ember.Entities.log(G, 'Day ' + G.day + ' objective complete.');
    }
  };

  // ------------------------------------------------------------------ ambient
  S.updateAmbient = function updateAmbient(G, dt) {
    G._ambientT = (G._ambientT || 8) - dt;
    if (G._ambientT <= 0) {
      G._ambientT = U.rand(Math.random, 18, 40);
      window.Ember.Entities.log(G, U.pick(Math.random, C.AMBIENT_LINES));
    }
    // A quiet reminder of the day's objective, once per day at most.
    var day = S.currentDayDef(G);
    if (!S.objectivesDone(G)) {
      G._remindT = (G._remindT || 60) - dt;
      if (G._remindT <= 0) {
        G._remindT = 90;
        window.Ember.Entities.log(G, 'Objective: ' + day.objective);
      }
    }
    // Track the zones the player has walked, for the Ashwalker feat.
    var z = window.Ember.World.zoneAt(G.player.x, G.player.y);
    if (z) {
      if (!G.zonesVisited) G.zonesVisited = {};
      G.zonesVisited[z.name] = true;
    }
  };

  // ------------------------------------------------------- wetness / sickness
  // Rain and storms soak the survivor; a soaked survivor loses warmth
  // faster and, if they stay soaked and cold, catches a chill that
  // drains health until they warm up by the fire. The rain cloak and
  // the shelter roof both keep the wetness down.
  S.updateSickness = function updateSickness(G, dt) {
    var p = G.player;
    if (G.wet === undefined) G.wet = 0;
    if (G.chill === undefined) G.chill = 0;
    var weather = G.weather.kind;
    var soaking = weather === 'rain' || weather === 'storm';
    var sheltered = G.shelter.built &&
      U.dist(p.x, p.y, G.shelter.x, G.shelter.y) < 90;
    var byFire = G.fire.lit &&
      U.dist(p.x, p.y, G.fire.x, G.fire.y) < C.FIRE_WARMTH_RADIUS;
    if (soaking && !sheltered) {
      var soakRate = weather === 'storm' ? 7 : 4;
      if (p.gear.raincloak) soakRate *= 0.45;
      G.wet = Math.min(100, G.wet + soakRate * dt);
    } else if (byFire || sheltered) {
      // Drying out: fast by the fire, slow under a roof.
      G.wet = Math.max(0, G.wet - (byFire ? 9 : 3) * dt);
    } else {
      G.wet = Math.max(0, G.wet - 1.5 * dt);
    }
    // Wetness is warmth drain on top of the weather's own drain.
    if (G.wet > 40) {
      p.warmth = Math.max(0, p.warmth - (G.wet - 40) * 0.004 * dt);
    }
    // A chill sets in when the survivor is wet AND cold at once.
    if (G.wet > 60 && p.warmth < 35) {
      G.chill = Math.min(100, G.chill + 3 * dt);
    } else if (p.warmth > 60) {
      G.chill = Math.max(0, G.chill - 6 * dt);
    }
    if (G.chill > 50) {
      // The chill itself hurts, slowly, until the survivor warms up.
      S.damagePlayer(G, 0.5 * dt, 'a chill from the rain');
      if (!G.flags.chillWarned) {
        G.flags.chillWarned = true;
        window.Ember.Entities.banner(G, 'You are chilled to the bone — get warm, fast.', 'danger');
        window.Ember.Entities.log(G, 'A chill settles in your chest. The fire is the only cure.');
      }
    } else if (G.chill < 10) {
      G.flags.chillWarned = false;
    }
  };

  // ---------------------------------------------------------- day pressure
  // Each day the valley pushes a little harder: wolves get bolder (their
  // suspicion builds faster), the nights get a little longer in effect,
  // and the fire burns a little faster. Day 7 is the peak.
  S.dayPressure = function dayPressure(G) {
    var day = G.day;
    return {
      suspicion: 1 + (day - 1) * 0.07,
      fireBurn: 1 + (day - 1) * 0.05,
      wolfBoldness: (day - 1) * 0.12
    };
  };

  // How long until the rescue truck, in game hours, for the HUD.
  S.rescueCountdown = function rescueCountdown(G) {
    if (G.day >= 7) {
      var hour = Math.floor(G.clockMin / 60) % 24;
      if (hour >= 6) return 'rescue is here';
      return 'rescue in ' + (6 - hour) + 'h';
    }
    var daysLeft = 7 - G.day;
    return 'rescue in ' + daysLeft + 'd';
  };

  // A structured summary of the run so far, for the end screen and the
  // pause panel. Pure data — the HUD decides how to show it.
  S.runSummary = function runSummary(G) {
    var journal = window.Ember.Codex.count(G);
    var ach = window.Ember.Achievements.count(G);
    return {
      score: G.stats.score,
      day: G.day,
      won: !!G.won,
      cause: G.deathCause || '',
      gathered: G.stats.gathered,
      crafted: G.counters.crafted,
      wolves: G.counters.wolvesRepelled,
      fish: G.counters.fishCaught,
      rabbits: G.counters.rabbitsCaught,
      deer: G.counters.deerTaken,
      caches: G.counters.cachesLooted,
      journalFound: journal.found,
      journalTotal: journal.total,
      feats: ach.unlocked,
      featsTotal: ach.total,
      seconds: Math.round(G.elapsed),
      level: G.player.level,
      xp: G.player.xp
    };
  };

  // ------------------------------------------------------------ moon & forecast
  // The moon waxes across the seven days: darker early nights, brighter
  // later ones. The phase nudges night darkness by up to 0.08.
  S.moonPhase = function moonPhase(G) {
    var names = ['New Moon', 'Crescent', 'Half Moon', 'Gibbous', 'Full Moon', 'Gibbous', 'Full Moon'];
    var idx = Math.min(G.day - 1, names.length - 1);
    var brightness = [0.0, 0.25, 0.5, 0.75, 1.0, 0.75, 1.0][idx];
    return { name: names[idx], brightness: brightness };
  };

  // A one-look forecast: the weather most likely to follow the current
  // one, from the weight table. The HUD shows it beside the weather.
  S.weatherForecast = function weatherForecast(G) {
    var weights = C.WEATHER;
    var best = null, bestW = -1;
    for (var k in weights) {
      if (k === G.weather.kind) continue;
      if (weights[k].weight > bestW) { bestW = weights[k].weight; best = k; }
    }
    return best ? weights[best].label : 'Clear';
  };

  // -------------------------------------------------------------------- update
  S.update = function update(G, world, dt) {
    G.elapsed += dt;
    S.updateNeeds(G, dt);
    S.updateSickness(G, dt);
    S.updateFire(G, dt);
    S.updateClock(G, dt);
    S.updateWeather(G, dt);
    S.updateWolfSpawns(G, dt);
    S.checkObjectives(G);
    S.updateAmbient(G, dt);
    window.Ember.Events.update(G, dt);
    window.Ember.Events.updateAmbientEntities(G, world, dt);
    // Banners age and fade.
    for (var i = G.banners.length - 1; i >= 0; i--) {
      G.banners[i].t += dt;
      if (G.banners[i].t > G.banners[i].life) G.banners.splice(i, 1);
    }
    // Achievement toasts age and fade.
    for (var j = G.achievementToasts.length - 1; j >= 0; j--) {
      G.achievementToasts[j].t += dt;
      if (G.achievementToasts[j].t > 4) G.achievementToasts.splice(j, 1);
    }
    // A quiet minute with nothing to do still earns the objective check.
    if (G.day === 7 && G.clockMin >= 6 * 60 && G.flags.alphaDone) S.winGame(G);
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Systems = S;
  }
  if (typeof module !== 'undefined') module.exports = S;
})();
