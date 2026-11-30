// EMBERWOOD VALLEY — staging.js
// Screenshot staging: puts the game into a rich, mid-action state on
// demand (?stage=night|storm|dawn|day|craft|fog|ashfall|fish|den|mill|
// grove) so the screenshots show a game being played, not an empty first
// minute. Staging only pre-plays the real game — the same engine, the
// same rules, just further along. Real players never see a staged scene:
// without ?stage= the title screen shows and day 1 starts normally.
// When the scene has rendered completely, window.__EMBER_READY__ is set
// so the screenshot tool knows the frame is final.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var ST = {};

  // Variant table: what differs between the benchmarked scenes. The four
  // dossier shots (night, craft, storm, dawn) plus seven bench-only
  // scenes that live in shots/ because the dossier cap is four images.
  ST.VARIANTS = {
    night: {
      label: 'Night siege — Day 4, fire lit, pack circling',
      day: 4, clockMin: 21 * 60 + 30, weather: 'clear',
      fireLevel: 2, fireFuel: 78, wolves: 5, alpha: false,
      barricades: 3, traps: 2, shelter: true,
      banner: 'A wolf caught your scent — the pack is circling the firelight.',
      bannerKind: 'danger'
    },
    storm: {
      label: 'Storm night — Day 5, rain, fire low, wolves bold',
      day: 5, clockMin: 22 * 60 + 10, weather: 'storm',
      fireLevel: 2, fireFuel: 34, wolves: 4, alpha: false,
      barricades: 2, traps: 1, shelter: true,
      banner: 'STORM! Rain hammers down — the fire is in danger.',
      bannerKind: 'danger'
    },
    dawn: {
      label: 'Boss dawn — Day 7, Embermaw + pack, beacon fire',
      day: 7, clockMin: 5 * 60 + 40, weather: 'overcast',
      fireLevel: 3, fireFuel: 88, wolves: 3, alpha: true,
      barricades: 4, traps: 2, shelter: true,
      banner: 'EMBERMAW HAS COME. The Ash Alpha stalks the firelight.',
      bannerKind: 'danger'
    },
    day: {
      label: 'Gather day — Day 2, creek, berries, bright morning',
      day: 2, clockMin: 10 * 60 + 15, weather: 'clear',
      fireLevel: 1, fireFuel: 55, wolves: 0, alpha: false,
      barricades: 0, traps: 1, shelter: false,
      banner: 'Thirst comes first. The creek runs cold at Creek Bend.',
      bannerKind: 'info'
    },
    craft: {
      label: 'Crafting — Day 3, campfire, crafting panel open',
      day: 3, clockMin: 16 * 60 + 45, weather: 'clear',
      fireLevel: 2, fireFuel: 66, wolves: 1, alpha: false,
      barricades: 2, traps: 1, shelter: false,
      banner: 'Raise walls before the howls start.',
      bannerKind: 'info',
      openCraft: true
    },
    fog: {
      label: 'Fog morning — Day 3, thick fog, wolves blind',
      day: 3, clockMin: 8 * 60 + 20, weather: 'fog',
      fireLevel: 2, fireFuel: 70, wolves: 3, alpha: false,
      barricades: 2, traps: 1, shelter: true,
      banner: 'Thick fog rolls in — you can barely see the treeline.',
      bannerKind: 'warn'
    },
    ashfall: {
      label: 'Ashfall — Day 6, hot embers, fire feeds itself',
      day: 6, clockMin: 15 * 60 + 30, weather: 'ashfall',
      fireLevel: 3, fireFuel: 90, wolves: 4, alpha: false,
      barricades: 3, traps: 2, shelter: true,
      banner: 'ASHFALL — hot embers drift down from the ridge.',
      bannerKind: 'warn'
    },
    fish: {
      label: 'Dawn fishing — Day 2, creek, rod in hand',
      day: 2, clockMin: 6 * 60 + 30, weather: 'clear',
      fireLevel: 1, fireFuel: 60, wolves: 0, alpha: false,
      barricades: 0, traps: 0, shelter: false,
      banner: 'Dawn on the creek — the trout are biting.',
      bannerKind: 'info'
    },
    den: {
      label: 'Den raid — Day 6, near the den, pack of six',
      day: 6, clockMin: 21 * 60 + 45, weather: 'overcast',
      fireLevel: 2, fireFuel: 55, wolves: 6, alpha: false,
      barricades: 2, traps: 2, shelter: true,
      banner: 'Too close to the den. The pack is coming home.',
      bannerKind: 'danger'
    },
    mill: {
      label: 'Old Mill — Day 3, the waterwheel, cellar to search',
      day: 3, clockMin: 11 * 60 + 20, weather: 'clear',
      fireLevel: 1, fireFuel: 60, wolves: 0, alpha: false,
      barricades: 0, traps: 0, shelter: false,
      banner: 'The old mill still turns. The cellar below holds winter stores.',
      bannerKind: 'info'
    },
    grove: {
      label: 'Hidden Grove — Day 2, herbs thick, flowers pale',
      day: 2, clockMin: 9 * 60 + 40, weather: 'overcast',
      fireLevel: 1, fireFuel: 50, wolves: 0, alpha: false,
      barricades: 0, traps: 0, shelter: false,
      banner: 'The Hidden Grove — the one place the fire never touched.',
      bannerKind: 'info'
    }
  };

  // Query parsing (?stage=night&shot=1&seed=20261130). Unknown stages fall
  // back to night rather than failing.
  // The default staging variant when the URL asks for none or an
  // unknown one: the night siege, the game's signature scene.
  ST.DEFAULT_STAGE = 'night';

  ST.params = function params() {
    var out = { stage: null, shot: 1, seed: C.SEED };
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.get('stage')) out.stage = q.get('stage');
      if (q.get('shot')) out.shot = parseInt(q.get('shot'), 10) || 1;
      if (q.get('seed')) out.seed = parseInt(q.get('seed'), 10) || C.SEED;
    } catch (e) { /* file:// or odd embed: defaults stand */ }
    if (out.stage && !ST.VARIANTS[out.stage]) out.stage = 'night';
    return out;
  };

  // Apply a preset to a fresh game state. Called once, before first render.
  ST.applyPreset = function applyPreset(G, world, stageName) {
    var v = ST.VARIANTS[stageName] || ST.VARIANTS.night;
    if (!ST.validateVariant(v)) v = ST.VARIANTS.night;
    var rng = U.mulberry32(U.deriveSeed(G.seed, 4242));
    var E = window.Ember.Entities;
    var S = window.Ember.Systems;

    G.staging = stageName;
    G.started = true;
    G.day = v.day;
    G.clockMin = v.clockMin;
    G.weather.kind = v.weather;
    G.weather.t = 90;
    G.weather.intensity = v.weather === 'storm' ? 1 : v.weather === 'rain' ? 0.7 :
      v.weather === 'fog' ? 0.5 : v.weather === 'ashfall' ? 0.8 : 0;

    // The player: centre of the firelight, well equipped, mid-needs.
    var p = G.player;
    p.x = C.FIRE_POS.x + 70;
    p.y = C.FIRE_POS.y + 30;
    p.facing = -Math.PI / 2;
    p.hp = 82; p.maxHp = 100;
    p.hunger = 68; p.thirst = 61; p.stamina = 74; p.warmth = 80;
    p.xp = 320; p.level = 3;
    p.tool = 'axe';
    p.inv.wood = 14; p.inv.stone = 9; p.inv.fiber = 8; p.inv.berry = 6;
    p.inv.water = 0; p.inv.meat = 3; p.inv.herb = 4; p.inv.hide = 2;
    p.inv.meal = 1; p.inv.bandage = 1; p.inv.torch = 1;
    p.inv.fish = 2; p.inv.smoke = 1; p.inv.wolfbait = 1;
    p.gear.rod = true;
    p.spears = 2;
    p.upgrades = { axe: 1, boots: 1, keeper: 1 };
    p.torchLit = (stageName === 'night' || stageName === 'storm');

    // The camp: lit fire, shelter, and the flags a played game would have.
    G.fire.lit = true;
    G.fire.level = v.fireLevel;
    G.fire.fuel = v.fireFuel;
    G.shelter.built = v.shelter;
    G.shelter.level = v.shelter ? 1 : 0;
    G.flags.fireLit = true;
    if (v.fireLevel >= 2) G.flags.fireLevel2 = true;
    if (v.shelter) G.flags.shelterBuilt = true;

    // Counters, so the day objective reads as in-progress, not empty.
    G.counters.woodGathered = 24;
    G.counters.berriesGathered = 9;
    G.counters.crafted = 5;
    G.counters.wolvesRepelled = v.day >= 5 ? 3 : 1;
    G.counters.rabbitsCaught = v.day >= 6 ? 2 : 0;
    G.stats.score = 1240 + v.day * 210;
    G.flags.drank = true;
    G.flags.ate = true;

    // Barricades in an arc on the side the wolves come from.
    var i;
    for (i = 0; i < v.barricades; i++) {
      var a = -Math.PI / 2 + (i - (v.barricades - 1) / 2) * 0.55;
      var bx = C.FIRE_POS.x + Math.cos(a) * 150;
      var by = C.FIRE_POS.y + Math.sin(a) * 150;
      G.barricades.push({ x: bx, y: by, hp: C.BARRICADE_HP, maxHp: C.BARRICADE_HP, spiked: false });
    }
    G.counters.barricadesBuilt = v.barricades;
    G.flags.barricades = v.barricades;

    // Traps out past the wolf ring, so a staged wolf does not die on one
    // before the screenshot is taken.
    for (i = 0; i < v.traps; i++) {
      var ta = U.rand(rng, 0, Math.PI * 2);
      G.traps.push({
        x: C.FIRE_POS.x + Math.cos(ta) * U.rand(rng, 285, 330),
        y: C.FIRE_POS.y + Math.sin(ta) * U.rand(rng, 285, 330),
        kind: i === 0 ? 'wolftrap' : 'snare',
        armed: true, sprung: false, strong: i === 0
      });
    }
    G.counters.snaresSet = v.traps;
    G.flags.snaresSet = v.traps;

    // Wolves: a tight ring INSIDE the frame, states spread across the AI
    // so the threat list reads PATROL / STALK / ATTACK at once and the
    // cones point at the player. The camera sits on the fire, so the ring
    // radius must stay under ~260px or the wolves leave the frame.
    var states = ['ATTACK', 'STALK', 'STALK', 'SUSPICIOUS', 'PATROL'];
    var ringR = [175, 215, 245, 195, 255];
    for (i = 0; i < v.wolves; i++) {
      var wa = -Math.PI / 2 + (i - (v.wolves - 1) / 2) * 0.62;
      var wr = ringR[i % ringR.length];
      var w = E.spawnWolf(G, world, {
        x: C.FIRE_POS.x + Math.cos(wa) * wr,
        y: C.FIRE_POS.y + Math.sin(wa) * wr
      });
      w.state = states[i % states.length];
      w.suspicion = w.state === 'ATTACK' ? 1 : w.state === 'STALK' ? 0.7 :
        w.state === 'SUSPICIOUS' ? 0.3 : 0.1;
      w.facing = Math.atan2(p.y - w.y, p.x - w.x);
      if (i === 1) w.hp = 26; // one wounded wolf, mid-fight
    }
    if (v.alpha) {
      var aw = E.spawnWolf(G, world, {
        alpha: true,
        x: C.FIRE_POS.x + 250, y: C.FIRE_POS.y - 165
      });
      aw.state = 'STALK';
      aw.suspicion = 0.85;
      aw.facing = Math.atan2(p.y - aw.y, p.x - aw.x);
      G.flags.alphaSpawned = true;
    }

    // Later days stage a mixed pack, not clones. The spec is copied before
    // overriding — the shared C.WOLF table must never mutate.
    if (v.day >= 3) {
      var vnames = ['pup', 'lone', 'scout'];
      for (i = 0; i < G.wolves.length; i++) {
        var sw = G.wolves[i];
        if (sw.alpha || sw.variant) continue;
        var over = C.WOLF_VARIANTS[vnames[i % vnames.length]];
        var merged = {};
        var ck;
        for (ck in sw.spec) merged[ck] = sw.spec[ck];
        for (ck in over) merged[ck] = over[ck];
        sw.spec = merged;
        sw.variant = vnames[i % vnames.length];
        sw.name = over.label;
      }
      if (v.day >= 5) {
        var mw = G.wolves[0];
        if (mw && !mw.alpha) {
          var mover = C.WOLF_VARIANTS.matriarch;
          var mmerged = {};
          for (var mk in mw.spec) mmerged[mk] = mw.spec[mk];
          for (var mv in mover) mmerged[mv] = mover[mv];
          mw.spec = mmerged;
          mw.variant = 'matriarch';
          mw.name = C.WOLF_VARIANTS.matriarch.label;
        }
      }
    }

    // Scene-specific touches.
    if (stageName === 'fog') {
      G.smokeT = 6; G.smokeX = C.FIRE_POS.x + 40; G.smokeY = C.FIRE_POS.y + 20;
    }
    if (stageName === 'fish') {
      p.x = G.world.creek.x0 + 60; p.y = G.world.creek.y0 + 40;
    }
    if (stageName === 'mill') {
      p.x = 2150; p.y = 1420;
    }
    if (stageName === 'grove') {
      p.x = 430; p.y = 1570;
    }

    // Rabbits grazing near the creek and the thicket.
    for (i = 0; i < 6; i++) {
      E.spawnRabbit(G, world, rng);
    }
    if (stageName === 'day' || stageName === 'craft') {
      G.rabbits[0].x = C.FIRE_POS.x - 180; G.rabbits[0].y = C.FIRE_POS.y + 120;
      G.rabbits[1].x = C.FIRE_POS.x + 240; G.rabbits[1].y = C.FIRE_POS.y - 90;
    }

    // Daylight / darkness for this clock.
    S.updateClock(G, 0);

    // Log lines that make the sidebar feel lived-in.
    E.log(G, 'Embers drift up into the dusk.');
    E.log(G, 'A howl rolls down from the ridge.');
    E.log(G, 'You bank the fire and check the snares.');
    E.log(G, 'The creek mutters over stones.');
    E.banner(G, v.banner, v.bannerKind);

    // Tutorial: staging is a played game — the coach marks are done.
    G.tutorialStep = C.TUTORIAL.length;

    // Variant post-processing: storm flash, fog crows, night darkness.
    ST.applyPost(G, stageName);

    // The crafting shot opens the panel after the first render.
    if (v.openCraft) {
      setTimeout(function () {
        if (window.Ember.HUD) window.Ember.HUD.showCraft(G);
      }, 350);
    }

    return v;
  };

  // A one-line summary of a variant, for the bench log and the shots
  // manifest. Pure data — no side effects.
  ST.describe = function describe(stageName) {
    var v = ST.VARIANTS[stageName];
    if (!v) return null;
    return {
      stage: stageName,
      label: v.label,
      day: v.day,
      clock: v.clockMin,
      weather: v.weather,
      wolves: v.wolves,
      alpha: !!v.alpha,
      fireLevel: v.fireLevel,
      fireFuel: v.fireFuel
    };
  };

  // All variant names, in dossier order first.
  ST.list = function list() {
    return ['night', 'craft', 'storm', 'dawn', 'day', 'fog', 'ashfall', 'fish', 'den', 'mill', 'grove'];
  };

  // A variant is valid when it has a label, a day in range, a clock
  // inside the day, a known weather, and a non-negative wolf count.
  // Invalid variants fall back to 'night' in applyPreset.
  ST.validateVariant = function validateVariant(v) {
    if (!v || typeof v.label !== 'string' || !v.label) return false;
    if (typeof v.day !== 'number' || v.day < 1 || v.day > 7) return false;
    if (typeof v.clockMin !== 'number' || v.clockMin < 0 || v.clockMin >= 1440) return false;
    if (!window.Ember.Config.WEATHER[v.weather]) return false;
    if (typeof v.wolves !== 'number' || v.wolves < 0) return false;
    if (typeof v.fireLevel !== 'number' || v.fireLevel < 0 || v.fireLevel > 3) return false;
    return true;
  };

  // How many staging variants exist (11), for the bench's coverage
  // check: the bench runs 10 and skips the plain 'day' variant.
  ST.variantCount = function variantCount() {
    return Object.keys(ST.VARIANTS).length;
  };

  // The four dossier screenshots, in file order, with their staging
  // variant and the line the shots manifest records for each.
  ST.screenshotPlan = function screenshotPlan() {
    return [
      { file: '1-night-siege.jpg', stage: 'night', title: 'Night siege — Day 4, campfire lit, five wolves circling the firelight' },
      { file: '2-crafting.jpg', stage: 'craft', title: 'Crafting — Day 3 at the campfire, crafting panel open' },
      { file: '3-storm.jpg', stage: 'storm', title: 'Storm — Day 5, rain hammering the valley, fire low' },
      { file: '4-boss-dawn.jpg', stage: 'dawn', title: 'Boss dawn — Day 7, Embermaw the Ash Alpha' }
    ];
  };

  // Post-processing per variant, applied right after staging a scene:
  // the storm variant starts with a lightning flash already in flight,
  // the fog variant pre-scatters the crows, the night variant pre-sets
  // the moon phase so the first frame is already dark.
  ST.applyPost = function applyPost(G, stageName) {
    if (stageName === 'storm') {
      G._flashT = 0.2;
    } else if (stageName === 'fog') {
      G.crows.length = 0;
    } else if (stageName === 'night') {
      G.dayNight.phase = 'night';
      G.dayNight.darkness = 0.82;
    }
    return G;
  };

  // Called by the main loop once the scene has rendered at least twice:
  // the canvas, HUD and minimap are all painted, particles settled.
  ST.markReady = function markReady(G) {
    if (window.__EMBER_READY__) return;
    var delay = (G.staging === 'craft') ? 900 : 400;
    setTimeout(function () {
      window.__EMBER_READY__ = true;
      window.__EMBER_STAGE__ = G.staging;
    }, delay);
  };

  // Debug handle for the bench harness: state, errors, FPS, shot info.
  ST.debugHandle = function debugHandle(G) {
    window.__EMBER__ = {
      version: C.VERSION,
      stage: G.staging,
      day: G.day,
      clock: G.clockMin,
      wolves: G.wolves.map(function (w) {
        return { name: w.name, state: w.state, hp: Math.round(w.hp) };
      }),
      player: {
        x: Math.round(G.player.x), y: Math.round(G.player.y),
        hp: Math.round(G.player.hp), hunger: Math.round(G.player.hunger),
        thirst: Math.round(G.player.thirst), warmth: Math.round(G.player.warmth)
      },
      fire: { lit: G.fire.lit, level: G.fire.level, fuel: Math.round(G.fire.fuel) },
      weather: G.weather.kind,
      score: G.stats.score,
      fps: G.fps || 0,
      hudSelfTest: G.hudSelfTest || null,
      errors: G.jsErrors || []
    };
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Staging = ST;
  }
  if (typeof module !== 'undefined') module.exports = ST;
})();
