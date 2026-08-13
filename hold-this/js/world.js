/* BLOOPY, HOLD THIS! — world.js
 * Room, tank, gravel/plants, 1D spring waterline, caustics, glass, puddles, sky.
 */
(function () {
  'use strict';
  var HT = window.HT, T = HT.TANK, FX = HT.FX;

  var N = 128;                       // waterline columns
  var W = HT.World = {
    level: HT.CFG.startLevel,
    h: new Float32Array(N), v: new Float32Array(N),
    lost: 0, puddle: 0, puddleR: 0,
    dawn: 0,                          // 0 night -> 1 sunrise
    tint: 0
  };

  var colW = T.w / (N - 1);
  var rngDeco = HT.mulberry32(20260808);

  /* --- static decor generated once (deterministic) -------------------- */
  var gravel = [], plants = [], stars = [], bubblerX = T.x + 96;
  (function build() {
    for (var i = 0; i < 260; i++) {
      gravel.push({
        x: T.x + rngDeco() * T.w,
        y: T.b - rngDeco() * HT.GRAVEL_H - 2,
        r: 3 + rngDeco() * 5.5,
        h: 190 + rngDeco() * 40,
        l: 26 + rngDeco() * 22,
        rot: rngDeco() * 3.14
      });
    }
    var spots = [T.x + 62, T.x + 140, T.x + 250, T.r - 250, T.r - 150, T.r - 60, T.x + 380];
    for (var p = 0; p < spots.length; p++) {
      var blades = [];
      var nb = 4 + Math.floor(rngDeco() * 5);
      for (var b = 0; b < nb; b++) {
        blades.push({
          off: (rngDeco() - 0.5) * 34,
          len: 70 + rngDeco() * 130,
          w: 6 + rngDeco() * 8,
          curve: (rngDeco() - 0.5) * 1.4,
          ph: rngDeco() * 6.28,
          hue: 128 + rngDeco() * 55,
          lit: 22 + rngDeco() * 16
        });
      }
      plants.push({ x: spots[p], blades: blades });
    }
    for (var s = 0; s < 90; s++) {
      stars.push({ x: 26 + rngDeco() * 100, y: 92 + rngDeco() * 140, r: rngDeco() * 1.4 + 0.3, ph: rngDeco() * 6.28 });
    }
  })();

  W.reset = function () {
    W.level = HT.CFG.startLevel; W.lost = 0; W.puddle = 0; W.puddleR = 0; W.dawn = 0;
    for (var i = 0; i < N; i++) { W.h[i] = 0; W.v[i] = 0; }
  };

  W.restY = function (lv) {
    lv = lv === undefined ? W.level : lv;
    return T.b - T.h * HT.clamp(lv, 0, 1);
  };
  W.idx = function (x) { return HT.clamp(Math.round((x - T.x) / colW), 0, N - 1); };
  W.surfaceY = function (x) {
    var f = HT.clamp((x - T.x) / colW, 0, N - 1);
    var i = Math.floor(f), t = f - i, j = Math.min(N - 1, i + 1);
    return W.restY() + HT.lerp(W.h[i], W.h[j], t);
  };

  W.splash = function (x, power, opts) {
    opts = opts || {};
    var i = W.idx(x);
    var spread = opts.spread || 3;
    for (var k = -spread; k <= spread; k++) {
      var j = HT.clamp(i + k, 0, N - 1);
      W.v[j] += power * (1 - Math.abs(k) / (spread + 1));
    }
    if (opts.silent) return;
    var y = W.surfaceY(x);
    var n = HT.clamp(Math.abs(power) / 26, 2, 20);
    FX.burst(x, y, n, {
      a0: -Math.PI * 0.92, a1: -Math.PI * 0.08, s0: 60, s1: 60 + Math.abs(power) * 2.2,
      r0: 1.4, r1: 4, l0: 0.35, l1: 0.85, g: 900, drag: 0.25, col: 'rgba(180,240,255,.9)'
    });
    FX.ring(x, y, { r: 4, r1: 34 + Math.abs(power) * 0.8, life: 0.45, sq: 0.22, col: 'rgba(200,250,255,', w: 2.5 });
  };

  W.addLevel = function (d) {
    W.level = HT.clamp(W.level + d, 0, HT.CFG.maxLevel);
  };
  W.drain = function (d, x) {
    var before = W.level;
    W.level = HT.clamp(W.level - d, 0, 1);
    W.lost += (before - W.level);
    if (x !== undefined) W.v[W.idx(x)] += d * 320;
  };

  W.update = function (dt, t) {
    // spring waterline
    var k = 26, damp = 3.2, spread = 0.26;
    var i;
    for (i = 0; i < N; i++) {
      var a = -k * W.h[i] - damp * W.v[i];
      W.v[i] += a * dt;
      W.h[i] += W.v[i] * dt;
    }
    var ld = new Float32Array(N), rd = new Float32Array(N);
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < N; i++) {
        if (i > 0) { ld[i] = spread * (W.h[i] - W.h[i - 1]); W.v[i - 1] += ld[i]; }
        if (i < N - 1) { rd[i] = spread * (W.h[i] - W.h[i + 1]); W.v[i + 1] += rd[i]; }
      }
      for (i = 0; i < N; i++) {
        if (i > 0) W.h[i - 1] += ld[i] * dt * 12;
        if (i < N - 1) W.h[i + 1] += rd[i] * dt * 12;
      }
    }
    // gentle ambient chop
    for (i = 0; i < N; i++) W.v[i] += Math.sin(t * 1.7 + i * 0.22) * 0.9 * dt * 12;

    W.puddle = HT.clamp(W.lost * 3.4, 0, 1);
    W.puddleR = HT.lerp(W.puddleR, W.puddle, 1 - Math.exp(-2 * dt));

    // ambient bubbler
    if (Math.random() < dt * 7) {
      FX.spawn({
        x: bubblerX + HT.rand(-6, 6), y: T.b - 6, vy: -HT.rand(40, 90),
        r: HT.rand(1.6, 4.4), life: HT.rand(2.4, 4), kind: 'bubble', g: 0, drag: 0.1
      });
    }
  };

  /* ---------- sky / room --------------------------------------------- */
  W.drawRoom = function (ctx, t) {
    var d = W.dawn;
    var g = ctx.createLinearGradient(0, 0, 0, HT.VIEW.h);
    g.addColorStop(0, HT.mixHex('#0a1030', '#3a2a54', d));
    g.addColorStop(0.45, HT.mixHex('#101a3c', '#7d4a63', d));
    g.addColorStop(1, HT.mixHex('#161b34', '#4d3247', d));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, HT.VIEW.w, HT.VIEW.h);

    // window with sky
    var wx = 18, wy = 78, ww = 118, wh = 186;
    ctx.save();
    HT.roundRect(ctx, wx, wy, ww, wh, 10); ctx.clip();
    var sg = ctx.createLinearGradient(0, wy, 0, wy + wh);
    sg.addColorStop(0, HT.mixHex('#050b26', '#2b3d86', d));
    sg.addColorStop(0.6, HT.mixHex('#0b1540', '#e07a52', d));
    sg.addColorStop(1, HT.mixHex('#141d46', '#ffc46b', d));
    ctx.fillStyle = sg; ctx.fillRect(wx, wy, ww, wh);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var tw = 0.5 + 0.5 * Math.sin(t * 2 + s.ph);
      ctx.globalAlpha = HT.clamp((1 - d * 1.5), 0, 1) * tw;
      ctx.fillStyle = '#eaf2ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, HT.TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // moon -> sun
    var sunY = HT.lerp(wy + 44, wy + wh - 52, d);
    var sunX = wx + ww * 0.6;
    ctx.fillStyle = HT.mixHex('#e8ecff', '#ffe9a8', d);
    ctx.shadowBlur = 26; ctx.shadowColor = HT.mixHex('#aebbff', '#ffd27a', d);
    ctx.beginPath(); ctx.arc(sunX, sunY, HT.lerp(13, 20, d), 0, HT.TAU); ctx.fill();
    ctx.shadowBlur = 0;
    if (d < 0.5) { // moon bite
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(sunX + 7, sunY - 5, HT.lerp(11, 0, d * 2), 0, HT.TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(20,16,30,.85)'; ctx.lineWidth = 7;
    HT.roundRect(ctx, wx, wy, ww, wh, 10); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();

    // floor
    var fg = ctx.createLinearGradient(0, HT.FLOOR_Y - 20, 0, HT.VIEW.h);
    fg.addColorStop(0, HT.mixHex('#1c2242', '#4b3450', d));
    fg.addColorStop(1, HT.mixHex('#0d1128', '#2a1c33', d));
    ctx.fillStyle = fg; ctx.fillRect(0, HT.FLOOR_Y, HT.VIEW.w, HT.VIEW.h - HT.FLOOR_Y);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2;
    for (var fx = -40; fx < HT.VIEW.w + 200; fx += 74) {
      ctx.beginPath(); ctx.moveTo(fx, HT.VIEW.h); ctx.lineTo(fx + 46, HT.FLOOR_Y); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, HT.FLOOR_Y); ctx.lineTo(HT.VIEW.w, HT.FLOOR_Y); ctx.stroke();

    // stand under tank
    ctx.fillStyle = HT.mixHex('#241a2e', '#3b2739', d);
    HT.roundRect(ctx, T.x - 18, T.b + 8, T.w + 36, HT.FLOOR_Y - T.b - 8, 6); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.fillRect(T.x - 18, T.b + 8, T.w + 36, 8);
  };

  W.drawTankBack = function (ctx, t) {
    // inner backdrop
    var g = ctx.createLinearGradient(0, T.y, 0, T.b);
    g.addColorStop(0, HT.mixHex('#0c2b3f', '#3a3a56', W.dawn));
    g.addColorStop(1, HT.mixHex('#06202f', '#1d3348', W.dawn));
    ctx.fillStyle = g;
    ctx.fillRect(T.x, T.y, T.w, T.h);

    // soft light shaft from window
    ctx.save();
    ctx.beginPath(); ctx.rect(T.x, T.y, T.w, T.h); ctx.clip();
    var lg = ctx.createLinearGradient(T.x, T.y, T.x + 460, T.b);
    lg.addColorStop(0, 'rgba(255,226,176,' + (0.04 + 0.12 * W.dawn) + ')');
    lg.addColorStop(1, 'rgba(255,232,186,0)');
    ctx.fillStyle = lg; ctx.fillRect(T.x, T.y, T.w, T.h);
    ctx.restore();
  };

  /* The glass the water used to cover: drying streaks + a gasp line.
   * The emptier it gets, the louder this reads. */
  W.drawExposed = function (ctx, t) {
    var ry = W.restY();
    var air = ry - T.y;
    if (air < 26) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(T.x, T.y, T.w, Math.max(0, air)); ctx.clip();

    var dry = HT.clamp((0.72 - W.level) / 0.5, 0, 1);
    var g = ctx.createLinearGradient(0, ry - air, 0, ry);
    g.addColorStop(0, 'rgba(255,110,90,' + (0.04 + 0.16 * dry) + ')');
    g.addColorStop(1, 'rgba(120,200,235,' + (0.03 + 0.05 * dry) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(T.x, ry - air, T.w, air);

    // residue streaks left behind by the falling waterline
    ctx.globalAlpha = 0.05 + 0.11 * dry;
    ctx.strokeStyle = '#dff6ff';
    for (var i = 0; i < 22; i++) {
      var x = T.x + ((i * 97) % T.w) + 13;
      var h = 12 + ((i * 53) % 70);
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.lineTo(x + Math.sin(i) * 3, ry - h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // gasp line: below this the fish have no room left
    var gaspY = T.b - 16 - 96;
    if (W.level < 0.5) {
      var a = HT.clamp((0.5 - W.level) * 3, 0, 1) * (0.35 + 0.25 * Math.sin(t * 5));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(T.x + 6, gaspY); ctx.lineTo(T.r - 6, gaspY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 12px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#ff9a9a'; ctx.textAlign = 'left';
      ctx.fillText('GASP LINE', T.x + 10, gaspY - 6);
      ctx.restore();
    }
  };

  W.drawPlants = function (ctx, t, front) {
    for (var p = 0; p < plants.length; p++) {
      var pl = plants[p];
      if (((p % 2 === 0) ? 1 : 0) !== (front ? 1 : 0)) continue;
      for (var b = 0; b < pl.blades.length; b++) {
        var bl = pl.blades[b];
        var sway = Math.sin(t * 0.9 + bl.ph) * 0.22 + Math.sin(t * 2.3 + bl.ph) * 0.05;
        var bx = pl.x + bl.off, by = T.b - 12;
        ctx.beginPath();
        ctx.moveTo(bx - bl.w / 2, by);
        ctx.quadraticCurveTo(bx + (bl.curve + sway) * bl.len * 0.5, by - bl.len * 0.6, bx + (bl.curve + sway) * bl.len, by - bl.len);
        ctx.quadraticCurveTo(bx + (bl.curve + sway) * bl.len * 0.5 + bl.w, by - bl.len * 0.6, bx + bl.w / 2, by);
        ctx.closePath();
        ctx.fillStyle = HT.hsl(bl.hue, 52, bl.lit + 8 * W.dawn, front ? 0.85 : 0.6);
        ctx.fill();
      }
    }
  };

  W.drawGravel = function (ctx) {
    for (var i = 0; i < gravel.length; i++) {
      var s = gravel[i];
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.fillStyle = HT.hsl(s.h, 26, s.l + 6 * W.dawn);
      ctx.beginPath(); ctx.ellipse(0, 0, s.r, s.r * 0.72, 0, 0, HT.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      ctx.beginPath(); ctx.ellipse(-s.r * 0.25, -s.r * 0.25, s.r * 0.45, s.r * 0.3, 0, 0, HT.TAU); ctx.fill();
      ctx.restore();
    }
    // bubbler stone
    ctx.fillStyle = '#2b3a44';
    HT.roundRect(ctx, bubblerX - 14, T.b - 14, 28, 12, 5); ctx.fill();
  };

  /* Water body: clipped fill + caustics + surface highlight. */
  W.drawWater = function (ctx, t) {
    var ry = W.restY();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(T.x, T.b);
    ctx.lineTo(T.x, ry + W.h[0]);
    for (var i = 1; i < N; i++) ctx.lineTo(T.x + i * colW, ry + W.h[i]);
    ctx.lineTo(T.r, T.b);
    ctx.closePath();
    ctx.clip();

    var g = ctx.createLinearGradient(0, ry, 0, T.b);
    var top = HT.mixHex('#2ea6c9', '#63c7d6', W.dawn);
    var bot = HT.mixHex('#0d4a6b', '#2a5f74', W.dawn);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = g;
    ctx.fillRect(T.x, ry - 40, T.w, T.h + 60);
    ctx.globalAlpha = 1;

    // caustic bands
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.10 + 0.05 * W.dawn;
    for (var c = 0; c < 7; c++) {
      var y0 = ry + 24 + c * 46 + Math.sin(t * 0.8 + c) * 8;
      ctx.beginPath();
      ctx.moveTo(T.x, y0);
      for (var xx = 0; xx <= T.w; xx += 26) {
        ctx.lineTo(T.x + xx, y0 + Math.sin(t * 1.4 + xx * 0.018 + c * 1.7) * 10);
      }
      ctx.lineWidth = 10 + Math.sin(t + c) * 4;
      ctx.strokeStyle = '#bff4ff';
      ctx.stroke();
    }
    // floor caustic net
    ctx.globalAlpha = 0.16;
    for (var q = 0; q < 26; q++) {
      var cx = T.x + (q + 0.5) * (T.w / 26) + Math.sin(t * 1.1 + q) * 12;
      ctx.beginPath();
      ctx.ellipse(cx, T.b - 12, 14 + Math.sin(t * 2 + q) * 6, 5, 0, 0, HT.TAU);
      ctx.fillStyle = '#d9fbff'; ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();

    // surface line + foam
    ctx.beginPath();
    ctx.moveTo(T.x, ry + W.h[0]);
    for (var j = 1; j < N; j++) ctx.lineTo(T.x + j * colW, ry + W.h[j]);
    ctx.strokeStyle = 'rgba(214,250,255,.70)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 6;
    ctx.globalAlpha = 0.28; ctx.stroke(); ctx.globalAlpha = 1;
  };

  /* Front glass: frame, specular streaks, tint, and crack decals drawn by leaks. */
  W.drawGlass = function (ctx, t, tension) {
    ctx.save();
    ctx.beginPath(); ctx.rect(T.x, T.y, T.w, T.h); ctx.clip();
    var sg = ctx.createLinearGradient(T.x, T.y, T.x + T.w * 0.55, T.b);
    sg.addColorStop(0, 'rgba(255,255,255,.10)');
    sg.addColorStop(0.4, 'rgba(255,255,255,.02)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(T.x, T.y, T.w, T.h);
    ctx.globalAlpha = 0.10;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(T.x + 90, T.b + 30); ctx.lineTo(T.x + 300, T.y - 30); ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(T.x + 130, T.b + 30); ctx.lineTo(T.x + 340, T.y - 30); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();

    // frame
    var fr = 'rgba(28,22,38,.96)';
    ctx.strokeStyle = fr; ctx.lineWidth = 16;
    ctx.strokeRect(T.x - 8, T.y - 8, T.w + 16, T.h + 16);
    ctx.strokeStyle = HT.mixHex('#3b3550', '#6a4d55', W.dawn); ctx.lineWidth = 4;
    ctx.strokeRect(T.x - 8, T.y - 8, T.w + 16, T.h + 16);
    // hood
    ctx.fillStyle = HT.mixHex('#241d33', '#3c2a3b', W.dawn);
    HT.roundRect(ctx, T.x - 26, T.y - 44, T.w + 52, 40, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,' + (0.10 + 0.16 * (1 - W.dawn)) + ')';
    HT.roundRect(ctx, T.x + 40, T.y - 12, T.w - 80, 8, 4); ctx.fill();

    if (tension > 0.02) {
      ctx.save();
      var vg = ctx.createRadialGradient(HT.VIEW.w / 2, HT.VIEW.h / 2, HT.VIEW.h * 0.46, HT.VIEW.w / 2, HT.VIEW.h / 2, HT.VIEW.h * 0.95);
      vg.addColorStop(0, 'rgba(255,40,40,0)');
      vg.addColorStop(1, 'rgba(255,26,52,' + (0.52 * tension) + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, HT.VIEW.w, HT.VIEW.h);
      ctx.restore();
    }
  };

  W.drawPuddle = function (ctx, t) {
    var p = W.puddleR;
    if (p <= 0.001) return;
    var wdt = 120 + p * 420, hgt = 8 + p * 16;
    ctx.save();
    ctx.globalAlpha = 0.55;
    var g = ctx.createLinearGradient(0, HT.FLOOR_Y - hgt, 0, HT.FLOOR_Y + hgt);
    g.addColorStop(0, 'rgba(150,225,245,.85)');
    g.addColorStop(1, 'rgba(40,120,160,.75)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(HT.VIEW.w / 2, HT.FLOOR_Y + 12, wdt, hgt, 0, 0, HT.TAU);
    ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#dffaff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(HT.VIEW.w / 2, HT.FLOOR_Y + 12 + Math.sin(t * 2) * 1, wdt * 0.82, hgt * 0.7, 0, 0, HT.TAU);
    ctx.stroke();
    ctx.restore();
  };

  W.floorSplat = function (x) {
    FX.burst(x, HT.FLOOR_Y + 8, 4, {
      a0: -Math.PI * 0.85, a1: -Math.PI * 0.15, s0: 30, s1: 110,
      r0: 1, r1: 2.6, l0: 0.2, l1: 0.5, g: 900, col: 'rgba(170,235,255,.8)'
    });
  };
})();
