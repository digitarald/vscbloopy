/* BLOOPY, HOLD THIS! — fx.js
 * Particles, floating text, screen shake, hit-stop, flashes, ripples.
 * Everything respects HT.reduceMotion (counts scale down, shake -> 0).
 */
(function () {
  'use strict';
  var HT = window.HT;

  var FX = HT.FX = {
    parts: [], texts: [], rings: [], strands: [],
    shake: 0, shakeX: 0, shakeY: 0, flash: 0, flashColor: '255,255,255',
    hitstop: 0, chroma: 0
  };

  var MAXP = 900;

  FX.reset = function () {
    FX.parts.length = 0; FX.texts.length = 0; FX.rings.length = 0;
    FX.shake = 0; FX.flash = 0; FX.hitstop = 0; FX.chroma = 0;
  };

  FX.mul = function () { return HT.reduceMotion ? 0.35 : 1; };

  /* kind: 'drop' | 'bubble' | 'spark' | 'mist' | 'heart' | 'goo' | 'star' */
  FX.spawn = function (o) {
    if (FX.parts.length > MAXP) return;
    FX.parts.push({
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0,
      r: o.r || 3, life: o.life || 1, max: o.life || 1,
      g: o.g === undefined ? 900 : o.g,
      drag: o.drag === undefined ? 0.6 : o.drag,
      kind: o.kind || 'drop', col: o.col || '#8fe9ff',
      spin: o.spin || 0, rot: o.rot || 0, wob: Math.random() * 6.28,
      floorY: o.floorY, onFloor: o.onFloor, fade: o.fade === undefined ? 1 : o.fade
    });
  };

  FX.burst = function (x, y, n, opt) {
    n = Math.round(n * FX.mul());
    for (var i = 0; i < n; i++) {
      var a = opt.a0 === undefined ? Math.random() * HT.TAU : HT.rand(opt.a0, opt.a1);
      var s = HT.rand(opt.s0 || 40, opt.s1 || 200);
      FX.spawn({
        x: x + HT.rand(-3, 3), y: y + HT.rand(-3, 3),
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        r: HT.rand(opt.r0 || 1.5, opt.r1 || 4.5),
        life: HT.rand(opt.l0 || 0.4, opt.l1 || 1.0),
        g: opt.g, drag: opt.drag, kind: opt.kind, col: opt.col,
        floorY: opt.floorY, onFloor: opt.onFloor
      });
    }
  };

  FX.text = function (x, y, str, opt) {
    opt = opt || {};
    FX.texts.push({
      x: HT.clamp(x, 92, HT.VIEW.w - 92), y: HT.clamp(y, 84, HT.VIEW.h - 30), str: str, life: opt.life || 1.1, max: opt.life || 1.1,
      col: opt.col || '#ffffff', size: opt.size || 22, vy: opt.vy === undefined ? -46 : opt.vy,
      vx: opt.vx || 0, weight: opt.weight || 800, pop: opt.pop === undefined ? 1 : opt.pop,
      shadow: opt.shadow || 'rgba(0,0,0,.45)'
    });
  };

  FX.ring = function (x, y, opt) {
    opt = opt || {};
    FX.rings.push({
      x: x, y: y, r: opt.r || 6, r1: opt.r1 || 70, life: opt.life || 0.5, max: opt.life || 0.5,
      col: opt.col || 'rgba(190,245,255,', w: opt.w || 4, sq: opt.sq || 1
    });
  };

  FX.kick = function (amount, stopMs, flash) {
    if (!HT.reduceMotion) FX.shake = Math.max(FX.shake, amount);
    FX.hitstop = Math.max(FX.hitstop, (stopMs || 0) / 1000);
    if (flash) FX.flash = Math.max(FX.flash, flash);
    if (!HT.reduceMotion) FX.chroma = Math.max(FX.chroma, amount * 0.05);
  };

  FX.update = function (dt) {
    var i, p;
    for (i = FX.parts.length - 1; i >= 0; i--) {
      p = FX.parts[i];
      p.life -= dt;
      if (p.life <= 0) { FX.parts.splice(i, 1); continue; }
      if (p.kind === 'bubble') {
        p.wob += dt * 6;
        p.x += Math.cos(p.wob) * 14 * dt;
        p.vy += -260 * dt;
      } else if (p.kind === 'heart' || p.kind === 'star') {
        p.vy += -30 * dt;
      } else {
        p.vy += p.g * dt;
      }
      var d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.floorY !== undefined && p.y > p.floorY && p.vy > 0) {
        if (p.onFloor) p.onFloor(p);
        p.y = p.floorY; p.vy *= -0.28; p.vx *= 0.5;
        if (Math.abs(p.vy) < 24) { p.life = Math.min(p.life, 0.12); p.vy = 0; }
      }
    }
    for (i = FX.texts.length - 1; i >= 0; i--) {
      var t = FX.texts[i];
      t.life -= dt; t.y += t.vy * dt; t.x += t.vx * dt; t.vy *= Math.exp(-1.6 * dt);
      if (t.life <= 0) FX.texts.splice(i, 1);
    }
    for (i = FX.rings.length - 1; i >= 0; i--) {
      var r = FX.rings[i]; r.life -= dt; if (r.life <= 0) FX.rings.splice(i, 1);
    }
    FX.shake = HT.approach(FX.shake, 0, 9, dt);
    FX.chroma = HT.approach(FX.chroma, 0, 8, dt);
    FX.flash = HT.approach(FX.flash, 0, 9, dt);
    if (FX.shake > 0.05) {
      FX.shakeX = HT.rand(-1, 1) * FX.shake;
      FX.shakeY = HT.rand(-1, 1) * FX.shake;
    } else { FX.shakeX = FX.shakeY = 0; }
  };

  function heartPath(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.35, y - s, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.35, y - s, x + s, y - s * 0.5, x, y + s * 0.35);
    ctx.closePath();
  }
  function starPath(ctx, x, y, s, rot) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = rot + i * Math.PI / 4;
      var rr = i % 2 ? s * 0.34 : s;
      var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  FX.heartPath = heartPath;

  FX.drawParticles = function (ctx, layer) {
    for (var i = 0; i < FX.parts.length; i++) {
      var p = FX.parts[i];
      if (layer && p.layer !== layer) { if (p.layer) continue; }
      var a = HT.clamp(p.life / p.max, 0, 1);
      var al = p.fade ? a : 1;
      ctx.globalAlpha = al;
      if (p.kind === 'bubble') {
        ctx.strokeStyle = 'rgba(220,250,255,' + (0.75 * al) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, HT.TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.18 * al) + ')'; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * al) + ')';
        ctx.beginPath(); ctx.arc(p.x - p.r * 0.32, p.y - p.r * 0.32, Math.max(0.6, p.r * 0.22), 0, HT.TAU); ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.fillStyle = p.col; heartPath(ctx, p.x, p.y, p.r * (0.6 + 0.7 * a)); ctx.fill();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.col; starPath(ctx, p.x, p.y, p.r * (0.4 + 1.2 * a), p.rot); ctx.fill();
      } else if (p.kind === 'mist') {
        ctx.fillStyle = p.col;
        ctx.globalAlpha = al * 0.35;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - a * 0.6), 0, HT.TAU); ctx.fill();
      } else if (p.kind === 'goo') {
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * (1 + HT.clamp(p.vy / 700, -0.4, 0.9)), 0, 0, HT.TAU); ctx.fill();
      } else {
        // stretched water drop
        var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        var ang = Math.atan2(p.vy, p.vx);
        var st = HT.clamp(sp / 420, 0, 1.9);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.ellipse(0, 0, p.r * (1 + st), p.r * (1 - st * 0.28), 0, 0, HT.TAU); ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  };

  FX.drawRings = function (ctx) {
    for (var i = 0; i < FX.rings.length; i++) {
      var r = FX.rings[i];
      var t = 1 - r.life / r.max;
      var rr = HT.lerp(r.r, r.r1, HT.easeOutCubic(t));
      ctx.strokeStyle = r.col + (1 - t) * 0.85 + ')';
      ctx.lineWidth = r.w * (1 - t * 0.7);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rr, rr * r.sq, 0, 0, HT.TAU);
      ctx.stroke();
    }
  };

  FX.drawTexts = function (ctx) {
    for (var i = 0; i < FX.texts.length; i++) {
      var t = FX.texts[i];
      var k = t.life / t.max;
      var pop = t.pop ? HT.lerp(1.45, 1, HT.clamp((1 - k) * 5, 0, 1)) : 1;
      ctx.save();
      ctx.globalAlpha = HT.clamp(k * 1.8, 0, 1);
      ctx.translate(t.x, t.y); ctx.scale(pop, pop);
      ctx.font = t.weight + ' ' + t.size + 'px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 5;
      ctx.strokeStyle = t.shadow; ctx.strokeText(t.str, 0, 0);
      ctx.fillStyle = t.col; ctx.fillText(t.str, 0, 0);
      ctx.restore();
    }
  };
})();
