/* GLOWLOOM POND — game.js
 * The orchestrator: world state, the weaving/closure loop, the (deliberately
 * unusual) scoring, rare emergent surprises, the dusk finale, and the unique
 * collectible night garden. Owns update() and draw(); main.js wires input & DOM.
 */
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});
  const U = GL.util;
  const TAU = U.TAU;
  const GOLDEN_ANGLE = 137.507764;

  class Game {
    constructor(canvas, ctx, opts = {}) {
      this.canvas = canvas;
      this.ctx = ctx;
      this.audio = opts.audio || new GL.AudioEngine();
      this.hooks = opts.hooks || {};
      this.width = canvas.clientWidth || window.innerWidth;
      this.height = canvas.clientHeight || window.innerHeight;
      this.reduced = false;

      this.particles = new GL.ParticleSystem(this.reduced ? 800 : 1600);
      this.duration = 90;

      // Steering target for Bloopy (kept even before entities exist).
      this.pointer = { x: this.width / 2, y: this.height / 2 };

      this.shakeX = 0; this.shakeY = 0; this.shakeMag = 0;
      this.bgT = 0;
      this.phase = 'idle'; // idle -> play -> dusk -> frozen
      this.newGarden();
    }

    resize(w, h) {
      this.width = w; this.height = h;
      if (this.pointer.x > w) this.pointer.x = w / 2;
      if (this.pointer.y > h) this.pointer.y = h / 2;
    }

    setReduced(r) {
      this.reduced = r;
      this.particles.setReduced(r);
      if (this.audio) this.audio.setReduced(r);
    }

    /* -------------------------------------------------------------- */
    newGarden(seed) {
      this.seed = (seed == null ? (Date.now() ^ (Math.random() * 1e9)) : seed) >>> 0;
      this.rng = U.makeRng(this.seed);
      const rng = this.rng;

      this.hue = rng.range(0, 360);
      this.warmth = 0;
      this.bonded = false;

      this.bloopy = new GL.Bloopy(this.width / 2, this.height / 2);
      this.bloopy.hue = U.hueWrap(this.hue + 220);
      this.pointer.x = this.width / 2;
      this.pointer.y = this.height / 2;

      this.fish = new GL.Koi(this.width * 0.5, this.height * 0.35, U.hueWrap(this.hue + 40));
      this.extraKoi = [];
      this.foods = [];
      this.ribbon = new GL.Ribbon();
      this.habitats = [];
      this.pearls = this._placePearls();
      this.fireflies = [];
      this.shootingStars = [];
      this.fx = []; // transient surprise overlays

      this.timer = this.duration;
      this.duskT = 0;
      this.nightT = 0;
      this.timerArmed = false;    // countdown frozen until first successful weave
      this.firstClosureDone = false;
      this.endBeatShown = false;  // brief unobstructed viewing beat before the modal
      this._prospectPrev = false;
      this._readyCd = 0;

      this.score = 0;
      this.streak = 0;
      this.streakTimer = 0;
      this.streakWindow = 6.5;
      this.lastClosure = -99;

      // Stats for the collectible.
      this.stats = {
        habitats: 0, totalArea: 0, peakStreak: 0, feeds: 0,
        pearlsBonded: new Set(), surprises: 0, golden: 0, overlaps: 0,
      };

      this.surpriseCooldown = 6;
      this.feedCooldown = 0;
      this.hintState = 'feed';
      this._setHint('Tap the water to feed the koi — the clock waits until your first woven habitat.');
      this.phase = 'idle';
      this._pushHUD();
    }

    begin() {
      if (this.phase === 'play') return;
      this.phase = 'play';
      this.timer = this.duration;
      this._announce('The pond stirs. Guide Bloopy and befriend the koi.');
    }

    _placePearls() {
      const rng = this.rng;
      const pearls = [];
      const count = rng.int(9, 13);
      const margin = 90;
      const cx = this.width / 2, cy = this.height / 2;
      let guard = 0;
      while (pearls.length < count && guard < 2000) {
        guard++;
        const x = rng.range(margin, this.width - margin);
        const y = rng.range(margin, this.height - margin);
        if (U.dist(x, y, cx, cy) < 90) continue; // keep the spawn clear
        let ok = true;
        for (const p of pearls) {
          if (U.dist(x, y, p.x, p.y) < 96) { ok = false; break; }
        }
        if (!ok) continue;
        const hue = U.hueWrap(this.hue + pearls.length * GOLDEN_ANGLE);
        pearls.push(new GL.Pearl(x, y, hue, pearls.length));
      }
      return pearls;
    }

    /* -------------------------------------------------------------- *
     * Input entry points (called from main.js)
     * -------------------------------------------------------------- */
    setPointer(x, y) {
      this.pointer.x = U.clamp(x, 0, this.width);
      this.pointer.y = U.clamp(y, 0, this.height);
    }

    dropFood(x, y) {
      if (this.phase !== 'play') return;
      if (this.feedCooldown > 0) return;
      this.feedCooldown = 0.18;
      x = U.clamp(x, 20, this.width - 20);
      y = U.clamp(y, 20, this.height - 20);
      const f = new GL.Food(x, y, U.hueWrap(this.hue + 60));
      this.foods.push(f);
      if (this.foods.length > 6) this.foods.shift();
      this.audio.ploop(U.clamp((x / this.width) * 2 - 1, -1, 1));
      this.particles.bubbles(x, y, { count: 5, spread: 14, rise: 40, hue: f.hue });
      this.particles.shockwave(x, y, { r0: 3, rMax: 34, width: 2, life: 0.7, hue: f.hue, alpha: 0.5 });
    }

    // Convenience for keyboard feeding: toss a morsel ahead of the koi.
    feedTowardKoi() {
      const f = this.fish;
      const ahead = 40;
      this.dropFood(f.x + Math.cos(f.dir) * ahead, f.y + Math.sin(f.dir) * ahead);
    }

    /* -------------------------------------------------------------- *
     * Fish-fed → bond + warmth + fresh hue
     * -------------------------------------------------------------- */
    onFishFed(fish, food) {
      const first = !this.bonded;
      this.bonded = true;
      this.ribbon.setActive(true);
      this.warmth = 1;
      this.stats.feeds++;
      // A fresh, guaranteed-distinct hue for the next habitats.
      this.hue = U.hueWrap(this.hue + GOLDEN_ANGLE);
      this.bloopy.hue = U.hueWrap(this.hue + 220);
      this.bloopy.nudge(0.8);
      fish.hue = U.hueWrap(this.hue + 40);

      const pan = U.clamp((fish.x / this.width) * 2 - 1, -1, 1);
      this.audio.eat(pan);            // recognizable koi "gulp" motif
      if (first) this.audio.bond(pan); // rising bond motif on the very first feed
      this.particles.burst(fish.x, fish.y, { count: 20, hue: fish.hue, speed: 120, life: 0.9 });
      this.particles.motes(fish.x, fish.y, { count: 10, hue: this.hue, spread: 20, rise: 8 });
      // Thread of light shoots from koi to Bloopy.
      this._threadFlash(fish.x, fish.y, this.bloopy.x, this.bloopy.y, this.hue);

      if (first) {
        this._announce('You fed the koi. A luminous thread bonds to Bloopy — begin to weave.');
        this.hintState = 'weave';
        this._setHint('Loop Bloopy around the pearls; cross the thread to crystallize a habitat.');
      } else {
        this._announce('The koi glows. Warmth floods the thread.');
      }
      this._maybeSurprise('feed');
      this._pushHUD();
    }

    _threadFlash(x0, y0, x1, y1, hue) {
      const steps = this.reduced ? 6 : 14;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        this.particles.motes(U.lerp(x0, x1, t), U.lerp(y0, y1, t), {
          count: 1, hue, spread: 4, life: 0.7, rise: 0, speed: 6,
        });
      }
    }

    /* -------------------------------------------------------------- *
     * Loop closure → crystallize + scoring (the interesting bit)
     * -------------------------------------------------------------- */
    _crystallize(desc) {
      const poly = desc.poly;
      const area = U.polyArea(poly);
      if (area < 1100) { this.ribbon.consumeAfterClosure(desc.hit); return; } // ignore slivers
      const c = U.centroid(poly);

      // Enclosed pearls → anchor complexity.
      let enclosed = 0;
      const enclosedIdx = [];
      for (const p of this.pearls) {
        if (U.pointInPoly(p.x, p.y, poly)) {
          enclosed++; enclosedIdx.push(p.idx);
          this.stats.pearlsBonded.add(p.idx);
          p.enclosedCount++;
          this.particles.motes(p.x, p.y, { count: 6, hue: p.hue, spread: 8, rise: 6 });
        }
      }

      // Colour overlap with existing habitats (Monte Carlo estimate) + harmony.
      const overlap = this._estimateOverlap(poly);
      const overlapFrac = overlap.frac;
      const harmonic = overlap.harmonic;

      // Streak: closures in quick succession build a multiplier.
      const now = this.timeElapsed();
      if (now - this.lastClosure < this.streakWindow) this.streak++;
      else this.streak = 1;
      this.lastClosure = now;
      this.streakTimer = this.streakWindow;
      this.stats.peakStreak = Math.max(this.stats.peakStreak, this.streak);

      // Rare golden loop (jackpot). More likely on long streaks / high warmth.
      const goldenChance = 0.03 + this.streak * 0.01 + this.warmth * 0.02;
      const golden = this.rng.chance(goldenChance);

      const hue = this.hue;

      // --- Scoring model -------------------------------------------------
      // Diminishing-returns area (sqrt): many tender loops beat one huge one.
      const areaScore = Math.sqrt(area) * 1.15;
      // Super-linear reward for enclosing more anchors → complexity.
      const anchorScore = enclosed > 0 ? Math.pow(enclosed, 1.5) * 22 : 0;
      // A "lullaby" bonus: tiny, intimate loops around a single pearl are cherished.
      const lullaby = (area < 4200 && enclosed >= 1 && enclosed <= 1) ? 55 : 0;
      // Overlap rewards layered stained glass; harmony rewards colour theory.
      const overlapScore = overlapFrac * 140;
      const harmonyScore = harmonic ? overlapFrac * 90 + 24 : 0;

      const streakMult = 1 + Math.min(2.2, (this.streak - 1) * 0.35);
      const warmthMult = 0.8 + this.warmth * 0.55; // affection makes richer glass
      const goldenMult = golden ? 3 : 1;

      let gained = (areaScore + anchorScore + lullaby + overlapScore + harmonyScore) * streakMult * warmthMult * goldenMult;
      gained = Math.round(gained);
      this.score += gained;

      // Record.
      this.stats.habitats++;
      this.stats.totalArea += area;
      if (golden) this.stats.golden++;
      if (overlapFrac > 0.04) this.stats.overlaps++;

      // Create the habitat shard.
      const habitatSeed = (this.seed ^ (Math.round(c.x) * 73856093) ^ (Math.round(c.y) * 19349663) ^ (this.stats.habitats * 83492791)) >>> 0;
      const hab = new GL.Habitat(poly, hue, habitatSeed, { golden });
      this.habitats.push(hab);
      if (this.habitats.length > 60) this.habitats.shift();

      // Feedback: shockwave, sparks, chime, shake, nudge.
      const pan = U.clamp((c.x / this.width) * 2 - 1, -1, 1);
      this.particles.shockwave(c.x, c.y, {
        r0: 8, rMax: Math.min(320, 60 + Math.sqrt(area) * 1.4),
        width: golden ? 8 : 5, life: golden ? 1.2 : 0.9,
        hue, alpha: 0.9,
      });
      this.particles.burst(c.x, c.y, {
        count: golden ? 46 : 26, hue, hueSpread: 60,
        speed: golden ? 240 : 170, life: 1.1, size: golden ? 4 : 3,
      });
      this.particles.motes(c.x, c.y, { count: 12, hue, spread: 40, rise: 12, life: 2.4 });
      if (golden) {
        this.audio.sparkleChime(pan);
        this.particles.petals(c.x, c.y, { count: 14, hue, speed: 90, life: 2.6 });
      } else {
        this.audio.chime(this.streak - 1, pan);
      }
      this._shake(golden ? 10 : Math.min(8, 3 + Math.sqrt(area) * 0.02));
      this.bloopy.nudge(golden ? 1.3 : 0.7);

      // Announce (screen-reader summary) + a queued toast with a concise,
      // readable score breakdown so components are never erased.
      let msg = `Habitat woven +${gained}`;
      const bits = [];
      if (enclosed > 0) bits.push(`${enclosed} pearl${enclosed > 1 ? 's' : ''}`);
      if (this.streak > 1) bits.push(`streak ×${this.streak}`);
      if (harmonic) bits.push('colours harmonize');
      if (lullaby) bits.push('a lullaby');
      if (golden) bits.push('★ GOLDEN');
      if (bits.length) msg += ' — ' + bits.join(', ');
      this._announce(msg);

      const breakdown = [];
      breakdown.push({ label: 'area', val: '+' + Math.round(areaScore) });
      if (enclosed > 0) breakdown.push({ label: enclosed > 1 ? `${enclosed} pearls` : '1 pearl', val: '+' + Math.round(anchorScore) });
      if (overlapScore > 0.5) breakdown.push({ label: `overlap ${Math.round(overlapFrac * 100)}%`, val: '+' + Math.round(overlapScore) });
      if (harmonyScore > 0) breakdown.push({ label: 'harmony', val: '+' + Math.round(harmonyScore) });
      if (lullaby) breakdown.push({ label: 'lullaby', val: '+' + lullaby });
      if (this.streak > 1) breakdown.push({ label: 'streak', val: '×' + streakMult.toFixed(1) });
      breakdown.push({ label: 'warmth', val: '×' + warmthMult.toFixed(2) });
      if (golden) breakdown.push({ label: 'GOLDEN', val: '×3' });
      this._toast(`Habitat +${gained}`, {
        color: golden ? '#ffe9a8' : U.hsl(hue, 90, 80),
        breakdown, kind: 'closure',
      });

      if (golden) this.stats.surprises++;
      this._maybeSurprise('closure');

      this.ribbon.consumeAfterClosure(desc.hit);

      // The timed run only truly begins once the player has bonded AND woven
      // their first habitat — learning never eats the clock.
      if (!this.firstClosureDone) {
        this.firstClosureDone = true;
        this.timerArmed = true;
        this.timer = this.duration;
        this._announce(`First habitat woven! The night now begins — about ${this.duration} seconds to weave.`);
        this._toast(`the night begins · ${this.duration}s`, { color: '#bfe0ff' });
      }

      if (this.hintState === 'weave') { this.hintState = 'free'; this._setHint(''); }
      this._pushHUD();
    }

    // Monte-Carlo overlap fraction with existing habitats, plus a harmony flag.
    _estimateOverlap(poly) {
      const bb = U.bounds(poly);
      const existing = this.habitats.filter((h) =>
        !(h.bb.maxX < bb.minX || h.bb.minX > bb.maxX || h.bb.maxY < bb.minY || h.bb.minY > bb.maxY));
      if (!existing.length) return { frac: 0, harmonic: false };
      const SAMPLES = 46;
      let inNew = 0, overlapped = 0;
      let harmonicHits = 0;
      for (let i = 0; i < SAMPLES; i++) {
        const x = U.lerp(bb.minX, bb.maxX, this.rng());
        const y = U.lerp(bb.minY, bb.maxY, this.rng());
        if (!U.pointInPoly(x, y, poly)) continue;
        inNew++;
        for (const h of existing) {
          if (U.pointInPoly(x, y, h.poly)) {
            overlapped++;
            const dh = Math.abs(((this.hue - h.hue + 540) % 360) - 180); // 0..180
            const sep = 180 - dh; // hue separation
            if (sep < 42 || (sep > 138 && sep < 222)) harmonicHits++;
            break;
          }
        }
      }
      const frac = inNew ? overlapped / inNew : 0;
      return { frac, harmonic: frac > 0.03 && harmonicHits / Math.max(1, overlapped) > 0.5 };
    }

    /* -------------------------------------------------------------- *
     * Rare emergent surprises
     * -------------------------------------------------------------- */
    _maybeSurprise(context) {
      if (this.phase !== 'play') return;
      if (this.surpriseCooldown > 0) return;
      const base = context === 'closure' ? 0.16 : 0.10;
      if (!this.rng.chance(base)) return;
      const pool = ['constellation', 'fireflies', 'shootingStar', 'aurora'];
      if (!this.extraKoi.length && this.rng.chance(0.5)) pool.push('mate', 'mate');
      const pick = this.rng.pick(pool);
      this.triggerSurprise(pick);
      this.surpriseCooldown = 9 + this.rng.range(0, 6);
    }

    triggerSurprise(name) {
      this.stats.surprises++;
      switch (name) {
        case 'constellation': {
          // Chain pearls nearest-neighbour into a brief constellation.
          const order = [];
          const used = new Set();
          let cur = 0; used.add(0); order.push(0);
          for (let s = 1; s < this.pearls.length; s++) {
            let best = -1, bd = Infinity;
            for (let j = 0; j < this.pearls.length; j++) {
              if (used.has(j)) continue;
              const d = U.dist2(this.pearls[cur].x, this.pearls[cur].y, this.pearls[j].x, this.pearls[j].y);
              if (d < bd) { bd = d; best = j; }
            }
            if (best < 0) break;
            used.add(best); order.push(best); cur = best;
          }
          this.fx.push({ type: 'constellation', order, life: 3.6, max: 3.6 });
          this._announce('The pearls remember a constellation.');
          this._toast('✶ a constellation remembers itself', '#cfe3ff');
          break;
        }
        case 'fireflies': {
          const n = this.reduced ? 8 : 16;
          for (let i = 0; i < n; i++) {
            this.fireflies.push(new GL.Firefly(
              this.rng.range(60, this.width - 60),
              this.rng.range(60, this.height - 60),
              U.hueWrap(this.hue + this.rng.range(-20, 40) + 40)));
          }
          this.fx.push({ type: 'fireflyTimer', life: 16, max: 16, count: n });
          this._announce('A hush of fireflies drifts in.');
          this._toast('✿ fireflies drift in', '#fff1a8');
          break;
        }
        case 'shootingStar': {
          this.shootingStars.push(new GL.ShootingStar(this.width, this.height));
          this._announce('A shooting star crosses the pond.');
          this._toast('☄ a wish crosses the water', '#bfe9ff');
          break;
        }
        case 'aurora': {
          this.fx.push({ type: 'aurora', life: 6, max: 6, hue: U.hueWrap(this.hue + 120) });
          this._announce('An aurora ripples across the water.');
          this._toast('≈ an aurora ripples over', '#c7ffe6');
          break;
        }
        case 'mate': {
          const koi = new GL.Koi(
            U.clamp(this.fish.x + this.rng.range(-120, 120), 60, this.width - 60),
            U.clamp(this.fish.y + this.rng.range(-120, 120), 60, this.height - 60),
            U.hueWrap(this.fish.hue + 160));
          koi.mate = this.fish;
          this.fish.mate = koi;
          this.extraKoi.push(koi);
          this.fx.push({ type: 'mateTimer', life: 14, max: 14, koi });
          this._announce('A second koi arrives, and the two begin to dance.');
          this._toast('❤ the koi are not alone', '#ffc7d9');
          break;
        }
      }
    }

    /* -------------------------------------------------------------- *
     * Update
     * -------------------------------------------------------------- */
    update(dt) {
      dt = Math.min(dt, 1 / 30); // clamp big frame gaps
      this.bgT += dt;
      this.feedCooldown = Math.max(0, this.feedCooldown - dt);
      this.surpriseCooldown = Math.max(0, this.surpriseCooldown - dt);
      this._readyCd = Math.max(0, this._readyCd - dt);

      // Shake decay.
      this.shakeMag *= Math.pow(0.001, dt);
      if (this.shakeMag < 0.05) this.shakeMag = 0;
      this.shakeX = (Math.random() - 0.5) * this.shakeMag;
      this.shakeY = (Math.random() - 0.5) * this.shakeMag;

      // Always-alive companion & fish.
      this.bloopy.update(dt, this);
      this.fish.update(dt, this);
      for (const k of this.extraKoi) k.update(dt, this);

      // Foods.
      for (let i = this.foods.length - 1; i >= 0; i--) {
        const f = this.foods[i];
        f.update(dt);
        if (f.eaten || f.t > 12) this.foods.splice(i, 1);
      }

      // Weaving: while bonded, lay the ribbon and detect closures.
      if (this.phase === 'play') {
        if (this.timerArmed) this.timer -= dt;
        if (this.bonded) {
          const desc = this.ribbon.sample(this.bloopy.x, this.bloopy.y, this.hue, this);
          if (desc) this._crystallize(desc);
        }
        // Warmth cools slowly toward a warm floor (thread never fully dies).
        this.warmth = Math.max(0.12, this.warmth - dt * 0.045);
        // Hue drifts gently over time.
        this.hue = U.hueWrap(this.hue + dt * 2.5);

        if (this.timerArmed && this.timer <= 0) this._enterDusk();
        this._updateHints();
      }
      this.ribbon.update(dt);

      // Soft "ready" cue the moment a valid closure becomes imminent.
      const prospectNow = !!this.ribbon.prospect;
      if (prospectNow && !this._prospectPrev && this._readyCd <= 0 && this.phase === 'play') {
        this.audio.ready(U.clamp((this.bloopy.x / this.width) * 2 - 1, -1, 1));
        this._readyCd = 1.0;
      }
      this._prospectPrev = prospectNow;

      // Streak decay.
      if (this.streakTimer > 0) {
        this.streakTimer -= dt;
        if (this.streakTimer <= 0) this.streak = 0;
      }

      for (const p of this.pearls) p.update(dt);
      for (const h of this.habitats) h.update(dt);
      for (const ff of this.fireflies) ff.update(dt);
      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        this.shootingStars[i].update(dt);
        if (this.shootingStars[i].dead) this.shootingStars.splice(i, 1);
      }
      this._updateFx(dt);
      this.particles.update(dt);

      // Dusk cinematic → freeze, then a brief unobstructed viewing beat.
      if (this.phase === 'dusk') {
        this.duskT += dt;
        if (this.duskT > 4.2) this._freeze();
      }
      if (this.phase === 'frozen') {
        this.nightT += dt;
        if (!this.endBeatShown && this.nightT > 2.8) {
          this.endBeatShown = true;
          this._setHint('');
          const collectible = this.buildCollectible();
          if (this.hooks.onEnd) this.hooks.onEnd(collectible);
        }
      }

      this._hudAccum = (this._hudAccum || 0) + dt;
      if (this._hudAccum > 0.1) { this._hudAccum = 0; this._pushHUD(); }
    }

    _updateFx(dt) {
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const f = this.fx[i];
        f.life -= dt;
        if (f.type === 'fireflyTimer' && f.life <= 0) {
          // fade out the swarm
          this.fireflies.splice(0, f.count);
        }
        if (f.type === 'mateTimer' && f.life <= 0) {
          const idx = this.extraKoi.indexOf(f.koi);
          if (idx >= 0) this.extraKoi.splice(idx, 1);
          this.fish.mate = null;
          this._announce('The visiting koi slips back into the dark.');
        }
        if (f.life <= 0) this.fx.splice(i, 1);
      }
    }

    _updateHints() {
      const t = this.timer;
      if (this.hintState !== 'feed' && t < 14 && this.hintState !== 'dusk') {
        this.hintState = 'dusk';
        this._setHint('Dusk is near — weave a few last loops before the pond sleeps.');
      }
    }

    _enterDusk() {
      if (this.phase !== 'play') return;
      this.phase = 'dusk';
      this.duskT = 0;
      this.audio.dusk();
      this._setHint('');
      this._announce('Dusk falls. The habitats you wove begin to glow.');
      // Seed a gentle firefly night if not present.
      const n = this.reduced ? 10 : 22;
      for (let i = 0; i < n; i++) {
        this.fireflies.push(new GL.Firefly(
          this.rng.range(40, this.width - 40),
          this.rng.range(40, this.height - 40),
          U.hueWrap(this.hue + this.rng.range(20, 80))));
      }
    }

    _freeze() {
      if (this.phase === 'frozen') return;
      this.phase = 'frozen';
      this.nightT = 0;
      this.endBeatShown = false;
      // Hold on the finished garden for a beat before the collectible modal.
      this._setHint('Your night garden is complete. Breathe it in…');
      this._announce('Your night garden is complete.');
    }

    buildCollectible() {
      const s = this.stats;
      const nameSeed = (this.seed ^ (s.habitats * 2654435761) ^ (Math.round(this.score) * 40503)) >>> 0;
      return {
        title: U.gardenName(nameSeed),
        seed: this.seed,
        score: Math.round(this.score),
        habitats: s.habitats,
        pearls: s.pearlsBonded.size,
        totalArea: Math.round(s.totalArea),
        peakStreak: s.peakStreak,
        feeds: s.feeds,
        surprises: s.surprises,
        golden: s.golden,
      };
    }

    _shake(mag) {
      if (this.reduced) return;
      this.shakeMag = Math.max(this.shakeMag, mag);
    }

    timeElapsed() { return this.duration - this.timer; }

    /* -------------------------------------------------------------- *
     * Draw
     * -------------------------------------------------------------- */
    draw(ctx) {
      const w = this.width, h = this.height;
      ctx.save();
      ctx.translate(this.shakeX, this.shakeY);

      this._drawBackground(ctx);

      // Habitats accumulate as layered stained glass.
      for (const hb of this.habitats) hb.draw(ctx, this);

      // Surprise underlays.
      this._drawFxUnder(ctx);

      // Pearls beneath the thread so the thread reads on top.
      for (const p of this.pearls) p.draw(ctx);

      // Ribbon (the living thread).
      if (this.bonded) this.ribbon.draw(ctx, this);

      // Foods, koi, bond, Bloopy.
      for (const f of this.foods) f.draw(ctx);
      this.fish.draw(ctx, this);
      for (const k of this.extraKoi) k.draw(ctx, this);
      if (this.bonded) this._drawBond(ctx);
      this.bloopy.draw(ctx, this);

      // Particles + aerial wonders.
      this.particles.draw(ctx);
      for (const ff of this.fireflies) ff.draw(ctx);
      for (const st of this.shootingStars) st.draw(ctx);
      this._drawFxOver(ctx);

      // Dusk / night wash.
      this._drawNight(ctx);

      ctx.restore();
    }

    _drawBackground(ctx) {
      const w = this.width, h = this.height, t = this.bgT;
      // Deep pond gradient.
      const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      g.addColorStop(0, '#0b2431');
      g.addColorStop(0.55, '#071a26');
      g.addColorStop(1, '#03080f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Procedural caustics — soft moving light bands.
      const bands = this.reduced ? 3 : 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < bands; i++) {
        const amp = this.reduced ? 8 : 20;
        const yy = (i + 0.5) / bands * h + Math.sin(t * 0.4 + i) * amp;
        const alpha = 0.04 + 0.02 * Math.sin(t * 0.7 + i * 1.3);
        const grad = ctx.createLinearGradient(0, yy - 60, 0, yy + 60);
        grad.addColorStop(0, 'rgba(60,150,170,0)');
        grad.addColorStop(0.5, `rgba(90,190,210,${alpha})`);
        grad.addColorStop(1, 'rgba(60,150,170,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, yy - 60, w, 120);
      }
      // A couple of drifting soft light discs.
      for (let i = 0; i < (this.reduced ? 2 : 4); i++) {
        const cx = (Math.sin(t * 0.13 + i * 2.1) * 0.5 + 0.5) * w;
        const cy = (Math.cos(t * 0.11 + i * 1.7) * 0.5 + 0.5) * h;
        const rr = 160 + i * 40;
        const disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
        disc.addColorStop(0, 'rgba(40,120,140,0.05)');
        disc.addColorStop(1, 'rgba(40,120,140,0)');
        ctx.fillStyle = disc;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // Vignette.
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    _drawBond(ctx) {
      const a = this.fish, b = this.bloopy;
      const midx = (a.x + b.x) / 2;
      const midy = (a.y + b.y) / 2 + 26 + Math.sin(this.bgT * 2) * 6; // gentle sag
      const glow = 0.35 + this.warmth * 0.6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(midx, midy, b.x, b.y);
        ctx.lineWidth = pass === 0 ? 8 : 2.4;
        ctx.strokeStyle = U.hsla(this.hue, 95, pass === 0 ? 55 : 85, (pass === 0 ? 0.12 : 0.5) * glow);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawFxUnder(ctx) {
      for (const f of this.fx) {
        if (f.type === 'aurora') {
          const p = f.life / f.max;
          const alpha = Math.sin(p * Math.PI) * 0.18;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const bandH = this.height * 0.5;
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            const baseY = this.height * (0.15 + i * 0.12);
            ctx.moveTo(0, baseY);
            for (let x = 0; x <= this.width; x += 24) {
              const y = baseY + Math.sin(x * 0.01 + this.bgT * 1.2 + i) * 30 + Math.sin(x * 0.003 - this.bgT) * 50;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(this.width, baseY + bandH);
            ctx.lineTo(0, baseY + bandH);
            ctx.closePath();
            const grad = ctx.createLinearGradient(0, baseY - 40, 0, baseY + bandH);
            grad.addColorStop(0, U.hsla(f.hue + i * 30, 90, 65, alpha));
            grad.addColorStop(1, U.hsla(f.hue + i * 30, 90, 55, 0));
            ctx.fillStyle = grad;
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    _drawFxOver(ctx) {
      for (const f of this.fx) {
        if (f.type === 'constellation') {
          const p = f.life / f.max;
          const alpha = Math.sin(p * Math.PI) * 0.9;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(200,225,255,${alpha * 0.7})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i < f.order.length; i++) {
            const pearl = this.pearls[f.order[i]];
            if (!pearl) continue;
            if (i === 0) ctx.moveTo(pearl.x, pearl.y);
            else ctx.lineTo(pearl.x, pearl.y);
          }
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawNight(ctx) {
      let k = 0;
      if (this.phase === 'dusk') k = U.clamp(this.duskT / 4.2, 0, 1);
      else if (this.phase === 'frozen') k = 1;
      if (k <= 0) return;
      const w = this.width, h = this.height;
      ctx.save();
      // Darken to night.
      ctx.fillStyle = `rgba(2,4,12,${0.55 * k})`;
      ctx.fillRect(0, 0, w, h);
      // Stars twinkle in.
      ctx.globalCompositeOperation = 'lighter';
      const starRng = U.makeRng((this.seed ^ 0xabcdef) >>> 0);
      const count = this.reduced ? 40 : 90;
      for (let i = 0; i < count; i++) {
        const x = starRng() * w;
        const y = starRng() * h * 0.9;
        const tw = 0.5 + 0.5 * Math.sin(this.nightT * 2 + i);
        ctx.globalAlpha = k * (0.3 + tw * 0.6);
        ctx.fillStyle = i % 7 === 0 ? '#bfe0ff' : '#ffffff';
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      ctx.restore();
    }

    /* -------------------------------------------------------------- *
     * Hooks helpers
     * -------------------------------------------------------------- */
    _announce(msg) { if (this.hooks.announce) this.hooks.announce(msg); }
    _toast(msg, opts) { if (this.hooks.toast) this.hooks.toast(msg, opts); }
    _setHint(msg) { if (this.hooks.hint) this.hooks.hint(msg); }
    _pushHUD() {
      if (!this.hooks.hud) return;
      this.hooks.hud({
        score: Math.round(this.score),
        time: Math.max(0, Math.ceil(this.timer)),
        streak: this.streak,
        warmth: this.warmth,
        habitats: this.stats.habitats,
        phase: this.phase,
        armed: this.timerArmed,
        bonded: this.bonded,
      });
    }
  }

  GL.Game = Game;
})();
