/* NIGHTSTONE — ns-audio.js  (window.NightstoneAudio)
 * WebAudio, procedural, no samples. The centerpiece is HARMONIC BEATING: two
 * near-unison oscillators sum to an amplitude beat at |f1−f2|. As a press seats,
 * the beat frequency falls toward zero — the wah slows, then locks into one
 * still tone at resonance. That convergence is the "sensuous, not a progress bar"
 * feedback, felt in the ear rather than watched as a fill.
 *
 * Also: detent taps (little mineral catches), a struck-stone strike() for each
 * stamped note, a resonance bloom, and a deliberately awkward lullaby replay.
 * The pet is never touched here.
 */
(function (root) {
  'use strict';

  function NightstoneAudio() {
    this.ctx = null; this.master = null; this.reverb = null;
    this.muted = false; this.reduced = false; this.started = false;
    this.press = null;
  }

  NightstoneAudio.prototype.start = function () {
    if (this.started) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    var ctx = this.ctx = new AC();
    var master = this.master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // A short, dark "specimen room" space via feedback delay.
    var rev = this.reverb = ctx.createGain(); rev.gain.value = 0.4;
    var d = ctx.createDelay(1.2); d.delayTime.value = 0.24;
    var fb = ctx.createGain(); fb.gain.value = 0.38;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    rev.connect(d); d.connect(fb); fb.connect(d); d.connect(lp); lp.connect(master);

    this.started = true;
  };

  NightstoneAudio.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) {
      var now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(m ? 0 : 0.9, now + 0.2);
    }
  };
  NightstoneAudio.prototype.setReduced = function (r) { this.reduced = r; };
  NightstoneAudio.prototype._now = function () { return this.ctx ? this.ctx.currentTime : 0; };

  /* ---- the press: harmonic beating ---------------------------------- */
  NightstoneAudio.prototype.pressStart = function (f0) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx, t = ctx.currentTime;
    this.pressEnd(false, true); // clear any stale press silently
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(this.reduced ? 0.10 : 0.15, t + 0.4);
    var filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = f0 * 5; filt.Q.value = 0.7;
    g.connect(filt); filt.connect(this.master); filt.connect(this.reverb);

    var a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = f0;
    var b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = f0 + 8.5;
    var ag = ctx.createGain(); ag.gain.value = 0.5; a.connect(ag); ag.connect(g);
    var bg = ctx.createGain(); bg.gain.value = 0.5; b.connect(bg); bg.connect(g);

    // A body sub that grows as the press seats (presence, not a meter).
    var sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = f0 / 2;
    var subG = ctx.createGain(); subG.gain.value = 0.0001; sub.connect(subG); subG.connect(g);

    a.start(t); b.start(t); sub.start(t);
    this.press = { f0: f0, g: g, a: a, b: b, sub: sub, subG: subG, filt: filt };
  };

  NightstoneAudio.prototype.pressUpdate = function (beatHz, seat) {
    var p = this.press; if (!p || !this.ctx) return;
    var t = this.ctx.currentTime;
    p.b.frequency.setTargetAtTime(p.f0 + Math.max(0, beatHz), t, 0.03); // beat slows toward 0
    p.subG.gain.setTargetAtTime(0.0001 + seat * 0.09, t, 0.08);
    p.filt.frequency.setTargetAtTime(p.f0 * (4 + seat * 3), t, 0.1);    // opens as it seats
  };

  NightstoneAudio.prototype.pressEnd = function (resonated, silent) {
    var p = this.press; if (!p || !this.ctx) return;
    var t = this.ctx.currentTime;
    var rel = resonated ? 0.9 : 0.28; // resonance rings a touch; early release just lets go
    if (resonated && !silent) {
      // lock: a brief swell to a single still tone before it fades
      p.b.frequency.setTargetAtTime(p.f0, t, 0.02);
      p.g.gain.cancelScheduledValues(t);
      p.g.gain.setValueAtTime(p.g.gain.value, t);
      p.g.gain.exponentialRampToValueAtTime(this.reduced ? 0.12 : 0.2, t + 0.08);
    }
    p.g.gain.exponentialRampToValueAtTime(0.0001, t + rel);
    [p.a, p.b, p.sub].forEach(function (o) { try { o.stop(t + rel + 0.05); } catch (e) {} });
    this.press = null;
  };

  /* ---- detent tap (a mineral catch) --------------------------------- */
  NightstoneAudio.prototype.detent = function () {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.05);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(this.reduced ? 0.05 : 0.09, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(this.master); g.connect(this.reverb);
    o.start(t); o.stop(t + 0.12);
  };

  /* ---- struck stone (one stamped note) ------------------------------ */
  NightstoneAudio.prototype.strike = function (hz, opts) {
    if (!this.ctx || this.muted) return;
    opts = opts || {};
    var ctx = this.ctx, t = ctx.currentTime;
    var out = ctx.createGain(); out.gain.value = 1;
    if (ctx.createStereoPanner && opts.pan != null) {
      var pan = ctx.createStereoPanner(); pan.pan.value = opts.pan; out.connect(pan);
      pan.connect(this.master); pan.connect(this.reverb);
    } else { out.connect(this.master); out.connect(this.reverb); }
    // inharmonic partials give a "struck mineral" rather than a bell
    var partials = [{ m: 1, g: 1.0 }, { m: 2.76, g: 0.34 }, { m: 5.1, g: 0.13 }];
    var decay = opts.decay || 1.3, gain = opts.gain || 0.4;
    partials.forEach(function (pp) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz * pp.m;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * pp.g, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (1 - 0.1 * pp.m));
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + decay + 0.1);
    });
  };

  /* ---- resonance bloom (note locked into the stone) ------------------ */
  NightstoneAudio.prototype.resonance = function (hz, f0) {
    if (!this.ctx || this.muted) return;
    this.strike(hz, { gain: 0.42, decay: 1.8 });
    this.strike(f0, { gain: 0.18, decay: 2.4 });
  };

  /* ---- the awkward lullaby ------------------------------------------ */
  // Deliberately uneven timing: it holds a beat too long, rushes, then trails.
  NightstoneAudio.prototype.playPhrase = function (notesHz, opts) {
    if (!this.ctx || this.muted || !notesHz || !notesHz.length) return;
    opts = opts || {};
    var self = this;
    var durs = [0.52, 0.74, 0.36, 1.15];      // uneasy, unresolved tail
    var gaps = [0.16, 0.30, 0.12, 0.0];
    var t = 0;
    notesHz.forEach(function (hz, i) {
      var when = t * 1000;
      setTimeout(function () {
        self.strike(hz, { gain: 0.4, decay: (durs[i % durs.length] + 0.5) });
        if (opts.onNote) opts.onNote(i, hz);
      }, when);
      t += (durs[i % durs.length] + gaps[i % gaps.length]);
    });
    return Math.round(t * 1000);
  };

  root.NightstoneAudio = NightstoneAudio;
})(typeof window !== 'undefined' ? window : globalThis);
