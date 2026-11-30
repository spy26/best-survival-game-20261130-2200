// EMBERWOOD VALLEY — audio.js
// Fully procedural WebAudio: no audio files are shipped or fetched.
// A wind loop, a fire crackle loop and a rain loop run as filtered noise;
// everything else is short oscillator / noise bursts. Music is a slow
// detuned pad whose mode follows day, night and storm. All sound is
// created lazily on the first user gesture (browsers block audio before
// one) and every call is guarded so a missing AudioContext never throws.
(function () {
  'use strict';

  var A = {
    ctx: null,
    master: null,
    muted: false,
    musicMode: 'day',
    musicNodes: null,
    loops: {},
    lastCrackle: 0,
    lastStep: 0,
    lastRain: 0,
    started: false
  };

  // ------------------------------------------------------------- lifecycle
  A.setMusicMode = function setMusicMode(mode) {
    if (mode === A.musicMode) return;
    A.musicMode = mode;
    if (A.started) A.startMusic();
  };

  // Create the context on first gesture. Safe to call repeatedly.
  A.ensure = function ensure() {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = A.muted ? 0 : 0.55;
      A.master.connect(A.ctx.destination);
      A.started = true;
      A.startLoops();
      A.startMusic();
    } catch (e) { /* audio is decoration: never break the game */ }
  };

  A.setMuted = function setMuted(m) {
    A.muted = !!m;
    if (A.master && A.ctx) {
      A.master.gain.setTargetAtTime(A.muted ? 0 : 0.55, A.ctx.currentTime, 0.05);
    }
  };

  // The master volume, 0..1, applied to the output gain. Muted stays
  // muted until unmute is called.
  A.setVolume = function setVolume(v) {
    A.volume = U.clamp(v, 0, 1);
    if (A.master && A.ctx) {
      A.master.gain.setTargetAtTime(A.muted ? 0 : A.volume, A.ctx.currentTime, 0.05);
    }
  };

  // Duck the music pad briefly (a banner, a level-up) so the callout
  // lands, then bring it back. The pad is rebuilt on mode change, so
  // ducking only touches the gains that exist right now.
  A.duckMusic = function duckMusic(seconds) {
    if (!A.ctx || !A.musicNodes) return;
    try {
      var t = A.ctx.currentTime;
      A.musicNodes.forEach(function (n) {
        n.gain.gain.setTargetAtTime(0.008, t, 0.05);
        n.gain.gain.setTargetAtTime(0.035, t + (seconds || 1.2), 0.8);
      });
    } catch (e) { /* ignore */ }
  };

  // ----------------------------------------------------------- noise helpers
  // A reusable white-noise buffer; loops filter it into wind / rain / fire.
  A.noiseBuffer = function noiseBuffer(seconds) {
    var ctx = A.ctx;
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  };

  // One short filtered noise burst (crackle, thunder tail, splash).
  A.noiseBurst = function noiseBurst(seconds, vol, freq) {
    if (!A.ctx) return;
    try {
      var src = A.ctx.createBufferSource();
      src.buffer = A.noiseBuffer(seconds);
      var f = A.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = 0.8;
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(vol, A.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, A.ctx.currentTime + seconds);
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start();
      src.stop(A.ctx.currentTime + seconds);
    } catch (e) { /* ignore */ }
  };

  // A looping noise source through a filter, with a gain we can ride.
  A.loopNoise = function loopNoise(filterType, freq, q) {
    var src = A.ctx.createBufferSource();
    src.buffer = A.noiseBuffer(2);
    src.loop = true;
    var f = A.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq; f.Q.value = q || 1;
    var g = A.ctx.createGain();
    g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(A.master);
    src.start();
    return { src: src, filter: f, gain: g };
  };

  // Three permanent loops: wind (lowpass), rain (highpass) and the fire's
  // bed (low bandpass). tick() rides their gains from the game state.
  A.startLoops = function startLoops() {
    if (!A.ctx || A.loops.wind) return;
    try {
      A.loops.wind = A.loopNoise('lowpass', 320, 0.6);
      A.loops.rain = A.loopNoise('highpass', 1400, 0.4);
      A.loops.fire = A.loopNoise('bandpass', 420, 0.9);
      A.loops.wind.gain.value = 0.05;
    } catch (e) { /* ignore */ }
  };

  // ------------------------------------------------------------ per-frame
  // Called from the main loop: wind follows the weather, rain follows the
  // storm, the fire bed follows fuel, and crackles pop at random.
  A.tick = function tick(G, dt) {
    if (!A.ctx || !A.started) return;
    var now = A.ctx.currentTime;
    var w = G.weather.kind;
    var windTarget = w === 'storm' ? 0.16 : w === 'rain' ? 0.10 : w === 'ashfall' ? 0.08 : 0.05;
    var rainTarget = w === 'storm' ? 0.14 : w === 'rain' ? 0.08 : 0;
    var fireTarget = (G.fire.lit && G.fire.fuel > 0) ? 0.05 : 0;
    try {
      if (A.loops.wind) A.loops.wind.gain.setTargetAtTime(windTarget, now, 0.4);
      if (A.loops.rain) A.loops.rain.gain.setTargetAtTime(rainTarget, now, 0.4);
      if (A.loops.fire) A.loops.fire.gain.setTargetAtTime(fireTarget, now, 0.3);
    } catch (e) { /* ignore */ }
    // Fire crackle: random pops, more often when the fire is big.
    A.lastCrackle += dt;
    if (G.fire.lit && G.fire.fuel > 0 && A.lastCrackle > 0.12) {
      A.lastCrackle = 0;
      if (Math.random() < 0.35 + G.fire.level * 0.12) A.crackle(0.05 + Math.random() * 0.1);
    }
    // Rain patter ticks in a storm.
    A.lastRain += dt;
    if (w === 'storm' && A.lastRain > 0.3) {
      A.lastRain = 0;
      A.noiseBurst(0.15, 0.05, 2400 + Math.random() * 1600);
    }
    // A low growl when a wolf is attacking nearby.
    A.lastGrowl = (A.lastGrowl || 0) + dt;
    var nearAttack = G.wolves.some(function (wolf) {
      return wolf.state === 'ATTACK' &&
        Math.hypot(wolf.x - G.player.x, wolf.y - G.player.y) < 260;
    });
    if (nearAttack && A.lastGrowl > 1.6) {
      A.lastGrowl = 0;
      A.growl();
    }
    // A heartbeat when health is critical.
    A.lastBeat = (A.lastBeat || 0) + dt;
    if (G.player.hp > 0 && G.player.hp < 25 && A.lastBeat > 0.9) {
      A.lastBeat = 0;
      A.heartbeat();
    }
  };

  // ------------------------------------------------------------------ tones
  // A single oscillator blip with an optional pitch slide.
  A.blip = function blip(freq, dur, type, vol, slideTo) {
    if (!A.ctx || A.muted) return;
    try {
      var t = A.ctx.currentTime;
      var o = A.ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(A.master);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  };

  A.crackle = function crackle(vol) {
    A.noiseBurst(0.05 + Math.random() * 0.06, vol || 0.08, 1800 + Math.random() * 2400);
  };

  A.footstep = function footstep(sprinting, surface) {
    var now = performance.now();
    if (now - A.lastStep < (sprinting ? 240 : 380)) return;
    A.lastStep = now;
    A.noiseBurst(0.07, sprinting ? 0.07 : 0.045, surface === 'creek' ? 900 : 300);
  };

  // -------------------------------------------------------------------- sfx
  A.chop = function chop() { A.noiseBurst(0.09, 0.16, 700); A.blip(120, 0.08, 'square', 0.06, 60); };
  A.gather = function gather() { A.blip(520, 0.08, 'sine', 0.10, 760); };
  A.pickup = function pickup() { A.blip(660, 0.10, 'sine', 0.12, 990); };
  A.craft = function craft() { A.blip(440, 0.16, 'triangle', 0.14, 880); A.blip(880, 0.2, 'sine', 0.08, 1320); };
  A.build = function build() { A.blip(140, 0.22, 'square', 0.14, 60); A.blip(280, 0.18, 'triangle', 0.10, 140); };
  A.drink = function drink() { A.blip(300, 0.25, 'sine', 0.10, 520); };
  A.splash = function splash() {
    A.noiseBurst(0.25, 0.12, 900);
    A.blip(420, 0.2, 'sine', 0.07, 240);
  };
  A.eat = function eat() { A.blip(240, 0.18, 'sine', 0.10, 180); };
  A.error = function error() { A.blip(160, 0.22, 'sawtooth', 0.10, 110); };
  A.uiClick = function uiClick() { A.blip(740, 0.06, 'sine', 0.08, 740); };
  A.objective = function objective() {
    A.blip(523, 0.14, 'sine', 0.12, 523);
    setTimeout(function () { A.blip(784, 0.2, 'sine', 0.12, 784); }, 120);
  };
  A.levelUp = function levelUp() {
    [523, 659, 784, 1047].forEach(function (f, i) {
      setTimeout(function () { A.blip(f, 0.18, 'triangle', 0.12, f); }, i * 90);
    });
  };
  A.hurt = function hurt() { A.blip(220, 0.25, 'sawtooth', 0.16, 90); };
  A.wolfBite = function wolfBite() { A.blip(90, 0.3, 'sawtooth', 0.2, 50); A.crackle(0.2); };
  A.wolfDie = function wolfDie() { A.blip(300, 0.5, 'sawtooth', 0.12, 60); };
  A.fireLit = function fireLit() {
    A.noiseBurst(0.4, 0.14, 600);
    A.blip(180, 0.4, 'sine', 0.10, 360);
  };
  A.fireOut = function fireOut() { A.blip(200, 0.6, 'sine', 0.12, 60); };
  A.sleep = function sleep() { A.blip(392, 0.5, 'sine', 0.10, 196); };
  A.win = function win() {
    [392, 523, 659, 784, 1047].forEach(function (f, i) {
      setTimeout(function () { A.blip(f, 0.3, 'triangle', 0.12, f); }, i * 130);
    });
  };
  A.lose = function lose() {
    [330, 262, 196, 131].forEach(function (f, i) {
      setTimeout(function () { A.blip(f, 0.4, 'sine', 0.12, f); }, i * 180);
    });
  };

  // A wolf howl: a slow sine slide up and down, quieter with distance.
  A.howl = function howl(distance) {
    if (!A.ctx || A.muted) return;
    var vol = Math.max(0.03, 0.16 - (distance || 0) / 4000);
    try {
      var t = A.ctx.currentTime;
      var o = A.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(320, t);
      o.frequency.linearRampToValueAtTime(520, t + 0.7);
      o.frequency.linearRampToValueAtTime(380, t + 1.4);
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      o.connect(g); g.connect(A.master);
      o.start(t); o.stop(t + 1.6);
    } catch (e) { /* ignore */ }
  };

  A.thunder = function thunder() {
    A.noiseBurst(1.2, 0.25, 120);
    setTimeout(function () { A.noiseBurst(0.8, 0.12, 90); }, 300);
  };
  A.crow = function crow() {
    A.blip(980, 0.09, 'sawtooth', 0.06, 700);
    setTimeout(function () { A.blip(980, 0.09, 'sawtooth', 0.06, 700); }, 130);
  };
  A.smokePuff = function smokePuff() { A.noiseBurst(0.5, 0.10, 500); };
  A.yip = function yip() { A.blip(880, 0.07, 'square', 0.05, 1200); A.blip(1100, 0.06, 'square', 0.04, 900); };
  A.trapSnap = function trapSnap() { A.noiseBurst(0.08, 0.2, 2400); A.blip(180, 0.1, 'square', 0.12, 90); };
  A.catchFish = function catchFish() {
    A.splash();
    setTimeout(function () { A.blip(880, 0.12, 'sine', 0.10, 1320); }, 120);
  };
  A.denHowl = function denHowl(distance) { A.howl(distance); setTimeout(function () { A.howl((distance || 0) + 200); }, 500); };
  A.foxYip = function foxYip() { A.blip(1200, 0.05, 'square', 0.05, 1600); A.blip(1400, 0.05, 'square', 0.04, 1800); };
  A.deerSnort = function deerSnort() { A.noiseBurst(0.2, 0.08, 500); };
  A.gust = function gust() { A.noiseBurst(0.7, 0.12, 300); };
  A.rainBurst = function rainBurst() { A.noiseBurst(0.4, 0.08, 3000); };

  // A low wolf growl: a short sawtooth rumble at 55 Hz with a slow wobble.
  A.growl = function growl() {
    if (!A.ctx || A.muted) return;
    try {
      var t = A.ctx.currentTime;
      var o = A.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(58, t);
      o.frequency.linearRampToValueAtTime(48, t + 0.5);
      var f = A.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 220;
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      o.connect(f); f.connect(g); g.connect(A.master);
      o.start(t); o.stop(t + 0.6);
    } catch (e) { /* ignore */ }
  };

  // Two low thumps, a heartbeat at critical health.
  A.heartbeat = function heartbeat() {
    A.blip(55, 0.12, 'sine', 0.16, 40);
    setTimeout(function () { A.blip(50, 0.1, 'sine', 0.12, 38); }, 160);
  };

  // A wind howl through the dead pines: filtered noise sliding upward.
  A.windHowl = function windHowl() {
    if (!A.ctx || A.muted) return;
    try {
      var t = A.ctx.currentTime;
      var src = A.ctx.createBufferSource();
      src.buffer = A.noiseBuffer(1.4);
      var f = A.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.Q.value = 2.5;
      f.frequency.setValueAtTime(300, t);
      f.frequency.linearRampToValueAtTime(900, t + 0.7);
      f.frequency.linearRampToValueAtTime(380, t + 1.4);
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start(t); src.stop(t + 1.5);
    } catch (e) { /* ignore */ }
  };

  // A fire whoosh when the fire is fed or raised a level.
  A.fireWhoosh = function fireWhoosh() {
    A.noiseBurst(0.5, 0.12, 500);
    A.blip(140, 0.4, 'sine', 0.08, 320);
  };

  // A soft toss sound for bait and thrown spears.
  A.toss = function toss() { A.noiseBurst(0.12, 0.08, 1400); };

  // A short metallic click for traps snapping shut is trapSnap (above);
  // this is the softer click of a snare being set.
  A.snareSet = function snareSet() { A.blip(900, 0.05, 'square', 0.06, 700); };

  // Night ambience: crickets (a fast, quiet trill) and the occasional
  // owl. Called from the main loop's audio tick via A.tickAmbience.
  A.cricket = function cricket() {
    if (!A.ctx || A.muted) return;
    try {
      var t = A.ctx.currentTime;
      for (var i = 0; i < 3; i++) {
        var o = A.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 4200 + Math.random() * 400;
        var g = A.ctx.createGain();
        var start = t + i * 0.07;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.018, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.06);
        o.connect(g); g.connect(A.master);
        o.start(start); o.stop(start + 0.08);
      }
    } catch (e) { /* ignore */ }
  };

  A.owl = function owl() {
    A.blip(340, 0.22, 'sine', 0.07, 300);
    setTimeout(function () { A.blip(300, 0.3, 'sine', 0.06, 260); }, 280);
  };

  // Occasional night sounds, driven by the clock: crickets most nights,
  // an owl once in a while, a wind howl when the weather turns.
  A.tickAmbience = function tickAmbience(G, dt) {
    if (!A.ctx || !A.started) return;
    A._ambT = (A._ambT || 0) + dt;
    if (A._ambT < 9) return;
    A._ambT = 0;
    var phase = G.dayNight.phase;
    if (phase === 'night' || phase === 'dusk') {
      if (Math.random() < 0.6) A.cricket();
      else if (Math.random() < 0.3) A.owl();
    } else if (G.weather.kind === 'ashfall' || G.weather.kind === 'storm') {
      A.windHowl();
    }
  };

  // ------------------------------------------------------------------- music
  // A slow two-oscillator pad. Day is a warm major fifth, night drops to a
  // minor second, storm detunes further and gets louder. Rebuilt on mode
  // change so the old pad never lingers.
  A.startMusic = function startMusic() {
    if (!A.ctx) return;
    try {
      if (A.musicNodes) {
        A.musicNodes.forEach(function (n) {
          try { n.osc.stop(); } catch (e) { /* already stopped */ }
          try { n.gain.disconnect(); } catch (e) { /* ignore */ }
        });
      }
      var mode = A.musicMode;
      var roots = { day: [196, 294], night: [174, 261], storm: [155, 233] };
      var pair = roots[mode] || roots.day;
      var t = A.ctx.currentTime;
      A.musicNodes = pair.map(function (freq, i) {
        var o = A.ctx.createOscillator();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = freq;
        o.detune.value = i === 0 ? 4 : -6;
        var g = A.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(mode === 'storm' ? 0.05 : 0.035, t + 2);
        // A very slow breathing LFO on the pad volume.
        var lfo = A.ctx.createOscillator();
        lfo.frequency.value = 0.07 + i * 0.03;
        var lfoGain = A.ctx.createGain();
        lfoGain.gain.value = 0.012;
        lfo.connect(lfoGain); lfoGain.connect(g.gain);
        o.connect(g); g.connect(A.master);
        o.start(t); lfo.start(t);
        return { osc: o, gain: g, lfo: lfo };
      });
    } catch (e) { /* ignore */ }
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Audio = A;
  }
  if (typeof module !== 'undefined') module.exports = A;
})();
