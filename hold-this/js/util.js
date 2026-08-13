/* BLOOPY, HOLD THIS! — util.js
 * Math, easing, rng, colour helpers + global tuning config.
 * Classic script (no modules) so the prototype also runs from file://.
 */
(function () {
  'use strict';
  var HT = (window.HT = window.HT || {});

  var TAU = Math.PI * 2;
  HT.TAU = TAU;

  HT.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  HT.lerp = function (a, b, t) { return a + (b - a) * t; };
  HT.inv = function (a, b, v) { return b === a ? 0 : (v - a) / (b - a); };
  HT.smooth = function (t) { t = HT.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  HT.smoothstep = function (a, b, v) { return HT.smooth(HT.inv(a, b, v)); };
  HT.rand = function (a, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); };
  HT.randInt = function (a, b) { return Math.floor(HT.rand(a, b + 1)); };
  HT.pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };
  HT.chance = function (p) { return Math.random() < p; };
  HT.dist = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); };
  HT.dist2 = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  HT.sign = function (v) { return v < 0 ? -1 : 1; };

  // frame-rate independent damping: v = approach(v, target, rate, dt)
  HT.approach = function (cur, target, rate, dt) {
    return target + (cur - target) * Math.exp(-rate * dt);
  };
  HT.moveTo = function (cur, target, step) {
    if (cur < target) return Math.min(cur + step, target);
    return Math.max(cur - step, target);
  };
  HT.angDiff = function (a, b) {
    var d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
    return d;
  };
  HT.angLerp = function (a, b, t) { return a + HT.angDiff(a, b) * t; };

  HT.easeOutBack = function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  HT.easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  HT.easeInCubic = function (t) { return t * t * t; };
  HT.easeOutElastic = function (t) {
    if (t <= 0) return 0; if (t >= 1) return 1;
    var c4 = TAU / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  };

  // deterministic rng for decals (cracks, gravel) so they don't shimmer
  HT.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  HT.hsl = function (h, s, l, a) {
    return 'hsla(' + (((h % 360) + 360) % 360).toFixed(1) + ',' + s.toFixed(1) + '%,' + l.toFixed(1) + '%,' + (a === undefined ? 1 : a) + ')';
  };
  HT.mixHex = function (c1, c2, t) {
    var a = HT.hex2rgb(c1), b = HT.hex2rgb(c2);
    return 'rgb(' + Math.round(HT.lerp(a[0], b[0], t)) + ',' + Math.round(HT.lerp(a[1], b[1], t)) + ',' + Math.round(HT.lerp(a[2], b[2], t)) + ')';
  };
  HT.hex2rgb = function (h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  /* Smooth closed path through points (Catmull-Rom -> cubic bezier). Used for
   * Bloopy's squishy silhouette and the sloshing waterline. */
  HT.blobPath = function (ctx, pts, closed) {
    var n = pts.length;
    if (n < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    var last = closed ? n : n - 1;
    for (var i = 0; i < last; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (!closed) {
        p0 = pts[Math.max(0, i - 1)]; p2 = pts[Math.min(n - 1, i + 1)]; p3 = pts[Math.min(n - 1, i + 2)];
      }
      ctx.bezierCurveTo(
        p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
        p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6,
        p2.x, p2.y);
    }
    if (closed) ctx.closePath();
  };

  HT.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* ---- world constants ---------------------------------------------- */
  HT.VIEW = { w: 1024, h: 640 };
  HT.TANK = { x: 152, y: 120, w: 720, h: 420 };
  HT.TANK.r = HT.TANK.x + HT.TANK.w;
  HT.TANK.b = HT.TANK.y + HT.TANK.h;
  HT.FLOOR_Y = 594;          // room floor (where spray puddles collect)
  HT.GRAVEL_H = 34;

  HT.CFG = {
    shiftSeconds: 150,        // one night shift -> sunrise
    startLevel: 0.90,
    maxLevel: 0.98,
    critLevel: 0.20,
    gaspSeconds: 9,
    drainBase: [0.0062, 0.0138, 0.0248],   // per severity, per second, at full pressure
    pluggedLeakFactor: [0, 0, 0.16],       // gushers still weep a little
    growSeconds: [15, 20, 999],            // time before a leak worsens
    repairNeed: [1, 2, 3],                 // repair bubbles required
    sealRefill: 0.062,
    idleRefill: 0.019,
    maxLeaks: 7,
    staminaMax: 100,
    staminaDrain: [9, 15, 22],
    staminaRegen: 30,
    blowoutSeconds: 2.4,
    comboWindow: 4.0,
    foodMax: 6,
    fishCount: 5
  };

  HT.reduceMotion = false;
  HT.now = function () { return performance.now() / 1000; };
})();
