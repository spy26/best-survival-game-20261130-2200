// EMBERWOOD VALLEY — main.js
// Boot, the game loop, input, camera and the whole canvas renderer:
// terrain blit, depth-sorted trees and entities, wolf vision cones, the
// campfire and its light, night darkness, rain, embers, floating damage
// numbers and the zone labels. The DOM HUD is updated by hud.js; this
// file only paints the world.
//
// VISUAL QA (fire / ember rendering): no pure-white fills anywhere, no
// emissive gradient above 0.55 alpha, the horizon is darkened, and the
// night darkness layer is capped — the frame must never blow out in the
// middle third, even in the night-siege shot with a beacon fire.
(function () {
  'use strict';

  var C = window.Ember.Config;
  var U = window.Ember.Util;

  var M = {
    G: null,
    canvas: null,
    ctx: null,
    raf: 0,
    lastT: 0,
    hudT: 0,
    fpsT: 0,
    fpsFrames: 0,
    fps: 60,
    renderCount: 0,
    mouseWorld: { x: 0, y: 0 }
  };

  // --------------------------------------------------------------------- boot
  M.boot = function boot() {
    window.__EMBER_READY__ = false;
    window.__EMBER_ERRORS__ = [];
    window.addEventListener('error', function (e) {
      window.__EMBER_ERRORS__.push(String(e.message || e.error));
      if (M.G) M.G.jsErrors = window.__EMBER_ERRORS__;
    });

    var G = C.newGameState();
    M.G = G;
    G.jsErrors = window.__EMBER_ERRORS__;
    window.Ember.Achievements.reset(G);
    window.Ember.Events.reset(G);

    // Best score from the save module (guarded: storage may be denied).
    G.best = window.Ember.Save.best();
    try {
      G.bestLine = window.Ember.Save.titleLine();
    } catch (e) { G.bestLine = ''; }

    // The world.
    var world = window.Ember.World.generate(G.seed);
    window.Ember.World.buildGround(world);
    G.world = world;

    // Starting rabbits.
    var rng = U.mulberry32(U.deriveSeed(G.seed, 300));
    for (var i = 0; i < 5; i++) window.Ember.Entities.spawnRabbit(G, world, rng);

    // Canvas.
    M.canvas = U.el('game-canvas');
    M.ctx = M.canvas.getContext('2d');
    M.canvas.width = C.VIEW_W;
    M.canvas.height = C.VIEW_H;

    // HUD skeleton and title screen.
    window.Ember.HUD.build(G);
    M.showTitle(G);

    // Staging (?stage=...) skips the title and drops straight into action.
    var params = window.Ember.Staging.params();
    if (params.stage) {
      M.startGame(G, params.stage);
    }

    M.bindInput(G);
    M.lastT = performance.now();
    M.raf = requestAnimationFrame(M.loop);
  };

  M.showTitle = function showTitle(G) {
    var title = U.el('title-screen');
    if (!title) return;
    title.classList.remove('hidden');
    var bestLine = U.el('best-line');
    if (bestLine && G.bestLine) bestLine.textContent = G.bestLine;
    var startBtn = U.el('start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', function () {
        window.Ember.Audio.ensure();
        M.startGame(G, null);
      });
    }
    var helpBtn = U.el('title-help-btn');
    if (helpBtn) {
      helpBtn.addEventListener('click', function () { window.Ember.HUD.showHelp(); });
    }
  };

  M.startGame = function startGame(G, stage) {
    var title = U.el('title-screen');
    if (title) title.classList.add('hidden');
    G.started = true;
    G.paused = false;
    if (stage) {
      window.Ember.Staging.applyPreset(G, G.world, stage);
      // Centre the camera on the fire for the staged shot.
      G.camera.x = U.clamp(G.fire.x - C.VIEW_W / 2, 0, C.WORLD_W - C.VIEW_W);
      G.camera.y = U.clamp(G.fire.y - C.VIEW_H / 2, 0, C.WORLD_H - C.VIEW_H);
    } else {
      var day = C.DAYS[0];
      window.Ember.Entities.banner(G, day.title + ' — ' + day.objective, 'info');
      window.Ember.Entities.log(G, day.intro);
      window.Ember.Entities.log(G, 'The valley burned. You are the only one left standing.');
      G.camera.x = U.clamp(G.player.x - C.VIEW_W / 2, 0, C.WORLD_W - C.VIEW_W);
      G.camera.y = U.clamp(G.player.y - C.VIEW_H / 2, 0, C.WORLD_H - C.VIEW_H);
    }
    window.Ember.HUD.renderAll(G);
  };

  M.restart = function restart() {
    // Fresh state, same seed: the valley is identical, the run is new.
    var stage = M.G.staging;
    var G = C.newGameState();
    M.G = G;
    G.jsErrors = window.__EMBER_ERRORS__;
    window.Ember.Achievements.reset(G);
    window.Ember.Events.reset(G);
    var world = window.Ember.World.generate(G.seed);
    window.Ember.World.buildGround(world);
    G.world = world;
    var rng = U.mulberry32(U.deriveSeed(G.seed, 300));
    for (var i = 0; i < 5; i++) window.Ember.Entities.spawnRabbit(G, world, rng);
    U.el('end-screen').classList.add('hidden');
    window.Ember.HUD.renderAll(G);
    M.startGame(G, stage || null);
  };

  // -------------------------------------------------------------------- input
  M.bindInput = function bindInput(G) {
    var input = G.input;
    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      input.keys[e.code] = true;
      window.Ember.Audio.ensure();
      if (!G.started) return;
      // Level-up choice.
      if (G.levelUpPending && ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code) >= 0) {
        M.onUpgrade(parseInt(e.code.slice(-1), 10) - 1);
        return;
      }
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (G.player.tool === 'bait') {
            window.Ember.Player.throwBait(G, M.mouseWorld.x, M.mouseWorld.y);
          } else if (G.player.tool === 'spear' && G.player.spears > 0) {
            window.Ember.Player.throwSpearAt(G, M.mouseWorld.x, M.mouseWorld.y);
          } else {
            window.Ember.Player.swingAxe(G);
          }
          break;
        case 'KeyF': window.Ember.Player.lightFire(G); break;
        case 'KeyG': window.Ember.Player.feedFire(G); break;
        case 'KeyX': window.Ember.Player.examine(G); break;
        case 'KeyV': window.Ember.Player.rest(G); break;
        case 'KeyT': window.Ember.Player.sharpen(G); break;
        case 'KeyU': window.Ember.Player.drinkFromSkin(G); break;
        case 'KeyQ':
          if (window.Ember.HUD.isCraftOpen()) window.Ember.HUD.hideCraft();
          else { window.Ember.HUD.hideBuild(); window.Ember.HUD.showCraft(G); }
          break;
        case 'KeyB':
          if (window.Ember.HUD.isBuildOpen()) window.Ember.HUD.hideBuild();
          else { window.Ember.HUD.hideCraft(); window.Ember.HUD.showBuild(G); }
          break;
        case 'KeyZ': window.Ember.Player.sleep(G); break;
        case 'KeyJ':
          if (window.Ember.HUD.isJournalOpen()) window.Ember.HUD.hideJournal();
          else window.Ember.HUD.showJournal(G);
          break;
        case 'KeyM':
          window.Ember.Audio.setMuted(!window.Ember.Audio.muted);
          window.Ember.Entities.banner(G, window.Ember.Audio.muted ? 'Sound muted [M].' : 'Sound on [M].', 'info');
          break;
        case 'KeyH':
          if (window.Ember.HUD.isHelpOpen()) window.Ember.HUD.hideHelp();
          else window.Ember.HUD.showHelp();
          break;
        case 'KeyP':
        case 'Escape':
          if (!G.over) {
            G.paused = !G.paused;
            if (G.paused) {
              window.Ember.HUD.showPause(G);
              window.Ember.Entities.banner(G, 'Paused. [P] to resume.', 'info');
            } else {
              window.Ember.HUD.hidePause();
              window.Ember.Entities.banner(G, 'Back to the valley.', 'info');
            }
          }
          break;
        case 'KeyR':
          if (G.over) M.restart();
          break;
        case 'KeyE':
          // E also loots caches, gathers mushrooms, and searches ruins.
          window.Ember.Events.tryLootCache(G);
          window.Ember.Events.tryGatherMushrooms(G);
          window.Ember.Player.searchCabin(G);
          window.Ember.Player.searchMill(G);
          break;
        default:
          if (/^Digit[0-9]$/.test(e.code)) {
            M.onHotbar(e.code === 'Digit0' ? 10 : parseInt(e.code.slice(-1), 10));
          }
      }
    });
    window.addEventListener('keyup', function (e) { input.keys[e.code] = false; });
    window.addEventListener('blur', function () { input.keys = {}; });

    var cv = M.canvas;
    cv.addEventListener('mousemove', function (e) {
      var r = cv.getBoundingClientRect();
      input.mouse.x = e.clientX - r.left;
      input.mouse.y = e.clientY - r.top;
      M.mouseWorld.x = G.camera.x + input.mouse.x;
      M.mouseWorld.y = G.camera.y + input.mouse.y;
    });
    cv.addEventListener('mousedown', function (e) {
      window.Ember.Audio.ensure();
      if (!G.started || G.over || G.paused) return;
      var r = cv.getBoundingClientRect();
      var wx = G.camera.x + (e.clientX - r.left);
      var wy = G.camera.y + (e.clientY - r.top);
      M.mouseWorld.x = wx; M.mouseWorld.y = wy;
      if (G.player.tool === 'bait') {
        window.Ember.Player.throwBait(G, wx, wy);
      } else if (G.player.tool === 'spear' && G.player.spears > 0) {
        window.Ember.Player.throwSpearAt(G, wx, wy);
      } else {
        // Click to face the point and swing if a wolf is near.
        G.player.facing = Math.atan2(wy - G.player.y, wx - G.player.x);
        window.Ember.Player.swingAxe(G);
      }
    });
    cv.setAttribute('tabindex', '0');
  };

  M.onHotbar = function onHotbar(slot) {
    if (!M.G || !M.G.started) return;
    window.Ember.Player.selectTool(M.G, slot);
    window.Ember.HUD.renderHotbar(M.G);
  };
  M.onCraft = function onCraft(id) {
    if (!M.G) return;
    window.Ember.Systems.craft(M.G, id);
    window.Ember.HUD.showCraft(M.G);
  };
  M.onBuild = function onBuild(id) {
    if (!M.G) return;
    if (id === 'shelter') window.Ember.Player.buildShelter(M.G);
    else if (id === 'fireup') window.Ember.Player.upgradeFire(M.G);
    else if (id === 'barricade') window.Ember.Player.placeBarricade(M.G);
    else if (id === 'snare') window.Ember.Player.placeTrap(M.G);
    else if (id === 'wolftrap') window.Ember.Player.placeWolftrap(M.G);
    else if (id === 'spikebarricade') window.Ember.Player.placeSpikeBarricade(M.G);
    else if (id === 'shelterup') window.Ember.Player.upgradeShelter(M.G);
    window.Ember.HUD.showBuild(M.G);
  };
  M.onUpgrade = function onUpgrade(idx) {
    if (!M.G) return;
    if (window.Ember.Systems.applyUpgrade(M.G, idx)) window.Ember.HUD.hideLevelUp();
  };
  M.nextTutorial = function nextTutorial() {
    var G = M.G;
    if (!G) return;
    var step = C.TUTORIAL[G.tutorialStep];
    if (step) G.tutorialDone[step.key] = true;
    G.tutorialStep++;
    window.Ember.HUD.renderTutorial(G);
  };

  // --------------------------------------------------------------------- loop
  M.loop = function loop(t) {
    var dt = Math.min(0.05, (t - M.lastT) / 1000);
    M.lastT = t;
    var G = M.G;

    // FPS meter.
    M.fpsFrames++;
    M.fpsT += dt;
    if (M.fpsT >= 0.5) {
      M.fps = Math.round(M.fpsFrames / M.fpsT);
      G.fps = M.fps;
      M.fpsFrames = 0; M.fpsT = 0;
    }

    if (G.started && !G.paused && !G.over) {
      window.Ember.Player.update(G, G.world, dt);
      window.Ember.Systems.update(G, G.world, dt);
      window.Ember.Audio.tick(G, dt);
      window.Ember.Audio.tickAmbience(G, dt);
      M.updateCamera(G, dt);
      // Music follows the world: storm, then night, then day.
      var mode = G.weather.kind === 'storm' ? 'storm'
        : G.dayNight.darkness > 0.5 ? 'night' : 'day';
      window.Ember.Audio.setMusicMode(mode);
      M.updateTutorial(G);
    }

    M.render(G);
    M.renderCount++;

    // HUD at 10 Hz.
    M.hudT += dt;
    if (M.hudT >= 0.1) {
      M.hudT = 0;
      window.Ember.HUD.tick(G);
      window.Ember.HUD.drawMinimap(G);
      if (G.levelUpPending) window.Ember.HUD.showLevelUp(G);
    }

    // Staging readiness: two full renders, then the flag.
    if (G.staging && M.renderCount === 3) {
      window.Ember.Staging.markReady(G);
      window.Ember.Staging.debugHandle(G);
    }
    // The day banner ages on its own clock, outside the sim update.
    if (G.dayBannerT > 0) G.dayBannerT -= dt;
    if (G._flashT > 0) G._flashT -= dt;
    if (G.staging && M.renderCount % 30 === 0) window.Ember.Staging.debugHandle(G);

    // Save the best score when the run ends.
    if (G.over && !G.bestSaved) {
      G.bestSaved = true;
      var rec = window.Ember.Save.recordRun(G);
      G.newBest = rec.newBest;
      window.Ember.HUD.showEnd(G);
    }

    M.raf = requestAnimationFrame(M.loop);
  };

  M.updateTutorial = function updateTutorial(G) {
    var step = C.TUTORIAL[G.tutorialStep];
    if (!step) return;
    if (step.key === 'move' && G.player.moving) M.nextTutorial();
    else if (step.key === 'gather' && G.counters.woodGathered > 0) M.nextTutorial();
    else if (step.key === 'fire' && G.fire.lit) M.nextTutorial();
    else if (step.key === 'craft' && G.counters.crafted > 0) M.nextTutorial();
    else if (step.key === 'fish' && (G.counters.fishCaught || 0) > 0) M.nextTutorial();
    else if (step.key === 'night' && G.dayNight.phase === 'night') M.nextTutorial();
    else if (step.key === 'sleep' && G.day >= 2) M.nextTutorial();
    else if (step.key === 'smoke' && G.counters.smokeUsed > 0) M.nextTutorial();
  };

  // The camera follows the player with a soft lag, clamped to the map.
  M.updateCamera = function updateCamera(G, dt) {
    var tx = U.clamp(G.player.x - C.VIEW_W / 2, 0, C.WORLD_W - C.VIEW_W);
    var ty = U.clamp(G.player.y - C.VIEW_H / 2, 0, C.WORLD_H - C.VIEW_H);
    var k = 1 - Math.pow(0.001, dt); // frame-rate independent smoothing
    G.camera.x = U.lerp(G.camera.x, tx, k);
    G.camera.y = U.lerp(G.camera.y, ty, k);
  };

  // ------------------------------------------------------------------- render
  M.render = function render(G) {
    var g = M.ctx;
    if (!g) return;
    var cam = G.camera;
    g.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
    // Terrain: one blit of the pre-rendered ground canvas.
    if (G.world && G.world.ground) {
      g.drawImage(G.world.ground, cam.x, cam.y, C.VIEW_W, C.VIEW_H, 0, 0, C.VIEW_W, C.VIEW_H);
    } else {
      g.fillStyle = '#3a2f24';
      g.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    }
    M.drawZoneLabels(g, G, cam);
    M.drawCreek(g, G, cam);
    M.drawDen(g, G, cam);
    M.drawShelter(g, G, cam);
    M.drawFire(g, G, cam);
    M.drawStructures(g, G, cam);
    M.drawEvents(g, G, cam);
    M.drawDepthSorted(g, G, cam);
    M.drawVisionCones(g, G, cam);
    M.drawScentTrail(g, G, cam);
    M.drawFishingLine(g, G, cam);
    M.drawBuildGhost(g, G, cam);
    M.drawCompass(g, G, cam);
    M.drawParticles(g, G, cam);
    M.drawFootprints(g, G, cam);
    M.drawFogBanks(g, G, cam);
    M.drawCloudShadows(g, G, cam);
    M.drawFireSmoke(g, G, cam);
    M.drawTorchGlow(g, G, cam);
    M.drawDarkness(g, G, cam);
    M.drawFireflies(g, G, cam);
    M.drawAshfall(g, G, cam);
    M.drawSky(g, G, cam);
    M.drawSmoke(g, G, cam);
    M.drawRainOverlay(g, G, cam);
    M.drawRainSplashes(g, G, cam);
    M.drawFloaters(g, G, cam);
    M.drawGatherRing(g, G, cam);
    M.drawObjectiveMarker(g, G, cam);
    M.drawDayBanner(g, G, cam);
    M.drawLowHealthVignette(g, G, cam);
    M.drawWetDroplets(g, G, cam);
    M.drawLightningFlash(g, G, cam);
  };

  // Zone names, drawn small and dark-backed on the ground itself.
  M.drawZoneLabels = function drawZoneLabels(g, G, cam) {
    g.save();
    g.font = 'bold 13px sans-serif';
    g.textAlign = 'center';
    C.ZONES.forEach(function (z) {
      var x = z.x + z.w / 2 - cam.x;
      var y = z.y + 24 - cam.y;
      if (x < -100 || x > C.VIEW_W + 100 || y < -20 || y > C.VIEW_H + 20) return;
      var w = g.measureText(z.name).width + 16;
      g.fillStyle = 'rgba(10,8,6,0.55)';
      g.fillRect(x - w / 2, y - 13, w, 17);
      g.fillStyle = z.kind === 'danger' ? '#ff9a7a' : 'rgba(232,214,180,0.85)';
      g.fillText(z.name, x, y);
    });
    g.restore();
  };

  // The creek: animated shimmer lines over the pre-rendered bed.
  M.drawCreek = function drawCreek(g, G, cam) {
    var cr = G.world ? G.world.creek : C.CREEK;
    var t = performance.now() / 1000;
    g.save();
    g.strokeStyle = 'rgba(170,220,240,0.28)';
    g.lineWidth = 1.5;
    for (var i = 0; i < 3; i++) {
      var y = cr.y0 + 24 + i * 34 - cam.y;
      if (y < -10 || y > C.VIEW_H + 10) continue;
      g.beginPath();
      for (var x = cr.x0; x <= cr.x1; x += 40) {
        var yy = y + Math.sin(x * 0.02 + t * 1.4 + i * 2) * 3;
        if (x === cr.x0) g.moveTo(x - cam.x, yy);
        else g.lineTo(x - cam.x, yy);
      }
      g.stroke();
    }
    g.restore();
  };

  // The shelter: a lean-to / sturdy shelter / warm cabin by the fire.
  M.drawShelter = function drawShelter(g, G, cam) {
    if (!G.shelter.built) {
      // The unbuilt frame: four posts and a hint of what goes there.
      var fx = G.shelter.x - cam.x, fy = G.shelter.y - cam.y;
      if (fx < -80 || fx > C.VIEW_W + 80 || fy < -80 || fy > C.VIEW_H + 80) return;
      g.save();
      g.strokeStyle = 'rgba(200,170,120,0.6)';
      g.lineWidth = 3;
      g.strokeRect(fx - 34, fy - 22, 68, 44);
      g.fillStyle = 'rgba(10,8,6,0.55)';
      var label = 'SHELTER SITE';
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      var w = g.measureText(label).width + 12;
      g.fillRect(fx - w / 2, fy - 40, w, 15);
      g.fillStyle = '#e8d6b4';
      g.fillText(label, fx, fy - 28);
      g.restore();
      return;
    }
    var x = G.shelter.x - cam.x, y = G.shelter.y - cam.y;
    if (x < -90 || x > C.VIEW_W + 90 || y < -90 || y > C.VIEW_H + 90) return;
    g.save();
    var lvl = G.shelter.level;
    // Walls: timber brown, darker with each level.
    g.fillStyle = lvl >= 2 ? '#5a4630' : '#6b543a';
    g.fillRect(x - 36, y - 26, 72, 46);
    // Roof: sloped, thatch at level 1, planks at 2, shingles at 3.
    g.fillStyle = lvl === 1 ? '#8a6f3f' : lvl === 2 ? '#7a5f38' : '#4a3a28';
    g.beginPath();
    g.moveTo(x - 42, y - 24);
    g.lineTo(x, y - 52);
    g.lineTo(x + 42, y - 24);
    g.closePath();
    g.fill();
    // Door glow when the fire is lit nearby.
    if (G.fire.lit) {
      g.fillStyle = 'rgba(255,170,70,0.5)';
      g.fillRect(x - 8, y - 2, 16, 22);
    } else {
      g.fillStyle = '#241c12';
      g.fillRect(x - 8, y - 2, 16, 22);
    }
    // A smoke wisp from the chimney at level 3.
    if (lvl >= 3) {
      g.fillStyle = 'rgba(200,200,200,0.35)';
      var t = performance.now() / 1000;
      g.beginPath();
      g.arc(x + 24 + Math.sin(t) * 3, y - 58 - ((t * 8) % 20), 4, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };

  // The campfire: stone ring (already in the ground), logs, and flames.
  // Flames are layered amber teardrops with capped alpha — bright, never
  // white, never blown out. The glow is a soft radial wash, also capped.
  M.drawFire = function drawFire(g, G, cam) {
    var x = G.fire.x - cam.x, y = G.fire.y - cam.y;
    if (x < -220 || x > C.VIEW_W + 220 || y < -220 || y > C.VIEW_H + 220) return;
    var t = performance.now() / 1000;
    g.save();
    // Logs: a crossed pair.
    g.strokeStyle = '#4a3220';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(x - 14, y + 8); g.lineTo(x + 14, y - 6); g.stroke();
    g.beginPath(); g.moveTo(x + 14, y + 8); g.lineTo(x - 14, y - 6); g.stroke();
    if (G.fire.lit && G.fire.fuel > 0) {
      var lvl = G.fire.level;
      var height = 26 + lvl * 10 + Math.sin(t * 7) * 4;
      // Outer glow wash, capped at 0.4 alpha, warm amber only.
      var glow = g.createRadialGradient(x, y, 4, x, y, 130 + lvl * 40);
      glow.addColorStop(0, 'rgba(255,150,50,0.40)');
      glow.addColorStop(0.5, 'rgba(255,110,30,0.16)');
      glow.addColorStop(1, 'rgba(255,110,30,0)');
      g.fillStyle = glow;
      g.fillRect(x - 180, y - 180, 360, 360);
      // Flames: three flickering teardrops, orange to deep amber.
      var flames = [
        { dx: 0, w: 16, h: height, col: 'rgba(255,140,40,0.85)' },
        { dx: -7, w: 11, h: height * 0.7, col: 'rgba(255,110,25,0.8)' },
        { dx: 7, w: 11, h: height * 0.75, col: 'rgba(230,90,20,0.8)' }
      ];
      flames.forEach(function (f, i) {
        var sway = Math.sin(t * 9 + i * 2.1) * 3;
        var fx = x + f.dx + sway;
        g.fillStyle = f.col;
        g.beginPath();
        g.moveTo(fx - f.w / 2, y + 6);
        g.quadraticCurveTo(fx - f.w, y - f.h * 0.4, fx, y - f.h);
        g.quadraticCurveTo(fx + f.w, y - f.h * 0.4, fx + f.w / 2, y + 6);
        g.closePath();
        g.fill();
      });
      // Ember core: deep orange, never white.
      g.fillStyle = 'rgba(255,180,80,0.9)';
      g.beginPath();
      g.ellipse(x, y - 4, 7, 5 + Math.sin(t * 11) * 1.5, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      // Cold ring: grey ash and a wisp of smoke.
      g.fillStyle = 'rgba(90,85,80,0.8)';
      g.beginPath(); g.ellipse(x, y, 14, 6, 0, 0, Math.PI * 2); g.fill();
    }
    // Fuel bar, drawn under the fire, dark-backed.
    var bw = 52;
    g.fillStyle = 'rgba(10,8,6,0.7)';
    g.fillRect(x - bw / 2, y + 22, bw, 6);
    g.fillStyle = G.fire.lit ? '#ff9a3c' : '#666';
    g.fillRect(x - bw / 2 + 1, y + 23, (bw - 2) * U.clamp(G.fire.fuel / C.FIRE_FUEL_MAX, 0, 1), 4);
    g.restore();
  };

  // Barricades, traps, caches, mushrooms and the mill/cabin markers.
  M.drawStructures = function drawStructures(g, G, cam) {
    g.save();
    var i, x, y;
    // Barricades: spiked logs with an HP bar.
    for (i = 0; i < G.barricades.length; i++) {
      var b = G.barricades[i];
      if (b.hp <= 0) continue;
      x = b.x - cam.x; y = b.y - cam.y;
      if (x < -60 || x > C.VIEW_W + 60 || y < -60 || y > C.VIEW_H + 60) continue;
      g.fillStyle = b.spiked ? '#5a3a22' : '#6b4a2c';
      g.fillRect(x - 22, y - 8, 44, 16);
      g.strokeStyle = '#3a2812';
      g.lineWidth = 2;
      g.strokeRect(x - 22, y - 8, 44, 16);
      // Spikes.
      g.fillStyle = '#c9b896';
      for (var s = -1; s <= 1; s++) {
        g.beginPath();
        g.moveTo(x + s * 14 - 4, y - 8);
        g.lineTo(x + s * 14, y - 20);
        g.lineTo(x + s * 14 + 4, y - 8);
        g.closePath();
        g.fill();
      }
      // HP bar, dark-backed.
      g.fillStyle = 'rgba(10,8,6,0.7)';
      g.fillRect(x - 18, y + 12, 36, 4);
      g.fillStyle = '#8fce6e';
      g.fillRect(x - 17, y + 13, 34 * U.clamp(b.hp / b.maxHp, 0, 1), 2);
    }
    // Traps: a jaw circle, red when armed, grey when sprung.
    for (i = 0; i < G.traps.length; i++) {
      var tr = G.traps[i];
      x = tr.x - cam.x; y = tr.y - cam.y;
      if (x < -40 || x > C.VIEW_W + 40 || y < -40 || y > C.VIEW_H + 40) continue;
      g.strokeStyle = tr.armed ? '#d8a03c' : '#777';
      g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x + 8, y); g.stroke();
      if (tr.kind === 'wolftrap') {
        g.fillStyle = tr.armed ? '#d8a03c' : '#777';
        g.font = 'bold 10px sans-serif';
        g.textAlign = 'center';
        g.fillText('W', x, y + 3);
      }
    }
    // Ranger caches: a tin box with a glint.
    for (i = 0; i < G.caches.length; i++) {
      var c = G.caches[i];
      x = c.x - cam.x; y = c.y - cam.y;
      if (x < -40 || x > C.VIEW_W + 40 || y < -40 || y > C.VIEW_H + 40) continue;
      var pulse = 0.6 + Math.sin(performance.now() / 300) * 0.25;
      g.fillStyle = 'rgba(255,220,120,' + pulse.toFixed(2) + ')';
      g.fillRect(x - 10, y - 7, 20, 14);
      g.fillStyle = '#5a4a30';
      g.fillRect(x - 8, y - 5, 16, 10);
      g.fillStyle = '#d8c06a';
      g.fillRect(x - 2, y - 8, 4, 3);
    }
    // Mushroom rings: a circle of pale caps.
    for (i = 0; i < G.mushrooms.length; i++) {
      var m = G.mushrooms[i];
      x = m.x - cam.x; y = m.y - cam.y;
      if (x < -50 || x > C.VIEW_W + 50 || y < -50 || y > C.VIEW_H + 50) continue;
      g.fillStyle = '#e8ddc0';
      for (var k = 0; k < 8; k++) {
        var a = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * 22, y + Math.sin(a) * 22, 4, 0, Math.PI * 2);
        g.fill();
      }
    }
    // The old cabin and the mill, drawn as ruin footprints with labels.
    M.drawRuin(g, G, cam, C.CABIN_POS.x, C.CABIN_POS.y, 'OLD CABIN', G.flags.cabinSearched);
    M.drawRuin(g, G, cam, 2150, 1420, 'OLD MILL', G.flags.millSearched);
    g.restore();
  };

  M.drawRuin = function drawRuin(g, G, cam, wx, wy, label, searched) {
    var x = wx - cam.x, y = wy - cam.y;
    if (x < -120 || x > C.VIEW_W + 120 || y < -120 || y > C.VIEW_H + 120) return;
    g.save();
    g.fillStyle = 'rgba(30,24,18,0.9)';
    g.fillRect(x - 45, y - 30, 90, 60);
    g.strokeStyle = 'rgba(200,170,120,0.5)';
    g.lineWidth = 2;
    g.strokeRect(x - 45, y - 30, 90, 60);
    // Broken roof beams.
    g.strokeStyle = '#4a3a26';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 45, y - 30); g.lineTo(x, y - 48); g.lineTo(x + 45, y - 30); g.stroke();
    if (!searched) {
      var pulse = 0.5 + Math.sin(performance.now() / 400) * 0.3;
      g.fillStyle = 'rgba(255,220,120,' + pulse.toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
    }
    g.font = 'bold 11px sans-serif';
    g.textAlign = 'center';
    var w = g.measureText(label).width + 12;
    g.fillStyle = 'rgba(10,8,6,0.6)';
    g.fillRect(x - w / 2, y + 36, w, 15);
    g.fillStyle = '#e8d6b4';
    g.fillText(label, x, y + 47);
    g.restore();
  };

  // Crows circling overhead, deer, and the bait marker.
  M.drawEvents = function drawEvents(g, G, cam) {
    g.save();
    var i, x, y;
    for (i = 0; i < G.crows.length; i++) {
      var c = G.crows[i];
      x = c.x - cam.x; y = c.y - cam.y;
      if (x < -30 || x > C.VIEW_W + 30 || y < -30 || y > C.VIEW_H + 30) continue;
      var flap = Math.sin(performance.now() / 90 + i) * 4;
      g.strokeStyle = '#0e0c0a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 8, y + flap); g.lineTo(x, y); g.lineTo(x + 8, y + flap);
      g.stroke();
    }
    for (i = 0; i < G.deer.length; i++) {
      var d = G.deer[i];
      if (d.hp <= 0) continue;
      x = d.x - cam.x; y = d.y - cam.y;
      if (x < -40 || x > C.VIEW_W + 40 || y < -40 || y > C.VIEW_H + 40) continue;
      M.drawDeer(g, d, x, y);
    }
    // Wolf bait: a pulsing meat marker.
    if (G.bait && G.bait.t > 0) {
      x = G.bait.x - cam.x; y = G.bait.y - cam.y;
      var bp = 0.5 + Math.sin(performance.now() / 200) * 0.3;
      g.fillStyle = 'rgba(255,90,70,' + bp.toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffd166';
      g.font = 'bold 10px sans-serif';
      g.textAlign = 'center';
      g.fillText('BAIT', x, y - 12);
    }
    // The stray dog: a small brown shape with a white chest, sitting or
    // trotting near the player.
    if (G.strayDog && G.flags.strayFed) {
      var dg = G.strayDog;
      x = dg.x - cam.x; y = dg.y - cam.y;
      if (x > -40 && x < C.VIEW_W + 40 && y > -40 && y < C.VIEW_H + 40) {
        g.save();
        g.translate(x, y);
        g.rotate(dg.facing);
        g.fillStyle = '#7a5a38';
        g.beginPath(); g.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e8dcc4';
        g.beginPath(); g.ellipse(4, 1, 5, 3.5, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#7a5a38';
        g.beginPath(); g.arc(10, 0, 4.5, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(8, -3); g.lineTo(9, -8); g.lineTo(11, -3); g.closePath(); g.fill();
        g.restore();
      }
    }
    // The ember fox: red, white-tipped tail, always moving.
    if (G.fox) {
      var fx = G.fox;
      x = fx.x - cam.x; y = fx.y - cam.y;
      if (x > -40 && x < C.VIEW_W + 40 && y > -40 && y < C.VIEW_H + 40) {
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(fx.ty - fx.y, fx.tx - fx.x));
        g.fillStyle = '#c65a28';
        g.beginPath(); g.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e8dcc4';
        g.beginPath(); g.ellipse(-12, 0, 6, 3, 0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#c65a28';
        g.beginPath(); g.arc(10, 0, 4, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    }
    g.restore();
  };

  M.drawDeer = function drawDeer(g, d, x, y) {
    g.save();
    g.translate(x, y);
    g.rotate(d.facing);
    // Body: warm brown, head low while grazing.
    g.fillStyle = '#8a6a44';
    g.beginPath(); g.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7a5a38';
    g.beginPath(); g.arc(16, d.state === 'graze' ? 4 : 0, 6, 0, Math.PI * 2); g.fill();
    // Antlers on the head.
    g.strokeStyle = '#d8c9a8';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(18, -4); g.lineTo(24, -12); g.moveTo(18, -4); g.lineTo(22, -10); g.stroke();
    g.beginPath(); g.moveTo(18, 4); g.lineTo(24, 12); g.moveTo(18, 4); g.lineTo(22, 10); g.stroke();
    // Legs.
    g.strokeStyle = '#6b4f30';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(-8, -5); g.lineTo(-8, 8); g.moveTo(8, -5); g.lineTo(8, 8); g.stroke();
    g.restore();
  };

  // Depth-sorted pass: trees, rocks, bushes, herbs, rabbits, wolves and
  // the player, painted bottom-to-top by their y so near things overlap
  // far things correctly.
  M.drawDepthSorted = function drawDepthSorted(g, G, cam) {
    var items = [];
    var i;
    for (i = 0; i < G.world.trees.length; i++) {
      var t = G.world.trees[i];
      if (t.hp > 0) items.push({ y: t.y, kind: 'tree', obj: t });
    }
    for (i = 0; i < G.world.rocks.length; i++) {
      var r = G.world.rocks[i];
      if (r.hp > 0) items.push({ y: r.y, kind: 'rock', obj: r });
    }
    for (i = 0; i < G.world.bushes.length; i++) {
      var b = G.world.bushes[i];
      if (b.hp > 0) items.push({ y: b.y, kind: 'bush', obj: b });
    }
    for (i = 0; i < G.world.herbs.length; i++) {
      var h = G.world.herbs[i];
      if (h.hp > 0) items.push({ y: h.y, kind: 'herb', obj: h });
    }
    for (i = 0; i < G.world.flowers.length; i++) {
      items.push({ y: G.world.flowers[i].y, kind: 'flower', obj: G.world.flowers[i] });
    }
    for (i = 0; i < G.rabbits.length; i++) {
      items.push({ y: G.rabbits[i].y, kind: 'rabbit', obj: G.rabbits[i] });
    }
    for (i = 0; i < G.wolves.length; i++) {
      var w = G.wolves[i];
      if (w.state !== 'DEAD') items.push({ y: w.y, kind: 'wolf', obj: w });
    }
    for (i = 0; i < G.spearsThrown.length; i++) {
      items.push({ y: G.spearsThrown[i].y, kind: 'spear', obj: G.spearsThrown[i] });
    }
    items.push({ y: G.player.y, kind: 'player', obj: G.player });
    items.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var x = it.obj.x - cam.x, y = it.obj.y - cam.y;
      if (x < -140 || x > C.VIEW_W + 140 || y < -160 || y > C.VIEW_H + 160) continue;
      if (it.kind === 'tree') M.drawTree(g, it.obj, x, y);
      else if (it.kind === 'rock') M.drawRock(g, it.obj, x, y);
      else if (it.kind === 'bush') M.drawBush(g, it.obj, x, y);
      else if (it.kind === 'herb') M.drawHerb(g, it.obj, x, y);
      else if (it.kind === 'flower') {
        g.fillStyle = it.obj.hue;
        g.beginPath(); g.arc(x, y, it.obj.r, 0, Math.PI * 2); g.fill();
      }
      else if (it.kind === 'rabbit') M.drawRabbit(g, it.obj, x, y);
      else if (it.kind === 'wolf') M.drawWolf(g, G, it.obj, x, y);
      else if (it.kind === 'spear') M.drawSpear(g, it.obj, x, y);
      else if (it.kind === 'player') M.drawPlayer(g, G, it.obj, x, y);
    }
  };

  // A pine: dark green triangles with a burnt variant in charcoal.
  M.drawTree = function drawTree(g, t, x, y) {
    var s = t.scale;
    var sway = Math.sin(performance.now() / 1200 + t.sway) * 2 * s;
    g.save();
    g.translate(x + sway, y);
    // Trunk.
    g.fillStyle = t.kind === 'burnt' ? '#171210' : '#4a3421';
    g.fillRect(-3 * s, -8 * s, 6 * s, 14 * s);
    if (t.kind === 'burnt') {
      // Charred: bare black spikes, no green.
      g.strokeStyle = '#0e0b09';
      g.lineWidth = 2.5 * s;
      g.beginPath(); g.moveTo(0, -8 * s); g.lineTo(-9 * s, -34 * s); g.stroke();
      g.beginPath(); g.moveTo(0, -12 * s); g.lineTo(8 * s, -38 * s); g.stroke();
      g.beginPath(); g.moveTo(0, -18 * s); g.lineTo(-4 * s, -44 * s); g.stroke();
    } else {
      // Living pine: three stacked triangles, dark green, pale tips.
      var greens = ['#1e3a22', '#274a2b', '#2f5a33'];
      for (var i = 0; i < 3; i++) {
        var w = (30 - i * 7) * s, top = (-52 + i * 14) * s, base = (-16 + i * 14) * s;
        g.fillStyle = greens[i];
        g.beginPath();
        g.moveTo(-w / 2, base); g.lineTo(0, top); g.lineTo(w / 2, base);
        g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(220,230,200,0.25)';
      g.beginPath();
      g.moveTo(-4 * s, -52 * s); g.lineTo(0, -60 * s); g.lineTo(4 * s, -52 * s);
      g.closePath(); g.fill();
    }
    g.restore();
  };

  M.drawRock = function drawRock(g, r, x, y) {
    var s = r.scale;
    g.save();
    g.fillStyle = '#6e6a66';
    g.beginPath();
    g.moveTo(x - 16 * s, y + 6 * s);
    g.lineTo(x - 10 * s, y - 12 * s);
    g.lineTo(x + 8 * s, y - 14 * s);
    g.lineTo(x + 16 * s, y + 4 * s);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.beginPath();
    g.moveTo(x - 10 * s, y - 12 * s);
    g.lineTo(x + 8 * s, y - 14 * s);
    g.lineTo(x + 2 * s, y - 4 * s);
    g.closePath();
    g.fill();
    g.restore();
  };

  M.drawBush = function drawBush(g, b, x, y) {
    var s = b.scale;
    g.save();
    g.fillStyle = '#2c4a26';
    g.beginPath(); g.arc(x - 8 * s, y - 2, 10 * s, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 8 * s, y - 2, 10 * s, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, y - 8 * s, 11 * s, 0, Math.PI * 2); g.fill();
    // Berries: dark red dots.
    g.fillStyle = '#a83232';
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2;
      g.beginPath();
      g.arc(x + Math.cos(a) * 9 * s, y - 4 + Math.sin(a) * 5 * s, 2.2 * s, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };

  M.drawHerb = function drawHerb(g, h, x, y) {
    var s = h.scale;
    g.save();
    g.strokeStyle = '#5a7a3a';
    g.lineWidth = 2;
    for (var i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(x + i * 5 * s, y);
      g.quadraticCurveTo(x + i * 7 * s, y - 10 * s, x + i * 9 * s, y - 14 * s);
      g.stroke();
    }
    // Purple wolfsbane flowers.
    g.fillStyle = '#8a6ac9';
    g.beginPath(); g.arc(x - 5 * s, y - 14 * s, 3 * s, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 5 * s, y - 15 * s, 3 * s, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  M.drawRabbit = function drawRabbit(g, r, x, y) {
    g.save();
    g.translate(x, y);
    g.rotate(r.facing);
    g.fillStyle = '#9a8a76';
    g.beginPath(); g.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a7a66';
    g.beginPath(); g.arc(9, 0, 5, 0, Math.PI * 2); g.fill();
    // Ears.
    g.fillStyle = '#9a8a76';
    g.beginPath(); g.ellipse(11, -4, 5, 2, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(11, 4, 5, 2, 0.5, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  // A wolf: grey body, dark back, tail, ears, and a state-coloured eye.
  // The Alpha is bigger, black-furred, with ember eyes.
  M.drawWolf = function drawWolf(g, G, w, x, y) {
    var sc = w.spec.scale || 1;
    g.save();
    g.translate(x, y);
    g.rotate(w.facing);
    var body = w.alpha ? '#17130f' : '#6e6e72';
    var back = w.alpha ? '#0c0a08' : '#55555a';
    // Tail.
    g.strokeStyle = back;
    g.lineWidth = 4 * sc;
    g.beginPath(); g.moveTo(-14 * sc, 0); g.lineTo(-22 * sc, -4 * sc); g.stroke();
    // Body.
    g.fillStyle = body;
    g.beginPath(); g.ellipse(0, 0, 16 * sc, 8 * sc, 0, 0, Math.PI * 2); g.fill();
    // Head.
    g.fillStyle = body;
    g.beginPath(); g.arc(15 * sc, 0, 7 * sc, 0, Math.PI * 2); g.fill();
    // Snout.
    g.fillStyle = back;
    g.beginPath(); g.moveTo(19 * sc, -3 * sc); g.lineTo(26 * sc, 0); g.lineTo(19 * sc, 3 * sc); g.closePath(); g.fill();
    // Ears.
    g.fillStyle = back;
    g.beginPath(); g.moveTo(11 * sc, -5 * sc); g.lineTo(13 * sc, -11 * sc); g.lineTo(16 * sc, -5 * sc); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(15 * sc, -5 * sc); g.lineTo(17 * sc, -11 * sc); g.lineTo(20 * sc, -5 * sc); g.closePath(); g.fill();
    // Legs, mid-stride when moving.
    g.strokeStyle = back;
    g.lineWidth = 2.5 * sc;
    var stride = (w.state === 'ATTACK' || w.state === 'STALK') ? Math.sin(performance.now() / 90) * 3 * sc : 0;
    g.beginPath(); g.moveTo(-8 * sc, 4 * sc); g.lineTo(-8 * sc + stride, 10 * sc); g.stroke();
    g.beginPath(); g.moveTo(8 * sc, 4 * sc); g.lineTo(8 * sc - stride, 10 * sc); g.stroke();
    // Eye: amber normally, red when attacking, ember-orange for the Alpha.
    var eyeCol = w.alpha ? '#ff7a1a' : w.state === 'ATTACK' ? '#ff3b2f' : '#ffb347';
    g.fillStyle = eyeCol;
    g.beginPath(); g.arc(17 * sc, -2 * sc, 1.8 * sc, 0, Math.PI * 2); g.fill();
    g.restore();
    // Name + HP above the wolf, on a dark chip (readable at night).
    if (w.state === 'ATTACK' || w.state === 'STALK' || w.alpha) {
      g.save();
      g.font = 'bold 10px sans-serif';
      g.textAlign = 'center';
      var label = w.name + ' ' + Math.max(0, Math.round(w.hp)) + 'HP';
      var lw = g.measureText(label).width + 10;
      g.fillStyle = 'rgba(10,8,6,0.65)';
      g.fillRect(x - lw / 2, y - 34 * sc - 12, lw, 13);
      g.fillStyle = w.alpha ? '#ffb347' : '#e8d6b4';
      g.fillText(label, x, y - 34 * sc);
      g.restore();
    }
  };

  // The player: a hooded survivor with a cloak, a lantern glow when the
  // torch is lit, and a facing indicator (the axe / spear in hand).
  M.drawPlayer = function drawPlayer(g, G, p, x, y) {
    g.save();
    g.translate(x, y);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2); g.fill();
    g.rotate(p.facing);
    // Cloak: deep green with a warm lining.
    g.fillStyle = '#3d5a3a';
    g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c4229';
    g.beginPath(); g.arc(-3, 2, 9, 0, Math.PI * 2); g.fill();
    // Hood.
    g.fillStyle = '#4a6b45';
    g.beginPath(); g.arc(4, -2, 7, 0, Math.PI * 2); g.fill();
    // Face, in shadow, with a warm glint.
    g.fillStyle = '#d8b48a';
    g.beginPath(); g.arc(7, -2, 4, 0, Math.PI * 2); g.fill();
    // The tool in hand.
    if (p.tool === 'axe') {
      g.strokeStyle = '#6b4a2c';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(8, 4); g.lineTo(18, 10); g.stroke();
      g.fillStyle = '#b8bcc4';
      g.beginPath(); g.arc(19, 11, 4, 0, Math.PI * 2); g.fill();
    } else if (p.tool === 'spear' && p.spears > 0) {
      g.strokeStyle = '#7a5a38';
      g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-6, 8); g.lineTo(22, -4); g.stroke();
      g.fillStyle = '#c9c9c9';
      g.beginPath(); g.moveTo(22, -4); g.lineTo(27, -2); g.lineTo(22, 0); g.closePath(); g.fill();
    } else if (p.tool === 'torch' && p.torchLit) {
      g.fillStyle = 'rgba(255,160,60,0.85)';
      g.beginPath(); g.arc(16, -6, 4, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // Torch glow around the player (capped alpha, warm only).
    if (p.torchLit) {
      var tg = g.createRadialGradient(x, y, 4, x, y, 90);
      tg.addColorStop(0, 'rgba(255,160,60,0.22)');
      tg.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = tg;
      g.fillRect(x - 90, y - 90, 180, 180);
    }
    // HP bar above the player, dark-backed.
    g.save();
    g.fillStyle = 'rgba(10,8,6,0.7)';
    g.fillRect(x - 18, y - 30, 36, 5);
    g.fillStyle = p.hp > 55 ? '#8fce6e' : p.hp > 25 ? '#e8c05a' : '#e85d3d';
    g.fillRect(x - 17, y - 29, 34 * U.clamp(p.hp / p.maxHp, 0, 1), 3);
    g.restore();
  };

  M.drawSpear = function drawSpear(g, s, x, y) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(s.vy, s.vx));
    g.strokeStyle = '#7a5a38';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke();
    g.fillStyle = '#c9c9c9';
    g.beginPath(); g.moveTo(12, 0); g.lineTo(17, -2.5); g.lineTo(17, 2.5); g.closePath(); g.fill();
    g.restore();
  };

  // Wolf vision cones: amber wedges, translucent, only where the wolf
  // can actually see (range shortened by fog and by the player's sneak).
  M.drawVisionCones = function drawVisionCones(g, G, cam) {
    g.save();
    for (var i = 0; i < G.wolves.length; i++) {
      var w = G.wolves[i];
      if (w.state === 'DEAD' || w.state === 'CAUGHT') continue;
      var x = w.x - cam.x, y = w.y - cam.y;
      if (x < -320 || x > C.VIEW_W + 320 || y < -320 || y > C.VIEW_H + 320) continue;
      var vis = C.WEATHER[G.weather.kind].vis;
      var range = w.spec.visionRange * vis * (w.state === 'ATTACK' ? 1 : 0.85);
      var half = w.spec.visionAngle / 2;
      var alpha = w.state === 'ATTACK' ? 0.20 : w.state === 'STALK' ? 0.15 : 0.10;
      var cone = g.createRadialGradient(x, y, 6, x, y, range);
      cone.addColorStop(0, 'rgba(255,180,70,' + alpha + ')');
      cone.addColorStop(1, 'rgba(255,180,70,0)');
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, range, w.facing - half, w.facing + half);
      g.closePath();
      g.fill();
      // Cone edge lines, faint.
      g.strokeStyle = 'rgba(255,180,70,0.18)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(w.facing - half) * range, y + Math.sin(w.facing - half) * range);
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(w.facing + half) * range, y + Math.sin(w.facing + half) * range);
      g.stroke();
    }
    g.restore();
  };

  // Embers, sparks and ash motes drifting through the scene.
  M.drawParticles = function drawParticles(g, G, cam) {
    g.save();
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var x = p.x - cam.x, y = p.y - cam.y;
      if (x < -10 || x > C.VIEW_W + 10 || y < -10 || y > C.VIEW_H + 10) continue;
      var a = U.clamp(1 - p.t / p.life, 0, 1) * 0.8; // capped: never full white
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(x, y, p.size, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // The torch's own light pool, drawn after the darkness so it reads.
  M.drawTorchGlow = function drawTorchGlow(g, G, cam) {
    var p = G.player;
    if (!p.torchLit) return;
    var x = p.x - cam.x, y = p.y - cam.y;
    var tg = g.createRadialGradient(x, y, 4, x, y, 110);
    tg.addColorStop(0, 'rgba(255,170,70,0.20)');
    tg.addColorStop(1, 'rgba(255,170,70,0)');
    g.fillStyle = tg;
    g.fillRect(x - 110, y - 110, 220, 220);
  };

  // Night darkness: a full-screen veil with holes cut where light lives.
  // Darkness is capped at 0.82 alpha, and every light hole is a soft
  // radial gradient — no hard white circles, no blown-out centre.
  M.drawDarkness = function drawDarkness(g, G, cam) {
    var dark = G.dayNight.darkness;
    if (dark <= 0.02) return;
    var off = M._darkCanvas;
    if (!off) {
      off = document.createElement('canvas');
      off.width = C.VIEW_W; off.height = C.VIEW_H;
      M._darkCanvas = off;
    }
    var og = off.getContext('2d');
    og.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
    og.fillStyle = 'rgba(6,8,18,' + dark.toFixed(2) + ')';
    og.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    og.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, radius, strength) {
      var x = wx - cam.x, y = wy - cam.y;
      var grad = og.createRadialGradient(x, y, 4, x, y, radius);
      grad.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      grad.addColorStop(0.7, 'rgba(0,0,0,' + (strength * 0.5) + ')');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      og.fillStyle = grad;
      og.beginPath(); og.arc(x, y, radius, 0, Math.PI * 2); og.fill();
    }
    if (G.fire.lit) hole(G.fire.x, G.fire.y, C.FIRE_LEVELS[G.fire.level].light, 0.96);
    if (G.player.torchLit) hole(G.player.x, G.player.y, 110, 0.85);
    // A faint hole around the player so they are never lost in the dark.
    hole(G.player.x, G.player.y, 70, 0.45);
    og.globalCompositeOperation = 'source-over';
    g.drawImage(off, 0, 0);
  };

  // Sky wash: dusk amber at the top, a dark horizon band, and weather
  // tints. The horizon is deliberately darkened so bright firelight
  // never meets a bright sky in the same frame.
  M.drawSky = function drawSky(g, G, cam) {
    var dark = G.dayNight.darkness;
    var phase = G.dayNight.phase;
    g.save();
    if (phase === 'dusk') {
      var dusk = g.createLinearGradient(0, 0, 0, 120);
      dusk.addColorStop(0, 'rgba(120,50,20,0.20)');
      dusk.addColorStop(1, 'rgba(120,50,20,0)');
      g.fillStyle = dusk;
      g.fillRect(0, 0, C.VIEW_W, 120);
    } else if (phase === 'dawn') {
      var dawn = g.createLinearGradient(0, 0, 0, 120);
      dawn.addColorStop(0, 'rgba(220,140,70,0.16)');
      dawn.addColorStop(1, 'rgba(220,140,70,0)');
      g.fillStyle = dawn;
      g.fillRect(0, 0, C.VIEW_W, 120);
    }
    if (dark > 0.4) {
      // A dark horizon band: keeps the top of the frame grounded at night.
      var band = g.createLinearGradient(0, 0, 0, 90);
      band.addColorStop(0, 'rgba(4,6,14,0.35)');
      band.addColorStop(1, 'rgba(4,6,14,0)');
      g.fillStyle = band;
      g.fillRect(0, 0, C.VIEW_W, 90);
    }
    if (G.weather.kind === 'ashfall') {
      g.fillStyle = 'rgba(120,100,80,0.08)';
      g.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    }
    g.restore();
  };

  // The smoke-bomb cloud: a grey billow that hides the player.
  M.drawSmoke = function drawSmoke(g, G, cam) {
    if (G.smokeT <= 0) return;
    var x = G.smokeX - cam.x, y = G.smokeY - cam.y;
    var t = performance.now() / 1000;
    g.save();
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * Math.PI * 2 + t * 0.2;
      var px = x + Math.cos(a) * 34, py = y + Math.sin(a) * 26;
      var r = 26 + Math.sin(t * 2 + i) * 5;
      g.fillStyle = 'rgba(150,150,150,0.28)';
      g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(140,140,140,0.22)';
    g.beginPath(); g.arc(x, y, 44, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  // Rain and storm: slanted streaks, plus lightning flashes in a storm.
  M.drawRainOverlay = function drawRainOverlay(g, G, cam) {
    var w = G.weather.kind;
    if (w !== 'rain' && w !== 'storm') return;
    var t = performance.now() / 1000;
    g.save();
    var drops = w === 'storm' ? 130 : 70;
    g.strokeStyle = w === 'storm' ? 'rgba(180,200,220,0.35)' : 'rgba(170,190,210,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    for (var i = 0; i < drops; i++) {
      var x = ((i * 97 + t * 340) % (C.VIEW_W + 40)) - 20;
      var y = (i * 53 + t * 520) % (C.VIEW_H + 40) - 20;
      g.moveTo(x, y);
      g.lineTo(x - 6, y + 14);
    }
    g.stroke();
    // Lightning: a brief full-frame flash, capped at 0.18 alpha.
    if (w === 'storm') {
      var cycle = (t % 7);
      if (cycle < 0.12) {
        g.fillStyle = 'rgba(220,230,255,0.18)';
        g.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      }
    }
    g.restore();
  };

  // Floating damage / pickup numbers.
  M.drawFloaters = function drawFloaters(g, G, cam) {
    g.save();
    g.font = 'bold 12px sans-serif';
    g.textAlign = 'center';
    for (var i = 0; i < G.floaters.length; i++) {
      var f = G.floaters[i];
      var a = U.clamp(1 - f.t / 1.1, 0, 1);
      var x = f.x - cam.x, y = f.y - cam.y;
      g.globalAlpha = a;
      g.fillStyle = 'rgba(10,8,6,0.7)';
      var w = g.measureText(f.text).width + 8;
      g.fillRect(x - w / 2, y - 11, w, 14);
      g.fillStyle = f.color;
      g.fillText(f.text, x, y);
    }
    g.restore();
  };

  // The gather progress ring around the player while holding E.
  M.drawGatherRing = function drawGatherRing(g, G, cam) {
    var p = G.player;
    if (!p.gatherTarget || p.gatherT <= 0) return;
    var x = p.x - cam.x, y = p.y - cam.y;
    var frac = U.clamp(p.gatherT / C.GATHER_TIME, 0, 1);
    g.save();
    g.strokeStyle = 'rgba(10,8,6,0.7)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(x, y - 24, 14, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#cfe8a8';
    g.lineWidth = 4;
    g.beginPath(); g.arc(x, y - 24, 14, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); g.stroke();
    g.restore();
  };

  // Fog banks: big soft ellipses that drift across the ground in fog
  // weather, hiding the treeline in patches.
  M.drawFogBanks = function drawFogBanks(g, G, cam) {
    if (G.weather.kind !== 'fog' && G.weather.kind !== 'ashfall') return;
    var t = performance.now() / 1000;
    g.save();
    for (var i = 0; i < 5; i++) {
      var bx = ((i * 340 + t * 12) % (C.VIEW_W + 400)) - 200;
      var by = 90 + i * 110 + Math.sin(t * 0.3 + i * 2) * 24;
      var grad = g.createRadialGradient(bx, by, 10, bx, by, 190);
      grad.addColorStop(0, 'rgba(200,205,210,0.13)');
      grad.addColorStop(1, 'rgba(200,205,210,0)');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(bx, by, 190, 70, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // Cloud shadows: slow dark patches drifting over the ground, giving
  // the map a living sky even though the view is top-down.
  M.drawCloudShadows = function drawCloudShadows(g, G, cam) {
    if (G.dayNight.darkness > 0.6) return; // invisible at night anyway
    var t = performance.now() / 1000;
    g.save();
    for (var i = 0; i < 3; i++) {
      var cx = ((i * 520 + t * 9) % (C.VIEW_W + 600)) - 300;
      var cy = 60 + i * 190 + Math.sin(t * 0.2 + i) * 30;
      var grad = g.createRadialGradient(cx, cy, 10, cx, cy, 260);
      grad.addColorStop(0, 'rgba(8,10,16,0.12)');
      grad.addColorStop(1, 'rgba(8,10,16,0)');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(cx, cy, 260, 120, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // Smoke column above the campfire: grey puffs that rise, drift with
  // the wind, and fade. Drawn after the fire so it reads against the sky.
  M.drawFireSmoke = function drawFireSmoke(g, G, cam) {
    if (!G.fire.lit || G.fire.fuel <= 0) return;
    var x = G.fire.x - cam.x, y = G.fire.y - cam.y;
    if (x < -80 || x > C.VIEW_W + 80 || y < -200 || y > C.VIEW_H + 80) return;
    var t = performance.now() / 1000;
    g.save();
    for (var i = 0; i < 5; i++) {
      var age = ((t * 0.35 + i * 0.2) % 1);
      var sy = y - 30 - age * 90;
      var sx = x + Math.sin(t + i * 1.7) * 6 + age * 22; // wind drift
      var r = 7 + age * 14;
      g.fillStyle = 'rgba(180,175,168,' + (0.20 * (1 - age)).toFixed(2) + ')';
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // Fireflies: tiny green-gold lights that blink in the Hidden Grove at
  // night. Drawn after the darkness so they glow.
  M.drawFireflies = function drawFireflies(g, G, cam) {
    if (G.dayNight.phase !== 'night' && G.dayNight.phase !== 'dusk') return;
    var t = performance.now() / 1000;
    var grove = C.ZONES[8];
    g.save();
    for (var i = 0; i < 12; i++) {
      var fx = grove.x + ((i * 53 + Math.sin(t * 0.4 + i * 2.4) * 26) % grove.w);
      var fy = grove.y + ((i * 71 + Math.cos(t * 0.5 + i * 1.3) * 22) % grove.h);
      var sx = fx - cam.x, sy = fy - cam.y;
      if (sx < -10 || sx > C.VIEW_W + 10 || sy < -10 || sy > C.VIEW_H + 10) continue;
      var blink = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9);
      if (blink < 0.25) continue;
      g.fillStyle = 'rgba(190,255,140,' + (blink * 0.55).toFixed(2) + ')';
      g.beginPath(); g.arc(sx, sy, 2, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // Ashfall motes: grey flakes drifting down in ashfall weather.
  M.drawAshfall = function drawAshfall(g, G, cam) {
    if (G.weather.kind !== 'ashfall') return;
    var t = performance.now() / 1000;
    g.save();
    g.fillStyle = 'rgba(190,180,168,0.5)';
    for (var i = 0; i < 46; i++) {
      var ax = ((i * 173 + t * 18) % (C.VIEW_W + 20)) - 10;
      var ay = ((i * 89 + t * 34) % (C.VIEW_H + 20)) - 10;
      g.beginPath(); g.arc(ax, ay, 1.6, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // Rain splashes: expanding rings where drops hit the ground.
  M.drawRainSplashes = function drawRainSplashes(g, G, cam) {
    var w = G.weather.kind;
    if (w !== 'rain' && w !== 'storm') return;
    var t = performance.now() / 1000;
    g.save();
    g.strokeStyle = 'rgba(170,200,220,0.30)';
    g.lineWidth = 1;
    for (var i = 0; i < 22; i++) {
      var phase = ((t * 0.9 + i * 0.37) % 1);
      var sx = (i * 211) % C.VIEW_W;
      var sy = (i * 137) % C.VIEW_H;
      g.globalAlpha = (1 - phase) * 0.5;
      g.beginPath();
      g.ellipse(sx, sy, 3 + phase * 9, 2 + phase * 4, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  };

  // Footprints: the player's recent trail, fading footprints that mark
  // where they walked. Kept short (24 prints) so the map stays clean.
  M.drawFootprints = function drawFootprints(g, G, cam) {
    if (!G.footprints || G.footprints.length === 0) return;
    g.save();
    for (var i = 0; i < G.footprints.length; i++) {
      var f = G.footprints[i];
      var x = f.x - cam.x, y = f.y - cam.y;
      if (x < -10 || x > C.VIEW_W + 10 || y < -10 || y > C.VIEW_H + 10) continue;
      var age = 1 - f.t / 8;
      g.fillStyle = 'rgba(20,16,12,' + (age * 0.35).toFixed(2) + ')';
      g.beginPath(); g.ellipse(x, y, 3, 4.5, f.a, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // The wolf den: bones in a rough circle, a skull, pup prints in the
  // mud. Drawn on the ground layer so it reads as a place, not a prop.
  M.drawDen = function drawDen(g, G, cam) {
    var x = C.DEN_POS.x - cam.x, y = C.DEN_POS.y - cam.y;
    if (x < -200 || x > C.VIEW_W + 200 || y < -200 || y > C.VIEW_H + 200) return;
    g.save();
    // The den mouth: a dark hollow under the rocks.
    g.fillStyle = 'rgba(8,6,5,0.9)';
    g.beginPath(); g.ellipse(x, y, 46, 26, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a2a1a';
    g.lineWidth = 4;
    g.beginPath(); g.ellipse(x, y, 46, 26, 0, 0, Math.PI * 2); g.stroke();
    // Bones in a rough circle.
    g.strokeStyle = 'rgba(220,210,190,0.75)';
    g.lineWidth = 2;
    for (var i = 0; i < 7; i++) {
      var a = (i / 7) * Math.PI * 2;
      var bx = x + Math.cos(a) * 62, by = y + Math.sin(a) * 40;
      g.beginPath(); g.moveTo(bx - 6, by); g.lineTo(bx + 6, by); g.stroke();
      g.beginPath(); g.arc(bx - 6, by, 2.5, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(bx + 6, by, 2.5, 0, Math.PI * 2); g.stroke();
    }
    // A skull, small and pale, at the den mouth.
    g.fillStyle = 'rgba(225,215,195,0.85)';
    g.beginPath(); g.arc(x + 18, y + 14, 6, 0, Math.PI * 2); g.fill();
    g.fillRect(x + 13, y + 16, 10, 5);
    g.fillStyle = '#0e0c0a';
    g.beginPath(); g.arc(x + 16, y + 13, 1.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 20, y + 13, 1.5, 0, Math.PI * 2); g.fill();
    // Pup prints in the mud.
    g.fillStyle = 'rgba(20,16,12,0.5)';
    for (var p = 0; p < 8; p++) {
      g.beginPath();
      g.ellipse(x - 60 + p * 9, y + 34 + Math.sin(p) * 5, 3, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };

  // The fishing line: from the rod tip to a bobber on the water, with a
  // ripple ring while the line soaks.
  M.drawFishingLine = function drawFishingLine(g, G, cam) {
    var p = G.player;
    if (!p.gear.rod || p.fishT <= 0) return;
    var x = p.x - cam.x, y = p.y - cam.y;
    var bx = x + Math.cos(p.facing) * 46, by = y + Math.sin(p.facing) * 46;
    var t = performance.now() / 1000;
    g.save();
    g.strokeStyle = 'rgba(220,220,220,0.6)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + 10, y - 4); g.lineTo(bx, by); g.stroke();
    // Bobber: red and white, bobbing.
    g.fillStyle = '#e85d3d';
    g.beginPath(); g.arc(bx, by + Math.sin(t * 3) * 2, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(bx, by + Math.sin(t * 3) * 2 - 2, 3, 0, Math.PI * 2); g.fill();
    // Ripple rings while the line soaks.
    var phase = (t % 1.2) / 1.2;
    g.strokeStyle = 'rgba(170,220,240,' + (0.5 * (1 - phase)).toFixed(2) + ')';
    g.beginPath(); g.ellipse(bx, by, 6 + phase * 16, 3 + phase * 7, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
  };

  // Scent trails at night: faint amber wisps drifting from the player
  // toward the nearest wolves — the thing the wolves are following.
  M.drawScentTrail = function drawScentTrail(g, G, cam) {
    if (G.dayNight.phase !== 'night') return;
    var p = G.player;
    var t = performance.now() / 1000;
    g.save();
    G.wolves.forEach(function (w, i) {
      if (w.state === 'DEAD') return;
      var d = U.dist(w.x, w.y, p.x, p.y);
      if (d > 420) return;
      var mx = U.lerp(p.x, w.x, 0.5) - cam.x;
      var my = U.lerp(p.y, w.y, 0.5) - cam.y;
      var a = 0.10 + 0.05 * Math.sin(t * 1.5 + i * 2);
      g.fillStyle = 'rgba(255,180,90,' + a.toFixed(2) + ')';
      g.beginPath(); g.ellipse(mx, my, 16, 7, Math.atan2(w.y - p.y, w.x - p.x), 0, Math.PI * 2); g.fill();
    });
    g.restore();
  };

  // Placement ghost: while the build panel is open, a faint outline
  // shows where a barricade or trap would land in front of the player.
  M.drawBuildGhost = function drawBuildGhost(g, G, cam) {
    if (!window.Ember.HUD.isBuildOpen()) return;
    var p = G.player;
    var gx = p.x + Math.cos(p.facing) * 40 - cam.x;
    var gy = p.y + Math.sin(p.facing) * 40 - cam.y;
    g.save();
    g.strokeStyle = 'rgba(255,210,100,0.55)';
    g.setLineDash([5, 4]);
    g.lineWidth = 2;
    g.strokeRect(gx - 22, gy - 10, 44, 20);
    g.setLineDash([]);
    g.fillStyle = 'rgba(10,8,6,0.6)';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.fillText('BUILD HERE', gx, gy - 14);
    g.restore();
  };

  // A small compass in the canvas corner: north, and a red tick toward
  // the den — the direction a survivor learns to respect.
  M.drawCompass = function drawCompass(g, G, cam) {
    var cx = C.VIEW_W - 34, cy = 30;
    g.save();
    g.fillStyle = 'rgba(10,8,6,0.65)';
    g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(200,170,120,0.6)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.stroke();
    // North needle.
    g.fillStyle = '#e8d6b4';
    g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx - 4, cy + 2); g.lineTo(cx + 4, cy + 2); g.closePath(); g.fill();
    g.fillStyle = '#e85d3d';
    g.beginPath(); g.moveTo(cx, cy + 13); g.lineTo(cx - 4, cy - 2); g.lineTo(cx + 4, cy - 2); g.closePath(); g.fill();
    g.font = 'bold 9px sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#e8d6b4';
    g.fillText('N', cx, cy - 21);
    // Den tick: direction from the player to the den.
    var a = Math.atan2(C.DEN_POS.y - G.player.y, C.DEN_POS.x - G.player.x);
    g.fillStyle = '#ff6b5e';
    g.beginPath();
    g.arc(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 2.5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  // An objective marker: an arrow at the screen edge pointing toward
  // the place the current day's objective needs — the creek on day 2,
  // the shelter site on day 3, the den on day 7. It only shows when the
  // target is off-screen, so it guides without nagging.
  M.drawObjectiveMarker = function drawObjectiveMarker(g, G, cam) {
    var target = null, label = '';
    if (G.day === 2 && !G.flags.drank) {
      target = { x: (C.CREEK.x0 + C.CREEK.x1) / 2, y: (C.CREEK.y0 + C.CREEK.y1) / 2 };
      label = 'CREEK — DRINK';
    } else if (G.day === 3 && !G.flags.shelterBuilt) {
      target = { x: G.shelter.x, y: G.shelter.y };
      label = 'SHELTER SITE';
    } else if (G.day === 7 && !G.flags.alphaDone) {
      target = { x: C.DEN_POS.x, y: C.DEN_POS.y };
      label = 'THE DEN';
    }
    if (!target) return;
    var tx = target.x - cam.x, ty = target.y - cam.y;
    if (tx > 0 && tx < C.VIEW_W && ty > 0 && ty < C.VIEW_H) return; // on screen already
    var cx = C.VIEW_W / 2, cy = C.VIEW_H / 2;
    var a = Math.atan2(ty - cy, tx - cx);
    var ex = cx + Math.cos(a) * (C.VIEW_W / 2 - 40);
    var ey = cy + Math.sin(a) * (C.VIEW_H / 2 - 40);
    g.save();
    g.translate(ex, ey);
    g.rotate(a);
    var pulse = 0.6 + Math.sin(performance.now() / 300) * 0.25;
    g.fillStyle = 'rgba(255,210,100,' + pulse.toFixed(2) + ')';
    g.beginPath();
    g.moveTo(12, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8);
    g.closePath(); g.fill();
    g.rotate(-a);
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    var w = g.measureText(label).width + 12;
    g.fillStyle = 'rgba(10,8,6,0.75)';
    g.fillRect(-w / 2, 12, w, 14);
    g.fillStyle = '#ffd166';
    g.fillText(label, 0, 22);
    g.restore();
  };

  // A day-title splash on the canvas when a new day starts: the day
  // title in big letters, fading over three seconds. Driven by
  // G.dayBannerT, set by Systems.advanceDay.
  M.drawDayBanner = function drawDayBanner(g, G, cam) {
    if (!G.dayBannerT || G.dayBannerT <= 0) return;
    var day = C.DAYS[Math.min(G.day, 7) - 1];
    var a = U.clamp(G.dayBannerT / 3, 0, 1);
    g.save();
    g.globalAlpha = Math.min(1, a * 1.4);
    g.textAlign = 'center';
    g.font = 'bold 34px sans-serif';
    var title = day.title.toUpperCase();
    var w = g.measureText(title).width + 40;
    g.fillStyle = 'rgba(10,8,6,0.72)';
    g.fillRect(C.VIEW_W / 2 - w / 2, 108, w, 46);
    g.fillStyle = '#ffb347';
    g.fillText(title, C.VIEW_W / 2, 140);
    g.font = 'italic 14px sans-serif';
    g.fillStyle = '#e8dcc4';
    g.fillText(day.objective, C.VIEW_W / 2, 172);
    g.restore();
  };

  // A red vignette that pulses at the screen edges while health is
  // critical — the game telling the player to run, not to fight.
  M.drawLowHealthVignette = function drawLowHealthVignette(g, G, cam) {
    var p = G.player;
    if (p.hp > 25 || G.over) return;
    var pulse = 0.18 + 0.10 * Math.sin(performance.now() / 240);
    var grad = g.createRadialGradient(
      C.VIEW_W / 2, C.VIEW_H / 2, C.VIEW_H * 0.35,
      C.VIEW_W / 2, C.VIEW_H / 2, C.VIEW_H * 0.75);
    grad.addColorStop(0, 'rgba(200,30,20,0)');
    grad.addColorStop(1, 'rgba(200,30,20,' + pulse.toFixed(2) + ')');
    g.fillStyle = grad;
    g.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
  };

  // Wet droplets on the "lens" while the survivor is soaked: a few
  // beads that run down the screen. Subtle, and gone when dry.
  M.drawWetDroplets = function drawWetDroplets(g, G, cam) {
    if (!G.wet || G.wet < 30) return;
    var t = performance.now() / 1000;
    g.save();
    g.fillStyle = 'rgba(170,200,220,0.28)';
    for (var i = 0; i < 8; i++) {
      var dx = (i * 173) % C.VIEW_W;
      var dy = ((i * 97 + t * 12) % (C.VIEW_H + 40)) - 20;
      g.beginPath(); g.arc(dx, dy, 2.5 + (i % 3), 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };

  // A lightning flash: a white sheet over the whole frame that decays
  // in a fraction of a second. G._flashT is set by storms and by the
  // staging post-processing; the main loop ages it.
  M.drawLightningFlash = function drawLightningFlash(g, G, cam) {
    if (!G._flashT || G._flashT <= 0) return;
    var a = U.clamp(G._flashT / 0.3, 0, 1) * 0.28;
    g.save();
    g.fillStyle = 'rgba(220,230,255,' + a.toFixed(2) + ')';
    g.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    g.restore();
  };

  // Boot once the DOM is ready.
  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Main = M;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { M.boot(); });
    } else {
      M.boot();
    }
  }
  if (typeof module !== 'undefined') module.exports = M;
})();
