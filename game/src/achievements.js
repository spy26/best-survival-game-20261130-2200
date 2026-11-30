// EMBERWOOD VALLEY — achievements.js
// 22 achievements. Each has a test that the systems module calls after
// the relevant action; unlocking is idempotent, pays a small XP bonus,
// and queues a toast the HUD renders. The module never touches the DOM
// directly — toasts are state, rendered by hud.js.
(function () {
  'use strict';

  var C = window.Ember.Config;

  var ACH = {};

  // test(G) returns true when the achievement is earned. Keep tests cheap:
  // they run after gathers, crafts, kills and day changes.
  ACH.LIST = [
    { id: 'first-flame', name: 'First Flame', desc: 'Light the campfire for the first time.', xp: 20,
      test: function (G) { return !!G.flags.fireLit; } },
    { id: 'woodcutter', name: 'Woodcutter', desc: 'Gather 25 wood in one run.', xp: 20,
      test: function (G) { return G.counters.woodGathered >= 25; } },
    { id: 'quenched', name: 'Quenched', desc: 'Drink from the creek.', xp: 15,
      test: function (G) { return !!G.flags.drank; } },
    { id: 'full-belly', name: 'Full Belly', desc: 'Eat something you made or found.', xp: 15,
      test: function (G) { return !!G.flags.ate; } },
    { id: 'craftsman', name: 'Craftsman', desc: 'Craft 5 items.', xp: 25,
      test: function (G) { return G.counters.crafted >= 5; } },
    { id: 'wolf-bane', name: 'Wolf-Bane', desc: 'Repel your first wolf.', xp: 30,
      test: function (G) { return G.counters.wolvesRepelled >= 1; } },
    { id: 'alpha-slayer', name: 'Alpha-Slayer', desc: 'Defeat Embermaw, the Ash Alpha.', xp: 100,
      test: function (G) { return !!G.flags.alphaDone; } },
    { id: 'rabbit-keeper', name: 'Rabbit-Keeper', desc: 'Catch a rabbit in a snare.', xp: 20,
      test: function (G) { return G.counters.rabbitsCaught >= 1; } },
    { id: 'deer-hunter', name: 'Deer Hunter', desc: 'Bring down a deer.', xp: 30,
      test: function (G) { return G.counters.deerTaken >= 1; } },
    { id: 'treasure-hunter', name: 'Treasure Hunter', desc: 'Loot a ranger cache or the mill cellar.', xp: 25,
      test: function (G) { return G.counters.cachesLooted >= 1; } },
    { id: 'scholar', name: 'Scholar of the Valley', desc: 'Discover 15 journal entries.', xp: 30,
      test: function (G) { return window.Ember.Codex.count(G).found >= 15; } },
    { id: 'survivor', name: 'Survivor', desc: 'Reach day 4 alive.', xp: 40,
      test: function (G) { return G.day >= 4; } },
    { id: 'unburned', name: 'Unburned', desc: 'Reach day 3 without ever dropping below 25 HP.', xp: 30,
      test: function (G) { return G.day >= 3 && G.flags.lowHp !== true; } },
    { id: 'storm-rider', name: 'Storm-Rider', desc: 'Endure a full storm with the fire still lit.', xp: 35,
      test: function (G) { return G.counters.stormEndured >= 1; } },
    { id: 'builder', name: 'Builder', desc: 'Raise the shelter.', xp: 25,
      test: function (G) { return !!G.flags.shelterBuilt; } },
    { id: 'level-five', name: 'Seasoned', desc: 'Reach level 5.', xp: 30,
      test: function (G) { return G.player.level >= 5; } },
    { id: 'angler', name: 'Angler', desc: 'Catch a golden trout.', xp: 30,
      test: function (G) { return !!G.flags.goldenTrout; } },
    { id: 'smokescreen', name: 'Smokescreen', desc: 'Blind the pack with a smoke bomb.', xp: 20,
      test: function (G) { return G.counters.smokeUsed >= 1; } },
    { id: 'matriarch-down', name: 'Matriarch Down', desc: 'Defeat the Grey Matriarch.', xp: 50,
      test: function (G) { return !!G.flags.matriarchDown; } },
    { id: 'ashwalker', name: 'Ashwalker', desc: 'Walk every named zone in one run.', xp: 40,
      test: function (G) {
        if (!G.zonesVisited) return false;
        return C.ZONES.every(function (z) { return G.zonesVisited[z.name]; });
      } },
    { id: 'cartographer', name: 'Cartographer', desc: 'Discover 30 journal entries.', xp: 40,
      test: function (G) { return window.Ember.Codex.count(G).found >= 30; } },
    { id: 'feast', name: 'Feast', desc: 'Eat a Hunter\'s Wolfstew.', xp: 25,
      test: function (G) { return !!G.flags.ateWolfstew; } }
  ];

  // Reset the achievement record on a fresh run. Called by newGameState
  // consumers (the state factory itself initialises the fields; this only
  // clears a reused state object).
  ACH.reset = function reset(G) {
    if (!G.achievements) G.achievements = {};
    if (!G.achievementToasts) G.achievementToasts = [];
  };

  // Unlock by id, with the XP bonus and a toast. Safe to call twice.
  ACH.unlock = function unlock(G, id) {
    if (!G.achievements) G.achievements = {};
    if (!G.achievementToasts) G.achievementToasts = [];
    if (G.achievements[id]) return false;
    var def = null;
    for (var i = 0; i < ACH.LIST.length; i++) {
      if (ACH.LIST[i].id === id) { def = ACH.LIST[i]; break; }
    }
    if (!def) return false;
    G.achievements[id] = true;
    // During staging the unlock still counts, but no toast is queued:
    // dossier screenshots must show the scene, not a stack of toasts.
    if (!G.staging) {
      G.achievementToasts.push({ id: id, name: def.name, desc: def.desc, t: 0 });
      if (G.achievementToasts.length > 3) G.achievementToasts.shift();
    }
    window.Ember.Systems.addXp(G, def.xp);
    G.stats.score += def.xp;
    window.Ember.Entities.log(G, 'Achievement: ' + def.name + ' (+' + def.xp + ' XP)');
    return true;
  };

  // Run every test; unlock whatever now passes. Called after the actions
  // that can earn achievements, not every frame.
  ACH.check = function check(G) {
    for (var i = 0; i < ACH.LIST.length; i++) {
      var def = ACH.LIST[i];
      if (G.achievements[def.id]) continue;
      try {
        if (def.test(G)) ACH.unlock(G, def.id);
      } catch (e) { /* a failing test must never break the loop */ }
    }
  };

  // How many achievements are unlocked, of the total.
  ACH.count = function count(G) {
    var n = 0;
    for (var i = 0; i < ACH.LIST.length; i++) {
      if (G.achievements && G.achievements[ACH.LIST[i].id]) n++;
    }
    return { unlocked: n, total: ACH.LIST.length };
  };

  // The most recently unlocked achievements, newest first, for the
  // journal panel's summary line.
  ACH.recent = function recent(G, n) {
    var out = [];
    var ids = Object.keys(G.achievements || {});
    for (var i = ids.length - 1; i >= 0 && out.length < (n || 3); i--) {
      for (var j = 0; j < ACH.LIST.length; j++) {
        if (ACH.LIST[j].id === ids[i]) { out.push(ACH.LIST[j]); break; }
      }
    }
    return out;
  };

  // Look one achievement up by id, or null.
  ACH.byId = function byId(id) {
    for (var i = 0; i < ACH.LIST.length; i++) {
      if (ACH.LIST[i].id === id) return ACH.LIST[i];
    }
    return null;
  };

  // A one-line progress string for the journal panel: "9/22 feats".
  ACH.describe = function describe(G) {
    var c = ACH.count(G);
    var names = [];
    var recent = ACH.recent(G, 2);
    recent.forEach(function (a) { names.push(a.name); });
    return c.unlocked + '/' + c.total + ' feats' +
      (names.length ? ' — latest: ' + names.join(', ') : '');
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Achievements = ACH;
  }
  if (typeof module !== 'undefined') module.exports = ACH;
})();
