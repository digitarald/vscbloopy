/* BLOOPY, HOLD THIS! — game.js
 * Wave director (bursty panic), scoring, combo, crisis + humane retry, secrets.
 */
(function () {
  'use strict';
  var HT = window.HT, T = HT.TANK, FX = HT.FX, W = HT.World, A = HT.Audio,
    L = HT.Leaks, B = HT.Bloopy, FI = HT.Fish, FD = HT.Food;

  var G = HT.Game = {};

  // burst schedule: [count, minSev, maxSev] per wave
  var WAVES = [
    { n: 1, s0: 0, s1: 0, gap: 0 },
    { n: 2, s0: 0, s1: 0, gap: 0.5 },
    { n: 2, s0: 0, s1: 1, gap: 0.45 },
    { n: 3, s0: 0, s1: 1, gap: 0.4 },
    { n: 3, s0: 0, s1: 2, gap: 0.35 },
    { n: 4, s0: 1, s1: 2, gap: 0.32 },
    { n: 4, s0: 1, s1: 2, gap: 0.28 },
    { n: 5, s0: 1, s1: 2, gap: 0.24 }
  ];
  var WAVE_LEN = 21;

  G.pointer = { x: HT.VIEW.w / 2, y: HT.VIEW.h / 2, down: false, holding: false, kb: false, kbShow: 0 };

  G.reset = function (keepScore) {
    G.state = 'title';
    G.t = 0; G.shiftT = 0; G.wave = -1;
    G.difficulty = 1;
    G.score = keepScore ? G.score : 0;
    G.repairs = keepScore ? G.repairs : 0;
    G.delivers = keepScore ? G.delivers : 0;
    G.feeds = keepScore ? G.feeds : 0;
    G.combo = 0; G.comboT = 0; G.maxCombo = keepScore ? G.maxCombo : 0;
    G.rescues = keepScore ? G.rescues : 0;
    G.plugTime = keepScore ? G.plugTime : 0;
    G.secrets = keepScore ? G.secrets : {};
    G.emergencyUsed = false;
    G.crisis = false; G.gaspT = 0;
    G.warnT = 0; G.warnLabel = '';
    G.burst = null;
    G.banner = null; G.bannerT = 0;
    G.tips = { drag: false, feed: false, spray: false, pull: false, blocked: false };
    G.tipT = 0;
    G.tapGlass = 0; G.tapT = 0;
    G.targetIdx = -1; G.targetPing = null; G.blockedT = 0;
    G.grace = 1;
    G.puffT = 0;
    G.typed = '';
    G.endStats = null;
    G.refills = [];
    W.reset(); L.reset(); B.reset(); FI.reset(); FD.reset(); FX.reset();
    FI.rainbow = false;
  };

  G.start = function (keepScore) {
    G.reset(keepScore);
    G.state = 'playing';
    G.shiftT = 0;
    A.resume();
    G.setBanner('SHIFT START — ' + HT.CFG.shiftSeconds + 's TO SUNRISE', 2.2, '#a8ffe6');
    G.scheduleBurst(3.2, 0);
  };

  G.resumeAfterFail = function () {
    G.state = 'playing';
    G.rescues++;
    G.crisis = false; G.gaspT = 0;
    W.level = 0.44;
    // mercy: heal the worst half of the leaks
    var list = L.list.slice().sort(function (a, b) { return b.sev - a.sev; });
    for (var i = 0; i < Math.ceil(list.length / 2); i++) {
      if (!list[i].sealed) { list[i].sealed = true; list[i].sealT = 0; }
    }
    // Bloopy comes off the glass, so nothing may stay plugged.
    if (B.state === 'plugged' || B.state === 'blowout') {
      B.state = 'free'; B.plugAmt = 0; B.pull = 0;
    }
    B.leak = null; B.hint = null; B.blowT = 0;
    L.clearPlugs();
    L.syncPlugs();
    B.stamina = HT.CFG.staminaMax;
    G.pointer.holding = false; G.pointer.down = false;
    for (var f = 0; f < FI.list.length; f++) {
      FI.list[f].happy = Math.max(FI.list[f].happy, 0.4);
      FI.list[f].target = null; FI.list[f].blockedBy = null; FI.list[f].blockedT = 0;
    }
    A.sunrise();
    G.setBanner('BUCKET BRIGADE! WATER RESTORED', 2.4, '#8fd6ff');
    FX.kick(0, 0, 0.3);
  };

  G.setBanner = function (text, dur, col) {
    G.banner = { text: text, col: col || '#fff' };
    G.bannerT = dur || 2;
  };

  G.scheduleBurst = function (delay, waveIdx) {
    var w = WAVES[HT.clamp(waveIdx, 0, WAVES.length - 1)];
    G.warnT = delay;
    G.warnLabel = w.n >= 3 ? 'PRESSURE SPIKE' : 'HAIRLINE CRACK';
    G.burst = { left: w.n, gap: w.gap, timer: delay, s0: w.s0, s1: w.s1 };
    if (w.n >= 2) A.groan();
  };

  G.secret = function (key, label) {
    if (G.secrets[key]) return false;
    G.secrets[key] = true;
    A.secret();
    G.addScore(500);
    G.setBanner('SECRET: ' + label, 2.6, '#ffd166');
    FX.kick(HT.reduceMotion ? 0 : 8, 60, 0.2);
    for (var i = 0; i < 26; i++) {
      FX.spawn({
        x: HT.VIEW.w / 2 + HT.rand(-160, 160), y: 140 + HT.rand(-40, 40),
        vx: HT.rand(-160, 160), vy: HT.rand(-220, -40), r: HT.rand(4, 9), life: HT.rand(0.8, 1.6),
        kind: 'star', col: HT.hsl(HT.rand(0, 360), 90, 68), g: 260, drag: 0.5, spin: HT.rand(-8, 8)
      });
    }
    return true;
  };

  G.addScore = function (n) { G.score += Math.round(n); };

  /* Keyboard crisis targeting. Cycles the virtual cursor through live leaks
   * ordered by urgency (pressure x severity), so keyboard players can reach
   * the dangerous hole as fast as a mouse player can flick to it. */
  G.cycleTarget = function () {
    var live = [];
    for (var i = 0; i < L.list.length; i++) {
      var lk = L.list[i];
      if (lk.sealed) continue;
      live.push(lk);
    }
    if (!live.length) { G.targetIdx = -1; return null; }
    live.sort(function (a, b) {
      return (L.pressure(b) * (1 + b.sev)) - (L.pressure(a) * (1 + a.sev));
    });
    G.targetIdx = (G.targetIdx === undefined ? -1 : G.targetIdx);
    G.targetIdx = (G.targetIdx + 1) % live.length;
    var t = live[G.targetIdx];
    var seat = L.seatPoint(t, B.r);
    G.targetPing = { x: t.x, y: t.y, t: 0.7 };
    FX.ring(t.x, t.y, { r: 10, r1: 74, life: 0.45, col: 'rgba(168,255,230,', w: 3 });
    A.ui(true);
    var names = ['drip', 'stream', 'gusher'];
    return {
      x: seat.x, y: seat.y, leak: t,
      label: 'Targeting ' + names[t.sev] + ' on the ' + t.side + ', ' +
        (t.need - t.repair) + ' repair bubble' + ((t.need - t.repair) === 1 ? '' : 's') + ' left' +
        (L.repairable(t) ? ', calm enough to repair.' : ', spraying — plug it first.')
    };
  };

  /* ---- event hooks used by entities ------------------------------- */
  G.onPlug = function (lk) {
    G.addScore(30);
    if (!G.tips.pull) { G.tips.pull = true; G.tipT = 4; }
  };
  G.onFed = function (f) {
    G.feeds++;
    G.addScore(20);
    FX.text(f.x, f.y - 26, 'YUM!', { col: '#ffe08a', size: 16, life: 0.8 });
  };
  G.onFishBlocked = function (f, lk) {
    // one shout per cluster: five fish bouncing at once must not stack five labels
    var quiet = G.blockedT <= 0.7;
    G.blockedT = 2.2;
    if (!G.tips.blocked) { G.tips.blocked = true; G.tipT = 5; }
    if (quiet) {
      A.tone({ type: 'square', f0: 320, f1: 180, sweep: 0.08, dur: 0.14, gain: 0.06, filter: 'lowpass', cutoff: 900 });
      FX.text(f.x, f.y - 44, 'TOO SPRAYY!', { col: '#ff9a6b', size: 16, life: 0.9 });
    }
  };
  G.onNuzzle = function (f) {
    G.addScore(40);
    G.secret('nuzzle', 'FISH FRIENDSHIP');
  };
  G.onAirtime = function (air, x, y) {
    G.addScore(150);
    FX.text(x, y - 70, 'AIRTIME! +150', { col: '#9fe7ff', size: 22, life: 1.1 });
    if (air > 0.8) G.secret('airtime', 'BLOOPY GOES SPLASH');
  };
  G.onBloopyDream = function (x, y) {
    var lk = L.nearest(x, y, function (l) { return !l.sealed; });
    G.secret('dream', 'DREAM REPAIR');
    if (lk) {
      FX.text(x, y - 70, 'zzz... *plink*', { col: '#cbb8ff', size: 20, life: 1.4 });
      L.seal(lk, G);
    }
  };
  G.onDeliver = function (lk, fish) {
    G.delivers++;
    G.combo++;
    G.comboT = HT.CFG.comboWindow;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    G.addScore(45 * Math.min(G.combo, 6));
    fish.happy = HT.clamp(fish.happy + 0.06, 0, 1);
    A.duck(0.25);
    FX.kick(HT.reduceMotion ? 0 : 5, 25);
    FX.burst(lk.x - lk.nx * 12, lk.y - lk.ny * 12, 12, {
      s0: 40, s1: 190, r0: 1.4, r1: 3.4, l0: 0.3, l1: 0.7, kind: 'bubble', g: 0, drag: 0.5
    });
    if (G.combo > 1) {
      // fixed slot so combo shouts never collide with SEALED! payoffs
      FX.text(HT.VIEW.w / 2, T.y + 150, 'x' + G.combo + ' COMBO', {
        col: '#ffd166', size: 20 + Math.min(8, G.combo), life: 0.75, vy: -70
      });
    }
    L.deliver(lk, 1, G);
  };
  G.onSeal = function (lk) {
    G.repairs++;
    var pts = 220 + lk.sev * 110;
    pts *= Math.min(2.4, 1 + Math.max(0, G.combo - 1) * 0.22);
    G.addScore(pts);
    A.repair(G.combo);
    A.duck(0.6);
    FX.kick(HT.reduceMotion ? 0 : 16, 110, 0.24);
    FX.ring(lk.x, lk.y, { r: 8, r1: 150, life: 0.6, col: 'rgba(180,255,214,', w: 6 });
    FX.text(lk.x - lk.nx * 52, lk.y - 34, 'SEALED! +' + Math.round(pts), { col: '#9dffd2', size: 23, life: 1.15 });
    FX.burst(lk.x, lk.y, 24, {
      s0: 60, s1: 340, r0: 3, r1: 7, l0: 0.5, l1: 1.1, kind: 'star',
      col: 'rgba(180,255,214,.95)', g: 380, drag: 0.7
    });
    W.addLevel(HT.CFG.sealRefill);
    G.refills.push({ x: HT.clamp(lk.x, T.x + 40, T.r - 40), t: 0.9 });
    for (var i = 0; i < FI.list.length; i++) {
      FI.list[i].happy = HT.clamp(FI.list[i].happy + 0.10, 0, 1);
    }
    if (B.leak === lk) { B.leak = null; B.state = 'free'; B.plugAmt = 0; B.vy = -260; }
    B.setFace('happy', 1.6);
  };

  /* ---- glass tapping secret --------------------------------------- */
  G.tapGlassHit = function () {
    G.tapGlass++; G.tapT = 3;
    A.tone({ type: 'sine', f0: 1400, f1: 500, sweep: 0.1, dur: 0.22, gain: 0.2 });
    A.tone({ type: 'triangle', f0: 2200, f1: 900, dur: 0.14, gain: 0.1 });
    FX.kick(HT.reduceMotion ? 0 : 7, 30);
    for (var i = 0; i < FI.list.length; i++) {
      var f = FI.list[i];
      f.panicT = 0.8; f.happy = HT.clamp(f.happy - 0.07, 0, 1);
      f.vx += HT.rand(-360, 360); f.vy += HT.rand(-260, 120);
    }
    FX.text(HT.VIEW.w / 2, T.y + 40, 'DON\'T TAP THE GLASS', { col: '#ff9a9a', size: 22, life: 1.2 });
    if (G.tapGlass >= 3) {
      G.tapGlass = 0;
      G.puffT = 3.2;
      G.secret('puff', 'MR. PUFF IS DISPLEASED');
      var lk = L.nearest(HT.VIEW.w / 2, T.y + T.h / 2, function (l) { return !l.sealed; });
      if (lk) L.seal(lk, G);
    }
  };

  // secret word avoids every reserved hotkey (WASD/E/F/M/P/H/R)
  G.typeKey = function (k) {
    G.typed = (G.typed + k).slice(-4).toUpperCase();
    if (G.typed === 'BLOB') {
      FI.rainbow = true;
      G.secret('rainbow', 'REEF PARTY MODE');
    }
  };

  /* ---- main update ------------------------------------------------- */
  G.update = function (dt) {
    G.t += dt;
    W.update(dt, G.t);
    FX.update(dt);
    FD.update(dt);

    if (G.state !== 'playing') {
      // idle ambience keeps breathing on menus
      B.update(dt, G, G.pointer);
      FI.update(dt, G);
      L.update(dt, G);
      G.audioState(dt);
      return;
    }

    G.shiftT += dt;
    var prog = HT.clamp(G.shiftT / HT.CFG.shiftSeconds, 0, 1);
    W.dawn = HT.smoothstep(0.62, 1.0, prog);
    // opening grace: the first 12s drain at 55% -> 100% so a new player can
    // read the tank before it starts costing them. Untouched after that.
    G.grace = HT.lerp(0.55, 1, HT.smoothstep(1.5, 13, G.shiftT));
    G.difficulty = (1 + prog * 0.75) * G.grace;

    // combo decay
    if (G.comboT > 0) {
      G.comboT -= dt;
      if (G.comboT <= 0 && G.combo > 0) {
        if (G.combo >= 3) FX.text(HT.VIEW.w / 2, T.y + 74, 'COMBO x' + G.combo + ' BANKED', { col: '#ffd166', size: 20, life: 1 });
        G.combo = 0;
      }
    }

    // ---- wave director (bursty, with a telegraphed warning)
    var wi = Math.floor(G.shiftT / WAVE_LEN);
    if (wi !== G.wave && wi < WAVES.length) {
      G.wave = wi;
      if (wi > 0) {
        G.scheduleBurst(HT.rand(1.5, 2.6), wi);
        G.setBanner('WAVE ' + (wi + 1) + ' — ' + ['SETTLING', 'DRIPS', 'SEEPAGE', 'STRESS', 'FRACTURES', 'BLOWOUT', 'RUPTURE', 'FINAL HOUR'][wi], 2, wi > 4 ? '#ff9a6b' : '#8fd6ff');
      }
    }
    if (G.burst) {
      G.burst.timer -= dt;
      if (G.warnT > 0) G.warnT -= dt;
      if (G.burst.timer <= 0) {
        var cap = Math.min(HT.CFG.maxLeaks, 3 + Math.ceil(G.wave * 0.6));
        if (L.activeCount() < cap) {
          var sev = HT.randInt(G.burst.s0, G.burst.s1);
          L.spawn(sev);
        }
        G.burst.left--;
        G.burst.timer = G.burst.gap;
        if (G.burst.left <= 0) {
          G.burst = null;
          // a calm gap, then a smaller follow-up inside the same wave
          var extra = HT.rand(6.5, 10.5);
          G.pendingSingle = extra;
        }
      }
    } else if (G.pendingSingle !== undefined) {
      G.pendingSingle -= dt;
      if (G.pendingSingle <= 0) {
        G.pendingSingle = undefined;
        if (G.shiftT < HT.CFG.shiftSeconds - 8 && L.activeCount() < Math.min(HT.CFG.maxLeaks - 1, 3 + Math.ceil(G.wave * 0.5))) {
          L.spawn(HT.randInt(0, Math.min(2, Math.floor(G.wave / 2))));
        }
      }
    }

    // ---- entities
    L.update(dt, G);
    B.update(dt, G, G.pointer);
    FI.update(dt, G);

    if (B.state === 'plugged') G.plugTime += dt;

    // ---- water economy
    if (L.activeCount() === 0) {
      W.addLevel(HT.CFG.idleRefill * dt);
      if (Math.random() < dt * 3) {
        FX.spawn({ x: HT.rand(T.x + 60, T.r - 60), y: T.y + 6, vy: 260, r: HT.rand(1.4, 2.6), life: 0.6, col: 'rgba(200,245,255,.7)', g: 900 });
      }
    }
    for (var r = G.refills.length - 1; r >= 0; r--) {
      var rf = G.refills[r];
      rf.t -= dt;
      if (Math.random() < dt * 60) {
        FX.spawn({ x: rf.x + HT.rand(-14, 14), y: T.y + 4, vy: HT.rand(300, 520), r: HT.rand(1.6, 3.4), life: 0.7, col: 'rgba(210,250,255,.9)', g: 700 });
      }
      if (Math.random() < dt * 12) W.splash(rf.x, 5, { spread: 2, silent: true });
      if (rf.t <= 0) G.refills.splice(r, 1);
    }

    // ---- emergency valve (humane, once per shift)
    if (!G.emergencyUsed && W.level < 0.16) {
      G.emergencyUsed = true;
      W.addLevel(0.13);
      G.refills.push({ x: HT.VIEW.w / 2, t: 1.3 });
      A.sunrise(); A.duck(0.4);
      G.setBanner('EMERGENCY TOP-UP — ONE TIME ONLY', 2.6, '#8fd6ff');
      FX.kick(HT.reduceMotion ? 0 : 10, 60, 0.18);
    }

    // ---- crisis
    var crit = W.level < HT.CFG.critLevel;
    if (crit && !G.crisis) {
      G.crisis = true; G.gaspT = HT.CFG.gaspSeconds;
      G.setBanner('WATER CRITICAL — FISH ARE GASPING', 2.4, '#ff7b7b');
      A.alarm();
    } else if (!crit && G.crisis && W.level > HT.CFG.critLevel + 0.05) {
      G.crisis = false;
      G.setBanner('WATER STABILISING', 1.6, '#9dffd2');
      A.ui(true);
    }
    if (G.crisis) {
      G.gaspT -= dt;
      G.alarmAcc = (G.alarmAcc || 0) + dt;
      if (G.alarmAcc > 0.9) { G.alarmAcc = 0; A.alarm(); }
      if (G.gaspT <= 0) G.gameOver();
    }

    // ---- tips
    G.tipT = Math.max(0, G.tipT - dt);
    if (!G.tips.drag && L.activeCount() > 0 && G.shiftT > 1.5) { G.tips.drag = true; G.tipT = 5; }
    if (!G.tips.feed && G.shiftT > 7) { G.tips.feed = true; G.tipT = 5; }

    G.blockedT = Math.max(0, G.blockedT - dt);
    if (G.targetPing) { G.targetPing.t -= dt; if (G.targetPing.t <= 0) G.targetPing = null; }
    if (G.bannerT > 0) G.bannerT -= dt;
    if (G.tapT > 0) { G.tapT -= dt; if (G.tapT <= 0) G.tapGlass = 0; }
    if (G.puffT > 0) G.puffT -= dt;
    if (G.pointer.kbShow > 0) G.pointer.kbShow -= dt;

    // ---- sunrise
    if (G.shiftT >= HT.CFG.shiftSeconds) G.win();

    G.audioState(dt);
  };

  G.audioState = function (dt) {
    var tension = 0;
    tension += HT.clamp(L.totalHiss() * 0.55, 0, 0.55);
    tension += HT.clamp((HT.CFG.critLevel + 0.22 - W.level) * 2.2, 0, 0.45);
    if (G.crisis) tension = 1;
    var chord = G.state === 'win' ? 3 : (tension > 0.62 ? 2 : (tension > 0.3 ? 1 : 0));
    A.update(dt, {
      hiss: L.totalHiss(),
      tension: HT.clamp(tension, 0, 1),
      playing: G.state === 'playing',
      chord: chord
    });
  };

  G.gameOver = function () {
    if (G.state !== 'playing') return;
    G.state = 'over';
    G.crisis = false;
    A.fail(); A.duck(0.8);
    FX.kick(HT.reduceMotion ? 0 : 22, 140, 0.3);
    G.endStats = G.tally(false);
    if (G.onEnd) G.onEnd(false, G.endStats);
  };

  G.win = function () {
    if (G.state !== 'playing') return;
    G.state = 'win';
    W.dawn = 1;
    A.sunrise();
    FX.kick(0, 0, 0.35);
    for (var i = 0; i < 60; i++) {
      FX.spawn({
        x: HT.rand(0, HT.VIEW.w), y: HT.rand(60, 260),
        vx: HT.rand(-90, 90), vy: HT.rand(-200, -30), r: HT.rand(4, 10), life: HT.rand(1.2, 2.4),
        kind: 'star', col: HT.hsl(HT.rand(20, 60), 95, 70), g: 220, drag: 0.4, spin: HT.rand(-6, 6)
      });
    }
    G.endStats = G.tally(true);
    if (G.onEnd) G.onEnd(true, G.endStats);
  };

  G.tally = function (won) {
    var waterPts = Math.round(W.level * 1400);
    var happy = FI.avgHappy();
    var happyPts = Math.round(happy * 900);
    var comboPts = G.maxCombo * 90;
    var secretCount = Object.keys(G.secrets).length;
    var total = G.score + waterPts + happyPts + comboPts - G.rescues * 400;
    total = Math.max(0, Math.round(total));
    // rank grades the whole shift, not just the scoreboard: a dry tank full of
    // miserable fish is not an S no matter how many points you farmed.
    var rank = 'C';
    if (won) {
      if (total >= 24000 && W.level >= 0.75 && happy >= 0.72 && G.rescues === 0) rank = 'S';
      else if (total >= 15000 && W.level >= 0.45 && happy >= 0.45) rank = 'A';
      else if (total >= 7000) rank = 'B';
    } else { rank = total >= 9000 ? 'C' : 'D'; }
    return {
      won: won, total: total, base: G.score, waterPts: waterPts, happyPts: happyPts,
      comboPts: comboPts, repairs: G.repairs, delivers: G.delivers, feeds: G.feeds,
      water: W.level, happy: happy, maxCombo: G.maxCombo, rescues: G.rescues,
      secrets: secretCount, plugTime: G.plugTime, rank: rank,
      time: Math.min(G.shiftT, HT.CFG.shiftSeconds)
    };
  };

  /* ---- rendering ---------------------------------------------------- */
  G.draw = function (ctx) {
    var t = G.t;
    ctx.save();
    ctx.translate(FX.shakeX, FX.shakeY);

    W.drawRoom(ctx, t);
    W.drawTankBack(ctx, t);
    W.drawPlants(ctx, t, false);
    W.drawWater(ctx, t);
    W.drawGravel(ctx);
    W.drawPlants(ctx, t, true);
    W.drawExposed(ctx, t);

    L.drawHoles(ctx, t);

    ctx.save();
    ctx.beginPath(); ctx.rect(T.x, T.y, T.w, T.h); ctx.clip();
    FI.draw(ctx, t);
    FD.draw(ctx, t);
    B.draw(ctx, t);
    ctx.restore();

    B.drawOverlay(ctx, t);
    FX.drawParticles(ctx);
    FX.drawRings(ctx);

    L.drawJets(ctx, t);
    L.drawCracks(ctx, t);
    W.drawPuddle(ctx, t);

    var tension = G.crisis ? (0.55 + 0.45 * Math.abs(Math.sin(t * 5))) : HT.clamp(L.totalHiss() * 0.30, 0, 0.4);
    W.drawGlass(ctx, t, HT.reduceMotion ? tension * 0.5 : tension);

    G.drawPuff(ctx, t);
    FX.drawTexts(ctx);
    G.drawHudCanvas(ctx, t);

    ctx.restore();

    if (FX.flash > 0.01) {
      ctx.fillStyle = 'rgba(255,255,255,' + HT.clamp(FX.flash, 0, 0.6) + ')';
      ctx.fillRect(0, 0, HT.VIEW.w, HT.VIEW.h);
    }
  };

  G.drawPuff = function (ctx, t) {
    if (G.puffT <= 0) return;
    var k = HT.clamp(G.puffT / 3.2, 0, 1);
    var x = T.r - 90, y = T.y + 90 - (1 - k) * 20;
    var r = 34 + Math.sin(t * 8) * 2;
    ctx.save();
    ctx.globalAlpha = HT.clamp(k * 2, 0, 1);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(x, y, r, 0, HT.TAU); ctx.fill();
    ctx.strokeStyle = '#e0a83c'; ctx.lineWidth = 3;
    for (var i = 0; i < 14; i++) {
      var a = i / 14 * HT.TAU;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      ctx.lineTo(x + Math.cos(a) * (r + 11), y + Math.sin(a) * (r + 11));
      ctx.stroke();
    }
    ctx.fillStyle = '#22303a';
    ctx.beginPath(); ctx.arc(x - 12, y - 6, 6, 0, HT.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y - 6, 6, 0, HT.TAU); ctx.fill();
    ctx.strokeStyle = '#22303a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 20, y - 18); ctx.lineTo(x - 6, y - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 20, y - 18); ctx.lineTo(x + 6, y - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 11, y + 15); ctx.quadraticCurveTo(x, y + 7, x + 11, y + 15); ctx.stroke();
    ctx.restore();
  };

  /* Canvas-side HUD: things anchored to the world (tips, banner, warnings). */
  G.drawHudCanvas = function (ctx, t) {
    // burst warning
    if (G.warnT > 0 && G.burst) {
      var k = HT.clamp(G.warnT / 2.6, 0, 1);
      var a = 0.35 + 0.45 * Math.abs(Math.sin(t * 9));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ff8a5c';
      ctx.font = '900 26px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ ' + G.warnLabel + ' ⚠', HT.VIEW.w / 2, T.y + (G.bannerT > 0 ? 108 : 60));
      ctx.restore();
      if (!HT.reduceMotion) {
        ctx.save();
        ctx.globalAlpha = 0.10 * a;
        ctx.fillStyle = '#ff5c3c';
        ctx.fillRect(0, 0, HT.VIEW.w, HT.VIEW.h);
        ctx.restore();
      }
    }

    // banner
    if (G.bannerT > 0 && G.banner) {
      var bk = HT.clamp(G.bannerT, 0, 1);
      ctx.save();
      ctx.globalAlpha = bk;
      ctx.textAlign = 'center';
      ctx.font = '900 30px "Trebuchet MS", system-ui, sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(6,10,20,.7)';
      ctx.strokeText(G.banner.text, HT.VIEW.w / 2, T.y + 52);
      ctx.fillStyle = G.banner.col;
      ctx.fillText(G.banner.text, HT.VIEW.w / 2, T.y + 52);
      ctx.restore();
    }

    // contextual tips
    if ((G.tipT > 0 || G.blockedT > 0) && G.state === 'playing') {
      var msg = null, tx = HT.VIEW.w / 2, ty = T.b - 44;
      if (G.blockedT > 0) {
        msg = 'THE SPRAY IS SCARING THEM OFF — PLUG IT SO THEY CAN WORK';
      } else if (G.tips.pull && B.state === 'plugged') {
        msg = 'LET GO — HE HOLDS ON HIS OWN. YANK HIM HARD TO POP FREE.';
      } else if (G.tips.feed && !G.tips.pull) {
        msg = 'CLICK THE WATER TO DROP FOOD — FED FISH CARRY REPAIRS';
      } else if (G.tips.drag) {
        msg = 'DRAG BLOOPY INTO THE LEAK TO STOP THE SPRAY';
      }
      if (msg) {
        ctx.save();
        ctx.globalAlpha = HT.clamp(Math.max(G.tipT, G.blockedT), 0, 1) * 0.94;
        ctx.textAlign = 'center';
        ctx.font = '800 17px "Trebuchet MS", system-ui, sans-serif';
        var wpx = ctx.measureText(msg).width + 26;
        tx = HT.clamp(tx, wpx / 2 + 12, HT.VIEW.w - wpx / 2 - 12);
        ty = HT.clamp(ty, T.y + 22, T.b - 12);
        ctx.fillStyle = 'rgba(8,16,26,.72)';
        HT.roundRect(ctx, tx - wpx / 2, ty - 17, wpx, 30, 15); ctx.fill();
        ctx.fillStyle = '#cfe9ff';
        ctx.fillText(msg, tx, ty + 4);
        ctx.restore();
      }
    }

    // crisis countdown
    if (G.crisis && (G.state === 'playing' || G.state === 'paused')) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 64px "Trebuchet MS", system-ui, sans-serif';
      ctx.globalAlpha = 0.85;
      ctx.lineJoin = 'round'; ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(40,0,0,.6)';
      var s = Math.ceil(G.gaspT);
      ctx.strokeText(s, HT.VIEW.w / 2, T.y + T.h * 0.5);
      ctx.fillStyle = Math.sin(t * 14) > 0 ? '#ff5c5c' : '#ffb0a0';
      ctx.fillText(s, HT.VIEW.w / 2, T.y + T.h * 0.5);
      ctx.font = '800 18px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = '#ffd8d8';
      ctx.fillText('SEAL A LEAK TO REFILL', HT.VIEW.w / 2, T.y + T.h * 0.5 + 34);
      ctx.restore();
    }

    // keyboard target ping
    if (G.targetPing) {
      var pk = HT.clamp(G.targetPing.t / 0.7, 0, 1);
      ctx.save();
      ctx.globalAlpha = pk;
      ctx.strokeStyle = '#a8ffe6'; ctx.lineWidth = 3;
      var pr = 16 + (1 - pk) * 26;
      ctx.beginPath(); ctx.arc(G.targetPing.x, G.targetPing.y, pr, 0, HT.TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(G.targetPing.x, G.targetPing.y, pr * 0.5, 0, HT.TAU); ctx.stroke();
      ctx.restore();
    }

    // keyboard cursor
    if (G.pointer.kb && G.pointer.kbShow > 0) {
      ctx.save();
      ctx.globalAlpha = HT.clamp(G.pointer.kbShow, 0, 1);
      ctx.strokeStyle = '#a8ffe6'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(G.pointer.x, G.pointer.y, 13, 0, HT.TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(G.pointer.x - 20, G.pointer.y); ctx.lineTo(G.pointer.x - 7, G.pointer.y);
      ctx.moveTo(G.pointer.x + 7, G.pointer.y); ctx.lineTo(G.pointer.x + 20, G.pointer.y);
      ctx.moveTo(G.pointer.x, G.pointer.y - 20); ctx.lineTo(G.pointer.x, G.pointer.y - 7);
      ctx.moveTo(G.pointer.x, G.pointer.y + 7); ctx.lineTo(G.pointer.x, G.pointer.y + 20);
      ctx.stroke();
      ctx.restore();
    }
  };
})();
