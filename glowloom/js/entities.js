/* GLOWLOOM POND — entities.js
 * The living cast: Bloopy (a spring-following blob companion), the Koi (who gifts
 * the luminous thread when fed), Pearl anchors, Food pellets, the Ribbon (a light
 * thread with self-intersection loop detection), and Habitats (stained-glass shards
 * that crystallize from closed loops). Plus small ambient wonders.
 */
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});
  const U = GL.util;
  const TAU = U.TAU;

  /* ------------------------------------------------------------------ *
   * Bloopy — the affectionate blob you steer. Follows a target with a
   * critically-ish damped spring, squashes with acceleration, blinks and
   * glances toward the koi. Never a cursor: always a creature.
   * ------------------------------------------------------------------ */
  class Bloopy {
    constructor(x, y) {
      this.x = x; this.y = y;
      this.px = x; this.py = y;
      this.vx = 0; this.vy = 0;
      this.r = 26;
      this.face = 0;
      this.squash = 0;      // 0..1 stretch amount
      this.squashDir = 0;
      this.blink = 0;       // 0 open .. 1 closed
      this.blinkTimer = 2 + Math.random() * 3;
      this.gaze = { x: 0, y: 0 };
      this.wobPhase = Math.random() * TAU;
      this.joy = 0;         // brief bump on closures/feeds
      this.hue = 285;
    }

    nudge(joy) { this.joy = Math.min(1.4, this.joy + joy); }

    update(dt, game) {
      const t = game.pointer;
      // Spring toward the steering target.
      const k = 150, damp = 15;
      const ax = (t.x - this.x) * k - this.vx * damp;
      const ay = (t.y - this.y) * k - this.vy * damp;
      this.vx += ax * dt;
      this.vy += ay * dt;
      this.px = this.x; this.py = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 4) this.face = U.angleLerp(this.face, Math.atan2(this.vy, this.vx), 0.2);

      // Squash & stretch from speed.
      const targetSquash = Math.min(0.55, speed / 900);
      this.squash += (targetSquash - this.squash) * Math.min(1, dt * 12);
      this.squashDir = this.face;

      // Wobble & joy decay.
      this.wobPhase += dt * (2.4 + speed * 0.004);
      this.joy *= Math.pow(0.2, dt);

      // Blink.
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blink = 1;
        this.blinkTimer = 2.4 + Math.random() * 3.5;
      }
      this.blink = Math.max(0, this.blink - dt * 8);

      // Gaze: glance toward koi if near-ish, else toward motion.
      const koi = game.fish;
      let gx = this.x + Math.cos(this.face) * 30;
      let gy = this.y + Math.sin(this.face) * 30;
      if (koi) {
        const d = U.dist(this.x, this.y, koi.x, koi.y);
        if (d < 260) { gx = koi.x; gy = koi.y; }
      }
      this.gaze.x += (gx - this.gaze.x) * Math.min(1, dt * 6);
      this.gaze.y += (gy - this.gaze.y) * Math.min(1, dt * 6);

      // Occasional bubble when moving fast (aliveness).
      if (speed > 260 && Math.random() < dt * 6) {
        game.particles.bubbles(this.x, this.y + this.r * 0.4, { count: 1, rise: 34, hue: this.hue });
      }
    }

    draw(ctx, game) {
      const r = this.r * (1 + this.joy * 0.12);
      const s = this.squash;
      const glow = 0.6 + this.joy * 0.5;
      // Aura
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ag = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r * 3.2);
      ag.addColorStop(0, U.hsla(this.hue, 90, 70, 0.35 * glow));
      ag.addColorStop(1, U.hsla(this.hue, 90, 60, 0));
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r * 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Body (wobbly blob, squashed along motion).
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.squashDir);
      ctx.scale(1 + s, 1 - s * 0.7);
      ctx.rotate(-this.squashDir);
      ctx.beginPath();
      const lobes = 8;
      for (let i = 0; i <= lobes; i++) {
        const a = (i / lobes) * TAU;
        const wob = 1 + 0.06 * Math.sin(a * 3 + this.wobPhase) + 0.04 * Math.sin(a * 5 - this.wobPhase * 1.3);
        const rr = r * wob;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.3);
      bg.addColorStop(0, U.hsla(this.hue, 95, 82, 1));
      bg.addColorStop(0.6, U.hsla(this.hue, 90, 66, 1));
      bg.addColorStop(1, U.hsla(this.hue + 12, 85, 48, 1));
      ctx.fillStyle = bg;
      ctx.shadowBlur = 22;
      ctx.shadowColor = U.hsla(this.hue, 95, 65, 0.9);
      ctx.fill();
      ctx.shadowBlur = 0;
      // Rim light
      ctx.lineWidth = 2;
      ctx.strokeStyle = U.hsla(this.hue + 20, 100, 88, 0.6);
      ctx.stroke();
      ctx.restore();

      // Eyes (drawn upright, gaze-tracked).
      this._drawEyes(ctx, r);
    }

    _drawEyes(ctx, r) {
      const perp = this.face + Math.PI / 2;
      const eyeSep = r * 0.42;
      const fwd = r * 0.28;
      const cx = this.x + Math.cos(this.face) * fwd;
      const cy = this.y + Math.sin(this.face) * fwd;
      for (const sgn of [-1, 1]) {
        const ex = cx + Math.cos(perp) * eyeSep * sgn;
        const ey = cy + Math.sin(perp) * eyeSep * sgn;
        const er = r * 0.26;
        // white
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.ellipse(ex, ey, er, er * (1 - this.blink * 0.92), 0, 0, TAU);
        ctx.fill();
        if (this.blink < 0.7) {
          // pupil tracks gaze
          const ga = Math.atan2(this.gaze.y - ey, this.gaze.x - ex);
          const gd = Math.min(er * 0.4, U.dist(ex, ey, this.gaze.x, this.gaze.y) * 0.05);
          const px = ex + Math.cos(ga) * gd;
          const py = ey + Math.sin(ga) * gd;
          ctx.beginPath();
          ctx.fillStyle = '#20143a';
          ctx.arc(px, py, er * 0.5, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.arc(px - er * 0.16, py - er * 0.16, er * 0.16, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Koi — a wandering fish rendered as a follow-the-leader spline. Grows
   * hungry, chases dropped food, and gifts the luminous thread when fed.
   * ------------------------------------------------------------------ */
  class Koi {
    constructor(x, y, hue = 28) {
      this.x = x; this.y = y;
      this.dir = Math.random() * TAU;
      this.speed = 60;
      this.hue = hue;
      this.t = Math.random() * 1000;
      this.segCount = 12;
      this.segLen = 12;
      this.segs = [];
      for (let i = 0; i < this.segCount; i++) this.segs.push({ x, y });
      this.hunger = 0.6;        // 0..1, rises over time
      this.eatFlash = 0;
      this.target = null;       // a Food we chase
      this.mate = null;         // set during a rare duet
      this.wanderCenter = { x, y };
    }

    update(dt, game) {
      this.t += dt;
      this.hunger = Math.min(1, this.hunger + dt * 0.03);
      this.eatFlash = Math.max(0, this.eatFlash - dt * 2);

      // Pick nearest food to chase.
      let food = null, best = Infinity;
      for (const f of game.foods) {
        if (f.eaten) continue;
        const d = U.dist2(this.x, this.y, f.x, f.y);
        if (d < best) { best = d; food = f; }
      }
      this.target = food;

      let desired;
      if (food) {
        desired = U.angleTo(this.x, this.y, food.x, food.y);
        this.speed = U.lerp(this.speed, 150, dt * 3);
      } else if (this.mate) {
        // Gentle circling duet around the midpoint.
        const mx = (this.x + this.mate.x) / 2;
        const my = (this.y + this.mate.y) / 2;
        const orbit = U.angleTo(this.x, this.y, mx, my) + Math.PI * 0.5;
        desired = orbit;
        this.speed = U.lerp(this.speed, 90, dt * 2);
      } else {
        // Smooth wander, biased to stay within a soft margin of the pond.
        const wander = U.fbmSin(this.t * 0.6 + this.hue, 0.7, 1.9, 3.3);
        desired = this.dir + wander * 1.4 * dt * 6;
        const m = 90;
        if (this.x < m) desired = U.angleLerp(desired, 0, 0.1);
        if (this.x > game.width - m) desired = U.angleLerp(desired, Math.PI, 0.1);
        if (this.y < m) desired = U.angleLerp(desired, Math.PI / 2, 0.1);
        if (this.y > game.height - m) desired = U.angleLerp(desired, -Math.PI / 2, 0.1);
        this.speed = U.lerp(this.speed, 66 + (this.hunger) * 26, dt * 2);
      }
      this.dir = U.angleLerp(this.dir, desired, 0.08);

      this.x += Math.cos(this.dir) * this.speed * dt;
      this.y += Math.sin(this.dir) * this.speed * dt;
      this.x = U.clamp(this.x, 40, game.width - 40);
      this.y = U.clamp(this.y, 40, game.height - 40);

      // Body follows head (follow-the-leader).
      this.segs[0].x = this.x; this.segs[0].y = this.y;
      for (let i = 1; i < this.segCount; i++) {
        const a = this.segs[i - 1];
        const b = this.segs[i];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        b.x = a.x + Math.cos(ang) * this.segLen;
        b.y = a.y + Math.sin(ang) * this.segLen;
      }

      // Eat check.
      if (food && best < (this.segLen * 1.6) ** 2) {
        food.eaten = true;
        this.hunger = 0;
        this.eatFlash = 1;
        game.onFishFed(this, food);
      }
    }

    draw(ctx, game) {
      const tailSway = Math.sin(this.t * 7) * 0.5;
      // Body spline.
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        ctx.moveTo(this.segs[0].x, this.segs[0].y);
        for (let i = 1; i < this.segCount - 1; i++) {
          const a = this.segs[i], b = this.segs[i + 1];
          ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
        }
        const widthBase = pass === 0 ? 20 : 13;
        ctx.lineWidth = widthBase;
        if (pass === 0) {
          ctx.strokeStyle = U.hsla(this.hue, 70, 45, 0.5);
          ctx.shadowBlur = 16;
          ctx.shadowColor = U.hsla(this.hue, 90, 60, 0.7);
        } else {
          ctx.strokeStyle = U.hsla(this.hue, 90, 66, 1);
          ctx.shadowBlur = 0;
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Tail fin.
      const tailIdx = this.segCount - 1;
      const tp = this.segs[tailIdx];
      const tp2 = this.segs[tailIdx - 2];
      const tang = Math.atan2(tp.y - tp2.y, tp.x - tp2.x) + tailSway;
      ctx.save();
      ctx.translate(tp.x, tp.y);
      ctx.rotate(tang);
      ctx.fillStyle = U.hsla(this.hue, 85, 62, 0.85);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(18, -14);
      ctx.lineTo(14, 0);
      ctx.lineTo(18, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Head shading + eye.
      const hx = this.segs[0].x, hy = this.segs[0].y;
      const hg = ctx.createRadialGradient(hx, hy, 2, hx, hy, 16);
      hg.addColorStop(0, U.hsla(this.hue + 10, 95, 85, 1));
      hg.addColorStop(1, U.hsla(this.hue, 85, 60, 0));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, 14, 0, TAU);
      ctx.fill();
      const eang = this.dir + Math.PI / 2;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.fillStyle = 'rgba(20,10,30,0.9)';
        ctx.arc(hx + Math.cos(eang) * 5 * sgn + Math.cos(this.dir) * 4,
                hy + Math.sin(eang) * 5 * sgn + Math.sin(this.dir) * 4, 2.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // Hunger cue: a soft blinking heart-spark above the head.
      if (this.hunger > 0.72 && !this.target && game.phase === 'play') {
        const pulse = 0.5 + 0.5 * Math.sin(this.t * 5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 + pulse * 0.4;
        const sx = hx, sy = hy - 26;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12);
        g.addColorStop(0, 'rgba(255,240,200,0.9)');
        g.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, 12, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Pearl — a luminous anchor. Sings and lights when the thread grazes it;
   * enclosing pearls inside a loop adds "anchor complexity" to the score.
   * ------------------------------------------------------------------ */
  class Pearl {
    constructor(x, y, hue, idx) {
      this.x = x; this.y = y;
      this.baseHue = hue;
      this.hue = hue;
      this.idx = idx;
      this.r = 9 + Math.random() * 4;
      this.glow = 0;        // brightens when grazed
      this.phase = Math.random() * TAU;
      this.touchedThisLoop = false;
      this.enclosedCount = 0;
    }

    graze(game) {
      if (this.glow < 0.5) {
        game.audio.pluck(this.idx % 5, U.clamp((this.x / game.width) * 2 - 1, -1, 1));
        game.particles.motes(this.x, this.y, { count: 4, hue: this.hue, spread: 10, life: 1.2, rise: 6 });
      }
      this.glow = 1;
      this.touchedThisLoop = true;
    }

    update(dt) {
      this.glow = Math.max(0, this.glow - dt * 1.4);
      this.phase += dt * 1.5;
    }

    draw(ctx) {
      const pulse = 0.5 + 0.5 * Math.sin(this.phase);
      const R = this.r * (1 + this.glow * 0.5 + pulse * 0.08);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, R * (3 + this.glow * 3));
      halo.addColorStop(0, U.hsla(this.hue, 80, 85, 0.5 + this.glow * 0.4));
      halo.addColorStop(1, U.hsla(this.hue, 80, 70, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(this.x, this.y, R * (3 + this.glow * 3), 0, TAU);
      ctx.fill();
      ctx.restore();

      // Pearl body with a little specular.
      const g = ctx.createRadialGradient(this.x - R * 0.3, this.y - R * 0.3, R * 0.1, this.x, this.y, R);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.5, U.hsla(this.hue, 60, 82, 1));
      g.addColorStop(1, U.hsla(this.hue, 70, 55, 1));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, this.y, R, 0, TAU);
      ctx.fill();
    }
  }

  /* Food pellet — dropped into the pond, ripples, then is eaten by the koi. */
  class Food {
    constructor(x, y, hue) {
      this.x = x; this.y = y;
      this.hue = hue;
      this.eaten = false;
      this.t = 0;
      this.bob = Math.random() * TAU;
    }
    update(dt) { this.t += dt; this.bob += dt * 3; }
    draw(ctx) {
      const y = this.y + Math.sin(this.bob) * 1.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(this.x, y, 0, this.x, y, 10);
      g.addColorStop(0, U.hsla(this.hue, 90, 80, 0.9));
      g.addColorStop(1, U.hsla(this.hue, 90, 70, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, y, 10, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = U.hsla(this.hue, 80, 78, 1);
      ctx.beginPath();
      ctx.arc(this.x, y, 3.4, 0, TAU);
      ctx.fill();
    }
  }

  /* ------------------------------------------------------------------ *
   * Ribbon — the luminous thread trailing Bloopy while bonded. Persists
   * and fades softly (light-painting), and reports when it self-intersects
   * so the game can crystallize the enclosed loop.
   * ------------------------------------------------------------------ */
  class Ribbon {
    constructor() {
      this.pts = [];        // {x,y,age,hue}
      this.maxAge = 3.6;    // seconds a point lingers before fading out
      this.minStep = 5;     // px between samples
      this.active = false;
      this.closeLock = 0;   // lockout after a closure to stop cascades
      this.prospect = null; // {loop, anchor} when a closure is imminent
    }

    reset() { this.pts.length = 0; this.closeLock = 0; this.prospect = null; }

    setActive(a) { this.active = a; }

    // Add a sample at Bloopy's position; returns a loop descriptor or null.
    sample(x, y, hue, game) {
      const pts = this.pts;
      const last = pts[pts.length - 1];
      if (last && U.dist(last.x, last.y, x, y) < this.minStep) return null;
      const np = { x, y, age: 0, hue };
      pts.push(np);

      // Grazing pearls (light them as the thread passes).
      for (const pearl of game.pearls) {
        if (U.dist(x, y, pearl.x, pearl.y) < pearl.r + 16) pearl.graze(game);
      }

      // Briefly after a closure, keep laying thread but don't detect new loops —
      // this prevents the leftover tail from re-closing every frame.
      if (this.closeLock > 0) return null;

      // Self-intersection: test newest segment against earlier ones,
      // skipping the recent neighbourhood and requiring a real loop size.
      const n = pts.length;
      if (n < 8) return null;
      const a = pts[n - 2], b = pts[n - 1];
      let arc = 0;
      for (let i = n - 3; i >= 1; i--) {
        arc += U.dist(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        if (i > n - 5) continue;          // ignore immediate neighbours
        if (arc < 84) continue;           // loop must have real girth
        const hit = U.segIntersect(pts[i - 1], pts[i], a, b);
        if (hit) {
          const loop = [{ x: hit.x, y: hit.y }];
          for (let k = i; k <= n - 2; k++) loop.push({ x: pts[k].x, y: pts[k].y });
          loop.push({ x: hit.x, y: hit.y });
          return { poly: loop, cutFrom: i, hit, head: { x: b.x, y: b.y, hue: b.hue } };
        }
      }
      return null;
    }

    // Called after ANY detected crossing (habitat or discarded sliver): restart
    // the detection buffer from just the crossing point + head so retained
    // history can never cascade repeat crossings. Weaving again requires drawing
    // a genuinely fresh loop — deliberate geometry.
    consumeAfterClosure(hit) {
      const pts = this.pts;
      const head = pts.length ? pts[pts.length - 1] : { x: hit.x, y: hit.y, hue: 0 };
      const hue = head.hue;
      this.pts = [
        { x: hit.x, y: hit.y, age: 0, hue },
        { x: head.x, y: head.y, age: 0, hue },
      ];
      this.closeLock = 0.35;
      this.prospect = null;
    }

    // Look ahead: project the head forward along its heading and see if that
    // probe segment is about to cross an earlier segment (the same test the
    // closure uses). If so a closure is imminent — used to draw an "about to
    // weave" cue and cue a soft ready tone a few frames early.
    _computeProspective() {
      this.prospect = null;
      const pts = this.pts;
      const n = pts.length;
      if (this.closeLock > 0 || n < 8) return;
      const b = pts[n - 1], prev = pts[n - 2];
      let dx = b.x - prev.x, dy = b.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const probeLen = 34; // ~a few frames of lead
      const probe = { x: b.x + (dx / len) * probeLen, y: b.y + (dy / len) * probeLen };
      let arc = 0;
      for (let i = n - 2; i >= 1; i--) {
        arc += U.dist(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        if (i > n - 4) continue;      // ignore immediate neighbours
        if (arc < 84) continue;       // need real girth (matches closure)
        const hit = U.segIntersect(pts[i - 1], pts[i], b, probe);
        if (hit) {
          const loop = [{ x: hit.x, y: hit.y }];
          for (let k = i; k <= n - 1; k++) loop.push({ x: pts[k].x, y: pts[k].y });
          if (loop.length >= 3 && U.polyArea(loop) > 900) {
            this.prospect = { loop, anchor: { x: hit.x, y: hit.y } };
          }
          return;
        }
      }
      // Fallback: the head is hovering near an eligible earlier vertex — a
      // deliberate "about to close" pose that a slow approach makes.
      let arc2 = 0, bestD = Infinity, bestI = -1;
      for (let i = n - 2; i >= 1; i--) {
        arc2 += U.dist(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        if (i > n - 4) continue;
        if (arc2 < 84) continue;
        const d = U.dist(b.x, b.y, pts[i].x, pts[i].y);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      if (bestI >= 0 && bestD < 30) {
        const loop = [];
        for (let k = bestI; k < n; k++) loop.push({ x: pts[k].x, y: pts[k].y });
        if (loop.length >= 3 && U.polyArea(loop) > 900) {
          this.prospect = { loop, anchor: { x: pts[bestI].x, y: pts[bestI].y } };
        }
      }
    }

    update(dt) {
      this.closeLock = Math.max(0, this.closeLock - dt);
      const pts = this.pts;
      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].age += dt;
        if (pts[i].age > this.maxAge) pts.splice(i, 1);
      }
      // Hard cap for safety.
      if (pts.length > 900) pts.splice(0, pts.length - 900);
      this._computeProspective();
    }

    draw(ctx, game) {
      const pts = this.pts;
      if (pts.length < 2) return;
      const warm = game.warmth;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Two passes: soft wide glow then bright core.
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1], p1 = pts[i];
          const fade = 1 - p1.age / this.maxAge;
          if (fade <= 0) continue;
          const near = i / pts.length; // brighter toward the live head
          const w = (pass === 0 ? 12 : 4) * (0.4 + near * 0.9) * (0.5 + warm * 0.7);
          const l = pass === 0 ? 55 : 82;
          const a = (pass === 0 ? 0.10 : 0.5) * fade * (0.5 + warm * 0.7);
          ctx.strokeStyle = U.hsla(p1.hue, 95, l, a);
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      // Prospective closure cue: a faint fill of the loop about to close plus a
      // dashed connector from the head to its closing point — makes the first
      // (and every) weave discoverable and predictable.
      const head = pts[pts.length - 1];
      if (this.prospect) {
        const lp = this.prospect.loop;
        const pulse = game.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(Date.now() * 0.006);
        const hue = head.hue;
        ctx.globalCompositeOperation = 'screen';
        ctx.beginPath();
        ctx.moveTo(lp[0].x, lp[0].y);
        for (let i = 1; i < lp.length; i++) ctx.lineTo(lp[i].x, lp[i].y);
        ctx.closePath();
        ctx.fillStyle = U.hsla(hue, 90, 66, 0.07 + 0.06 * pulse);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.setLineDash([7, 9]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = U.hsla(hue, 95, 84, 0.3 + 0.4 * pulse);
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(this.prospect.anchor.x, this.prospect.anchor.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // A bright bead at the live head.
      const hg = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
      hg.addColorStop(0, U.hsla(head.hue, 100, 92, 0.9 * (0.5 + warm * 0.6)));
      hg.addColorStop(1, U.hsla(head.hue, 100, 70, 0));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 16, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ *
   * Habitat — a stained-glass shard crystallized from a closed loop. The
   * static glass is rendered once to an offscreen canvas (perf); living
   * motes and a shimmer are animated on top so each habitat feels inhabited.
   * ------------------------------------------------------------------ */
  class Habitat {
    constructor(poly, hue, seed, opts = {}) {
      this.poly = poly.map((p) => ({ x: p.x, y: p.y }));
      this.hue = hue;
      this.seed = seed >>> 0;
      this.golden = !!opts.golden;
      this.area = U.polyArea(poly);
      this.centroid = U.centroid(poly);
      this.bb = U.bounds(poly);
      this.age = 0;
      this.pad = 26;
      this.inhabitants = [];
      this.shimmer = Math.random() * TAU;
      this._render();
      this._spawnLife();
    }

    _spawnLife() {
      const r = U.makeRng(this.seed ^ 0x9e3779b9);
      const n = U.clamp(Math.round(this.area / 12000), 1, 4);
      for (let i = 0; i < n; i++) {
        // rejection sample inside polygon
        let x = this.centroid.x, y = this.centroid.y;
        for (let tries = 0; tries < 24; tries++) {
          const rx = r.range(this.bb.minX, this.bb.maxX);
          const ry = r.range(this.bb.minY, this.bb.maxY);
          if (U.pointInPoly(rx, ry, this.poly)) { x = rx; y = ry; break; }
        }
        this.inhabitants.push({
          x, y, hx: x, hy: y,
          t: r.range(0, TAU),
          sp: r.range(0.4, 1.1),
          hue: this.hue + r.range(-30, 30),
          size: r.range(2, 4),
        });
      }
    }

    _render() {
      const bb = this.bb, pad = this.pad;
      const w = Math.max(4, Math.ceil(bb.w + pad * 2));
      const h = Math.max(4, Math.ceil(bb.h + pad * 2));
      const cv = (this.canvas = document.createElement('canvas'));
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      const ox = -bb.minX + pad, oy = -bb.minY + pad;
      const P = this.poly.map((p) => ({ x: p.x + ox, y: p.y + oy }));
      const c = { x: this.centroid.x + ox, y: this.centroid.y + oy };
      const rng = U.makeRng(this.seed);

      const pathPoly = () => {
        g.beginPath();
        g.moveTo(P[0].x, P[0].y);
        for (let i = 1; i < P.length; i++) g.lineTo(P[i].x, P[i].y);
        g.closePath();
      };

      // Base translucent glass fill.
      g.save();
      pathPoly();
      g.clip();
      const rad = Math.max(bb.w, bb.h);
      const base = g.createRadialGradient(c.x, c.y, 2, c.x, c.y, rad);
      const l0 = this.golden ? 72 : 58;
      base.addColorStop(0, U.hsla(this.hue, 90, l0, 0.5));
      base.addColorStop(0.7, U.hsla(this.hue + 8, 85, l0 - 16, 0.4));
      base.addColorStop(1, U.hsla(this.hue - 12, 80, l0 - 26, 0.28));
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);

      // Glass "cells": translucent radial blobs of hue variants (screen blended).
      g.globalCompositeOperation = 'screen';
      const cells = U.clamp(Math.round(this.area / 9000) + 3, 4, 10);
      const seeds = [];
      for (let i = 0; i < cells; i++) {
        let sx = c.x, sy = c.y;
        for (let tries = 0; tries < 20; tries++) {
          const rx = rng.range(pad, w - pad);
          const ry = rng.range(pad, h - pad);
          if (U.pointInPoly(rx - ox, ry - oy, this.poly)) { sx = rx; sy = ry; break; }
        }
        seeds.push({ x: sx, y: sy });
        const cr = rng.range(rad * 0.22, rad * 0.48);
        const ch = this.hue + rng.range(-48, 48);
        const cl = this.golden ? rng.range(62, 76) : rng.range(44, 64);
        const cg = g.createRadialGradient(sx, sy, 1, sx, sy, cr);
        cg.addColorStop(0, U.hsla(ch, 92, cl, 0.42));
        cg.addColorStop(1, U.hsla(ch, 92, cl, 0));
        g.fillStyle = cg;
        g.beginPath();
        g.arc(sx, sy, cr, 0, TAU);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';

      // Leadwork: spokes from centroid to each vertex + a couple chords.
      g.strokeStyle = 'rgba(8,6,20,0.55)';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      for (const v of P) {
        g.beginPath();
        g.moveTo(c.x, c.y);
        g.lineTo(v.x, v.y);
        g.stroke();
      }
      for (let i = 0; i < seeds.length; i++) {
        const a = seeds[i], b = seeds[(i + 1) % seeds.length];
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      g.restore(); // remove clip

      // Outer lead outline with a colored glow.
      g.save();
      pathPoly();
      g.lineJoin = 'round';
      g.shadowBlur = 16;
      g.shadowColor = U.hsla(this.hue, 95, 70, 0.9);
      g.strokeStyle = U.hsla(this.hue, 95, this.golden ? 85 : 72, 0.95);
      g.lineWidth = 3.2;
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(6,4,16,0.7)';
      g.lineWidth = 1.4;
      g.stroke();
      g.restore();

      this.drawX = bb.minX - pad;
      this.drawY = bb.minY - pad;
    }

    update(dt) {
      this.age += dt;
      this.shimmer += dt * 1.2;
      for (const it of this.inhabitants) {
        it.t += dt * it.sp;
        it.x = it.hx + Math.cos(it.t) * 10;
        it.y = it.hy + Math.sin(it.t * 1.3) * 8;
      }
    }

    draw(ctx, game) {
      const pop = U.easeOutCubic(Math.min(1, this.age / 0.6));
      const cx = this.centroid.x, cy = this.centroid.y;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.82 * pop;
      // Birth pop scale.
      const sc = U.lerp(0.7, 1, pop);
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);
      ctx.drawImage(this.canvas, this.drawX, this.drawY);
      ctx.restore();

      // Living motes drifting inside.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const it of this.inhabitants) {
        const tw = 0.5 + 0.5 * Math.sin(this.shimmer * 2 + it.t);
        const g = ctx.createRadialGradient(it.x, it.y, 0, it.x, it.y, it.size * 4);
        g.addColorStop(0, U.hsla(it.hue, 90, 88, 0.8 * pop * (0.4 + tw)));
        g.addColorStop(1, U.hsla(it.hue, 90, 70, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.size * 4, 0, TAU);
        ctx.fill();
      }
      // Golden habitats sparkle a touch extra.
      if (this.golden && !game.reduced) {
        const tw = 0.5 + 0.5 * Math.sin(this.shimmer * 4);
        ctx.globalAlpha = 0.5 * tw;
        ctx.fillStyle = 'rgba(255,240,190,0.7)';
        ctx.beginPath();
        ctx.arc(cx, cy, 3 + tw * 3, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* Ambient wonders (used by rare surprises + the dusk night garden). */
  class Firefly {
    constructor(x, y, hue = 60) {
      this.x = x; this.y = y;
      this.hue = hue;
      this.t = Math.random() * TAU;
      this.sp = 0.5 + Math.random();
      this.blink = Math.random() * TAU;
      this.r = 40 + Math.random() * 60;
      this.cx = x; this.cy = y;
    }
    update(dt) {
      this.t += dt * this.sp;
      this.blink += dt * (2 + Math.random());
      this.x = this.cx + Math.cos(this.t) * this.r;
      this.y = this.cy + Math.sin(this.t * 1.3) * this.r * 0.7;
    }
    draw(ctx) {
      const b = 0.4 + 0.6 * Math.max(0, Math.sin(this.blink));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 12);
      g.addColorStop(0, U.hsla(this.hue, 90, 85, 0.9 * b));
      g.addColorStop(1, U.hsla(this.hue, 90, 70, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 12, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  class ShootingStar {
    constructor(w, h) {
      const fromLeft = Math.random() < 0.5;
      this.x = fromLeft ? -40 : w + 40;
      this.y = 40 + Math.random() * h * 0.4;
      const ang = fromLeft ? U.lerp(0.15, 0.5, Math.random()) : Math.PI - U.lerp(0.15, 0.5, Math.random());
      const sp = 620;
      this.vx = Math.cos(ang) * sp;
      this.vy = Math.sin(ang) * sp;
      this.life = 2.4;
      this.max = 2.4;
      this.trail = [];
      this.hue = 190 + Math.random() * 60;
    }
    update(dt) {
      this.life -= dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 22) this.trail.shift();
    }
    get dead() { return this.life <= 0; }
    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        ctx.strokeStyle = U.hsla(this.hue, 90, 85, a * 0.8);
        ctx.lineWidth = a * 3;
        ctx.beginPath();
        ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 10);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, U.hsla(this.hue, 90, 80, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 10, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  GL.Bloopy = Bloopy;
  GL.Koi = Koi;
  GL.Pearl = Pearl;
  GL.Food = Food;
  GL.Ribbon = Ribbon;
  GL.Habitat = Habitat;
  GL.Firefly = Firefly;
  GL.ShootingStar = ShootingStar;
})();
