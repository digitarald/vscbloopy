/* BLOOPY, HOLD THIS! — bloopy.js
 * A soft-body ring blob with squash/stretch, plug deformation, suction strands,
 * quantized eye gaze, expressions, stamina and blowouts.
 */
(function () {
  'use strict';
  var HT = window.HT, T = HT.TANK, FX = HT.FX, W = HT.World, A = HT.Audio, L = HT.Leaks;

  var M = 24;                     // ring points
  var B = HT.Bloopy = {};

  B.reset = function () {
    B.x = T.x + T.w * 0.5; B.y = T.y + T.h * 0.42;
    B.vx = 0; B.vy = 0;
    B.r = 40; B.state = 'free';
    B.stamina = HT.CFG.staminaMax;
    B.leak = null; B.plugAmt = 0; B.pull = 0; B.pullX = 0; B.pullY = 0;
    B.grabDX = 0; B.grabDY = 0;
    B.targetX = B.x; B.targetY = B.y;
    B.blowT = 0; B.idleT = 0; B.sleepT = 0; B.airT = 0; B.wasWet = true;
    B.face = 'neutral'; B.faceT = 0;
    B.blink = 2; B.blinking = 0;
    B.gazeX = 0; B.gazeY = 0; B.gazeQX = 0; B.gazeQY = 0; B.gazeT = 0;
    B.squishAcc = 0; B.hint = null; B.wobble = 0;
    B.pts = [];
    for (var i = 0; i < M; i++) {
      var a = i / M * HT.TAU;
      B.pts.push({ a: a, x: B.x + Math.cos(a) * B.r, y: B.y + Math.sin(a) * B.r, vx: 0, vy: 0 });
    }
  };

  B.isHeld = function () { return B.state === 'held' || B.state === 'plugged'; };
  B.strain = function () { return 1 - B.stamina / HT.CFG.staminaMax; };

  B.grab = function (px, py) {
    if (B.state === 'blowout') return false;
    var d = HT.dist(px, py, B.x, B.y);
    if (d > B.r * 1.85) return false;
    B.grabDX = 0; B.grabDY = 0;
    B.targetX = px; B.targetY = py;
    if (B.state !== 'plugged') { B.state = 'held'; A.bloop(1.15); }
    B.sleepT = 0; B.idleT = 0;
    FX.ring(B.x, B.y, { r: B.r * 0.7, r1: B.r * 1.9, life: 0.32, col: 'rgba(180,255,235,', w: 3 });
    return true;
  };

  B.drag = function (px, py) {
    B.targetX = px; B.targetY = py;
    B.idleT = 0; B.sleepT = 0;
  };

  B.release = function () {
    if (B.state === 'held') {
      // forgiving drop: if you let go anywhere near a leak, he seats himself
      if (B.hint && !B.hint.sealed && !B.hint.plugged) {
        var s = HT.Leaks.seatPoint(B.hint, B.r);
        if (HT.dist(B.x, B.y, s.x, s.y) < 92) { B.tryPlug(B.hint, B.game); B.hint = null; return; }
      }
      B.state = 'free'; A.bloop(0.85);
    } else if (B.state === 'plugged') { B.pull = 0; }
    B.hint = null;
  };

  B.unplug = function (force) {
    if (B.state !== 'plugged') return;
    var lk = B.leak;
    if (lk) lk.plugged = false;
    B.leak = null; B.state = 'free'; B.plugAmt = 0; B.pull = 0;
    A.unplug(HT.clamp(force || 0.5, 0, 1));
    FX.kick(HT.reduceMotion ? 0 : 9, 45);
    FX.burst(B.x, B.y, 14, { s0: 60, s1: 300, r0: 2, r1: 5, l0: 0.25, l1: 0.6, kind: 'goo', col: 'rgba(150,255,225,.75)', g: 800 });
    B.setFace('pop', 0.5);
  };

  B.blowout = function () {
    var lk = B.leak;
    if (lk) {
      lk.plugged = false;
      B.vx = -lk.nx * 620 + HT.rand(-60, 60);
      B.vy = -lk.ny * 620 - 240;
    }
    B.leak = null; B.state = 'blowout'; B.blowT = HT.CFG.blowoutSeconds; B.plugAmt = 0; B.pull = 0;
    B.stamina = 0;
    A.unplug(1); A.splash(1.2); A.alarm();
    FX.kick(HT.reduceMotion ? 0 : 20, 90, 0.22);
    FX.burst(B.x, B.y, 26, { s0: 120, s1: 460, r0: 2, r1: 6, l0: 0.3, l1: 0.8, kind: 'goo', col: 'rgba(150,255,225,.8)', g: 900 });
    FX.text(B.x, B.y - 56, 'BLEW OFF!', { col: '#ff8f6b', size: 26, life: 1.2 });
    B.setFace('dizzy', HT.CFG.blowoutSeconds);
  };

  B.setFace = function (f, dur) { B.face = f; B.faceT = dur || 0.6; };

  B.tryPlug = function (lk, game) {
    if (lk.sealed || lk.plugged) return;
    B.leak = lk; lk.plugged = true; B.state = 'plugged'; B.plugAmt = 0;
    var s = L.seatPoint(lk, B.r);
    B.x = s.x; B.y = s.y; B.vx = 0; B.vy = 0;
    A.plug(); A.duck(0.5);
    FX.kick(HT.reduceMotion ? 0 : 14, 75, 0.14);
    FX.ring(lk.x, lk.y, { r: 8, r1: 96, life: 0.45, col: 'rgba(160,255,230,', w: 5 });
    W.splash(HT.clamp(lk.x, T.x + 4, T.r - 4), 20);
    FX.text(lk.x - lk.nx * 42, lk.y - 34, 'HOLD IT!', { col: '#a8ffe6', size: 22, life: 0.9 });
    B.setFace('strain', 0.8);
    if (game) game.onPlug(lk);
  };

  /* --------------------------------------------------------------- */
  B.update = function (dt, game, pointer) {
    var i, p;
    var cfg = HT.CFG;
    B.game = game;
    B.wobble += dt;

    if (B.faceT > 0) { B.faceT -= dt; if (B.faceT <= 0) B.face = 'neutral'; }

    // --- state machines
    if (B.state === 'blowout') {
      B.blowT -= dt;
      B.stamina = HT.clamp(B.stamina + cfg.staminaRegen * 1.5 * dt, 0, cfg.staminaMax);
      if (B.blowT <= 0) { B.state = 'free'; B.setFace('neutral', 0.1); }
    }

    if (B.state === 'plugged' && B.leak) {
      var lk = B.leak;
      if (lk.sealed) { B.leak = null; B.state = 'free'; B.plugAmt = 0; B.vy = -180; B.setFace('happy', 1.2); }
    }

    if (B.state === 'plugged' && B.leak) {
      B.plugAmt = HT.approach(B.plugAmt, 1, 14, dt);
      B.stamina -= cfg.staminaDrain[B.leak.sev] * dt * game.difficulty;
      if (B.stamina <= 0) { B.blowout(); }
    } else if (B.state !== 'blowout') {
      B.plugAmt = HT.approach(B.plugAmt, 0, 12, dt);
      var regenMul = (B.state === 'free' ? 1.25 : 0.75);
      B.stamina = HT.clamp(B.stamina + cfg.staminaRegen * regenMul * dt, 0, cfg.staminaMax);
    }

    // --- movement
    var held = pointer && pointer.down && pointer.holding;
    if (B.state === 'plugged' && B.leak) {
      var seat = L.seatPoint(B.leak, B.r);
      if (held) {
        var dx = pointer.x - seat.x, dy = pointer.y - seat.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        B.pull = d;
        var maxS = 62;
        var k = Math.min(d, 240);
        var f = maxS * (1 - Math.exp(-k / 90));           // rubbery, resists more the further you pull
        var ux = d > 0.001 ? dx / d : 0, uy = d > 0.001 ? dy / d : 0;
        B.x = HT.approach(B.x, seat.x + ux * f, 26, dt);
        B.y = HT.approach(B.y, seat.y + uy * f, 26, dt);
        if (d > 132) {
          B.unplug(HT.clamp((d - 132) / 90, 0.3, 1));
          B.vx = ux * 220; B.vy = uy * 220;
        } else if (d > 60 && Math.random() < dt * 7) {
          A.stretch(HT.clamp((d - 60) / 72, 0, 1));
        }
      } else {
        B.pull = HT.approach(B.pull, 0, 10, dt);
        B.x = HT.approach(B.x, seat.x, 18, dt);
        B.y = HT.approach(B.y, seat.y, 18, dt);
      }
      B.vx = 0; B.vy = 0;
    } else if (B.state === 'held') {
      // critically-damped-ish spring toward pointer: gives lag + overshoot
      var kk = 420, dd = 30;
      var ax = (B.targetX - B.x) * kk - B.vx * dd;
      var ay = (B.targetY - B.y) * kk - B.vy * dd;
      B.vx += ax * dt; B.vy += ay * dt;
      B.x += B.vx * dt; B.y += B.vy * dt;
      B.idleT = 0;
    } else {
      // free: buoyancy + gravity
      var sy = W.surfaceY(HT.clamp(B.x, T.x, T.r));
      var submerged = HT.clamp((B.y + B.r * 0.6 - sy) / (B.r * 1.6), 0, 1);
      var g = 1500;
      B.vy += g * dt;
      if (submerged > 0) {
        B.vy -= g * 1.14 * submerged * dt;
        var drag = Math.exp(-2.6 * submerged * dt);
        B.vx *= drag; B.vy *= drag;
        B.vx += Math.sin(B.wobble * 1.3) * 6 * dt * 12;
      } else {
        B.vx *= Math.exp(-0.25 * dt);
      }
      B.x += B.vx * dt; B.y += B.vy * dt;
      B.idleT += dt;
    }

    // --- containment (never fight the plug seat)
    if (B.state === 'free' || B.state === 'blowout') {
      var bounced = 0;
      if (B.x - B.r < T.x) { B.x = T.x + B.r; B.vx = Math.abs(B.vx) * 0.55; bounced = Math.abs(B.vx); }
      if (B.x + B.r > T.r) { B.x = T.r - B.r; B.vx = -Math.abs(B.vx) * 0.55; bounced = Math.abs(B.vx); }
      if (B.y + B.r > T.b - 6) { B.y = T.b - 6 - B.r; if (B.vy > 0) { bounced = B.vy; B.vy *= -0.42; } }
      if (B.y - B.r < T.y + 4) { B.y = T.y + 4 + B.r; if (B.vy < 0) { bounced = -B.vy; B.vy *= -0.4; } }
      if (bounced > 220) { A.bloop(1.4); B.kickPoints(0, 1, bounced * 0.5); }
    } else if (B.state === 'held') {
      B.x = HT.clamp(B.x, T.x + B.r * 0.35, T.r - B.r * 0.35);
      B.y = HT.clamp(B.y, T.y + B.r * 0.3, T.b - B.r * 0.25);
    }

    // --- water entry / exit (splash + airtime secret)
    var surf = W.surfaceY(HT.clamp(B.x, T.x, T.r));
    var wet = B.y > surf;
    if (wet !== B.wasWet) {
      var pw = HT.clamp(Math.abs(B.vy) / 40, 3, 34);
      W.splash(HT.clamp(B.x, T.x + 4, T.r - 4), wet ? pw : -pw * 0.6, { spread: 4 });
      A.splash(HT.clamp(Math.abs(B.vy) / 500, 0.2, 1.3));
      if (wet && B.airT > 0.55 && game) game.onAirtime(B.airT, B.x, B.y);
      B.airT = 0;
      B.wasWet = wet;
    }
    if (!wet && B.state === 'free') B.airT += dt;

    // --- suction / snapping hints (predictive drag body language)
    B.hint = null;
    if (B.state === 'held') {
      var best = null, bd = 1e9;
      for (i = 0; i < L.list.length; i++) {
        var lkc = L.list[i];
        if (lkc.sealed || lkc.plugged) continue;
        var s2 = L.seatPoint(lkc, B.r);
        var dsq = HT.dist2(B.x, B.y, s2.x, s2.y);
        if (dsq < bd) { bd = dsq; best = lkc; }
      }
      if (best) {
        var sd = Math.sqrt(bd);
        var snapR = 116;
        if (sd < snapR) {
          B.hint = best;
          var seat2 = L.seatPoint(best, B.r);
          var pullK = HT.smoothstep(snapR, 18, sd);            // stronger as you close in
          B.x += (seat2.x - B.x) * pullK * 8 * dt;
          B.y += (seat2.y - B.y) * pullK * 8 * dt;
          B.vx += (seat2.x - B.x) * pullK * 10;
          B.vy += (seat2.y - B.y) * pullK * 10;
          if (sd < 34) B.tryPlug(best, game);
        }
      }
    }

    // --- sleep secret
    if (B.state === 'free' && Math.abs(B.vx) < 26 && Math.abs(B.vy) < 26 && wet) {
      B.idleT += dt * 0.0;
      B.sleepT += dt;
    } else if (B.state !== 'free') { B.sleepT = 0; }
    else { B.sleepT = Math.max(0, B.sleepT - dt * 2); }
    if (B.sleepT > 9.5) {
      B.setFace('sleep', 1.5);
      if (B.sleepT > 12.5) { B.sleepT = 0; if (game) game.onBloopyDream(B.x, B.y); }
    }

    // --- soft body ring
    B.stepPoints(dt);

    // --- face timers
    B.blink -= dt;
    if (B.blinking > 0) B.blinking -= dt;
    else if (B.blink <= 0) { B.blinking = 0.11; B.blink = HT.rand(2.2, 5.4); }

    B.updateGaze(dt, game, pointer);

    // squish sfx
    if (B.squishAcc > 1) { B.squishAcc = 0; A.squish(HT.clamp(B.deform, 0, 1)); }
  };

  B.kickPoints = function (nx, ny, power) {
    for (var i = 0; i < M; i++) {
      var p = B.pts[i];
      var d = Math.cos(p.a) * nx + Math.sin(p.a) * ny;
      if (d > 0) { p.vx -= nx * d * power * 0.4; p.vy -= ny * d * power * 0.4; }
    }
  };

  B.stepPoints = function (dt) {
    var speed = Math.sqrt(B.vx * B.vx + B.vy * B.vy);
    var stretch = HT.clamp(speed / 1100, 0, 0.5);
    var dirA = speed > 1 ? Math.atan2(B.vy, B.vx) : 0;
    var lk = B.leak;
    var plug = B.plugAmt;
    var K = 520, D = 22;
    var sub = 2, sdt = dt / sub;
    B.deform = 0;
    for (var s = 0; s < sub; s++) {
      for (var i = 0; i < M; i++) {
        var p = B.pts[i];
        var ca = Math.cos(p.a), sa = Math.sin(p.a);
        // squash & stretch along velocity
        var proj = ca * Math.cos(dirA) + sa * Math.sin(dirA);
        var rad = B.r * (1 + stretch * (proj * proj * 2 - 1) * 0.55);
        // idle jiggle
        rad *= 1 + Math.sin(B.wobble * 3.1 + p.a * 3) * 0.028;
        var tx = B.x + ca * rad, ty = B.y + sa * rad;

        if (plug > 0.001 && lk) {
          var dotN = ca * lk.nx + sa * lk.ny;
          var hx = lk.x, hy = lk.y;
          var pullT = HT.clamp((B.pull - 18) / 110, 0, 1);
          if (dotN > 0) {
            // front hemisphere gets stuffed into the hole; pulling draws it into a cone
            var w = Math.pow(dotN, 1.3 - 0.75 * pullT) * plug;
            var nub = (5 + lk.sev * 2.2) * (1 - 0.5 * pullT);
            var px2 = hx + (ca - lk.nx * dotN) * nub + lk.nx * (2 + dotN * 5);
            var py2 = hy + (sa - lk.ny * dotN) * nub + lk.ny * (2 + dotN * 5);
            tx = HT.lerp(tx, px2, w * 0.96);
            ty = HT.lerp(ty, py2, w * 0.96);
          } else {
            // back hemisphere bulges out like a squeezed balloon
            var w2 = Math.pow(-dotN, 1.1) * plug;
            tx = HT.lerp(tx, B.x + ca * rad * 1.30, w2);
            ty = HT.lerp(ty, B.y + sa * rad * 1.30, w2);
          }
          // pulling away thins the waist
          if (pullT > 0) {
            var side = 1 - Math.abs(dotN);
            tx = HT.lerp(tx, B.x + ca * rad * (1 - 0.34 * pullT * side), side * pullT);
            ty = HT.lerp(ty, B.y + sa * rad * (1 - 0.34 * pullT * side), side * pullT);
          }
        }
        var ax = (tx - p.x) * K - p.vx * D;
        var ay = (ty - p.y) * K - p.vy * D;
        p.vx += ax * sdt; p.vy += ay * sdt;
        p.x += p.vx * sdt; p.y += p.vy * sdt;
        p.tx = tx; p.ty = ty;
      }
      // neighbour smoothing keeps the silhouette gooey rather than spiky
      for (var j = 0; j < M; j++) {
        var a1 = B.pts[(j - 1 + M) % M], b1 = B.pts[j], c1 = B.pts[(j + 1) % M];
        var mx = (a1.x + c1.x) * 0.5, my = (a1.y + c1.y) * 0.5;
        b1.vx += (mx - b1.x) * 26 * sdt;
        b1.vy += (my - b1.y) * 26 * sdt;
      }
    }
    var dsum = 0;
    for (var q = 0; q < M; q++) {
      var pp = B.pts[q];
      dsum += HT.dist(pp.x, pp.y, pp.tx, pp.ty);
    }
    B.deform = HT.clamp(dsum / (M * 14), 0, 1.4);
    B.squishAcc += B.deform * dt * 2.4;
  };

  B.updateGaze = function (dt, game, pointer) {
    // pick something to look at
    var tx = B.x, ty = B.y - 40;
    if (B.state === 'held' && pointer) {
      tx = pointer.x; ty = pointer.y;
      if (B.hint) { tx = B.hint.x; ty = B.hint.y; }          // lock on to the leak he's about to plug
    } else if (B.state === 'plugged' && B.leak) {
      var f = HT.Fish.nearestTo(B.x, B.y, function (fi) { return fi.state === 'carry' || fi.state === 'deliver'; });
      if (f) { tx = f.x; ty = f.y; } else { tx = B.x - B.leak.nx * 90; ty = B.y - B.leak.ny * 90 - 30; }
    } else if (B.state === 'blowout') {
      tx = B.x + Math.cos(B.wobble * 9) * 200; ty = B.y + Math.sin(B.wobble * 11) * 200;
    } else {
      var fd = HT.Food.nearestTo(B.x, B.y);
      if (fd) { tx = fd.x; ty = fd.y; }
      else {
        var lk = L.nearest(B.x, B.y, function (l) { return !l.sealed; });
        if (lk) { tx = lk.x; ty = lk.y; }
      }
    }
    var dx = tx - B.x, dy = ty - B.y;
    var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    B.gazeX = dx / d; B.gazeY = dy / d;
    B.gazeMag = HT.clamp(d / 260, 0.25, 1);

    // VS Code steal: quantized gaze — pupils snap between discrete directions
    B.gazeT -= dt;
    if (B.gazeT <= 0) {
      B.gazeT = HT.rand(0.10, 0.17);
      var ang = Math.atan2(B.gazeY, B.gazeX);
      var steps = 16;
      var qa = Math.round(ang / (HT.TAU / steps)) * (HT.TAU / steps);
      var mag = Math.round(B.gazeMag * 3) / 3;
      B.gazeQX = Math.cos(qa) * mag; B.gazeQY = Math.sin(qa) * mag;
    }
  };

  /* ---- rendering ----------------------------------------------------- */
  B.drawStrands = function (ctx, t) {
    if (!(B.state === 'plugged' && B.leak && B.pull > 26)) return;
    var lk = B.leak;
    var pw = HT.clamp((B.pull - 26) / 110, 0, 1);
    var n = 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(168,255,232,' + (0.92 - pw * 0.30) + ')';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(120,255,220,.6)'; ctx.shadowBlur = 8;
    for (var i = 0; i < n; i++) {
      var off = (i - (n - 1) / 2) * 11 * (1 - pw * 0.55);
      var ox = -lk.ny * off, oy = lk.nx * off;
      ctx.lineWidth = (9 - i * 1.6) * (1 - pw * 0.72) + 1;
      ctx.beginPath();
      ctx.moveTo(lk.x + ox * 0.4, lk.y + oy * 0.4);
      var mx = (lk.x + B.x) / 2 + ox + Math.sin(t * 9 + i) * 4 * pw;
      var my = (lk.y + B.y) / 2 + oy + Math.cos(t * 8 + i) * 4 * pw;
      ctx.quadraticCurveTo(mx, my, B.x + ox * 0.5, B.y + oy * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  };

  B.draw = function (ctx, t) {
    var i, p;
    var strain = B.strain();

    // shadow on the gravel
    ctx.save();
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = '#000';
    var shY = T.b - 10;
    var shS = HT.clamp(1 - (shY - B.y) / 420, 0.25, 1);
    ctx.beginPath(); ctx.ellipse(B.x, shY, B.r * shS * 1.05, B.r * 0.28 * shS, 0, 0, HT.TAU); ctx.fill();
    ctx.restore();

    B.drawStrands(ctx, t);

    var pts = B.pts;
    // body
    ctx.save();
    HT.blobPath(ctx, pts, true);
    var sc = HT.smoothstep(0.32, 1, strain);
    var hue = HT.lerp(168, 22, sc * sc);
    var lightness = HT.lerp(62, 58, sc);
    var g = ctx.createRadialGradient(B.x - B.r * 0.35, B.y - B.r * 0.45, B.r * 0.15, B.x, B.y, B.r * 1.35);
    g.addColorStop(0, HT.hsl(hue + 12, 92, lightness + 16, 0.95));
    g.addColorStop(0.55, HT.hsl(hue, 84, lightness, 0.88));
    g.addColorStop(1, HT.hsl(hue - 14, 72, lightness - 22, 0.92));
    ctx.fillStyle = g;
    ctx.shadowColor = HT.hsl(hue, 95, 60, 0.55);
    ctx.shadowBlur = 22 + Math.sin(t * 8) * (strain > 0.6 ? 10 : 0);
    ctx.fill();
    ctx.shadowBlur = 0;
    // rim
    ctx.strokeStyle = HT.hsl(hue + 18, 100, 82, 0.9);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    // inner gloop core
    ctx.save();
    HT.blobPath(ctx, pts, true); ctx.clip();
    ctx.globalAlpha = 0.30;
    ctx.fillStyle = HT.hsl(hue + 30, 100, 88);
    ctx.beginPath();
    ctx.ellipse(B.x - B.r * 0.22 + Math.sin(t * 1.7) * 3, B.y + B.r * 0.15 + Math.cos(t * 1.3) * 3, B.r * 0.62, B.r * 0.5, Math.sin(t) * 0.4, 0, HT.TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    // specular
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(B.x - B.r * 0.42, B.y - B.r * 0.5, B.r * 0.20, B.r * 0.12, -0.6, 0, HT.TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath();
    ctx.arc(B.x - B.r * 0.16, B.y - B.r * 0.62, B.r * 0.07, 0, HT.TAU); ctx.fill();
    ctx.restore();

    B.drawFace(ctx, t, strain);

    ctx.globalAlpha = 1;
  };

  /* Drawn outside the tank clip so gauges and hints never get sliced. */
  B.drawOverlay = function (ctx, t) {
    var i;
    B.drawNub(ctx, t);
    // stamina ring while plugged or hurting
    if (B.state === 'plugged' || B.stamina < HT.CFG.staminaMax * 0.999) {
      var frac = B.stamina / HT.CFG.staminaMax;
      var warn = frac < 0.34;
      var rr = B.r + 13;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(6,16,26,.30)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(B.x, B.y, rr, -Math.PI / 2, -Math.PI / 2 + HT.TAU); ctx.stroke();
      ctx.strokeStyle = warn ? (Math.sin(t * 18) > 0 ? '#ff6b6b' : '#ffb26b') : HT.hsl(HT.lerp(0, 160, frac), 95, 62);
      ctx.lineWidth = 5.5;
      ctx.beginPath(); ctx.arc(B.x, B.y, rr, -Math.PI / 2, -Math.PI / 2 + HT.TAU * frac); ctx.stroke();
      ctx.restore();
      B.drawStrainBar(ctx, t, frac, warn);
    }

    // blowout stars
    if (B.state === 'blowout') {
      for (i = 0; i < 4; i++) {
        var a = t * 6 + i * HT.TAU / 4;
        var sx = B.x + Math.cos(a) * (B.r + 16), sy = B.y - B.r * 0.7 + Math.sin(a) * 12;
        ctx.fillStyle = '#ffe27a';
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
        ctx.beginPath();
        for (var k = 0; k < 10; k++) {
          var aa = k * Math.PI / 5, rr2 = k % 2 ? 2.6 : 6.5;
          k ? ctx.lineTo(Math.cos(aa) * rr2, Math.sin(aa) * rr2) : ctx.moveTo(Math.cos(aa) * rr2, Math.sin(aa) * rr2);
        }
        ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }

    // sleep Zs
    if (B.face === 'sleep') {
      for (i = 0; i < 3; i++) {
        var zt = (t * 0.6 + i * 0.33) % 1;
        ctx.save();
        ctx.globalAlpha = (1 - zt) * 0.9;
        ctx.fillStyle = '#dff9ff';
        ctx.font = '700 ' + (12 + i * 5) + 'px "Trebuchet MS", sans-serif';
        ctx.fillText('z', B.x + B.r * 0.5 + zt * 26, B.y - B.r * 0.8 - zt * 42);
        ctx.restore();
      }
    }

    // predictive drop ghost
    if (B.hint) {
      var seat = L.seatPoint(B.hint, B.r);
      ctx.save();
      ctx.globalAlpha = 0.30 + 0.2 * Math.sin(t * 9);
      ctx.strokeStyle = '#a8ffe6'; ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 40;
      ctx.beginPath(); ctx.arc(seat.x, seat.y, B.r * 0.95, 0, HT.TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(seat.x, seat.y); ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
  };


  /* A ring centred on Bloopy sits exactly under a dragging thumb, so the
   * authoritative strain read is a bar parked well clear of him — pushed
   * away from the glass he is plugged into, and clamped inside the tank. */
  B.drawStrainBar = function (ctx, t, frac, warn) {
    var w = 92, h = 13;
    var ox = 0, oy = -(B.r + 42);
    if (B.state === 'plugged' && B.leak) {
      // shove it into open water, never over the wall or under the hand
      ox = -B.leak.nx * (B.r + 62);
      oy = -B.leak.ny * (B.r + 62) - (B.leak.ny !== 0 ? 0 : B.r + 30);
      if (B.leak.side === 'bottom') { ox = 0; oy = -(B.r + 52); }
    }
    var bx = HT.clamp(B.x + ox, T.x + w / 2 + 8, T.r - w / 2 - 8);
    var by = HT.clamp(B.y + oy, T.y + h + 12, T.b - h - 10);

    ctx.save();
    var pulse = warn ? 1 + Math.sin(t * 16) * 0.06 : 1;
    ctx.translate(bx, by); ctx.scale(pulse, pulse); ctx.translate(-bx, -by);

    HT.roundRect(ctx, bx - w / 2 - 3, by - h / 2 - 3, w + 6, h + 6, (h + 6) / 2);
    ctx.fillStyle = 'rgba(5,14,24,.88)'; ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = warn ? '#ff8a7a' : 'rgba(160,235,255,.55)';
    ctx.stroke();

    HT.roundRect(ctx, bx - w / 2, by - h / 2, w * HT.clamp(frac, 0, 1), h, h / 2);
    var g = ctx.createLinearGradient(bx - w / 2, 0, bx + w / 2, 0);
    if (warn) { g.addColorStop(0, '#ff5c5c'); g.addColorStop(1, '#ffb26b'); }
    else { g.addColorStop(0, '#37c8f0'); g.addColorStop(1, '#7ef0d8'); }
    ctx.fillStyle = g; ctx.fill();

    ctx.font = '900 9px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = warn ? '#fff' : '#cfe9ff';
    ctx.fillText(warn ? 'SLIPPING!' : 'GRIP ' + Math.round(frac * 100) + '%', bx, by + h / 2 + 10);
    ctx.restore();

    // last-resort read: the tank rim flashes when he is about to blow
    if (warn && B.state === 'plugged' && !HT.reduceMotion) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 9));
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 8;
      ctx.strokeRect(T.x - 4, T.y - 4, T.w + 8, T.h + 8);
      ctx.restore();
    }
  };

  /* The little bulge of Bloopy that squeezes out the far side of the glass. */
  B.drawNub = function (ctx, t) {
    if (B.plugAmt <= 0.05 || !B.leak) return;
    var lk = B.leak;
    var k = B.plugAmt * HT.clamp(1 - B.pull / 150, 0.15, 1);
    var hole = 5 + lk.sev * 3.6;
    var out = hole * 0.5 + 9 * k;
    var cx = lk.x + lk.nx * out * 0.55, cy = lk.y + lk.ny * out * 0.55;
    var rx = hole * 0.72 + 7 * k, ry = hole * 0.72 + 7 * k;
    var strain = B.strain();
    var sc = HT.smoothstep(0.32, 1, strain);
    var hue = HT.lerp(168, 22, sc * sc);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(lk.ny, lk.nx));
    var g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.3, 1, 0, 0, rx * 1.6);
    g.addColorStop(0, HT.hsl(hue + 12, 92, 76, 0.98));
    g.addColorStop(1, HT.hsl(hue - 10, 80, 48, 0.95));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * (1 + 0.16 * Math.sin(t * 7)), ry * (1 - 0.10 * Math.sin(t * 7)), 0, 0, HT.TAU);
    ctx.fill();
    ctx.strokeStyle = HT.hsl(hue + 18, 100, 84, 0.8); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(-rx * 0.3, -ry * 0.35, rx * 0.26, ry * 0.16, -0.5, 0, HT.TAU); ctx.fill();
    // droplets weeping past the plug on a gusher
    if (lk.sev === 2 && Math.random() < 0.25) {
      FX.spawn({
        x: cx + lk.nx * 4, y: cy + lk.ny * 4,
        vx: lk.nx * HT.rand(20, 70), vy: lk.ny * HT.rand(20, 70) + 20,
        r: HT.rand(1.2, 2.4), life: 1.4, g: 700, drag: 0.6,
        col: 'rgba(170,235,255,.8)', floorY: HT.FLOOR_Y + HT.rand(2, 12)
      });
    }
    ctx.restore();
  };

  B.drawFace = function (ctx, t, strain) {
    var gx = B.gazeQX, gy = B.gazeQY;
    var face = B.face;
    var eyeSep = B.r * 0.40, eyeY = -B.r * 0.14;
    var eyeR = B.r * 0.215;
    var squeezed = B.plugAmt > 0.4;
    var lean = 0;
    if (B.state === 'plugged' && B.leak) lean = -Math.atan2(B.leak.ny, B.leak.nx) * 0;

    ctx.save();
    ctx.translate(B.x, B.y);

    // face turns slightly toward gaze -> body language
    var fx = gx * B.r * 0.10, fy = gy * B.r * 0.10;
    ctx.translate(fx, fy);
    if (squeezed) ctx.scale(1 - 0.12 * B.plugAmt, 1 + 0.10 * B.plugAmt);

    var closed = B.blinking > 0 || face === 'sleep' || face === 'happy2';
    for (var s = -1; s <= 1; s += 2) {
      var ex = s * eyeSep, ey = eyeY;
      if (face === 'dizzy') {
        ctx.strokeStyle = '#123'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        var sp = t * 7 + (s > 0 ? 1 : 0);
        ctx.beginPath();
        for (var q = 0; q <= 22; q++) {
          var a = q / 22 * HT.TAU * 1.6 + sp, rr = (q / 22) * eyeR * 1.15;
          q ? ctx.lineTo(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr) : ctx.moveTo(ex, ey);
        }
        ctx.stroke();
        continue;
      }
      // sclera
      ctx.fillStyle = '#f6ffff';
      ctx.beginPath();
      var stretchY = face === 'strain' ? 0.78 : 1;
      ctx.ellipse(ex, ey, eyeR, eyeR * 1.10 * stretchY, 0, 0, HT.TAU);
      ctx.fill();
      if (closed) {
        ctx.strokeStyle = '#0c2430'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 0.9, ey);
        ctx.quadraticCurveTo(ex, ey + (face === 'sleep' ? eyeR * 0.7 : eyeR * 0.5), ex + eyeR * 0.9, ey);
        ctx.stroke();
      } else {
        var pr = eyeR * (face === 'happy' ? 0.60 : 0.52);
        var px = ex + gx * eyeR * 0.44, py = ey + gy * eyeR * 0.44;
        ctx.fillStyle = '#0c2430';
        ctx.beginPath(); ctx.arc(px, py, pr, 0, HT.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.95)';
        ctx.beginPath(); ctx.arc(px - pr * 0.34, py - pr * 0.4, pr * 0.34, 0, HT.TAU); ctx.fill();
      }
      // brows
      if (face === 'strain' || B.state === 'plugged' || strain > 0.5) {
        ctx.strokeStyle = '#0c2430'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - s * eyeR * 1.0, ey - eyeR * 1.5 + (s > 0 ? 0 : 0));
        ctx.lineTo(ex + s * eyeR * 0.9, ey - eyeR * 1.05);
        ctx.stroke();
      }
    }

    // mouth
    var my = B.r * 0.34, mw = B.r * 0.34;
    ctx.strokeStyle = '#0c2430'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (face === 'happy') {
      ctx.moveTo(-mw, my - 3);
      ctx.quadraticCurveTo(0, my + B.r * 0.30, mw, my - 3);
      ctx.stroke();
      ctx.fillStyle = '#ff7f9b';
      ctx.beginPath();
      ctx.moveTo(-mw * 0.8, my); ctx.quadraticCurveTo(0, my + B.r * 0.26, mw * 0.8, my);
      ctx.quadraticCurveTo(0, my + B.r * 0.06, -mw * 0.8, my); ctx.fill();
    } else if (face === 'strain' || B.state === 'plugged') {
      var wob = Math.sin(t * 26) * 2 * HT.clamp(strain * 2, 0.2, 1);
      ctx.moveTo(-mw, my + wob);
      ctx.lineTo(-mw * 0.5, my - 4 + wob); ctx.lineTo(0, my + 2 + wob);
      ctx.lineTo(mw * 0.5, my - 4 - wob); ctx.lineTo(mw, my - wob);
      ctx.stroke();
    } else if (face === 'pop' || face === 'dizzy') {
      ctx.ellipse(0, my, mw * 0.5, B.r * 0.20, 0, 0, HT.TAU);
      ctx.fillStyle = '#0c2430'; ctx.fill();
    } else if (face === 'sleep') {
      ctx.ellipse(0, my, mw * 0.28, B.r * 0.10 * (1 + Math.sin(t * 1.6) * 0.4), 0, 0, HT.TAU);
      ctx.fillStyle = '#0c2430'; ctx.fill();
    } else {
      ctx.moveTo(-mw * 0.7, my - 1);
      ctx.quadraticCurveTo(0, my + B.r * 0.13, mw * 0.7, my - 1);
      ctx.stroke();
    }

    // blush when very happy
    if (face === 'happy') {
      ctx.fillStyle = 'rgba(255,120,140,.35)';
      ctx.beginPath(); ctx.ellipse(-B.r * 0.62, B.r * 0.10, B.r * 0.16, B.r * 0.10, 0, 0, HT.TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(B.r * 0.62, B.r * 0.10, B.r * 0.16, B.r * 0.10, 0, 0, HT.TAU); ctx.fill();
    }
    ctx.restore();
  };
})();
