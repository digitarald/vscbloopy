/* NIGHTSTONE — ns-render.js  (window.NightstoneRender)
 * A dark mineral specimen under glass. Draws the vitrine, the plinth, the single
 * faceted stone, its facets as they awaken, contact dust, a brass label that
 * engraves the specimen name at reveal, and the neutral weather motes that are
 * the ONLY thing agent signals touch.
 *
 * The stone and environment carry ALL the "pressure" language — squash, a crown
 * dimple, rim-light beating, rising dust, detent settles. The pet is a separate
 * DOM sprite and is never drawn, tinted, or rotated here.
 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  function hsl(h, s, l, a) { return 'hsla(' + h + ',' + s + '%,' + l + '%,' + (a == null ? 1 : a) + ')'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function NightstoneRender(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1; this.w = 0; this.h = 0;
    this.stone = null;
    this.awokenList = [];  // main keeps this pointed at session.awoken
    this.dust = [];        // contact dust while pressing
    this.motes = [];       // ambient weather motes (neutral)
    this.beatPhase = 0;
    this.bloom = 0;        // reveal flash
    this.revealT = 0;
    this.settle = 0;       // brief impulse on a detent
    this.t = 0;
    this._moodTarget = 10;
  }

  NightstoneRender.prototype.resize = function (w, h, dpr) {
    this.dpr = dpr; this.w = w; this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
  };
  NightstoneRender.prototype.setStone = function (stone) { this.stone = stone; };

  // Layout: stone centered in the area clear of the signal panel.
  //  • wide (≥940): centered, panel overlays the left margin harmlessly.
  //  • mid (640–939): panel is left-docked and expanded, so reserve space beside it.
  //  • narrow (≤640): panel is a bottom sheet, so the stone lives in the clear
  //    UPPER-center — the crown/pocket is never covered, expanded or not, and the
  //    user never has to discover the collapse control to play.
  NightstoneRender.prototype.layout = function () {
    var w = this.w, h = this.h;
    if (w <= 640) {
      var Rn = Math.min(w * 0.30, h * 0.16);
      return { cx: w * 0.5, cy: h * 0.34, R: Rn };
    }
    var reserve = (w < 940) ? 268 : 0;
    var avail = w - reserve;
    return { cx: reserve + avail * 0.5, cy: h * 0.47, R: Math.min(avail - 40, h) * 0.20 };
  };
  NightstoneRender.prototype.pocket = function () {
    var L = this.layout();
    return { x: L.cx, y: L.cy - L.R * 0.72, r: L.R * 0.9 }; // forgiving crown zone
  };

  NightstoneRender.prototype.detentSettle = function () { this.settle = 1; };
  NightstoneRender.prototype.reveal = function () { if (this.revealT <= 0) { this.revealT = 0.0001; this.bloom = 1; } };

  NightstoneRender.prototype.spawnDust = function (x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      var sp = 12 + Math.random() * 34;
      this.dust.push({ x: x + (Math.random() - 0.5) * 16, y: y, vx: Math.cos(a) * sp * 0.5,
        vy: Math.sin(a) * sp, life: 0.7 + Math.random() * 0.9, max: 1.6,
        size: 0.6 + Math.random() * 1.6 });
    }
  };

  // weather: mood only changes mote population/drift; NO colour valence.
  NightstoneRender.prototype._moodMotes = function (mood) {
    switch (mood) {
      case 'working': return 26;
      case 'drafting': return 16;
      case 'blocked': return 12;
      case 'asleep': return 6;
      default: return 10; // idle
    }
  };

  NightstoneRender.prototype.update = function (dt, view) {
    this.t += dt;
    this.beatPhase += Math.min(view.beatHz || 0, 3) * dt;   // hard cap ≤3 Hz
    this.settle = Math.max(0, this.settle - dt * 4);
    if (this.revealT > 0) this.revealT += dt;
    this.bloom = Math.max(0, this.bloom - dt * 0.9);

    // contact dust
    for (var i = this.dust.length - 1; i >= 0; i--) {
      var p = this.dust[i]; p.life -= dt;
      if (p.life <= 0) { this.dust.splice(i, 1); continue; }
      p.vy += 8 * dt; p.vx *= 0.98; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (view.holding && view.contact) {
      if (Math.random() < (view.reduced ? 6 : 16) * dt) this.spawnDust(view.contact.x, view.contact.y, 1);
    }

    // ambient weather motes (neutral); population eases toward mood target
    this._moodTarget = this._moodMotes(view.weather && view.weather.mood);
    var reducedCap = view.reduced ? 0.5 : 1;
    var want = Math.round(this._moodTarget * reducedCap);
    while (this.motes.length < want) {
      this.motes.push({ x: Math.random() * this.w, y: Math.random() * this.h,
        vx: (Math.random() - 0.5) * 6, vy: -(2 + Math.random() * 6),
        ph: Math.random() * TAU, size: 0.5 + Math.random() * 1.4 });
    }
    while (this.motes.length > want) this.motes.pop();
    var driftMul = (view.weather && view.weather.mood === 'blocked') ? 0.15
      : (view.weather && view.weather.mood === 'asleep') ? 0.08 : 1;
    for (var m = 0; m < this.motes.length; m++) {
      var q = this.motes[m]; q.ph += dt * 1.5;
      q.x += (q.vx + Math.cos(q.ph) * 4) * dt * driftMul;
      q.y += q.vy * dt * driftMul;
      if (q.y < -6) { q.y = this.h + 6; q.x = Math.random() * this.w; }
      if (q.x < -6) q.x = this.w + 6; if (q.x > this.w + 6) q.x = -6;
    }
  };

  NightstoneRender.prototype.draw = function (view) {
    var ctx = this.ctx, L = this.layout();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._background(ctx, L, view);
    this._weather(ctx);
    this._stone(ctx, L, view);
    this._detents(ctx, L, view);
    this._dust(ctx);
    this._label(ctx, L, view);
    if (this.bloom > 0) this._bloom(ctx, L);
  };

  // Three discrete detent lamps on the plinth face — a combination-lock read of
  // how many catches you've settled, legible with sound off and without a bar.
  // Reduced motion keeps them fully steady (no pulsing).
  NightstoneRender.prototype._detents = function (ctx, L, view) {
    var passed = view.detentIndex || 0;
    var total = 3;
    var y = L.cy + L.R * 1.18;
    var gap = L.R * 0.34;
    var x0 = L.cx - gap;
    for (var i = 0; i < total; i++) {
      var lit = i < passed;
      var x = x0 + i * gap;
      ctx.save();
      // socket
      ctx.beginPath(); ctx.arc(x, y, L.R * 0.05, 0, TAU);
      ctx.fillStyle = 'rgba(20,24,30,0.9)'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(150,168,190,0.25)'; ctx.stroke();
      if (lit) {
        // a warm brass lamp; the most-recent one holds a steady soft halo
        ctx.globalCompositeOperation = 'lighter';
        var halo = ctx.createRadialGradient(x, y, 0, x, y, L.R * 0.16);
        halo.addColorStop(0, 'rgba(232,205,140,0.8)');
        halo.addColorStop(1, 'rgba(232,205,140,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, L.R * 0.16, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8cd8c'; ctx.beginPath(); ctx.arc(x, y, L.R * 0.045, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    // Imminent-resonance cue: a STEADY (non-flashing) seating ring closing on the
    // crown after the last detent — reads with sound off, never a strobe.
    var imm = view.imminent || 0;
    if (imm > 0 && view.holding) {
      var cy2 = L.cy - L.R * 0.66;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var rr = L.R * (0.9 - 0.5 * imm);      // ring closes inward as it locks
      ctx.strokeStyle = 'rgba(225,236,255,' + (0.18 + 0.4 * imm).toFixed(3) + ')';
      ctx.lineWidth = 2 + imm * 2;
      ctx.beginPath(); ctx.arc(L.cx, cy2, rr, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  };

  NightstoneRender.prototype._background = function (ctx, L, view) {
    var w = this.w, h = this.h;
    ctx.fillStyle = '#06070a'; ctx.fillRect(0, 0, w, h);
    // cold vignette
    var vg = ctx.createRadialGradient(w * 0.5, h * 0.42, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(20,26,34,0.55)');
    vg.addColorStop(1, 'rgba(2,3,5,0.95)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);

    // spotlight from upper-left. The throb is beat-driven (already ≤3 Hz; frozen
    // when reduced motion is on) so it never flashes; reduced motion is fully steady.
    var beat = view.reduced ? 0.5 : (0.5 + 0.5 * Math.cos(this.beatPhase * TAU));
    var idle = view.reduced ? 0 : 0.15 * Math.sin(this.t * 0.6);
    var lit = 0.5 + (view.holding ? beat * (1 - (view.seat || 0) * 0.6) * 0.5 : idle);
    var sx = L.cx - L.R * 1.4, sy = L.cy - L.R * 2.4;
    var sp = ctx.createRadialGradient(sx, sy, 10, sx, sy, L.R * 6);
    sp.addColorStop(0, 'rgba(150,180,210,' + (0.10 + lit * 0.12).toFixed(3) + ')');
    sp.addColorStop(1, 'rgba(150,180,210,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sp; ctx.fillRect(0, 0, w, h); ctx.restore();

    // plinth
    var py = L.cy + L.R * 0.95;
    var pg = ctx.createLinearGradient(0, py, 0, py + L.R * 1.1);
    pg.addColorStop(0, '#0d0f14'); pg.addColorStop(1, '#050608');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(L.cx - L.R * 1.5, py);
    ctx.lineTo(L.cx + L.R * 1.5, py);
    ctx.lineTo(L.cx + L.R * 1.9, py + L.R * 1.1);
    ctx.lineTo(L.cx - L.R * 1.9, py + L.R * 1.1);
    ctx.closePath(); ctx.fill();
    // contact shadow under the stone
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    var sh = ctx.createRadialGradient(L.cx, py + 4, 2, L.cx, py + 4, L.R * 1.4);
    sh.addColorStop(0, 'rgba(0,0,0,0.7)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(L.cx, py + 6, L.R * 1.2, L.R * 0.28, 0, 0, TAU); ctx.fill();
    ctx.restore();
  };

  NightstoneRender.prototype._weather = function (ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.motes.length; i++) {
      var q = this.motes[i];
      var tw = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(q.ph));
      ctx.fillStyle = 'rgba(190,196,210,' + tw.toFixed(3) + ')';
      ctx.fillRect(q.x, q.y, q.size, q.size);
    }
    ctx.restore();
  };

  NightstoneRender.prototype._stone = function (ctx, L, view) {
    var st = this.stone; if (!st) return;
    var seat = view.seat || 0;
    // pressure deformation: squash + a crown dimple; a tiny detent settle wobble
    var settle = this.settle * Math.sin(this.t * 60) * 0.01;
    var sqY = 1 - 0.10 * seat + settle;
    var sqX = 1 + 0.05 * seat;
    var dimple = seat * L.R * 0.14; // crown pressed down

    ctx.save();
    ctx.translate(L.cx, L.cy);
    ctx.scale(sqX, sqY);

    // silhouette path (crown vertices pulled down by the dimple)
    function vpt(v) {
      var x = v.x * L.R;
      var y = v.y * L.R;
      if (v.y < -0.1) y += dimple * (-v.y);   // press the top in
      return { x: x, y: y };
    }
    ctx.beginPath();
    var p0 = vpt(st.verts[0]); ctx.moveTo(p0.x, p0.y);
    for (var i = 1; i < st.verts.length; i++) { var p = vpt(st.verts[i]); ctx.lineTo(p.x, p.y); }
    ctx.closePath();

    // base fill
    var bg = ctx.createLinearGradient(-L.R, -L.R, L.R, L.R);
    bg.addColorStop(0, '#171a22'); bg.addColorStop(0.55, '#0c0e14'); bg.addColorStop(1, '#040509');
    ctx.save(); ctx.shadowBlur = 24; ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.fillStyle = bg; ctx.fill(); ctx.restore();

    // internal facet edges (centroid spokes + a few chords) = gem cut
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
    for (var e = 0; e < st.verts.length; e++) {
      var ve = vpt(st.verts[e]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ve.x, ve.y); ctx.stroke();
    }

    // rim light (cold). The throb comes only from beatPhase (already ≤3 Hz and
    // frozen when reduced motion is on, so there is no flashing). Reduced motion
    // still gains tension from discrete detent steps + a steady seat brightening.
    var beat = view.reduced ? 0.5 : (0.5 + 0.5 * Math.cos(this.beatPhase * TAU));
    var detentStep = (view.detentIndex || 0) * 0.12;   // discrete, legible with sound off
    var throb = view.reduced ? 0 : 0.5 * beat * (1 - seat);
    var rim = 0.25 + (view.holding ? (throb + 0.45 * seat + detentStep) : 0.12);
    ctx.save();
    ctx.clip();
    var rg = ctx.createLinearGradient(-L.R * 0.8, -L.R, L.R * 0.4, 0);
    rg.addColorStop(0, hsl(205, 45, 74, clamp(rim, 0, 1) * 0.6));
    rg.addColorStop(0.5, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rg; ctx.fillRect(-L.R, -L.R, L.R * 2, L.R * 2);
    // warm underlight
    var ug = ctx.createLinearGradient(0, L.R, 0, 0);
    ug.addColorStop(0, 'rgba(150,96,50,0.16)'); ug.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ug; ctx.fillRect(-L.R, -L.R, L.R * 2, L.R * 2);
    ctx.restore();

    // awoken facets
    for (var f = 0; f < this.awokenList.length; f++) this._facet(ctx, L, this.awokenList[f], vpt);

    // crown contact highlight while pressing
    if (view.holding) {
      var cy2 = -L.R * 0.66 + dimple;
      var cg = ctx.createRadialGradient(0, cy2, 1, 0, cy2, L.R * 0.5);
      cg.addColorStop(0, 'rgba(220,235,255,' + (0.10 + 0.25 * seat).toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(220,235,255,0)');
      ctx.save(); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = cg; ctx.fillRect(-L.R, -L.R, L.R * 2, L.R * 2); ctx.restore();
    }
    ctx.restore();
  };

  NightstoneRender.prototype._facet = function (ctx, L, facet, vpt) {
    var s = facet.slot, tone = s.tone;
    var x = s.nx * L.R, y = s.ny * L.R;
    var rad = L.R * (facet.kind === 'gift' ? 0.16 : 0.2);
    var ang = s.a || 0;
    // a little cut face (rhombus) catching light
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    var grd = ctx.createLinearGradient(-rad, -rad, rad, rad);
    var lift = facet.kind === 'gift' ? -6 : 14;
    grd.addColorStop(0, hsl(tone.h, tone.s, clamp(tone.l + lift, 0, 96), facet.kind === 'gift' ? 0.6 : 0.95));
    grd.addColorStop(1, hsl(tone.h, tone.s, clamp(tone.l - 18, 0, 96), facet.kind === 'gift' ? 0.35 : 0.85));
    ctx.beginPath();
    ctx.moveTo(0, -rad); ctx.lineTo(rad * 0.8, 0); ctx.lineTo(0, rad); ctx.lineTo(-rad * 0.8, 0); ctx.closePath();
    ctx.fillStyle = grd; ctx.fill();
    // bright cut edge
    ctx.strokeStyle = hsl(tone.h, tone.s, clamp(tone.l + 26, 0, 98), facet.kind === 'gift' ? 0.4 : 0.8);
    ctx.lineWidth = 1; ctx.stroke();
    // specular glint (press facets only)
    if (facet.kind !== 'gift') {
      ctx.beginPath(); ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.arc(-rad * 0.25, -rad * 0.3, Math.max(0.8, rad * 0.12), 0, TAU); ctx.fill();
    }
    ctx.restore();
  };

  NightstoneRender.prototype._dust = function (ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.dust.length; i++) {
      var p = this.dust[i], a = clamp(p.life / p.max, 0, 1) * 0.5;
      ctx.fillStyle = 'rgba(210,196,170,' + a.toFixed(3) + ')';
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.restore();
  };

  NightstoneRender.prototype._label = function (ctx, L, view) {
    var st = this.stone; if (!st) return;
    var y = L.cy + L.R * 1.55;
    var w = Math.min(this.w * 0.7, L.R * 5.2), h = L.R * 0.62;
    var x = L.cx - w / 2;
    // brass plate
    var pg = ctx.createLinearGradient(0, y, 0, y + h);
    pg.addColorStop(0, '#4a3d22'); pg.addColorStop(0.5, '#2b2413'); pg.addColorStop(1, '#181206');
    ctx.fillStyle = pg;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); }
    else { ctx.fillRect(x, y, w, h); }
    ctx.strokeStyle = 'rgba(210,180,120,0.25)'; ctx.lineWidth = 1;
    if (ctx.roundRect) { ctx.stroke(); } else { ctx.strokeRect(x, y, w, h); }
    // two pin screws
    ctx.fillStyle = 'rgba(220,200,150,0.5)';
    ctx.beginPath(); ctx.arc(x + 12, y + h / 2, 2.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 12, y + h / 2, 2.4, 0, TAU); ctx.fill();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var midx = L.cx, midy = y + h / 2;
    if (this.revealT > 0) {
      // engraved specimen name
      var rv = clamp(this.revealT / 1.2, 0, 1);
      ctx.font = '600 ' + Math.round(h * 0.38) + 'px "Iowan Old Style", Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(10,8,3,' + (0.8 * rv).toFixed(3) + ')';
      ctx.fillText(st.name, midx, midy + 1);                    // engraved shadow
      ctx.fillStyle = 'rgba(240,222,170,' + (0.85 * rv).toFixed(3) + ')';
      ctx.fillText(st.name, midx, midy - 0.5);                  // bevel highlight
    } else {
      // waiting: dashed engraving guide + count of awoken press facets
      var pressCount = this.awokenList.filter(function (f) { return f.kind === 'press'; }).length;
      ctx.font = '500 ' + Math.round(h * 0.3) + 'px ui-monospace, Menlo, monospace';
      ctx.fillStyle = 'rgba(210,190,140,0.35)';
      ctx.fillText(pressCount === 0 ? 'unnamed specimen' : ('specimen \u2014 ' + pressCount + ' of 4 facets'), midx, midy);
    }
  };

  NightstoneRender.prototype._bloom = function (ctx, L) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(L.cx, L.cy, 2, L.cx, L.cy, L.R * 3);
    g.addColorStop(0, 'rgba(245,236,205,' + (0.5 * this.bloom).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(245,236,205,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  };

  root.NightstoneRender = NightstoneRender;
})(typeof window !== 'undefined' ? window : globalThis);
