/* BLOOPY, HOLD THIS! — audio.js
 * Everything is synthesised at runtime with WebAudio. No files, no network.
 * A single persistent "hiss bus" carries all leak noise so 12 leaks cost 1 node.
 */
(function () {
  'use strict';
  var HT = window.HT;

  var A = HT.Audio = {
    ctx: null, master: null, muted: false, started: false, volume: 0.85,
    hissGain: null, hissFilter: null, padGain: null,
    _hissTarget: 0, _hissCur: 0, _tension: 0, _beat: 0, _chord: 0, _ducked: 0
  };

  var CHORDS = [
    [146.83, 220.00, 293.66, 349.23], // Dm-ish, calm night
    [130.81, 196.00, 261.63, 329.63], // C
    [123.47, 185.00, 246.94, 311.13], // B dim-ish, tense
    [110.00, 164.81, 220.00, 277.18]  // A, dawn
  ];

  function makeNoise(ctx, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  A.init = function () {
    if (A.ctx) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    var ctx = A.ctx = new Ctx();
    A.master = ctx.createGain();
    A.master.gain.value = A.muted ? 0 : A.volume;
    A.master.connect(ctx.destination);

    A.noiseBuf = makeNoise(ctx, 2.2);

    // ---- persistent leak hiss bus
    var src = ctx.createBufferSource();
    src.buffer = A.noiseBuf; src.loop = true;
    var bp = A.hissFilter = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8;
    var g = A.hissGain = ctx.createGain(); g.gain.value = 0;
    src.connect(bp); bp.connect(g); g.connect(A.master);
    src.start();

    // ---- room tone: very low filtered noise, always on
    var rsrc = ctx.createBufferSource();
    rsrc.buffer = A.noiseBuf; rsrc.loop = true;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    var rg = ctx.createGain(); rg.gain.value = 0.05;
    rsrc.connect(lp); lp.connect(rg); rg.connect(A.master);
    rsrc.start();

    // ---- pad bus
    A.padGain = ctx.createGain(); A.padGain.gain.value = 0;
    var padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 700;
    A.padFilter = padF;
    A.padGain.connect(padF); padF.connect(A.master);
    A.padVoices = [];
    for (var i = 0; i < 4; i++) {
      var o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = CHORDS[0][i];
      var vg = ctx.createGain(); vg.gain.value = 0.16 / (i + 1);
      o.connect(vg); vg.connect(A.padGain); o.start();
      A.padVoices.push(o);
    }
    A.started = true;
  };

  A.resume = function () {
    A.init();
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : A.volume, A.ctx.currentTime, 0.03);
  };

  function env(node, t0, peak, attack, decay, hold) {
    var g = node.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0001, peak), t0 + attack);
    if (hold) g.setValueAtTime(Math.max(0.0001, peak), t0 + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + (hold || 0) + decay);
  }

  /* Generic tone: freq sweep + gain envelope. */
  A.tone = function (opt) {
    if (!A.ctx || A.muted) return;
    var ctx = A.ctx, t = ctx.currentTime + (opt.delay || 0);
    var o = ctx.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.f0, t);
    if (opt.f1 !== undefined) {
      if (opt.f1 > 0) o.frequency.exponentialRampToValueAtTime(opt.f1, t + (opt.sweep || opt.dur || 0.2));
    }
    var g = ctx.createGain();
    var out = g;
    if (opt.filter) {
      var f = ctx.createBiquadFilter();
      f.type = opt.filter; f.frequency.value = opt.cutoff || 900; f.Q.value = opt.q || 1;
      g.connect(f); out = f;
    }
    o.connect(g);
    out.connect(A.master);
    env(g, t, (opt.gain === undefined ? 0.25 : opt.gain), opt.attack || 0.005, opt.dur || 0.2, opt.hold || 0);
    o.start(t); o.stop(t + (opt.attack || 0.005) + (opt.hold || 0) + (opt.dur || 0.2) + 0.05);
    return o;
  };

  /* Noise burst with a moving filter — splashes, squelches, sprays. */
  A.noise = function (opt) {
    if (!A.ctx || A.muted) return;
    var ctx = A.ctx, t = ctx.currentTime + (opt.delay || 0);
    var s = ctx.createBufferSource(); s.buffer = A.noiseBuf;
    s.playbackRate.value = opt.rate || 1;
    var f = ctx.createBiquadFilter();
    f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(opt.f0 || 900, t);
    if (opt.f1) f.frequency.exponentialRampToValueAtTime(opt.f1, t + (opt.dur || 0.25));
    f.Q.value = opt.q || 1.2;
    var g = ctx.createGain();
    s.connect(f); f.connect(g); g.connect(A.master);
    env(g, t, opt.gain === undefined ? 0.22 : opt.gain, opt.attack || 0.004, opt.dur || 0.25, opt.hold || 0);
    s.start(t); s.stop(t + (opt.dur || 0.25) + (opt.hold || 0) + 0.1);
  };

  /* ---- the actual sound design ------------------------------------- */
  A.bloop = function (p) {              // Bloopy picked up / bounces
    p = p === undefined ? 1 : p;
    A.tone({ type: 'sine', f0: 340 * p, f1: 120 * p, sweep: 0.16, dur: 0.18, gain: 0.3 });
    A.noise({ f0: 1800, f1: 400, dur: 0.09, gain: 0.06 });
  };
  A.squish = function (v) {             // continuous deformation chatter
    A.noise({ filter: 'bandpass', f0: 500 + 900 * v, f1: 220, dur: 0.1, gain: 0.03 + 0.05 * v, q: 3 });
  };
  A.plug = function () {                // Bloopy seats into a leak
    A.tone({ type: 'sine', f0: 180, f1: 62, sweep: 0.12, dur: 0.26, gain: 0.36 });
    A.noise({ f0: 320, f1: 140, dur: 0.2, gain: 0.16, q: 2 });
    A.tone({ type: 'triangle', f0: 520, f1: 220, dur: 0.1, gain: 0.1, delay: 0.02 });
  };
  A.unplug = function (force) {         // the suction release POP
    A.tone({ type: 'sine', f0: 90, f1: 460 + 260 * force, sweep: 0.07, dur: 0.1, gain: 0.3 });
    A.noise({ f0: 700, f1: 2600, dur: 0.14, gain: 0.12 + 0.1 * force, q: 1.4 });
  };
  A.stretch = function (t) {            // rubbery groan while pulling off
    A.tone({ type: 'sawtooth', f0: 70 + 90 * t, f1: 90 + 150 * t, sweep: 0.2, dur: 0.22, gain: 0.035 + 0.05 * t, filter: 'lowpass', cutoff: 500 + 800 * t });
  };
  A.feed = function (i) {               // pellet dropped
    A.tone({ type: 'triangle', f0: 900 + i * 60, f1: 1500 + i * 90, sweep: 0.05, dur: 0.09, gain: 0.13 });
  };
  A.eat = function () {
    A.noise({ f0: 900, f1: 2400, dur: 0.06, gain: 0.09, q: 2 });
    A.tone({ type: 'sine', f0: 620, f1: 980, dur: 0.09, gain: 0.14, delay: 0.03 });
  };
  A.bubbleUp = function () {
    A.tone({ type: 'sine', f0: HT.rand(500, 700), f1: HT.rand(900, 1300), sweep: 0.12, dur: 0.14, gain: 0.08 });
  };
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  A.repair = function (combo) {         // rising arpeggio, taller with combo
    var base = 392;
    var steps = Math.min(3 + combo, 6);
    for (var i = 0; i < steps; i++) {
      var semi = PENTA[Math.min(PENTA.length - 1, i + Math.min(combo, 4))];
      A.tone({ type: 'triangle', f0: base * Math.pow(2, semi / 12), dur: 0.32, gain: 0.16, delay: i * 0.055, attack: 0.006 });
      A.tone({ type: 'sine', f0: base * 2 * Math.pow(2, semi / 12), dur: 0.18, gain: 0.07, delay: i * 0.055 });
    }
  };
  A.crack = function () {               // leak worsens
    A.noise({ filter: 'highpass', f0: 2600, f1: 900, dur: 0.3, gain: 0.2, q: 0.7 });
    A.tone({ type: 'square', f0: 240, f1: 90, sweep: 0.2, dur: 0.3, gain: 0.07, filter: 'lowpass', cutoff: 700 });
  };
  A.groan = function () {               // pipes before a burst
    A.tone({ type: 'sawtooth', f0: 62, f1: 44, sweep: 1.2, dur: 1.4, gain: 0.13, filter: 'lowpass', cutoff: 330, q: 6 });
    A.tone({ type: 'sawtooth', f0: 93, f1: 66, sweep: 1.2, dur: 1.3, gain: 0.06, filter: 'lowpass', cutoff: 420, delay: 0.08 });
  };
  A.newLeak = function () {
    A.noise({ filter: 'highpass', f0: 3200, f1: 1400, dur: 0.22, gain: 0.16 });
    A.tone({ type: 'sine', f0: 1200, f1: 300, sweep: 0.18, dur: 0.2, gain: 0.1 });
  };
  A.splash = function (power) {
    power = HT.clamp(power, 0.1, 1.6);
    A.noise({ filter: 'lowpass', f0: 2600 * power, f1: 260, dur: 0.28 + 0.2 * power, gain: 0.10 * power, q: 0.6 });
    A.noise({ filter: 'bandpass', f0: 3000, f1: 900, dur: 0.16, gain: 0.05 * power, q: 0.8 });
  };
  A.alarm = function () {
    A.tone({ type: 'square', f0: 740, dur: 0.13, gain: 0.09, filter: 'lowpass', cutoff: 1600 });
    A.tone({ type: 'square', f0: 560, dur: 0.16, gain: 0.09, delay: 0.16, filter: 'lowpass', cutoff: 1400 });
  };
  A.ui = function (up) {
    A.tone({ type: 'triangle', f0: up ? 620 : 420, f1: up ? 900 : 300, sweep: 0.05, dur: 0.08, gain: 0.12 });
  };
  A.heart = function () {
    A.tone({ type: 'sine', f0: 880, f1: 1320, sweep: 0.08, dur: 0.16, gain: 0.07 });
  };
  A.secret = function () {
    [0, 4, 7, 12, 16].forEach(function (s, i) {
      A.tone({ type: 'triangle', f0: 523.25 * Math.pow(2, s / 12), dur: 0.5, gain: 0.13, delay: i * 0.07 });
    });
    A.noise({ filter: 'highpass', f0: 4000, f1: 8000, dur: 0.6, gain: 0.05 });
  };
  A.fail = function () {
    A.tone({ type: 'sawtooth', f0: 220, f1: 55, sweep: 1.0, dur: 1.2, gain: 0.18, filter: 'lowpass', cutoff: 800 });
    A.noise({ filter: 'lowpass', f0: 1400, f1: 120, dur: 1.4, gain: 0.14 });
  };
  A.sunrise = function () {
    var ch = [261.63, 329.63, 392.00, 523.25, 659.25];
    ch.forEach(function (f, i) {
      A.tone({ type: 'sine', f0: f, dur: 2.6, gain: 0.13, attack: 0.5, delay: i * 0.16 });
      A.tone({ type: 'triangle', f0: f * 2, dur: 1.8, gain: 0.05, attack: 0.6, delay: i * 0.16 });
    });
  };
  A.duck = function (amount) { A._ducked = Math.max(A._ducked, amount); };

  /* Per-frame: leak hiss level, tension pad, heartbeat pulse. */
  A.update = function (dt, state) {
    if (!A.ctx || !A.started) return;
    var t = A.ctx.currentTime;
    A._hissTarget = state.hiss || 0;
    A._hissCur = HT.approach(A._hissCur, A._hissTarget, 4, dt);
    var duck = 1 - A._ducked;
    A._ducked = Math.max(0, A._ducked - dt * 2.2);
    A.hissGain.gain.setTargetAtTime(A._hissCur * 0.20 * duck, t, 0.05);
    A.hissFilter.frequency.setTargetAtTime(900 + 1500 * HT.clamp(A._hissTarget, 0, 1), t, 0.2);

    var tension = HT.clamp(state.tension || 0, 0, 1);
    A._tension = HT.approach(A._tension, tension, 1.5, dt);
    A.padGain.gain.setTargetAtTime((0.055 + 0.09 * A._tension) * (state.playing ? 1 : 0.35), t, 0.4);
    A.padFilter.frequency.setTargetAtTime(420 + 1500 * A._tension, t, 0.5);

    var want = state.chord || 0;
    if (want !== A._chord) {
      A._chord = want;
      for (var i = 0; i < A.padVoices.length; i++)
        A.padVoices[i].frequency.setTargetAtTime(CHORDS[want][i], t, 1.2);
    }

    if (state.playing) {
      var bpm = 74 + 46 * A._tension;
      A._beat += dt * bpm / 60;
      if (A._beat >= 1) {
        A._beat -= 1;
        A.tone({ type: 'sine', f0: CHORDS[A._chord][0] * 0.5, f1: CHORDS[A._chord][0] * 0.5 * 0.7, sweep: 0.12, dur: 0.16, gain: 0.05 + 0.09 * A._tension });
        if (A._tension > 0.55) A.noise({ filter: 'highpass', f0: 6000, dur: 0.05, gain: 0.02 + 0.03 * A._tension });
      }
    }
  };
})();
