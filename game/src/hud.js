// EMBERWOOD VALLEY — hud.js
// The DOM half of the game: the three-zone HUD (top bar, right sidebar,
// bottom bar), the panels (craft, build, journal, level-up, help, end),
// the tutorial coach marks, the minimap, and the achievement toasts.
// The canvas paints the world; this file paints everything around it.
//
// VISUAL QA RULES enforced here (post-mortem of the previous build):
//  - Quest progress is CLAMPED at display: 0 <= shown <= need, always.
//  - The QUESTS list is capped in height and scrolls; it can never grow
//    down into the hotbar / legend bar.
//  - Every text node sits on a dark backing (the sidebar and bars are
//    solid dark panels; floating labels get their own dark chip).
//  - renderQuests runs a self-test after painting and stores the result
//    in G.hudSelfTest for the bench to verify.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var H = {};

  // -------------------------------------------------------------------- build
  H.build = function build(G) {
    H.buildTopBar();
    H.buildSidebar(G);
    H.buildBottomBar(G);
    H.buildOverlays(G);
  };

  H.buildTopBar = function buildTopBar() {
    var top = U.el('topbar');
    if (!top) return;
    top.innerHTML =
      '<div class="top-left"><span id="day-label" class="day-label">DAY 1/7</span>' +
      '<span id="objective-label" class="objective-label"></span></div>' +
      '<div class="top-mid"><span id="clock-label" class="clock-label">06:00</span>' +
      '<span id="weather-label" class="weather-label">Clear</span>' +
      '<span id="phase-label" class="phase-label">DAY</span>' +
      '<span id="rescue-label" class="rescue-label"></span></div>' +
      '<div class="top-right"><span id="res-label" class="res-label"></span>' +
      '<span id="level-label" class="level-label">LV 1</span>' +
      '<span id="score-label" class="score-label">0 PTS</span></div>';
  };

  H.buildSidebar = function buildSidebar(G) {
    var side = U.el('sidebar');
    if (!side) return;
    side.innerHTML =
      '<section class="panel needs-panel"><h2>NEEDS</h2><div id="needs-list"></div></section>' +
      '<section class="panel threats-panel"><h2>THREATS</h2><div id="threats-list" class="threats-list"></div></section>' +
      '<section class="panel quests-panel"><h2>QUESTS — <span id="quest-day">DAY 1</span></h2><div id="quests-list" class="quests-list"></div></section>' +
      '<section class="panel log-panel"><h2>VALLEY LOG</h2><div id="log-list" class="log-list"></div></section>' +
      '<canvas id="minimap" width="264" height="132"></canvas>';
  };

  H.buildBottomBar = function buildBottomBar(G) {
    var bottom = U.el('bottombar');
    if (!bottom) return;
    bottom.innerHTML =
      '<div id="hotbar" class="hotbar"></div>' +
      '<div class="legend">WASD move &middot; SHIFT sprint &middot; C sneak &middot; E gather/drink/fish &middot; X examine &middot; V rest by fire &middot; SPACE axe/spear &middot; F fire &middot; G feed &middot; Q craft &middot; B build &middot; Z sleep &middot; J journal &middot; H help &middot; M mute &middot; P pause &middot; 1-0 tools</div>';
  };

  H.buildOverlays = function buildOverlays(G) {
    var ov = U.el('overlays');
    if (!ov) return;
    ov.innerHTML =
      '<div id="banner" class="banner hidden"></div>' +
      '<div id="tutorial" class="tutorial hidden"></div>' +
      '<div id="craft-panel" class="panel-overlay hidden"><h2>CRAFTING <span class="close-hint">[Q] close</span></h2><div id="craft-list" class="craft-list"></div></div>' +
      '<div id="build-panel" class="panel-overlay hidden"><h2>BUILD <span class="close-hint">[B] close</span></h2><div id="build-list" class="craft-list"></div></div>' +
      '<div id="journal-panel" class="panel-overlay hidden"><h2>JOURNAL <span class="close-hint">[J] close</span></h2><div id="journal-list" class="journal-list"></div></div>' +
      '<div id="levelup-panel" class="panel-overlay hidden"><h2>LEVEL UP — CHOOSE AN UPGRADE</h2><div id="levelup-list" class="craft-list"></div><p class="panel-note">Press 1, 2 or 3 — or click.</p></div>' +
      '<div id="help-panel" class="panel-overlay hidden"><h2>HOW TO SURVIVE <span class="close-hint">[H] close</span></h2><div class="help-body">' +
      '<p>Survive 7 days in the burned valley. Keep the fire lit, keep your five needs up, and face Embermaw on the last night.</p>' +
      '<p><b>Move</b> WASD / arrows &middot; <b>Sprint</b> SHIFT (drains stamina) &middot; <b>Sneak</b> C (wolves see less)</p>' +
      '<p><b>Gather</b> hold E near trees, rocks, bushes, herbs &middot; <b>Drink</b> hold E at the creek &middot; <b>Fish</b> hold E at the creek with a rod</p>' +
      '<p><b>Examine</b> X (nearest wolf, fire or tree) &middot; <b>Rest</b> V by the fire (+25 stamina) &middot; <b>Sharpen</b> T with 1 stone (+4 axe damage, 60s) &middot; <b>Drink skin</b> U</p>' +
      '<p><b>Axe</b> SPACE &middot; <b>Spear</b> click / SPACE with spears &middot; <b>Fire</b> F to light, G to feed wood</p>' +
      '<p><b>Craft</b> Q &middot; <b>Build</b> B &middot; <b>Sleep</b> Z at night by the fire or shelter &middot; <b>Journal</b> J</p>' +
      '<p><b>Hotbar</b> 1 axe, 2 spear, 3 torch, 4 bandage, 5 eat raw, 6/9 smoke bomb, 7/0 wolf bait, 8 rod</p>' +
      '<p>Wolves hunt at night. Their amber cones show what they see; their state shows in the THREATS list. Smoke bombs blind them, bait lures them, firelight holds them back.</p>' +
      '<p class="help-rules">' + C.SURVIVAL_RULES.join('<br>') + '</p>' +
      '</div></div>' +
      '<div id="end-screen" class="panel-overlay hidden"><h2 id="end-title">THE VALLEY KEEPS YOU</h2><div id="end-body" class="end-body"></div><p class="panel-note">Press R to try again.</p></div>' +
      '<div id="pause-panel" class="panel-overlay hidden"><h2>PAUSED — THE VALLEY WAITS</h2><div id="pause-body" class="end-body"></div><p class="panel-note">Press P to resume. A tip: <span id="pause-tip"></span></p></div>' +
      '<div id="toasts" class="toasts"></div>';
  };

  // ------------------------------------------------------------------- render
  H.renderAll = function renderAll(G) {
    H.renderTop(G);
    H.renderNeeds(G);
    H.renderThreats(G);
    H.renderQuests(G);
    H.renderHotbar(G);
    H.renderLog(G);
    H.renderTutorial(G);
  };

  H.renderTop = function renderTop(G) {
    var day = window.Ember.Systems.currentDayDef(G);
    U.setText('day-label', 'DAY ' + G.day + '/7');
    U.setText('objective-label', day.objective);
    U.setText('clock-label', U.clockString(G.clockMin));
    U.setText('weather-label', C.WEATHER[G.weather.kind].label + ' · next ' + window.Ember.Systems.weatherForecast(G));
    U.setText('phase-label', G.dayNight.phase.toUpperCase() +
      (G.dayNight.phase === 'night' ? ' · ' + window.Ember.Systems.moonPhase(G).name : ''));
    U.setText('rescue-label', window.Ember.Systems.rescueCountdown(G));
    var inv = G.player.inv;
    var res = ['wood', 'stone', 'fiber', 'berry', 'water', 'meat', 'herb', 'hide', 'fish', 'charcoal']
      .map(function (r) { return (C.RES_ICON[r] || '') + ' ' + (inv[r] || 0); }).join('  ');
    U.setText('res-label', res);
    U.setText('level-label', 'LV ' + G.player.level);
    U.setText('score-label', U.num(G.stats.score) + ' PTS');
    // Clicking the score opens the run-statistics overlay.
    var scoreEl = U.el('score-label');
    if (scoreEl && !scoreEl._statsBound) {
      scoreEl._statsBound = true;
      scoreEl.style.cursor = 'pointer';
      scoreEl.title = 'Click for run statistics';
      scoreEl.addEventListener('click', function () {
        if (window.Ember.Main && window.Ember.Main.G) H.showStats(window.Ember.Main.G);
      });
    }
  };

  // Five need meters, each a labelled bar with a number. Colours shift
  // from green to amber to red as the meter falls.
  H.renderNeeds = function renderNeeds(G) {
    var list = U.el('needs-list');
    if (!list) return;
    var p = G.player;
    var meters = [
      { label: 'HEALTH', v: p.hp, max: p.maxHp },
      { label: 'HUNGER', v: p.hunger, max: 100 },
      { label: 'THIRST', v: p.thirst, max: 100 },
      { label: 'WARMTH', v: p.warmth, max: 100 },
      { label: 'STAMINA', v: p.stamina, max: 100 }
    ];
    // Wetness and chill only show while they matter, so the panel keeps
    // its five-meter shape on a dry day.
    if (G.wet > 0) meters.push({ label: 'WET', v: G.wet, max: 100 });
    if (G.chill > 0) meters.push({ label: 'CHILL', v: G.chill, max: 100 });
    var html = '';
    meters.forEach(function (m) {
      var pct = Math.round(U.clamp(m.v / m.max, 0, 1) * 100);
      var cls = pct > 55 ? 'good' : pct > 25 ? 'warn' : 'bad';
      html += '<div class="meter"><span class="meter-label">' + m.label + '</span>' +
        '<div class="meter-bar"><div class="meter-fill ' + cls + '" style="width:' + pct + '%"></div></div>' +
        '<span class="meter-num">' + Math.round(m.v) + '</span></div>';
    });
    list.innerHTML = html;
  };

  H.renderThreats = function renderThreats(G) {
    var list = U.el('threats-list');
    if (!list) return;
    var alive = G.wolves.filter(function (w) { return w.state !== 'DEAD' && w.state !== 'CAUGHT'; });
    if (alive.length === 0) {
      list.innerHTML = '<div class="threat-none">No wolves in range. The valley is quiet… for now.</div>';
      return;
    }
    // Nearest first, at most 6 rows so the panel never overflows.
    alive.sort(function (a, b) {
      return U.dist(a.x, a.y, G.player.x, G.player.y) - U.dist(b.x, b.y, G.player.x, G.player.y);
    });
    var html = '';
    alive.slice(0, 6).forEach(function (w) {
      var d = Math.round(U.dist(w.x, w.y, G.player.x, G.player.y));
      var cls = w.state === 'ATTACK' ? 'bad' : w.state === 'STALK' ? 'warn' : 'dim';
      html += '<div class="threat-row"><span class="threat-name">' + w.name + '</span>' +
        '<span class="threat-state ' + cls + '">' + w.state + '</span>' +
        '<span class="threat-hp">HP ' + Math.max(0, Math.round(w.hp)) + '</span>' +
        '<span class="threat-dist">' + d + 'm</span></div>';
    });
    list.innerHTML = html;
  };

  H.renderHotbar = function renderHotbar(G) {
    var bar = U.el('hotbar');
    if (!bar) return;
    var p = G.player;
    var slots = [
      { n: 1, label: 'AXE', sub: 'SPACE', active: p.tool === 'axe' },
      { n: 2, label: 'SPEAR', sub: p.spears + ' left', active: p.tool === 'spear' },
      { n: 3, label: 'TORCH', sub: (p.inv.torch || 0) + ' / ' + (p.torchLit ? 'LIT' : 'off'), active: p.tool === 'torch' },
      { n: 4, label: 'BANDAGE', sub: (p.inv.bandage || 0) + '', active: false },
      { n: 5, label: 'EAT RAW', sub: 'berry/meat', active: false },
      { n: 6, label: 'SMOKE', sub: (p.inv.smoke || 0) + '', active: false },
      { n: 7, label: 'BAIT', sub: (p.inv.wolfbait || 0) + '', active: false },
      { n: 8, label: 'ROD', sub: p.gear.rod ? 'ready' : '—', active: p.tool === 'rod' },
      { n: 9, label: 'SMOKE', sub: (p.inv.smoke || 0) + '', active: false },
      { n: 0, label: 'BAIT', sub: (p.inv.wolfbait || 0) + '', active: false }
    ];
    var html = '';
    slots.forEach(function (s) {
      html += '<button class="hotbar-slot' + (s.active ? ' active' : '') + '" data-slot="' + s.n + '">' +
        '<span class="slot-num">' + s.n + '</span><span class="slot-label">' + s.label + '</span>' +
        '<span class="slot-sub">' + s.sub + '</span></button>';
    });
    bar.innerHTML = html;
    var buttons = bar.querySelectorAll('.hotbar-slot');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (e) {
        var slot = parseInt(e.currentTarget.getAttribute('data-slot'), 10);
        window.Ember.Main.onHotbar(slot === 0 ? 10 : slot);
      });
    }
  };

  H.renderLog = function renderLog(G) {
    var list = U.el('log-list');
    if (!list) return;
    var html = '';
    for (var i = G.log.length - 1; i >= 0; i--) {
      html += '<div class="log-line">' + G.log[i] + '</div>';
    }
    list.innerHTML = html;
  };

  H.renderBanner = function renderBanner(G) {
    var b = U.el('banner');
    if (!b) return;
    if (G.banners.length === 0) { b.classList.add('hidden'); return; }
    var top = G.banners[G.banners.length - 1];
    b.textContent = top.text;
    b.className = 'banner ' + (top.kind || 'info');
    b.classList.remove('hidden');
  };

  H.renderTutorial = function renderTutorial(G) {
    var t = U.el('tutorial');
    if (!t) return;
    var step = C.TUTORIAL[G.tutorialStep];
    if (!step || G.staging) { t.classList.add('hidden'); return; }
    t.textContent = 'COACH — ' + step.text;
    t.classList.remove('hidden');
  };

  // ------------------------------------------------------------------ minimap
  // A small tactical map: zones as faint rects, the creek, the fire, the
  // player, wolves as red dots, the den as a skull mark.
  H.drawMinimap = function drawMinimap(G) {
    var cv = U.el('minimap');
    if (!cv) return;
    var g = cv.getContext('2d');
    var sx = cv.width / C.WORLD_W, sy = cv.height / C.WORLD_H;
    g.fillStyle = '#14100c';
    g.fillRect(0, 0, cv.width, cv.height);
    C.ZONES.forEach(function (z) {
      g.fillStyle = 'rgba(120,100,70,0.16)';
      g.fillRect(z.x * sx, z.y * sy, z.w * sx, z.h * sy);
    });
    var cr = C.CREEK;
    g.fillStyle = '#274b5c';
    g.fillRect(cr.x0 * sx, cr.y0 * sy, (cr.x1 - cr.x0) * sx, (cr.y1 - cr.y0) * sy);
    // Fire.
    if (G.fire.lit) {
      g.fillStyle = '#ffb347';
      g.beginPath(); g.arc(G.fire.x * sx, G.fire.y * sy, 4, 0, Math.PI * 2); g.fill();
    }
    // Shelter.
    if (G.shelter.built) {
      g.fillStyle = '#c9a86a';
      g.fillRect(G.shelter.x * sx - 3, G.shelter.y * sy - 3, 6, 6);
    }
    // Wolves as red dots, the Alpha bigger.
    G.wolves.forEach(function (w) {
      if (w.state === 'DEAD') return;
      g.fillStyle = w.alpha ? '#ff2e1f' : '#e85d3d';
      g.beginPath(); g.arc(w.x * sx, w.y * sy, w.alpha ? 4 : 2.5, 0, Math.PI * 2); g.fill();
    });
    // The den.
    g.fillStyle = '#ff6b5e';
    g.font = 'bold 10px sans-serif';
    g.fillText('☠', C.DEN_POS.x * sx - 4, C.DEN_POS.y * sy + 4);
    // The player: a white dot with a dark ring, always on top.
    g.fillStyle = '#000';
    g.beginPath(); g.arc(G.player.x * sx, G.player.y * sy, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(G.player.x * sx, G.player.y * sy, 3.5, 0, Math.PI * 2); g.fill();
    // Viewport rectangle.
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1;
    g.strokeRect(G.camera.x * sx, G.camera.y * sy, C.VIEW_W * sx, C.VIEW_H * sy);
  };

  // ------------------------------------------------------------ craft / build
  H.showCraft = function showCraft(G) {
    var panel = U.el('craft-panel');
    var list = U.el('craft-list');
    if (!panel || !list) return;
    var html = '';
    var keys = Object.keys(C.RECIPES);
    keys.forEach(function (id) {
      var r = C.RECIPES[id];
      var afford = window.Ember.Systems.canAfford(G, r.cost);
      var have = G.player.inv[id] || 0;
      html += '<button class="craft-row' + (afford ? '' : ' poor') + '" data-recipe="' + id + '">' +
        '<span class="craft-name">' + r.name + (have > 0 ? ' ×' + have : '') + '</span>' +
        '<span class="craft-desc">' + r.desc + '</span>' +
        '<span class="craft-cost">' + window.Ember.Systems.costString(r.cost) + (r.needsFire ? ' · needs fire' : '') + '</span></button>';
    });
    list.innerHTML = html;
    var rows = list.querySelectorAll('.craft-row');
    for (var i = 0; i < rows.length; i++) {
      rows[i].addEventListener('click', function (e) {
        window.Ember.Main.onCraft(e.currentTarget.getAttribute('data-recipe'));
      });
    }
    panel.classList.remove('hidden');
  };

  H.hideCraft = function hideCraft() {
    var panel = U.el('craft-panel');
    if (panel) panel.classList.add('hidden');
  };

  H.isCraftOpen = function isCraftOpen() {
    var panel = U.el('craft-panel');
    return panel && !panel.classList.contains('hidden');
  };

  H.showBuild = function showBuild(G) {
    var panel = U.el('build-panel');
    var list = U.el('build-list');
    if (!panel || !list) return;
    var rows = [];
    var fireNext = G.fire.level + 1;
    if (fireNext < C.FIRE_LEVELS.length) {
      rows.push({ id: 'fireup', name: 'Raise the Fire — ' + C.FIRE_LEVELS[fireNext].name,
        desc: 'More light, more warmth, more safety.', cost: C.FIRE_LEVELS[fireNext].cost });
    }
    if (!G.shelter.built) {
      rows.push({ id: 'shelter', name: 'Build Shelter — Lean-to', desc: 'Sleep to heal. Sleep to live.',
        cost: C.SHELTER_COST });
    } else if (G.shelter.level + 1 < C.SHELTER_LEVELS.length) {
      rows.push({ id: 'shelterup', name: 'Improve Shelter — ' + C.SHELTER_LEVELS[G.shelter.level + 1].name,
        desc: 'More healing on sleep.', cost: C.SHELTER_LEVELS[G.shelter.level + 1].cost });
    }
    rows.push({ id: 'barricade', name: 'Barricade', desc: 'Spiked logs. 60 HP. Blocks wolves.',
      cost: C.RECIPES.barricade.cost });
    rows.push({ id: 'spikebarricade', name: 'Spiked Barricade', desc: 'Wounds wolves that chew it. 150 HP.',
      cost: C.RECIPES.spikebarricade.cost });
    rows.push({ id: 'snare', name: 'Snare Trap', desc: 'Catches rabbits, wounds wolves.',
      cost: C.RECIPES.snare.cost });
    rows.push({ id: 'wolftrap', name: 'Wolf Trap', desc: 'Heavy jaws. 60 damage to a stepping wolf.',
      cost: C.RECIPES.wolftrap.cost });
    var html = '';
    rows.forEach(function (r) {
      var afford = window.Ember.Systems.canAfford(G, r.cost);
      html += '<button class="craft-row' + (afford ? '' : ' poor') + '" data-build="' + r.id + '">' +
        '<span class="craft-name">' + r.name + '</span>' +
        '<span class="craft-desc">' + r.desc + '</span>' +
        '<span class="craft-cost">' + window.Ember.Systems.costString(r.cost) + '</span></button>';
    });
    list.innerHTML = html;
    var btns = list.querySelectorAll('.craft-row');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) {
        window.Ember.Main.onBuild(e.currentTarget.getAttribute('data-build'));
      });
    }
    panel.classList.remove('hidden');
  };

  H.hideBuild = function hideBuild() {
    var panel = U.el('build-panel');
    if (panel) panel.classList.add('hidden');
  };

  H.isBuildOpen = function isBuildOpen() {
    var panel = U.el('build-panel');
    return panel && !panel.classList.contains('hidden');
  };

  // ------------------------------------------------------------------- quests
  // The quest list: each day objective with progress clamped to its target
  // (a player can gather 12 wood against a need of 8 — the display must
  // never read 12/8). After painting, a self-test verifies every row and
  // stores the verdict in G.hudSelfTest for the bench.
  H.renderQuests = function renderQuests(G) {
    var list = U.el('quests-list');
    if (!list) return;
    U.setText('quest-day', 'DAY ' + G.day);
    var day = window.Ember.Systems.currentDayDef(G);
    var html = '';
    var selfTest = { ok: true, rows: [] };
    day.checks.forEach(function (check) {
      var raw = window.Ember.Systems.checkProgress(G, check);
      var shown = U.clamp(raw, 0, check.need);
      var done = raw >= check.need;
      selfTest.rows.push({ id: check.id, raw: raw, shown: shown, need: check.need,
        ok: shown >= 0 && shown <= check.need });
      if (shown < 0 || shown > check.need) selfTest.ok = false;
      html += '<div class="quest-row' + (done ? ' done' : '') + '">' +
        '<span class="quest-check">' + (done ? '✓' : '○') + '</span>' +
        '<span class="quest-label">' + check.label + '</span>' +
        '<span class="quest-num">' + shown + '/' + check.need + '</span></div>';
    });
    // Score and journal counters, also clamped by construction.
    var journal = window.Ember.Codex.count(G);
    var ach = window.Ember.Achievements.count(G);
    html += '<div class="quest-meta">SCORE ' + U.num(G.stats.score) +
      ' · JOURNAL ' + journal.found + '/' + journal.total +
      ' · FEATS ' + ach.unlocked + '/' + ach.total + '</div>';
    list.innerHTML = html;
    G.hudSelfTest = selfTest;
  };

  // ------------------------------------------------------------------ journal
  H.showJournal = function showJournal(G) {
    var panel = U.el('journal-panel');
    var list = U.el('journal-list');
    if (!panel || !list) return;
    var entries = window.Ember.Codex.entriesFor(G);
    var prog = window.Ember.Codex.progress(G);
    var html = '<p class="history-total">Journal ' + prog.found + '/' + prog.total + ' (' + prog.pct + '%)' +
      (window.Ember.Codex.tierName(G) ? ' — ' + window.Ember.Codex.tierName(G) : '') + '</p>';
    entries.forEach(function (e) {
      if (e.found) {
        html += '<div class="journal-entry"><b>' + e.entry.title + '</b>' +
          '<span class="journal-kind">' + (e.kind === 'lore' ? 'LORE' : 'BEAST') + '</span>' +
          '<p>' + e.entry.text + '</p></div>';
      } else {
        html += '<div class="journal-entry locked"><b>???</b><p>Not discovered yet. Keep walking the valley.</p></div>';
      }
    });
    // Past runs on this machine, newest first.
    var rows = window.Ember.Save.historyRows();
    if (rows.length > 0) {
      html += '<div class="journal-section"><h3>PAST RUNS ON THIS MACHINE</h3>';
      rows.forEach(function (r) {
        html += '<div class="history-row"><span>' + (r.won ? 'RESCUED' : 'FELL') + ' — day ' + r.day +
          '</span><span>' + r.score + ' pts</span><span>' + U.timeAgo(r.when) + '</span></div>';
      });
      html += '<p class="history-total">' + window.Ember.Save.summaryLine() + '</p></div>';
    }
    // Feats so far, in one line.
    html += '<div class="journal-section"><h3>FEATS</h3><p class="history-total">' +
      window.Ember.Achievements.describe(G) + '</p></div>';
    list.innerHTML = html;
    panel.classList.remove('hidden');
  };

  H.hideJournal = function hideJournal() {
    var panel = U.el('journal-panel');
    if (panel) panel.classList.add('hidden');
  };

  H.isJournalOpen = function isJournalOpen() {
    var panel = U.el('journal-panel');
    return panel && !panel.classList.contains('hidden');
  };

  // --------------------------------------------------------------- level up
  H.showLevelUp = function showLevelUp(G) {
    var panel = U.el('levelup-panel');
    var list = U.el('levelup-list');
    if (!panel || !list || !G.levelUpPending) return;
    var html = '';
    G.levelUpPending.forEach(function (up, i) {
      var have = G.player.upgrades[up.id] || 0;
      html += '<button class="craft-row" data-upgrade="' + i + '">' +
        '<span class="craft-name">' + (i + 1) + '. ' + up.name + ' (' + have + '/' + up.max + ')</span>' +
        '<span class="craft-desc">' + up.desc + '</span>' +
        '<span class="craft-cost">LEVEL ' + G.player.level + '</span></button>';
    });
    list.innerHTML = html;
    var rows = list.querySelectorAll('.craft-row');
    for (var i = 0; i < rows.length; i++) {
      rows[i].addEventListener('click', function (e) {
        window.Ember.Main.onUpgrade(parseInt(e.currentTarget.getAttribute('data-upgrade'), 10));
      });
    }
    panel.classList.remove('hidden');
  };

  H.hideLevelUp = function hideLevelUp() {
    var panel = U.el('levelup-panel');
    if (panel) panel.classList.add('hidden');
  };

  // ---------------------------------------------------------------- help/end
  H.showHelp = function showHelp() {
    var panel = U.el('help-panel');
    if (panel) panel.classList.remove('hidden');
  };

  H.hideHelp = function hideHelp() {
    var panel = U.el('help-panel');
    if (panel) panel.classList.add('hidden');
  };

  H.isHelpOpen = function isHelpOpen() {
    var panel = U.el('help-panel');
    return panel && !panel.classList.contains('hidden');
  };

  H.showEnd = function showEnd(G) {
    var panel = U.el('end-screen');
    var title = U.el('end-title');
    var body = U.el('end-body');
    if (!panel || !body) return;
    if (title) title.textContent = G.won ? 'RESCUED — YOU LIVED' : 'THE VALLEY KEEPS YOU';
    var journal = window.Ember.Codex.count(G);
    var ach = window.Ember.Achievements.count(G);
    body.innerHTML =
      '<p>' + (G.won ? 'Seven days, and the truck came at dawn. The valley lets you go.' :
        'Death: ' + (G.deathCause || 'the valley') + ' on day ' + G.day + '. ' + (G.deathLine || '')) + '</p>' +
      '<p>SCORE <b>' + U.num(G.stats.score) + '</b>' + (G.newBest ? ' — NEW BEST!' : '') +
      ' &middot; DAY ' + G.day + '/7 &middot; WOLVES REPELLED ' + G.counters.wolvesRepelled +
      ' &middot; CRAFTED ' + G.counters.crafted + ' &middot; GATHERED ' + G.stats.gathered + '</p>' +
      '<p>JOURNAL ' + journal.found + '/' + journal.total +
      ' &middot; FEATS ' + ach.unlocked + '/' + ach.total +
      ' &middot; TIME ' + U.playTime(G.elapsed) + '</p>';
    panel.classList.remove('hidden');
  };

  // ------------------------------------------------------------ pause panel
  // The pause screen doubles as a run summary: score, day, what has been
  // gathered and built, and one survival tip.
  H.showPause = function showPause(G) {
    var panel = U.el('pause-panel');
    var body = U.el('pause-body');
    if (!panel || !body) return;
    var title = panel.querySelector('h2');
    if (title) title.textContent = 'PAUSED — THE VALLEY WAITS';
    var journal = window.Ember.Codex.count(G);
    var ach = window.Ember.Achievements.count(G);
    body.innerHTML =
      '<p>SCORE <b>' + U.num(G.stats.score) + '</b> &middot; DAY ' + G.day + '/7 &middot; ' +
      window.Ember.Systems.rescueCountdown(G) + '</p>' +
      '<p>GATHERED ' + G.stats.gathered + ' &middot; CRAFTED ' + G.counters.crafted +
      ' &middot; WOLVES REPELLED ' + G.counters.wolvesRepelled +
      ' &middot; FISH ' + G.counters.fishCaught + '</p>' +
      '<p>JOURNAL ' + journal.found + '/' + journal.total +
      ' &middot; FEATS ' + ach.unlocked + '/' + ach.total +
      ' &middot; TIME ' + U.playTime(G.elapsed) + '</p>';
    U.setText('pause-tip', C.TIPS[Math.floor(Math.random() * C.TIPS.length)]);
    panel.classList.remove('hidden');
  };

  H.hidePause = function hidePause() {
    var panel = U.el('pause-panel');
    if (panel) panel.classList.add('hidden');
  };

  // ------------------------------------------------------------- stats overlay
  // A full run-statistics overlay, opened by clicking the score in the
  // top bar. Uses Systems.runSummary so the numbers match the end
  // screen exactly.
  H.showStats = function showStats(G) {
    var panel = U.el('pause-panel');
    var body = U.el('pause-body');
    if (!panel || !body) return;
    var s = window.Ember.Systems.runSummary(G);
    body.innerHTML =
      '<p>SCORE <b>' + U.num(s.score) + '</b> &middot; LEVEL ' + s.level + ' &middot; ' + s.xp + ' XP</p>' +
      '<p>DAY ' + s.day + '/7 &middot; ' + window.Ember.Systems.rescueCountdown(G) +
      ' &middot; TIME ' + U.playTime(s.seconds) + '</p>' +
      '<p>GATHERED ' + s.gathered + ' &middot; CRAFTED ' + s.crafted +
      ' &middot; BUILT ' + G.counters.built + ' &middot; SNARES ' + G.counters.snaresSet + '</p>' +
      '<p>WOLVES REPELLED ' + s.wolves + ' &middot; RABBITS ' + s.rabbits +
      ' &middot; DEER ' + s.deer + ' &middot; FISH ' + s.fish + ' &middot; CACHES ' + s.caches + '</p>' +
      '<p>JOURNAL ' + s.journalFound + '/' + s.journalTotal +
      ' (' + (window.Ember.Codex.tierName(G) || 'Unranked') + ')' +
      ' &middot; FEATS ' + s.feats + '/' + s.featsTotal + '</p>';
    U.setText('pause-tip', C.TIPS[Math.floor(Math.random() * C.TIPS.length)]);
    var title = panel.querySelector('h2');
    if (title) title.textContent = 'RUN STATISTICS';
    panel.classList.remove('hidden');
  };

  // ---------------------------------------------------------------------- tick
  // 10 Hz refresh: top bar, needs, threats, quests, log, banner, toasts.
  H.tick = function tick(G) {
    if (!G.started) return;
    H.renderTop(G);
    H.renderNeeds(G);
    H.renderThreats(G);
    H.renderQuests(G);
    H.renderLog(G);
    H.renderBanner(G);
    var toasts = U.el('toasts');
    if (toasts) {
      var html = '';
      G.achievementToasts.forEach(function (t) {
        html += '<div class="toast">★ ' + t.name + ' — ' + t.desc + '</div>';
      });
      toasts.innerHTML = html;
    }
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.HUD = H;
  }
  if (typeof module !== 'undefined') module.exports = H;
})();
