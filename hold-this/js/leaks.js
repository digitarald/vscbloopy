/* BLOOPY, HOLD THIS! — leaks.js
 * A leak is a hole in the glass with pressure-driven drain, a growing crack,
 * an outward jet, an inward suction swirl, and a fear radius that scares fish.
 */
(function () {
  'use strict';
  var HT = window.HT, T = HT.TANK, FX = HT.FX, W = HT.World, A = HT.Audio;

  var L = HT.Leaks = { list: [], nextId: 1 };

  var SEV_COL = ['#7fe3ff', '#8ff0d8', '#ffd166'];
  var FEAR = [46, 104, 168];

  function makeCrack(seed, nx, ny) {
    var r = HT.mulberry32(seed);
    var arms = [];
    var n = 3 + Math.floor(r() * 3);
    // tangent along the glass surface
    var tx = -ny, ty = nx;
    for (var i = 0; i < n; i++) {
      var pts = [{ x: 0, y: 0 }];
      var dirSign = r() < 0.5 ? -1 : 1;
      var ang = (r() - 0.5) * 1.5;
      var len = 12 + r() * 26;
      var px = 0, py = 0;
      var segs = 3 + Math.floor(r() * 3);
      for (var s = 0; s < segs; s++) {
        ang += (r() - 0.5) * 0.9;
        var st = len * (0.5 + r() * 0.8);
        px += (tx * dirSign * Math.cos(ang) + nx * Math.sin(ang) * 0.25) * st * 0.5;
        py += (ty * dirSign * Math.cos(ang) + ny * Math.sin(ang) * 0.25) * st * 0.5;
        pts.push({ x: px, y: py });
      }
      arms.push(pts);
    }
    return arms;
  }

  L.reset = function () { L.list.length = 0; L.nextId = 1; };

  L.spawn = function (severity, sideHint) {
    var side = sideHint || HT.pick(['left', 'right', 'bottom', 'bottom']);
    var x, y, nx, ny;
    var surfaceMargin = 26;
    for (var tries = 0; tries < 30; tries++) {
      if (side === 'left') { x = T.x; nx = -1; ny = 0; y = HT.rand(W.restY() + surfaceMargin, T.b - 26); }
      else if (side === 'right') { x = T.r; nx = 1; ny = 0; y = HT.rand(W.restY() + surfaceMargin, T.b - 26); }
      else { y = T.b; nx = 0; ny = 1; x = HT.rand(T.x + 40, T.r - 40); }
      var ok = true;
      for (var i = 0; i < L.list.length; i++) {
        if (HT.dist(x, y, L.list[i].x, L.list[i].y) < 96) { ok = false; break; }
      }
      if (ok) break;
      side = HT.pick(['left', 'right', 'bottom', 'bottom']);
    }
    if (y > T.b - 24 && side !== 'bottom') y = T.b - 24;

    var lk = {
      id: L.nextId++, x: x, y: y, nx: nx, ny: ny, side: side,
      sev: HT.clamp(severity | 0, 0, 2),
      repair: 0, need: HT.CFG.repairNeed[HT.clamp(severity | 0, 0, 2)],
      plugged: false, sealed: false, sealT: 0,
      growT: 0, age: 0, born: 0, pulse: 1.6,
      crack: makeCrack(Math.floor(Math.random() * 1e9), nx, ny),
      crackGrow: 0, emit: 0, incoming: 0, drip: 0, targetedBy: null
    };
    L.list.push(lk);
    A.newLeak();
    FX.ring(x, y, { r: 4, r1: 74, life: 0.5, col: 'rgba(255,220,140,', w: 4 });
    FX.kick(HT.reduceMotion ? 0 : 5, 40);
    W.splash(HT.clamp(x, T.x + 4, T.r - 4), 14);
    return lk;
  };

  /* A leak may only be "plugged" while Bloopy is actually seated in it.
   * Enforced every frame so no reset path can leave a phantom plug behind
   * (Bucket Brigade used to do exactly that). */
  L.syncPlugs = function () {
    var B = HT.Bloopy;
    var seated = (B.state === 'plugged') ? B.leak : null;
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      lk.plugged = (!lk.sealed && lk === seated);
    }
  };

  /* Hard reset used by Bucket Brigade / restarts. */
  L.clearPlugs = function () {
    for (var i = 0; i < L.list.length; i++) L.list[i].plugged = false;
  };

  L.pressure = function (lk) {
    var sy = W.surfaceY(HT.clamp(lk.x, T.x, T.r));
    var depth = lk.y - sy;
    if (depth <= 2) return 0;
    return HT.clamp(depth / (T.h * 0.72), 0.12, 1);
  };
  L.active = function (lk) { return !lk.sealed && L.pressure(lk) > 0; };
  L.sprayPower = function (lk) {
    if (lk.sealed) return 0;
    var p = L.pressure(lk);
    if (p <= 0) return 0;
    var f = lk.plugged ? HT.CFG.pluggedLeakFactor[lk.sev] : 1;
    return p * (0.4 + 0.3 * lk.sev) * f;
  };
  L.repairable = function (lk) {
    if (lk.sealed) return false;
    return L.sprayPower(lk) < 0.30;
  };
  /* Fear shrinks as the tank empties. Without this, three gushers in a
   * low tank blanket every cubic inch of water, no fish can ever reach a
   * leak, and the run dies for reasons the player cannot see. Scaling by
   * headroom guarantees a corridor without removing the mechanic. */
  L.fearScale = function () {
    var depth = (T.b - 16) - (W.restY() + 12);
    return HT.clamp(depth / 260, 0.42, 1);
  };
  L.fearRadius = function (lk) {
    var sp = L.sprayPower(lk);
    if (sp <= 0.02) return 0;
    return FEAR[lk.sev] * HT.clamp(sp / (0.4 + 0.3 * lk.sev), 0.2, 1.2) * L.fearScale();
  };
  L.seatPoint = function (lk, r) {
    return { x: lk.x - lk.nx * r * 0.42, y: lk.y - lk.ny * r * 0.42 };
  };
  L.plugPoint = function (lk) { return { x: lk.x, y: lk.y }; };

  L.totalHiss = function () {
    var s = 0;
    for (var i = 0; i < L.list.length; i++) s += L.sprayPower(L.list[i]);
    return HT.clamp(s * 0.8, 0, 1.4);
  };

  L.nearest = function (x, y, filter) {
    var best = null, bd = 1e9;
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      if (filter && !filter(lk)) continue;
      var d = HT.dist2(x, y, lk.x, lk.y);
      if (d < bd) { bd = d; best = lk; }
    }
    return best;
  };
  L.activeCount = function () {
    var n = 0;
    for (var i = 0; i < L.list.length; i++) if (!L.list[i].sealed) n++;
    return n;
  };

  L.deliver = function (lk, amount, game) {
    if (lk.sealed) return false;
    lk.repair += (amount || 1);
    lk.pulse = 1.9;
    FX.ring(lk.x, lk.y, { r: 6, r1: 58, life: 0.4, col: 'rgba(180,255,220,', w: 3 });
    if (lk.repair >= lk.need) { L.seal(lk, game); return true; }
    A.bubbleUp();
    return false;
  };

  L.seal = function (lk, game) {
    lk.sealed = true; lk.plugged = false; lk.sealT = 0;
    if (game) game.onSeal(lk);
  };

  L.update = function (dt, game) {
    L.syncPlugs();
    for (var i = L.list.length - 1; i >= 0; i--) {
      var lk = L.list[i];
      lk.age += dt;
      lk.pulse = HT.approach(lk.pulse, 1, 6, dt);
      lk.crackGrow = HT.approach(lk.crackGrow, 1, 3, dt);

      if (lk.sealed) {
        lk.sealT += dt;
        if (lk.sealT > 2.6) L.list.splice(i, 1);
        continue;
      }
      var press = L.pressure(lk);
      var wet = press > 0;

      // escalate if ignored
      if (wet && !lk.plugged && lk.sev < 2) {
        lk.growT += dt;
        if (lk.growT > HT.CFG.growSeconds[lk.sev]) {
          lk.growT = 0; lk.sev++; lk.need = HT.CFG.repairNeed[lk.sev];
          lk.crackGrow = 0; lk.pulse = 2.2;
          lk.crack = lk.crack.concat(makeCrack(Math.floor(Math.random() * 1e9), lk.nx, lk.ny));
          A.crack(); FX.kick(HT.reduceMotion ? 0 : 9, 55, 0.12);
          FX.text(lk.x - lk.nx * 34, lk.y - 26, 'WIDENING!', { col: '#ffbe5c', size: 19, life: 1.1 });
        }
      } else { lk.growT = Math.max(0, lk.growT - dt * 0.7); }

      // drain
      if (wet) {
        var f = lk.plugged ? HT.CFG.pluggedLeakFactor[lk.sev] : 1;
        var rate = HT.CFG.drainBase[lk.sev] * press * f * game.difficulty;
        if (rate > 0) W.drain(rate * dt, lk.x);
      }

      // spray fx
      var sp = L.sprayPower(lk);
      lk.emit += dt * (sp * 120 + (sp > 0 ? 8 : 0)) * (HT.reduceMotion ? 0.4 : 1);
      while (lk.emit > 1) {
        lk.emit -= 1;
        var spd = 90 + sp * 620 + HT.rand(-40, 60);
        var spread = 0.30 - 0.10 * sp;
        var base = Math.atan2(lk.ny, lk.nx);
        var a = base + HT.rand(-spread, spread);
        FX.spawn({
          x: lk.x + lk.nx * 4, y: lk.y + lk.ny * 4,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - (lk.side === 'bottom' ? 0 : HT.rand(0, 60)),
          r: HT.rand(1.4, 2.2 + sp * 2.6), life: HT.rand(0.5, 1.2),
          g: 1250, drag: 0.22, col: 'rgba(178,236,255,.92)',
          floorY: HT.FLOOR_Y + HT.rand(2, 16), onFloor: onFloorSplat
        });
        if (Math.random() < 0.25) {
          FX.spawn({
            x: lk.x + lk.nx * 8, y: lk.y + lk.ny * 8,
            vx: Math.cos(a) * spd * 0.4, vy: Math.sin(a) * spd * 0.4,
            r: HT.rand(6, 16), life: HT.rand(0.3, 0.7), g: 60, drag: 1.6,
            kind: 'mist', col: 'rgba(200,245,255,.6)'
          });
        }
      }
      // inward suction bubbles
      if (sp > 0.05 && Math.random() < dt * 26 * (HT.reduceMotion ? 0.3 : 1)) {
        var ang2 = Math.atan2(lk.ny, lk.nx) + Math.PI + HT.rand(-1.1, 1.1);
        var d0 = HT.rand(30, 90);
        FX.spawn({
          x: lk.x + Math.cos(ang2) * d0, y: lk.y + Math.sin(ang2) * d0,
          vx: -Math.cos(ang2) * d0 * 1.6, vy: -Math.sin(ang2) * d0 * 1.6,
          r: HT.rand(1.2, 3), life: 0.62, g: 0, drag: 0.1,
          kind: 'bubble'
        });
      }
      // drips down the outside of the glass
      lk.drip += dt * sp * 4;
      if (lk.drip > 1) {
        lk.drip = 0;
        FX.spawn({
          x: lk.x + lk.nx * 6, y: lk.y + lk.ny * 6,
          vx: lk.nx * 12, vy: 30, r: HT.rand(1.6, 3.2), life: 2.2, g: 620, drag: 0.9,
          col: 'rgba(160,230,255,.7)', floorY: HT.FLOOR_Y + HT.rand(2, 14), onFloor: onFloorSplat
        });
      }
    }
  };

  function onFloorSplat(p) {
    if (p.splatted) return;
    p.splatted = true;
    if (Math.random() < 0.35) W.floorSplat(p.x);
  }

  /* ---- rendering ----------------------------------------------------- */
  L.drawCracks = function (ctx, t) {
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      var fade = lk.sealed ? HT.clamp(1 - lk.sealT / 2.6, 0, 1) : 1;
      ctx.save();
      ctx.translate(lk.x, lk.y);
      ctx.globalAlpha = 0.85 * fade;
      var g = lk.crackGrow;
      for (var a = 0; a < lk.crack.length; a++) {
        var arm = lk.crack[a];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (var p = 1; p < arm.length; p++) {
          var k = HT.clamp(g * arm.length - p + 1, 0, 1);
          if (k <= 0) break;
          ctx.lineTo(arm[p].x * k + arm[p - 1].x * (1 - k), arm[p].y * k + arm[p - 1].y * (1 - k));
        }
        ctx.strokeStyle = 'rgba(240,252,255,.55)';
        ctx.lineWidth = 2.2; ctx.stroke();
        ctx.strokeStyle = 'rgba(20,30,45,.5)';
        ctx.lineWidth = 0.9; ctx.stroke();
      }
      ctx.restore();
    }
  };

  L.drawHoles = function (ctx, t) {
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      var r = (5 + lk.sev * 3.6) * lk.pulse;
      var fade = lk.sealed ? HT.clamp(1 - lk.sealT / 2.6, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      if (lk.sealed) {
        // healed patch: glowing lens
        var sg = ctx.createRadialGradient(lk.x, lk.y, 0, lk.x, lk.y, 26);
        sg.addColorStop(0, 'rgba(180,255,214,.9)');
        sg.addColorStop(1, 'rgba(180,255,214,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(lk.x, lk.y, 26, 0, HT.TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(6,20,30,.92)';
        ctx.beginPath(); ctx.arc(lk.x, lk.y, r, 0, HT.TAU); ctx.fill();
        ctx.strokeStyle = SEV_COL[lk.sev]; ctx.lineWidth = 2.2;
        ctx.globalAlpha = fade * (0.55 + 0.45 * Math.sin(t * (5 + lk.sev * 3)) * 0.5 + 0.22);
        ctx.beginPath(); ctx.arc(lk.x, lk.y, r + 2.5, 0, HT.TAU); ctx.stroke();
        ctx.globalAlpha = fade;

        L.drawRepairBadge(ctx, lk, t, fade);
        // fear radius (subtle, teaches the mechanic)
        var fr = L.fearRadius(lk);
        if (fr > 6 && !HT.reduceMotion) {
          ctx.globalAlpha = fade * 0.10;
          ctx.strokeStyle = '#ff9d6b'; ctx.lineWidth = 2;
          ctx.setLineDash([7, 11]);
          ctx.lineDashOffset = -t * 26;
          ctx.beginPath(); ctx.arc(lk.x, lk.y, fr, 0, HT.TAU); ctx.stroke();
          ctx.setLineDash([]);
        }
        // safe-to-repair marker
        if (L.repairable(lk)) {
          ctx.globalAlpha = fade * (0.5 + 0.3 * Math.sin(t * 6));
          ctx.strokeStyle = '#9dffd2'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(lk.x, lk.y, r + 10 + Math.sin(t * 4) * 2, 0, HT.TAU); ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };


  /* High-contrast "how many bubbles left" badge. Sits on a dark pill so it
   * survives bright water, caustics and spray, and slides clear of Bloopy
   * when he is plugged into that same hole. */
  L.drawRepairBadge = function (ctx, lk, t, fade) {
    var left = lk.need - lk.repair;
    if (left <= 0) return;
    var B = HT.Bloopy;
    // push it straight out along the wall normal; far enough to clear a
    // plugged Bloopy, never onto the frame or under the gravel
    var inward = lk.plugged ? B.r + 40 : 36;
    var bx = lk.x - lk.nx * inward;
    var by = lk.y - lk.ny * inward;

    var pipR = 5.2, gap = 15;
    var w = lk.need * gap + 16;
    var h = 22;
    bx = HT.clamp(bx, T.x + w / 2 + 10, T.r - w / 2 - 10);
    by = HT.clamp(by, T.y + h / 2 + 10, T.b - h / 2 - 14);

    var urgent = L.repairable(lk);
    ctx.save();
    ctx.globalAlpha = fade;
    // pill
    HT.roundRect(ctx, bx - w / 2, by - h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(5,14,24,.86)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = urgent ? 'rgba(157,255,210,' + (0.75 + 0.25 * Math.sin(t * 6)) + ')' : 'rgba(255,168,120,.7)';
    ctx.stroke();
    // pips
    for (var k = 0; k < lk.need; k++) {
      var px = bx - (lk.need - 1) * gap / 2 + k * gap;
      var done = k < lk.repair;
      ctx.beginPath(); ctx.arc(px, by, pipR, 0, HT.TAU);
      if (done) {
        ctx.fillStyle = '#9dffd2';
        ctx.shadowColor = 'rgba(157,255,210,.9)'; ctx.shadowBlur = 8;
        ctx.fill(); ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.10)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = urgent ? '#eafff6' : '#ffc79a';
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  /* Chunky jet ribbon outside the glass — reads at a glance. */
  L.drawJets = function (ctx, t) {
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      var sp = L.sprayPower(lk);
      if (sp <= 0.02) continue;
      var len = 24 + sp * 210;
      var wdt = 3 + sp * 12;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(lk.x, lk.y);
      ctx.rotate(Math.atan2(lk.ny, lk.nx));
      var g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(220,250,255,.95)');
      g.addColorStop(1, 'rgba(150,220,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -wdt * 0.5);
      for (var s = 0; s <= 10; s++) {
        var f = s / 10;
        var yy = Math.sin(t * 11 + f * 5) * f * wdt * 0.55;
        ctx.lineTo(len * f, yy - wdt * 0.5 * (1 - f * 0.35) - (lk.side === 'bottom' ? 0 : f * f * 26));
      }
      for (var s2 = 10; s2 >= 0; s2--) {
        var f2 = s2 / 10;
        var yy2 = Math.sin(t * 11 + f2 * 5) * f2 * wdt * 0.55;
        ctx.lineTo(len * f2, yy2 + wdt * 0.5 * (1 - f2 * 0.35) - (lk.side === 'bottom' ? 0 : f2 * f2 * 26));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
})();
