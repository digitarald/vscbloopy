/* GLOWLOOM POND — audio.js
 * Procedural WebAudio: a slow ambient pond pad + reactive pentatonic bells,
 * water ploops, pearl plucks, and a warm dusk swell. No samples, no network.
 * Everything is gentle; a single master gain handles mute and reduced intensity.
 */
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});

  // A soothing pentatonic scale (A minor pentatonic across a couple octaves).
  const SCALE = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.reverb = null;
      this.padGain = null;
      this.muted = false;
      this.started = false;
      this.reduced = false;
      this._lfo = null;
    }

    // Must be called from a user gesture (click/keydown).
    start() {
      if (this.started) {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());

      const master = (this.master = ctx.createGain());
      master.gain.value = this.muted ? 0.0 : 0.9;
      master.connect(ctx.destination);

      // A soft feedback-delay "reverb" bus for tails and space.
      const rev = (this.reverb = ctx.createGain());
      rev.gain.value = 0.5;
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.33;
      const fb = ctx.createGain();
      fb.gain.value = 0.42;
      const revLP = ctx.createBiquadFilter();
      revLP.type = 'lowpass';
      revLP.frequency.value = 2600;
      rev.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(revLP);
      revLP.connect(master);

      this._buildPad();
      this.started = true;
    }

    _buildPad() {
      const ctx = this.ctx;
      const padGain = (this.padGain = ctx.createGain());
      padGain.gain.value = 0.0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      lp.Q.value = 0.6;
      padGain.connect(lp);
      lp.connect(this.master);
      lp.connect(this.reverb);

      // Three detuned voices forming a drifting drone chord.
      const freqs = [110, 164.81, 220]; // A2, E3, A3
      const detunes = [-6, 4, -3];
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 1 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        osc.detune.value = detunes[i];
        const g = ctx.createGain();
        g.gain.value = i === 0 ? 0.5 : 0.3;
        osc.connect(g);
        g.connect(padGain);
        osc.start();
      });

      // Slow filter sweep LFO gives the pad a breathing quality.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();
      this._lfo = lfo;

      // Fade the pad in gently.
      padGain.gain.setValueAtTime(0.0, ctx.currentTime);
      padGain.gain.linearRampToValueAtTime(this.reduced ? 0.10 : 0.16, ctx.currentTime + 6);
    }

    setMuted(m) {
      this.muted = m;
      if (this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.linearRampToValueAtTime(m ? 0.0 : 0.9, now + 0.25);
      }
    }

    setReduced(r) {
      this.reduced = r;
      if (this.padGain) {
        const now = this.ctx.currentTime;
        this.padGain.gain.linearRampToValueAtTime(r ? 0.10 : 0.16, now + 1.5);
      }
    }

    _now() {
      return this.ctx ? this.ctx.currentTime : 0;
    }

    // A bell = a few sine partials with a fast attack / long exp decay.
    bell(freq, { gain = 0.5, decay = 1.8, pan = 0 } = {}) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime;
      const out = ctx.createGain();
      out.gain.value = 1;
      let panner = out;
      if (ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        out.connect(panner);
      }
      panner.connect(this.master);
      panner.connect(this.reverb);

      const partials = [
        { m: 1, g: 1.0 },
        { m: 2.01, g: 0.5 },
        { m: 3.02, g: 0.25 },
        { m: 4.7, g: 0.12 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq * p.m;
        const g = ctx.createGain();
        const peak = gain * p.g;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay * (1 - 0.12 * p.m));
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + decay + 0.1);
      });
    }

    // Loop closure chime — a small arpeggio that climbs with the streak.
    chime(streak = 0, pan = 0) {
      if (!this.ctx || this.muted) return;
      const base = Math.min(SCALE.length - 3, 2 + streak);
      const notes = [SCALE[base], SCALE[base + 2], SCALE[Math.min(SCALE.length - 1, base + 4)]];
      notes.forEach((f, i) => {
        setTimeout(() => this.bell(f, { gain: 0.42, decay: 2.2, pan }), i * 70);
      });
    }

    // Golden / jackpot closure — a brighter shimmer.
    sparkleChime(pan = 0) {
      if (!this.ctx || this.muted) return;
      [0, 2, 4, 6, 5].forEach((step, i) => {
        setTimeout(() => this.bell(SCALE[Math.min(SCALE.length - 1, 4 + step)], { gain: 0.32, decay: 2.6, pan }), i * 60);
      });
    }

    // Soft water "ploop" for feeding.
    ploop(pan = 0) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(520, t0);
      osc.frequency.exponentialRampToValueAtTime(160, t0 + 0.18);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      let node = g;
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        g.connect(p);
        node = p;
      }
      osc.connect(g);
      node.connect(this.master);
      node.connect(this.reverb);
      osc.start(t0);
      osc.stop(t0 + 0.35);
    }

    // Tiny high pluck when the thread grazes a pearl.
    pluck(index = 0, pan = 0) {
      if (!this.ctx || this.muted) return;
      const f = SCALE[(index * 2) % SCALE.length] * 2;
      this.bell(f, { gain: 0.14, decay: 0.9, pan });
    }

    // Recognizable koi "gulp" when a morsel is eaten — a quick down-then-up
    // wet blip with a soft body, distinct from the feed "ploop".
    eat(pan = 0) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(300, t0);
      osc.frequency.exponentialRampToValueAtTime(120, t0 + 0.06); // gulp down
      osc.frequency.exponentialRampToValueAtTime(240, t0 + 0.16); // little pop up
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      let node = g;
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan; g.connect(p); node = p;
      }
      osc.connect(lp); lp.connect(g);
      node.connect(this.master); node.connect(this.reverb);
      osc.start(t0); osc.stop(t0 + 0.26);
    }

    // Rising two-note motif the first time the thread bonds to Bloopy.
    bond(pan = 0) {
      if (!this.ctx || this.muted) return;
      this.bell(SCALE[2], { gain: 0.3, decay: 1.6, pan });
      setTimeout(() => this.bell(SCALE[5], { gain: 0.32, decay: 2.0, pan }), 120);
    }

    // Soft high shimmer cueing that a closure is imminent (prospective loop).
    ready(pan = 0) {
      if (!this.ctx || this.muted) return;
      this.bell(SCALE[SCALE.length - 1] * 2, { gain: 0.06, decay: 0.5, pan });
    }

    // Warm swell as dusk falls at the end of a session.
    dusk() {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime;
      [130.81, 196.0, 261.63, 329.63].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.14, t0 + 1.5 + i * 0.2);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 8);
        osc.connect(g);
        g.connect(this.master);
        g.connect(this.reverb);
        osc.start(t0);
        osc.stop(t0 + 8.2);
      });
    }
  }

  GL.AudioEngine = AudioEngine;
})();
