// EMBERWOOD VALLEY — events.js
// The valley talks back: 27 dynamic events that fire on a timer while
// the game runs — caches to loot, omens, herds, storms, raids and small
// mercies. Each event is a small function with a weight and a time-of-day
// window; the scheduler picks one, runs it, and resets the clock.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var EV = {};

  // ------------------------------------------------------------------ table
  // id, weight (higher = more likely), window ('any' | 'day' | 'night' |
  // 'rain' | 'cold'), and the function that runs it. The count matters:
  // the game promises 27 dynamic events, and the table is the promise.
  EV.TABLE = [
    { id: 'berry-glut', name: 'Berry Glut', weight: 6, when: 'day', run: 'berryGlut' },
    { id: 'howl-chorus', name: 'Howl Chorus', weight: 6, when: 'night', run: 'howlChorus' },
    { id: 'smoke-signal', name: 'Smoke Signal', weight: 4, when: 'day', run: 'smokeSignal' },
    { id: 'dry-creek', name: 'Dry Creek', weight: 3, when: 'day', run: 'dryCreek' },
    { id: 'warm-morning', name: 'Warm Morning', weight: 5, when: 'day', run: 'warmMorning' },
    { id: 'wind-gust', name: 'Wind Gust', weight: 5, when: 'any', run: 'windGust' },
    { id: 'stray-dog', name: 'Stray Dog', weight: 3, when: 'day', run: 'strayDog' },
    { id: 'deep-cache', name: 'Deep Cache', weight: 3, when: 'any', run: 'deepCache' },
    { id: 'cold-snap', name: 'Cold Snap', weight: 4, when: 'cold', run: 'coldSnap' },
    { id: 'ember-wind', name: 'Ember Wind', weight: 4, when: 'any', run: 'emberWind' },
    { id: 'thaw', name: 'Thaw', weight: 4, when: 'cold', run: 'thaw' },
    { id: 'fox-raid', name: 'Fox Raid', weight: 5, when: 'night', run: 'foxRaid' },
    { id: 'rain-bounty', name: 'Rain Bounty', weight: 4, when: 'rain', run: 'rainBounty' },
    { id: 'wolfsbane-bloom', name: 'Wolfsbane Bloom', weight: 4, when: 'day', run: 'wolfsbaneBloom' },
    { id: 'thunder-herd', name: 'Thunder Herd', weight: 3, when: 'any', run: 'thunderHerd' },
    { id: 'den-howl', name: 'Den Howl', weight: 5, when: 'night', run: 'denHowl' },
    { id: 'crow-omen', name: 'Crow Omen', weight: 5, when: 'day', run: 'crowOmen' },
    { id: 'deer-herd', name: 'Deer Herd', weight: 4, when: 'day', run: 'deerHerd' },
    { id: 'mushroom-ring', name: 'Mushroom Ring', weight: 4, when: 'day', run: 'mushroomRing' },
    { id: 'lightning-strike', name: 'Lightning Strike', weight: 3, when: 'rain', run: 'lightningStrike' },
    { id: 'ember-shower', name: 'Ember Shower', weight: 4, when: 'night', run: 'emberShower' },
    { id: 'frozen-night', name: 'Frozen Night', weight: 3, when: 'cold', run: 'frozenNight' },
    { id: 'den-raid', name: 'Den Raid', weight: 2, when: 'night', run: 'denRaid' },
    { id: 'foxfire', name: 'Foxfire', weight: 3, when: 'night', run: 'foxfire' },
    { id: 'ranger-cache', name: 'Ranger Cache', weight: 6, when: 'any', run: 'spawnCache' },
    { id: 'golden-hour', name: 'Golden Hour', weight: 4, when: 'day', run: 'goldenHour' },
    { id: 'migrant-birds', name: 'Migrant Birds', weight: 3, when: 'day', run: 'migrantBirds' }
  ];

  // -------------------------------------------------------------- scheduler
  EV.reset = function reset(G) {
    G.eventT = U.rand(Math.random, C.EVENT_GAP_MIN, C.EVENT_GAP_MAX);
    G.eventCount = 0;
    G.frozen = false;
    G._drinkLogged = false;
  };

  EV.update = function update(G, dt) {
    G.eventT -= dt;
    if (G.eventT > 0) return;
    G.eventT = U.rand(Math.random, C.EVENT_GAP_MIN, C.EVENT_GAP_MAX);
    G.eventCount++;
    var phase = G.dayNight.phase;
    var weather = G.weather.kind;
    var pool = EV.TABLE.filter(function (e) {
      if (e.when === 'any') return true;
      if (e.when === 'day') return phase === 'day' || phase === 'dusk';
      if (e.when === 'night') return phase === 'night';
      if (e.when === 'rain') return weather === 'rain' || weather === 'storm';
      if (e.when === 'cold') return G.player.warmth < 45 || weather === 'ashfall';
      return true;
    });
    if (pool.length === 0) pool = EV.TABLE;
    var total = 0, i;
    for (i = 0; i < pool.length; i++) total += pool[i].weight;
    var roll = Math.random() * total;
    var picked = pool[pool.length - 1];
    for (i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) { picked = pool[i]; break; }
    }
    var fn = EV[picked.run];
    if (fn) fn(G);
  };

  // ------------------------------------------------------------- the events
  // 1. The thicket overflows: every bush regrows a little.
  EV.berryGlut = function berryGlut(G) {
    G.world.bushes.forEach(function (b) { if (b.hp < b.maxHp) b.hp = b.maxHp; });
    window.Ember.Entities.banner(G, 'BERRY GLUT — the thicket is heavy with fruit.', 'good');
    window.Ember.Entities.log(G, 'The berry bushes are laden, almost bending. Pick while it lasts.');
  };

  // 2. The whole pack howls at once. Suspicion rises a notch everywhere.
  EV.howlChorus = function howlChorus(G) {
    window.Ember.Entities.banner(G, U.pick(Math.random, C.HOWL_LINES), 'warn');
    window.Ember.Audio.howl(400);
    G.wolves.forEach(function (w) {
      if (w.state === 'PATROL') w.suspicion = Math.min(1, w.suspicion + 0.2);
    });
  };

  // 3. A column of smoke on the ridge — someone else is out there.
  EV.smokeSignal = function smokeSignal(G) {
    window.Ember.Entities.banner(G, 'Smoke on the ridge — someone else has a fire.', 'info');
    window.Ember.Entities.log(G, 'A thin grey column rises beyond the pinewood. It is gone by dusk.');
    window.Ember.Codex.discover(G, 'valley-2');
  };

  // 4. The creek runs low; drinking gives less, fish bite less.
  EV.dryCreek = function dryCreek(G) {
    G.flags.dryCreek = true;
    G.flags.dryCreekT = 90;
    window.Ember.Entities.banner(G, 'The creek runs low. The water is shallow and warm.', 'warn');
    window.Ember.Entities.log(G, 'The creek has dropped to a trickle. Drink now, before it drops further.');
  };

  // 5. A warm morning: warmth drains slower until noon.
  EV.warmMorning = function warmMorning(G) {
    G.flags.warmMorning = true;
    window.Ember.Entities.banner(G, 'A warm morning — the sun is kind today.', 'good');
    window.Ember.Entities.log(G, 'The sun comes up soft and warm. Your bones thaw a little.');
  };

  // 6. A gust scatters embers and rattles the dead pines.
  EV.windGust = function windGust(G) {
    window.Ember.Audio.gust();
    for (var i = 0; i < 10; i++) {
      G.particles.push({
        x: G.player.x + (Math.random() - 0.5) * 300, y: G.player.y + (Math.random() - 0.5) * 200,
        t: 0, life: 1.2, vx: 120 + Math.random() * 80, vy: -10,
        color: '#c9b896', size: 2
      });
    }
    window.Ember.Entities.log(G, 'A gust tears through the valley, scattering ash.');
  };

  // 7. A stray dog circles the camp. Feed it meat and it stays — it barks
  // when wolves come close.
  EV.strayDog = function strayDog(G) {
    if (G.flags.strayFed) return;
    if ((G.player.inv.meat || 0) >= 1) {
      G.player.inv.meat -= 1;
      G.flags.strayFed = true;
      window.Ember.Entities.spawnStrayDog(G);
      window.Ember.Entities.banner(G, 'A stray dog eats from your hand — and stays.', 'good');
      window.Ember.Entities.log(G, 'The dog settles by the fire. It growls at the dark, and the dark keeps its distance.');
      window.Ember.Codex.discover(G, 'fox');
      window.Ember.Systems.addXp(G, 30);
    } else {
      window.Ember.Entities.banner(G, 'A stray dog circles the camp, hungry.', 'info');
      window.Ember.Entities.log(G, 'A thin dog watches you from the treeline. It wants meat — and so do you.');
    }
  };

  // 8. A ranger's deep cache, hidden near the den: rich, but risky.
  EV.deepCache = function deepCache(G) {
    EV.spawnCache(G, C.DEN_POS.x + 160, C.DEN_POS.y + 120, true);
    window.Ember.Entities.banner(G, 'You spot a ranger cache — deep, near the den.', 'info');
    window.Ember.Entities.log(G, 'A tin box, half-buried near the den. Worth the walk. Probably.');
  };

  // 9. A cold snap: warmth drains faster until the thaw.
  EV.coldSnap = function coldSnap(G) {
    G.flags.coldSnap = true;
    G.flags.coldSnapT = 120;
    window.Ember.Entities.banner(G, 'COLD SNAP — the air turns to knives.', 'danger');
    window.Ember.Entities.log(G, 'Your breath smokes. The cold gets into the fire itself.');
  };

  // 10. An ember wind feeds the fire: +10 fuel, free.
  EV.emberWind = function emberWind(G) {
    if (G.fire.lit) {
      G.fire.fuel = Math.min(C.FIRE_FUEL_MAX, G.fire.fuel + 10);
      window.Ember.Entities.banner(G, 'EMBER WIND — hot embers feed the fire. +10 fuel.', 'good');
      window.Ember.Entities.log(G, 'The wind carries live embers down from the ridge. The fire drinks them.');
    } else {
      window.Ember.Entities.log(G, 'An ember wind passes — wasted on a cold fire ring.');
    }
    G.flags.ashfallSeen = true;
  };

  // 11. The thaw ends a cold snap and softens the frozen night.
  EV.thaw = function thaw(G) {
    G.flags.coldSnap = false;
    G.frozen = false;
    window.Ember.Entities.banner(G, 'THAW — the cold loosens its grip.', 'good');
    window.Ember.Entities.log(G, 'Drips start falling from the black branches. The valley breathes again.');
  };

  // 12. A fox raids the pack at night: it steals one meat, unless the
  // stray dog is here to chase it off.
  EV.foxRaid = function foxRaid(G) {
    window.Ember.Audio.foxYip();
    if (G.flags.strayFed) {
      window.Ember.Entities.log(G, 'A fox creeps in — the stray dog chases it off, barking.');
      return;
    }
    if ((G.player.inv.meat || 0) > 0) {
      G.player.inv.meat -= 1;
      window.Ember.Entities.banner(G, 'FOX RAID — a red thief steals a cut of meat.', 'warn');
      window.Ember.Entities.log(G, 'An ember fox darts in, snatches meat from your pack, and is gone.');
    } else {
      window.Ember.Entities.log(G, 'A fox circles the camp, finds no meat, and slips away.');
    }
  };

  // 13. Rain brings a bounty: bushes and herbs regrow, the creek refills.
  EV.rainBounty = function rainBounty(G) {
    G.world.bushes.forEach(function (b) { b.hp = b.maxHp; });
    G.world.herbs.forEach(function (h) { h.hp = h.maxHp; });
    G.flags.dryCreek = false;
    window.Ember.Entities.banner(G, 'RAIN BOUNTY — the valley drinks, and regrows.', 'good');
    window.Ember.Entities.log(G, 'The rain feeds the bushes and the herbs. Gather while they are full.');
  };

  // 14. Wolfsbane blooms in the grove: +3 herbs and a free salve.
  EV.wolfsbaneBloom = function wolfsbaneBloom(G) {
    window.Ember.Systems.giveResource(G, 'herb', 3);
    window.Ember.Systems.giveResource(G, 'salve', 1);
    window.Ember.Entities.banner(G, 'WOLFSBANE BLOOM — +3 herbs, +1 salve.', 'good');
    window.Ember.Entities.log(G, 'Purple flowers open in the grove. Poison for wolves, medicine for you.');
    window.Ember.Codex.discover(G, 'grove-2');
  };

  // 15. A thunder herd: deer stampede through the clearing, and the
  // wolves scatter with them.
  EV.thunderHerd = function thunderHerd(G) {
    window.Ember.Audio.thunder();
    window.Ember.Entities.banner(G, 'THUNDER HERD — deer stampede through the valley!', 'warn');
    window.Ember.Entities.spawnDeerHerd(G, G.player.x, G.player.y, 3);
    G.wolves.forEach(function (w) {
      if (w.state === 'ATTACK') w.state = 'STALK';
      w.suspicion = Math.max(0, w.suspicion - 0.3);
    });
  };

  // 16. A long howl from the den: the pack is on the move tonight.
  EV.denHowl = function denHowl(G) {
    window.Ember.Audio.denHowl(600);
    window.Ember.Entities.banner(G, 'A howl rolls out of the den. The pack is moving.', 'warn');
    G.wolves.forEach(function (w) {
      if (w.state === 'PATROL') w.suspicion = Math.min(1, w.suspicion + 0.25);
    });
    window.Ember.Codex.discover(G, 'den-1');
  };

  // 17. The crows all leave one tree at once — an omen. Something is near.
  EV.crowOmen = function crowOmen(G) {
    window.Ember.Audio.crow();
    window.Ember.Entities.banner(G, 'CROW OMEN — every crow leaves the tree at once.', 'warn');
    window.Ember.Entities.log(G, 'The crows scream and scatter. Something is moving below the treeline.');
    // An omen is a warning with teeth: a wolf spawns closer than usual.
    var w = window.Ember.Entities.spawnWolf(G, G.world, {});
    w.x = U.clamp(G.player.x + 260, 40, C.WORLD_W - 40);
    w.y = U.clamp(G.player.y - 180, 40, C.WORLD_H - 40);
    w.suspicion = 0.5;
    window.Ember.Codex.discover(G, 'valley-4');
  };

  // 18. A deer herd grazes into the valley at dusk.
  EV.deerHerd = function deerHerd(G, evening) {
    window.Ember.Entities.banner(G, 'A deer herd grazes into the valley.', 'info');
    window.Ember.Entities.spawnDeerHerd(G, G.player.x, G.player.y, 4);
    window.Ember.Entities.log(G, 'Four deer, heads down, grazing. Meat, if you are quick and quiet.');
  };

  // 19. A mushroom ring: gatherable fungi worth food and a little XP.
  EV.mushroomRing = function mushroomRing(G) {
    var x = U.clamp(G.player.x + (Math.random() - 0.5) * 300, 60, C.WORLD_W - 60);
    var y = U.clamp(G.player.y + (Math.random() - 0.5) * 300, 60, C.WORLD_H - 60);
    G.mushrooms.push({ x: x, y: y, t: 120 });
    window.Ember.Entities.banner(G, 'A mushroom ring — fairy food, free for the picking.', 'info');
    window.Ember.Entities.log(G, 'A perfect circle of mushrooms, pale as bone. Hold E near it to gather.');
  };

  EV.tryGatherMushrooms = function tryGatherMushrooms(G) {
    for (var i = 0; i < G.mushrooms.length; i++) {
      var m = G.mushrooms[i];
      if (U.dist(G.player.x, G.player.y, m.x, m.y) < 56) {
        G.mushrooms.splice(i, 1);
        window.Ember.Systems.giveResource(G, 'berry', 3);
        window.Ember.Systems.addXp(G, 10);
        window.Ember.Entities.log(G, 'You gather the mushroom ring. +3 food.');
        return true;
      }
    }
    return false;
  };

  // 20. Lightning strikes a tree nearby: it becomes a charred, gatherable
  // trunk — and every wolf in earshot flinches.
  EV.lightningStrike = function lightningStrike(G) {
    window.Ember.Audio.thunder();
    G._flashT = 0.3;
    var x = U.clamp(G.player.x + (Math.random() - 0.5) * 400, 60, C.WORLD_W - 60);
    var y = U.clamp(G.player.y + (Math.random() - 0.5) * 400, 60, C.WORLD_H - 60);
    G.world.trees.push({ x: x, y: y, kind: 'burnt', hp: 3, maxHp: 3, scale: 1.1, sway: 0 });
    window.Ember.Entities.banner(G, 'LIGHTNING — a pine splits open, burning.', 'danger');
    window.Ember.Entities.log(G, 'Lightning takes a pine. The trunk is charcoal now — and worth gathering.');
    G.wolves.forEach(function (w) { w.suspicion = Math.max(0, w.suspicion - 0.2); });
  };

  // 21. An ember shower: sparks rain down, the fire gains fuel, the
  // sky turns orange.
  EV.emberShower = function emberShower(G) {
    if (G.fire.lit) G.fire.fuel = Math.min(C.FIRE_FUEL_MAX, G.fire.fuel + 6);
    window.Ember.Entities.banner(G, 'EMBER SHOWER — sparks rain from the sky.', 'warn');
    for (var i = 0; i < 24; i++) {
      G.particles.push({
        x: G.player.x + (Math.random() - 0.5) * 500, y: G.player.y - 100 - Math.random() * 120,
        t: 0, life: 1.6, vx: (Math.random() - 0.5) * 20, vy: 60 + Math.random() * 60,
        color: Math.random() < 0.5 ? '#ff9a3c' : '#ffd166', size: 2
      });
    }
    window.Ember.Codex.discover(G, 'valley-6');
  };

  // 22. A frozen night: warmth drains twice as fast until dawn.
  EV.frozenNight = function frozenNight(G) {
    G.frozen = true;
    window.Ember.Entities.banner(G, 'FROZEN NIGHT — the cold bites twice as hard.', 'danger');
    window.Ember.Entities.log(G, 'The night turns to glass. Your breath freezes on your scarf.');
  };

  EV.isFrozen = function isFrozen(G) { return !!G.frozen; };

  // 23. The den empties: two extra wolves hunt tonight.
  EV.denRaid = function denRaid(G) {
    window.Ember.Entities.banner(G, 'THE DEN EMPTIES — two more wolves are hunting.', 'danger');
    for (var i = 0; i < 2; i++) {
      var w = window.Ember.Entities.spawnWolf(G, G.world, {});
      w.suspicion = 0.55;
    }
    window.Ember.Audio.denHowl(500);
  };

  // 24. Foxfire: cold blue light in the trees. Follow it and find a cache.
  EV.foxfire = function foxfire(G) {
    window.Ember.Entities.banner(G, 'FOXFIRE — cold blue light drifts between the trees.', 'info');
    window.Ember.Entities.log(G, 'The old folk say foxfire marks where the dead hid their goods. Follow the light.');
    EV.spawnCache(G, G.player.x + 200, G.player.y - 150, false);
  };

  // 25. A ranger cache appears somewhere in the valley (also used by the
  // deep-cache and foxfire events).
  EV.spawnCache = function spawnCache(G, x, y, rich) {
    if (x === undefined) {
      x = U.rand(Math.random, 200, C.WORLD_W - 200);
      y = U.rand(Math.random, 200, C.WORLD_H - 200);
    }
    G.caches.push({ x: U.clamp(x, 40, C.WORLD_W - 40), y: U.clamp(y, 40, C.WORLD_H - 40), rich: !!rich, t: 300 });
    if (!rich) window.Ember.Entities.log(G, 'You spot a ranger cache in the brush. Hold E near it to loot.');
  };

  EV.tryLootCache = function tryLootCache(G) {
    for (var i = 0; i < G.caches.length; i++) {
      var c = G.caches[i];
      if (U.dist(G.player.x, G.player.y, c.x, c.y) < 56) {
        G.caches.splice(i, 1);
        G.counters.cachesLooted++;
        if (c.rich) {
          window.Ember.Systems.giveResource(G, 'meat', 2);
          window.Ember.Systems.giveResource(G, 'bandage', 1);
          window.Ember.Systems.giveResource(G, 'charcoal', 3);
          window.Ember.Systems.giveResource(G, 'fiber', 3);
          window.Ember.Entities.log(G, 'Deep cache! +2 meat, +1 bandage, +3 charcoal, +3 fiber.');
        } else {
          window.Ember.Systems.giveResource(G, 'berry', 3);
          window.Ember.Systems.giveResource(G, 'water', 2);
          window.Ember.Systems.giveResource(G, 'fiber', 2);
          window.Ember.Entities.log(G, 'Ranger cache: +3 berries, +2 water, +2 fiber.');
        }
        window.Ember.Systems.addXp(G, 20);
        window.Ember.Achievements.unlock(G, 'treasure-hunter');
        return true;
      }
    }
    return false;
  };

  // 26. Golden hour: the low sun warms you; warmth regenerates a little.
  EV.goldenHour = function goldenHour(G) {
    G.flags.goldenHour = true;
    G.flags.goldenHourT = 60;
    window.Ember.Entities.banner(G, 'GOLDEN HOUR — the low sun warms your back.', 'good');
    window.Ember.Entities.log(G, 'For a little while the valley looks the way it did before the fire.');
  };

  // 27. Migrant birds pass overhead in a long V — a good omen, +10 XP.
  EV.migrantBirds = function migrantBirds(G) {
    window.Ember.Entities.banner(G, 'Migrant birds pass overhead, heading south.', 'info');
    window.Ember.Entities.log(G, 'A long V of geese crosses the sky. South. Warmth. Somewhere else.');
    window.Ember.Systems.addXp(G, 10);
    window.Ember.Codex.discover(G, 'valley-5');
  };

  // ------------------------------------------------------- ambient entities
  // Crows circling overhead, deer wandering in at dusk, caches expiring,
  // the stray dog following, and the ember fox crossing at dusk.
  EV.updateAmbientEntities = function updateAmbientEntities(G, world, dt) {
    // The stray dog and the fox live on the entity module's clock.
    window.Ember.Entities.updateStrayDog(G, dt);
    window.Ember.Entities.updateFox(G, dt);
    // A fox crosses the clearing at dusk, most evenings.
    if (G.dayNight.phase === 'dusk' && !G.fox && Math.random() < dt * 0.05) {
      window.Ember.Entities.spawnFox(G);
      window.Ember.Entities.log(G, 'An ember fox darts across the clearing, tail high.');
    }
    // Butterflies in the Hidden Grove on bright days: pale wings over
    // the flowers, the only pretty thing left in the valley.
    var inGrove = window.Ember.World.zoneAt(G.player.x, G.player.y);
    if (inGrove && inGrove.name === 'HIDDEN GROVE' &&
      (G.dayNight.phase === 'day' || G.dayNight.phase === 'dawn') &&
      Math.random() < dt * 1.2) {
      var hue = Math.random() < 0.5 ? '#e8d8f0' : '#f0e6c9';
      G.particles.push({
        x: G.player.x + (Math.random() - 0.5) * 220,
        y: G.player.y + (Math.random() - 0.5) * 160,
        t: 0, life: 2.2,
        vx: (Math.random() - 0.5) * 26, vy: -8 - Math.random() * 14,
        color: hue, size: 2.5
      });
    }
    if (G.crows.length < C.CROW.count) {
      var rng = Math.random;
      G.crows.push({
        x: U.clamp(G.player.x + (rng() - 0.5) * 700, 40, C.WORLD_W - 40),
        y: U.clamp(G.player.y + (rng() - 0.5) * 500, 40, C.WORLD_H - 40),
        a: rng() * Math.PI * 2, r: 90 + rng() * 120, speed: 0.25 + rng() * 0.2,
        omenT: C.CROW.omenSeconds
      });
    }
    for (var i = G.crows.length - 1; i >= 0; i--) {
      var c = G.crows[i];
      c.a += c.speed * dt;
      c.x = G.player.x + Math.cos(c.a) * c.r;
      c.y = G.player.y + Math.sin(c.a) * c.r * 0.6 - 60;
      c.omenT -= dt;
      if (c.omenT <= 0) G.crows.splice(i, 1);
    }
    // Timed flags decay.
    if (G.flags.dryCreekT) { G.flags.dryCreekT -= dt; if (G.flags.dryCreekT <= 0) G.flags.dryCreek = false; }
    if (G.flags.coldSnapT) { G.flags.coldSnapT -= dt; if (G.flags.coldSnapT <= 0) G.flags.coldSnap = false; }
    if (G.flags.goldenHourT) { G.flags.goldenHourT -= dt; if (G.flags.goldenHourT <= 0) G.flags.goldenHour = false; }
    // Crows scatter when a wolf gets close to the player: the flock
    // bursts off its tree and the omen clock resets.
    var wolfNear = G.wolves.some(function (w) {
      return w.state !== 'DEAD' &&
        U.dist(w.x, w.y, G.player.x, G.player.y) < 200;
    });
    if (wolfNear && G.crows.length > 0 && Math.random() < dt * 0.4) {
      window.Ember.Audio.crow();
      G.crows.length = 0;
      window.Ember.Entities.log(G, 'The crows burst off their tree — a wolf is close.');
    }

    // Caches and mushrooms expire if ignored.
    for (var j = G.caches.length - 1; j >= 0; j--) {
      G.caches[j].t -= dt;
      if (G.caches[j].t <= 0) G.caches.splice(j, 1);
    }
    for (var k = G.mushrooms.length - 1; k >= 0; k--) {
      G.mushrooms[k].t -= dt;
      if (G.mushrooms[k].t <= 0) G.mushrooms.splice(k, 1);
    }
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Events = EV;
  }
  if (typeof module !== 'undefined') module.exports = EV;
})();
