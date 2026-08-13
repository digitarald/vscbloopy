/* BLOOPY, HOLD THIS! — fish.js
 * Food pellets + fish. Fish get hungry, get fed, get affectionate, panic-dart
 * away from spray, and ferry repair bubbles to calm leaks.
 */
(function () {
  'use strict';
  var HT = window.HT, T = HT.TANK, FX = HT.FX, W = HT.World, A = HT.Audio, L = HT.Leaks;

  /* ---------------- food ---------------- */
  var F = HT.Food = { list: [] };
  F.reset = function () { F.list.length = 0; };
  F.drop = function (x, y) {
    if (F.list.length >= HT.CFG.foodMax) return false;
    x = HT.clamp(x, T.x + 16, T.r - 16);
    var sy = W.surfaceY(x);
    y = HT.clamp(y, sy + 6, T.b - 20);
    F.list.push({ x: x, y: y, vx: HT.rand(-14, 14), vy: -30, life: 13, ph: Math.random() * 6.28, taken: null });
    A.feed(F.list.length);
    W.splash(x, 8, { spread: 2 });
    FX.ring(x, sy, { r: 3, r1: 26, life: 0.35, sq: 0.25, col: 'rgba(255,225,150,', w: 2 });
    return true;
  };
  F.nearestTo = function (x, y, filter) {
    var best = null, bd = 1e9;
    for (var i = 0; i < F.list.length; i++) {
      var f = F.list[i];
      if (filter && !filter(f)) continue;
      var d = HT.dist2(x, y, f.x, f.y);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  };
  F.update = function (dt) {
    for (var i = F.list.length - 1; i >= 0; i--) {
      var f = F.list[i];
      f.life -= dt; f.ph += dt * 2;
      f.vy = HT.approach(f.vy, 26, 2, dt);
      f.vx = HT.approach(f.vx, Math.sin(f.ph * 0.8) * 12, 1.2, dt);
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y > T.b - 14) { f.y = T.b - 14; f.vy = 0; f.life = Math.min(f.life, 3.5); }
      if (f.life <= 0) F.list.splice(i, 1);
    }
  };
  F.draw = function (ctx, t) {
    for (var i = 0; i < F.list.length; i++) {
      var f = F.list[i];
      var a = HT.clamp(f.life / 2, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y); ctx.rotate(f.ph);
      var g = ctx.createRadialGradient(-1, -1, 0, 0, 0, 5.5);
      g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#c8802f');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 3.6, 0, 0, HT.TAU); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = HT.clamp(a * 0.5, 0, 1);
      ctx.strokeStyle = '#ffdd99'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(f.x, f.y, 8 + Math.sin(t * 5 + f.ph) * 1.6, 0, HT.TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  /* ---------------- fish ---------------- */
  var FI = HT.Fish = { list: [] };
  var NAMES = ['Gil', 'Nibs', 'Sardine', 'Wanda', 'Bubbles', 'Chomp', 'Doris', 'Pike'];

  FI.reset = function () {
    FI.list.length = 0;
    for (var i = 0; i < HT.CFG.fishCount; i++) FI.spawn();
  };

  FI.spawn = function () {
    var hue = HT.pick([12, 24, 34, 44, 350, 190]);
    var f = {
      name: NAMES[FI.list.length % NAMES.length],
      x: HT.rand(T.x + 80, T.r - 80), y: HT.rand(W.restY() + 60, T.b - 60),
      vx: HT.rand(-60, 60), vy: HT.rand(-20, 20), ang: 0,
      len: HT.rand(30, 44), hue: hue, ph: Math.random() * 6.28,
      happy: HT.rand(0.45, 0.7), hunger: HT.rand(0.1, 0.5),
      state: 'wander', target: null, carry: 0, carryT: 0,
      blockedBy: null, blockedT: 0, bumpCool: 0,
      panicT: 0, cool: 0, wanderT: 0, wx: 0, wy: 0,
      gazeT: 0, gqx: 1, gqy: 0, blink: HT.rand(1, 5), blinking: 0,
      eatFlash: 0, nuzzle: 0, sparkle: 0
    };
    FI.list.push(f);
    return f;
  };

  FI.nearestTo = function (x, y, filter) {
    var best = null, bd = 1e9;
    for (var i = 0; i < FI.list.length; i++) {
      var f = FI.list[i];
      if (filter && !filter(f)) continue;
      var d = HT.dist2(x, y, f.x, f.y);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  };

  FI.avgHappy = function () {
    if (!FI.list.length) return 0;
    var s = 0;
    for (var i = 0; i < FI.list.length; i++) s += FI.list[i].happy;
    return s / FI.list.length;
  };
  FI.carriers = function () {
    var n = 0;
    for (var i = 0; i < FI.list.length; i++) if (FI.list[i].carry > 0) n++;
    return n;
  };
  FI.blocked = function () {
    var n = 0;
    for (var i = 0; i < FI.list.length; i++) if (FI.list[i].carry > 0 && FI.list[i].blockedT > 0) n++;
    return n;
  };

  function waterBounds(f) {
    var sy = W.surfaceY(HT.clamp(f.x, T.x, T.r));
    return { top: sy + 12, bot: T.b - 16, left: T.x + 16, right: T.r - 16, depth: (T.b - 16) - (sy + 12) };
  }

  function pickLeakFor(f) {
    var best = null, bd = 1e9;
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      if (lk.sealed) continue;
      if (!L.repairable(lk)) continue;
      var assigned = 0;
      for (var j = 0; j < FI.list.length; j++) if (FI.list[j] !== f && FI.list[j].target === lk) assigned++;
      var need = lk.need - lk.repair;
      if (assigned >= need) continue;
      var d = HT.dist2(f.x, f.y, lk.x, lk.y) - (lk.sev * 9000);   // prefer the scary ones
      if (d < bd) { bd = d; best = lk; }
    }
    return best;
  }

  FI.update = function (dt, game) {
    var B = HT.Bloopy;
    for (var i = 0; i < FI.list.length; i++) {
      var f = FI.list[i];
      f.ph += dt * (2.4 + Math.abs(f.vx) * 0.012);
      f.cool = Math.max(0, f.cool - dt);
      f.panicT = Math.max(0, f.panicT - dt);
      f.eatFlash = Math.max(0, f.eatFlash - dt);
      f.nuzzle = Math.max(0, f.nuzzle - dt);
      f.blockedT = Math.max(0, f.blockedT - dt);
      f.bumpCool = Math.max(0, f.bumpCool - dt);
      if (f.blockedT <= 0) f.blockedBy = null;
      f.hunger = HT.clamp(f.hunger + dt * 0.055, 0, 1);
      f.happy = HT.clamp(f.happy - dt * (0.016 + f.hunger * 0.028), 0, 1);

      var b = waterBounds(f);
      var gasping = b.depth < 96;
      var ax = 0, ay = 0;
      var speed = 100 + f.happy * 110;

      // --- flee spray
      var fleeing = false;
      for (var k = 0; k < L.list.length; k++) {
        var lk = L.list[k];
        var fr = L.fearRadius(lk);
        if (fr <= 0) continue;
        var dx = f.x - lk.x, dy = f.y - lk.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d < fr) {
          var w = (1 - d / fr);
          ax += (dx / d) * w * 900;
          ay += (dy / d) * w * 900;
          fleeing = true;
          if (d < fr * 0.55 && f.panicT <= 0 && f.cool <= 0) {
            f.panicT = 0.75; f.cool = 1.2;
            f.vx += (dx / d) * 460; f.vy += (dy / d) * 460;
            FX.burst(f.x, f.y, 5, { s0: 20, s1: 90, r0: 1, r1: 2.6, l0: 0.3, l1: 0.7, kind: 'bubble', g: 0, drag: 0.4 });
            f.happy = HT.clamp(f.happy - 0.05, 0, 1);
            if (f.target && !L.repairable(f.target)) f.target = null;
          }
        }
      }

      // --- state logic
      if (gasping) {
        f.state = 'gasp';
        f.happy = HT.clamp(f.happy - dt * 0.13, 0, 1);
        ay -= 130;
        if (Math.random() < dt * 3) {
          FX.spawn({ x: f.x + HT.rand(-4, 4), y: f.y - 6, vy: -60, r: HT.rand(1.2, 2.6), life: 1.2, kind: 'bubble', g: 0, drag: 0.2 });
        }
      } else if (f.carry > 0) {
        if (!f.target || f.target.sealed || !L.repairable(f.target)) {
          f.target = f.cool <= 0 ? pickLeakFor(f) : null;
        }
        if (f.target) {
          f.state = 'deliver';
          var lkt = f.target;
          var dpx = lkt.x - lkt.nx * 30, dpy = lkt.y - lkt.ny * 30;
          var ddx = dpx - f.x, ddy = dpy - f.y;
          var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
          ax += (ddx / dd) * 900; ay += (ddy / dd) * 900;
          speed = 130 + f.happy * 140;
          if (dd < 26) {
            f.carry = 0; f.target = null; f.cool = 0.7;
            game.onDeliver(lkt, f);
          }
        } else {
          /* Carrying a repair bubble but every leak is spraying: swim at it,
           * hit the wall of fear, flinch back. This is the moment that
           * teaches "plug it first" — so make it visible, not silent. */
          var blocker = L.nearest(f.x, f.y, function (l) { return !l.sealed && L.sprayPower(l) > 0.02; });
          if (blocker) {
            f.state = 'blocked';
            f.blockedBy = blocker;
            f.blockedT = Math.max(f.blockedT, 0.6);
            var fr = Math.max(30, L.fearRadius(blocker));
            var bx = blocker.x - f.x, by = blocker.y - f.y;
            var bd = Math.sqrt(bx * bx + by * by) || 1;
            var standoff = fr + 30;
            var push = HT.clamp(bd - standoff, -220, 220);
            ax += (bx / bd) * push * 3.0;
            ay += (by / bd) * push * 3.0;
            if (bd < standoff + 24 && f.bumpCool <= 0) {
              f.bumpCool = 1.5;
              f.vx -= (bx / bd) * 300; f.vy -= (by / bd) * 300;
              f.blockedT = 1.5;
              FX.burst(f.x + (bx / bd) * 14, f.y + (by / bd) * 14, 5, {
                s0: 30, s1: 120, r0: 1, r1: 2.4, l0: 0.25, l1: 0.5, kind: 'bubble', g: 0, drag: 0.6
              });
              if (game) game.onFishBlocked(f, blocker);
            }
          } else {
            f.state = 'carry';
          }
        }
      } else if (f.hunger > 0.22) {
        var pellet = HT.Food.nearestTo(f.x, f.y, function (p) { return !p.taken || p.taken === f; });
        if (pellet && HT.dist2(f.x, f.y, pellet.x, pellet.y) < 460 * 460) {
          f.state = 'seek';
          if (!pellet.taken) pellet.taken = f;
          var pdx = pellet.x - f.x, pdy = pellet.y - f.y;
          var pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
          ax += (pdx / pd) * 1100; ay += (pdy / pd) * 1100;
          speed = 150 + f.happy * 130;
          if (pd < 13) {
            var idx = HT.Food.list.indexOf(pellet);
            if (idx >= 0) HT.Food.list.splice(idx, 1);
            FI.feedFish(f, game);
          }
        } else { f.state = 'wander'; }
      } else {
        f.state = 'wander';
      }

      // --- Bloopy affection / avoidance
      var bdx = f.x - B.x, bdy = f.y - B.y;
      var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 1;
      if (f.happy > 0.78 && f.state === 'wander' && !fleeing) {
        if (bd > 62) { ax -= (bdx / bd) * 220; ay -= (bdy / bd) * 220; }
        else {
          ax += (bdx / bd) * 90; ay += (bdy / bd) * 90;
          if (f.nuzzle <= 0 && f.cool <= 0) {
            f.nuzzle = 1.1; f.cool = 2.6;
            FX.spawn({ x: f.x, y: f.y - 12, vx: HT.rand(-16, 16), vy: -34, r: 7, life: 1.2, kind: 'heart', col: 'rgba(255,120,150,.9)', g: 0, drag: 0.6 });
            A.heart();
            if (game) game.onNuzzle(f);
          }
        }
      } else if (bd < 52 && B.state === 'held') {
        ax += (bdx / bd) * 260; ay += (bdy / bd) * 260;
      }

      // --- wander noise
      f.wanderT -= dt;
      if (f.wanderT <= 0) {
        f.wanderT = HT.rand(0.7, 1.9);
        f.wx = HT.rand(-1, 1); f.wy = HT.rand(-0.6, 0.6);
      }
      if (f.state === 'wander') { ax += f.wx * 300; ay += f.wy * 220; }

      // --- keep in water
      var margin = 34;
      if (f.x < b.left + margin) ax += (b.left + margin - f.x) * 12;
      if (f.x > b.right - margin) ax -= (f.x - (b.right - margin)) * 12;
      if (f.y < b.top + margin) ay += (b.top + margin - f.y) * 14;
      if (f.y > b.bot - margin) ay -= (f.y - (b.bot - margin)) * 14;

      f.vx += ax * dt; f.vy += ay * dt;
      var sp = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
      var maxSp = speed * (f.panicT > 0 ? 3.1 : 1) * (f.state === 'gasp' ? 0.55 : 1);
      if (sp > maxSp) { f.vx *= maxSp / sp; f.vy *= maxSp / sp; }
      var damp = Math.exp(-1.6 * dt);
      f.vx *= damp; f.vy *= damp;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.x = HT.clamp(f.x, b.left, b.right);
      f.y = HT.clamp(f.y, Math.min(b.top, b.bot - 4), b.bot);

      if (sp > 20) {
        // keep fish legible: they lean, they never stand fully on end
        var want = Math.atan2(f.vy * 0.62, f.vx);
        f.ang = HT.angLerp(f.ang, want, 1 - Math.exp(-10 * dt));
      }

      // panic trail
      if (f.panicT > 0.25 && Math.random() < dt * 30 && !HT.reduceMotion) {
        FX.spawn({ x: f.x, y: f.y, vx: -f.vx * 0.1, vy: -f.vy * 0.1, r: HT.rand(1, 2.4), life: 0.4, kind: 'bubble', g: 0, drag: 1 });
      }
      // happy sparkles
      f.sparkle -= dt;
      if (f.happy > 0.8 && f.sparkle <= 0 && !HT.reduceMotion) {
        f.sparkle = HT.rand(0.3, 0.9);
        FX.spawn({ x: f.x + HT.rand(-14, 14), y: f.y + HT.rand(-10, 10), vx: 0, vy: -18, r: 4, life: 0.7, kind: 'star', col: 'rgba(255,236,160,.9)', g: 0, drag: 1, spin: 3 });
      }

      // gaze
      f.gazeT -= dt;
      if (f.gazeT <= 0) {
        f.gazeT = HT.rand(0.12, 0.22);
        var tx = f.x + Math.cos(f.ang) * 60, ty = f.y + Math.sin(f.ang) * 60;
        if (f.state === 'seek') { var pl = HT.Food.nearestTo(f.x, f.y); if (pl) { tx = pl.x; ty = pl.y; } }
        else if (f.state === 'deliver' && f.target) { tx = f.target.x; ty = f.target.y; }
        else if (f.happy > 0.78) { tx = B.x; ty = B.y; }
        var gx = tx - f.x, gy = ty - f.y, gd = Math.max(1, Math.sqrt(gx * gx + gy * gy));
        var qa = Math.round(Math.atan2(gy / gd, gx / gd) / (HT.TAU / 12)) * (HT.TAU / 12);
        f.gqx = Math.cos(qa); f.gqy = Math.sin(qa);
      }
      f.blink -= dt;
      if (f.blinking > 0) f.blinking -= dt;
      else if (f.blink <= 0) { f.blinking = 0.1; f.blink = HT.rand(2, 6); }
      if (f.carry > 0) f.carryT += dt;
    }
  };

  FI.feedFish = function (f, game) {
    f.hunger = 0;
    f.happy = HT.clamp(f.happy + 0.34, 0, 1);
    f.eatFlash = 0.4;
    f.carry = 1; f.carryT = 0;
    f.target = null;
    A.eat();
    FX.burst(f.x, f.y, 8, { s0: 20, s1: 110, r0: 1, r1: 2.4, l0: 0.3, l1: 0.7, kind: 'bubble', g: 0, drag: 0.6 });
    for (var i = 0; i < 2; i++) {
      FX.spawn({ x: f.x + HT.rand(-8, 8), y: f.y - 8, vx: HT.rand(-20, 20), vy: -40, r: 6, life: 1, kind: 'heart', col: 'rgba(255,130,160,.9)', g: 0, drag: 0.8 });
    }
    if (game) game.onFed(f);
  };

  FI.rainbow = false;

  FI.draw = function (ctx, t) {
    for (var i = 0; i < FI.list.length; i++) {
      var f = FI.list[i];
      drawFish(ctx, f, t);
    }
  };

  function drawFish(ctx, f, t) {
    var len = f.len, hgt = f.len * 0.52;
    var sat = HT.lerp(22, 82, f.happy);
    var lit = HT.lerp(38, 60, f.happy);
    var hue = FI.rainbow ? (t * 90 + f.ph * 60) % 360 : f.hue;
    var flip = Math.abs(HT.angDiff(0, f.ang)) > Math.PI / 2 ? -1 : 1;

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.ang);
    ctx.scale(1, flip);            // keep the fish upright-ish when swimming left

    var swimSpeed = 4 + Math.min(12, Math.sqrt(f.vx * f.vx + f.vy * f.vy) * 0.045);
    var amp = 0.10 + (f.panicT > 0 ? 0.16 : 0) + (1 - f.happy) * 0.01;

    // body outline
    var pts = [], j;
    var STEPS = 16;
    for (j = 0; j <= STEPS; j++) {
      var u = j / STEPS;                       // 0 nose -> 1 tail
      var x = len * (0.55 - u);
      var wv = Math.sin(t * swimSpeed - u * 3.2 + f.ph) * hgt * amp * u * u;
      var prof = Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - u * 0.35);
      pts.push({ x: x, y: wv - hgt * prof * 0.85 });
    }
    for (j = STEPS; j >= 0; j--) {
      var u2 = j / STEPS;
      var x2 = len * (0.55 - u2);
      var wv2 = Math.sin(t * swimSpeed - u2 * 3.2 + f.ph) * hgt * amp * u2 * u2;
      var prof2 = Math.sin(Math.pow(u2, 0.72) * Math.PI) * (1 - u2 * 0.35);
      pts.push({ x: x2, y: wv2 + hgt * prof2 * 0.85 });
    }

    // tail
    var tu = 1, tw = Math.sin(t * swimSpeed - 3.2 + f.ph) * hgt * amp;
    var tailX = len * (0.55 - tu);
    ctx.beginPath();
    ctx.moveTo(tailX + 2, tw);
    ctx.quadraticCurveTo(tailX - len * 0.16, tw + hgt * 0.6, tailX - len * 0.30, tw + hgt * 0.95 + Math.sin(t * swimSpeed + 1) * 3);
    ctx.quadraticCurveTo(tailX - len * 0.20, tw, tailX - len * 0.30, tw - hgt * 0.95 + Math.sin(t * swimSpeed + 1) * 3);
    ctx.quadraticCurveTo(tailX - len * 0.16, tw - hgt * 0.6, tailX + 2, tw);
    ctx.fillStyle = HT.hsl(hue + 8, sat, lit - 8, 0.92);
    ctx.fill();

    // dorsal
    ctx.beginPath();
    ctx.moveTo(len * 0.20, -hgt * 0.62);
    ctx.quadraticCurveTo(len * 0.02, -hgt * 1.35 - Math.sin(t * swimSpeed) * 2, -len * 0.18, -hgt * 0.55);
    ctx.closePath();
    ctx.fillStyle = HT.hsl(hue + 14, sat, lit - 6, 0.9);
    ctx.fill();

    // body
    HT.blobPath(ctx, pts, true);
    var g = ctx.createLinearGradient(0, -hgt, 0, hgt);
    g.addColorStop(0, HT.hsl(hue + 10, sat, lit + 16));
    g.addColorStop(0.55, HT.hsl(hue, sat, lit));
    g.addColorStop(1, HT.hsl(hue - 12, sat * 0.9, lit - 16));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = HT.hsl(hue - 16, sat, lit - 24, 0.5); ctx.lineWidth = 1.4; ctx.stroke();

    // stripes
    ctx.save();
    HT.blobPath(ctx, pts, true); ctx.clip();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#08202c';
    for (var s = 0; s < 3; s++) {
      ctx.save();
      ctx.translate(len * (0.18 - s * 0.20), 0);
      ctx.beginPath(); ctx.ellipse(0, 0, 3.2, hgt * 1.2, 0.15, 0, HT.TAU); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.beginPath(); ctx.ellipse(len * 0.1, -hgt * 0.5, len * 0.3, hgt * 0.18, 0, 0, HT.TAU); ctx.fill();
    ctx.restore();

    // pectoral fin
    ctx.beginPath();
    var pf = Math.sin(t * swimSpeed * 1.4 + 1) * 0.5;
    ctx.moveTo(len * 0.16, hgt * 0.16);
    ctx.quadraticCurveTo(len * 0.02, hgt * (0.75 + pf * 0.25), len * 0.24, hgt * 0.42);
    ctx.closePath();
    ctx.fillStyle = HT.hsl(hue + 20, sat, lit + 10, 0.75); ctx.fill();

    // eye (counter-rotate so the pupil reads in world space)
    var ex = len * 0.34, ey = -hgt * 0.22;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.fillStyle = '#fbffff';
    ctx.beginPath(); ctx.arc(0, 0, hgt * 0.30, 0, HT.TAU); ctx.fill();
    if (f.blinking > 0 || f.state === 'gasp') {
      ctx.strokeStyle = '#0d2531'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-hgt * 0.26, 0); ctx.lineTo(hgt * 0.26, 0); ctx.stroke();
    } else {
      ctx.rotate(-f.ang * flip);
      ctx.scale(1, flip);
      ctx.fillStyle = '#0d2531';
      ctx.beginPath(); ctx.arc(f.gqx * hgt * 0.12, f.gqy * hgt * 0.12, hgt * 0.16, 0, HT.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(f.gqx * hgt * 0.12 - 1.4, f.gqy * hgt * 0.12 - 1.6, hgt * 0.055, 0, HT.TAU); ctx.fill();
    }
    ctx.restore();

    // mouth (open when panicking or eating)
    ctx.strokeStyle = '#0d2531'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    if (f.panicT > 0 || f.state === 'gasp' || f.eatFlash > 0 || f.blockedT > 0) {
      ctx.ellipse(len * 0.53, hgt * 0.08, 3.2, 3.6, 0, 0, HT.TAU);
      ctx.fillStyle = '#0d2531'; ctx.fill();
    } else {
      ctx.moveTo(len * 0.5, hgt * 0.06);
      ctx.quadraticCurveTo(len * 0.55, hgt * (f.happy > 0.65 ? 0.24 : 0.06), len * 0.58, hgt * 0.02);
      ctx.stroke();
    }
    ctx.restore();

    // carried repair bubble (world space, in front of the nose)
    if (f.carry > 0) {
      var blocked = f.blockedT > 0;
      var shake = blocked ? Math.sin(t * 34) * 2.4 : 0;
      var nx = f.x + Math.cos(f.ang) * (len * 0.66) + shake;
      var ny = f.y + Math.sin(f.ang) * (len * 0.66);
      var rr = 11 + Math.sin(t * (blocked ? 16 : 6) + f.ph) * (blocked ? 2 : 1.2);
      ctx.save();
      ctx.globalAlpha = 0.95;
      var bg = ctx.createRadialGradient(nx - 3, ny - 3, 1, nx, ny, rr);
      bg.addColorStop(0, 'rgba(255,255,255,.95)');
      bg.addColorStop(0.6, blocked ? 'rgba(255,170,120,.5)' : 'rgba(160,255,220,.45)');
      bg.addColorStop(1, blocked ? 'rgba(255,140,90,.18)' : 'rgba(120,240,200,.15)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(nx, ny, rr, 0, HT.TAU); ctx.fill();
      ctx.strokeStyle = blocked ? 'rgba(255,190,140,.95)' : 'rgba(190,255,235,.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(nx, ny, rr, 0, HT.TAU); ctx.stroke();
      // little wrench glyph
      ctx.save();
      ctx.translate(nx, ny); ctx.rotate(t * 1.6);
      ctx.strokeStyle = '#0e3b33'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(3, -3); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.2, -4.2, 2.6, 0.6, 5.2); ctx.stroke();
      ctx.restore();
      ctx.restore();

      if (blocked) {
        // "I can't get in there" — arc of refusal facing the leak, plus a shout
        var lk = f.blockedBy;
        ctx.save();
        ctx.globalAlpha = HT.clamp(f.blockedT, 0, 1) * (0.6 + 0.4 * Math.sin(t * 12));
        if (lk) {
          var ax2 = Math.atan2(lk.y - f.y, lk.x - f.x);
          ctx.strokeStyle = '#ff9a6b'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(f.x, f.y, len * 0.95, ax2 - 0.55, ax2 + 0.55);
          ctx.stroke();
        }
        ctx.globalAlpha = HT.clamp(f.blockedT, 0, 1);
        ctx.textAlign = 'center';
        ctx.font = '900 21px "Trebuchet MS", system-ui, sans-serif';
        ctx.lineJoin = 'round'; ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(6,14,24,.8)';
        ctx.strokeText('!', f.x, f.y - len * 0.72);
        ctx.fillStyle = '#ff9a6b';
        ctx.fillText('!', f.x, f.y - len * 0.72);
        ctx.restore();
      }
    }

    // name + mood pip when very happy or very sad
    if (f.happy < 0.2) {
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
      ctx.fillStyle = '#9fd0e0';
      ctx.font = '700 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('...', f.x, f.y - f.len * 0.6);
      ctx.restore();
    }
  }
})();
