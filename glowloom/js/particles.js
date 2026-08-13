/* GLOWLOOM POND — particles.js
 * A bounded particle pool with a few expressive styles: sparks, drifting motes,
 * expanding shockwave rings, petals, and rising bubbles. Additive glow.
 * Respects reduced-motion by shrinking spawn counts and calming velocities.
 */
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});
  const U = GL.util;
  const TAU = U.TAU;

  class ParticleSystem {
    constructor(max = 1400) {
      this.max = max;
      this.pool = new Array(max);
      for (let i = 0; i < max; i++) this.pool[i] = this._blank();
      this.count = 0; // active particles occupy [0, count)
      this.reduced = false;
    }

    _blank() {
      return {
        kind: 'spark', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1,
        size: 2, hue: 200, sat: 90, lit: 60, alpha: 1, drag: 0.9,
        grav: 0, spin: 0, rot: 0, ring: 0, ringW: 2, wob: 0, seed: 0,
      };
    }

    setReduced(r) { this.reduced = r; }

    _spawn() {
      if (this.count >= this.max) {
        // Overwrite the oldest-ish slot to keep the flow going under load.
        const i = (Math.random() * this.max) | 0;
        return this.pool[i];
      }
      return this.pool[this.count++];
    }

    // Generic radial burst of sparks.
    burst(x, y, opts = {}) {
      const n = Math.round((opts.count || 18) * (this.reduced ? 0.4 : 1));
      const speed = opts.speed || 160;
      const hue = opts.hue == null ? 200 : opts.hue;
      const hueSpread = opts.hueSpread || 30;
      const life = opts.life || 0.9;
      const size = opts.size || 3;
      for (let i = 0; i < n; i++) {
        const p = this._spawn();
        const a = Math.random() * TAU;
        const sp = speed * (0.3 + Math.random() * 0.9) * (this.reduced ? 0.7 : 1);
        p.kind = 'spark';
        p.x = x; p.y = y;
        p.vx = Math.cos(a) * sp;
        p.vy = Math.sin(a) * sp;
        p.life = p.max = life * (0.6 + Math.random() * 0.8);
        p.size = size * (0.6 + Math.random() * 0.9);
        p.hue = hue + (Math.random() - 0.5) * hueSpread;
        p.sat = opts.sat || 95;
        p.lit = opts.lit || 65;
        p.alpha = 1;
        p.drag = 0.90;
        p.grav = opts.grav || 0;
      }
    }

    // Slow luminous motes that drift and linger (used for ambient life / crystallization).
    motes(x, y, opts = {}) {
      const n = Math.round((opts.count || 10) * (this.reduced ? 0.5 : 1));
      const spread = opts.spread || 40;
      const hue = opts.hue == null ? 180 : opts.hue;
      for (let i = 0; i < n; i++) {
        const p = this._spawn();
        const a = Math.random() * TAU;
        const r = Math.random() * spread;
        p.kind = 'mote';
        p.x = x + Math.cos(a) * r;
        p.y = y + Math.sin(a) * r;
        const sp = (opts.speed || 24) * (0.2 + Math.random());
        p.vx = Math.cos(a) * sp * 0.4;
        p.vy = Math.sin(a) * sp * 0.4 - (opts.rise || 10);
        p.life = p.max = (opts.life || 2.4) * (0.6 + Math.random());
        p.size = (opts.size || 2.4) * (0.6 + Math.random());
        p.hue = hue + (Math.random() - 0.5) * (opts.hueSpread || 40);
        p.sat = opts.sat || 80;
        p.lit = opts.lit || 70;
        p.alpha = 1;
        p.drag = 0.985;
        p.grav = 0;
        p.wob = Math.random() * TAU;
        p.seed = Math.random() * 100;
      }
    }

    // Expanding luminous ring — the loop-closure shockwave.
    shockwave(x, y, opts = {}) {
      const p = this._spawn();
      p.kind = 'ring';
      p.x = x; p.y = y;
      p.vx = 0; p.vy = 0;
      p.life = p.max = opts.life || 0.9;
      p.ring = opts.r0 || 8;
      p.size = opts.rMax || 220;
      p.ringW = opts.width || 5;
      p.hue = opts.hue == null ? 190 : opts.hue;
      p.sat = opts.sat || 90;
      p.lit = opts.lit || 70;
      p.alpha = opts.alpha == null ? 0.9 : opts.alpha;
    }

    // Falling / floating petals for blooms and gentle celebration.
    petals(x, y, opts = {}) {
      const n = Math.round((opts.count || 8) * (this.reduced ? 0.4 : 1));
      const hue = opts.hue == null ? 330 : opts.hue;
      for (let i = 0; i < n; i++) {
        const p = this._spawn();
        const a = Math.random() * TAU;
        const sp = (opts.speed || 60) * (0.3 + Math.random());
        p.kind = 'petal';
        p.x = x; p.y = y;
        p.vx = Math.cos(a) * sp;
        p.vy = Math.sin(a) * sp - 20;
        p.life = p.max = (opts.life || 2.6) * (0.7 + Math.random());
        p.size = (opts.size || 6) * (0.7 + Math.random());
        p.hue = hue + (Math.random() - 0.5) * 40;
        p.sat = 80; p.lit = 72; p.alpha = 1;
        p.drag = 0.97; p.grav = 26;
        p.spin = (Math.random() - 0.5) * 6;
        p.rot = Math.random() * TAU;
      }
    }

    // Rising bubbles for water feel.
    bubbles(x, y, opts = {}) {
      const n = Math.round((opts.count || 5) * (this.reduced ? 0.5 : 1));
      for (let i = 0; i < n; i++) {
        const p = this._spawn();
        p.kind = 'bubble';
        p.x = x + (Math.random() - 0.5) * (opts.spread || 20);
        p.y = y;
        p.vx = (Math.random() - 0.5) * 12;
        p.vy = -(opts.rise || 40) * (0.5 + Math.random());
        p.life = p.max = (opts.life || 1.8) * (0.6 + Math.random());
        p.size = (opts.size || 3) * (0.6 + Math.random());
        p.hue = opts.hue == null ? 190 : opts.hue;
        p.sat = 40; p.lit = 85; p.alpha = 1;
        p.drag = 0.99; p.grav = 0;
        p.wob = Math.random() * TAU;
      }
    }

    update(dt) {
      for (let i = 0; i < this.count; i++) {
        const p = this.pool[i];
        p.life -= dt;
        if (p.life <= 0) {
          // swap-remove with last active
          const last = this.pool[this.count - 1];
          this.pool[this.count - 1] = p;
          this.pool[i] = last;
          this.count--;
          i--;
          continue;
        }
        if (p.kind === 'ring') continue; // rings expand in draw via life ratio
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        if (p.kind === 'mote') {
          p.wob += dt * 2;
          p.x += Math.cos(p.wob + p.seed) * 8 * dt;
        }
        if (p.kind === 'bubble') {
          p.wob += dt * 5;
          p.x += Math.sin(p.wob) * 10 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.spin) p.rot += p.spin * dt;
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.count; i++) {
        const p = this.pool[i];
        const t = p.life / p.max; // 1 -> 0
        if (p.kind === 'ring') {
          const prog = 1 - t;
          const r = U.lerp(p.ring, p.size, U.easeOutCubic(prog));
          const a = p.alpha * t * t;
          ctx.globalAlpha = a;
          ctx.lineWidth = p.ringW * (0.4 + t);
          ctx.strokeStyle = U.hsla(p.hue, p.sat, p.lit, 1);
          ctx.shadowBlur = 24;
          ctx.shadowColor = U.hsla(p.hue, p.sat, p.lit, 0.9);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, TAU);
          ctx.stroke();
          ctx.shadowBlur = 0;
          continue;
        }
        if (p.kind === 'petal') {
          ctx.globalAlpha = t;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = U.hsla(p.hue, p.sat, p.lit, 1);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (p.kind === 'bubble') {
          ctx.globalAlpha = t * 0.5;
          ctx.strokeStyle = U.hsla(p.hue, p.sat, p.lit, 1);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.stroke();
          continue;
        }
        // spark / mote: glowing dot
        const a = p.kind === 'mote' ? t * 0.9 : t;
        ctx.globalAlpha = a;
        const r = p.size * (p.kind === 'mote' ? 0.6 + 0.4 * Math.sin(p.wob) : t);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(0.6, r * 3));
        g.addColorStop(0, U.hsla(p.hue, p.sat, Math.min(92, p.lit + 15), 1));
        g.addColorStop(0.4, U.hsla(p.hue, p.sat, p.lit, 0.8));
        g.addColorStop(1, U.hsla(p.hue, p.sat, p.lit, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, r * 3), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  GL.ParticleSystem = ParticleSystem;
})();
