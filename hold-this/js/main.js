/* BLOOPY, HOLD THIS! — main.js
 * Canvas bootstrap, input (pointer + keyboard), DOM HUD binding, main loop.
 */
(function () {
  'use strict';
  var HT = window.HT, G = HT.Game, B = HT.Bloopy, W = HT.World, L = HT.Leaks,
    FI = HT.Fish, FD = HT.Food, A = HT.Audio, FX = HT.FX, T = HT.TANK;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var stage = document.getElementById('stage');
  var $ = function (id) { return document.getElementById(id); };

  var el = {
    waterFill: $('waterFill'), waterVal: $('waterVal'), waterPill: $('waterPill'),
    dawnFill: $('dawnFill'), timeVal: $('timeVal'), leakVal: $('leakVal'),
    scoreVal: $('scoreVal'), comboVal: $('comboVal'), comboPill: $('comboPill'),
    happyFill: $('happyFill'), secretVal: $('secretVal'), stamNote: $('stamNote'),
    live: $('live'),
    ovTitle: $('ovTitle'), ovPause: $('ovPause'), ovHelp: $('ovHelp'), ovEnd: $('ovEnd'),
    endRank: $('endRank'), endTitle: $('endTitle'), endSub: $('endSub'), endTally: $('endTally'),
    btnRescue: $('btnRescue'), btnMute: $('btnMute'), btnMotion: $('btnMotion')
  };

  /* ---------------- sizing ---------------- */
  var dpr = 1, scaleCss = 1, lastStageW = 0, lastStageH = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var availW = stage.clientWidth, availH = stage.clientHeight;
    var s = Math.min(availW / HT.VIEW.w, availH / HT.VIEW.h);
    var cw = Math.round(HT.VIEW.w * s), ch = Math.round(HT.VIEW.h * s);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.width = Math.round(HT.VIEW.w * dpr);
    canvas.height = Math.round(HT.VIEW.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    scaleCss = s;
    lastStageW = availW; lastStageH = availH;
    // pin the HUD to the letterboxed canvas box so it never floats in the void
    var hud = document.getElementById('hud');
    var rect = canvas.getBoundingClientRect();
    hud.style.left = rect.left + 'px';
    hud.style.top = rect.top + 'px';
    hud.style.width = cw + 'px';
    hud.style.height = ch + 'px';
    var row = document.querySelector('.hud-row');
    if (row) row.style.width = Math.min(cw - 12, 1320) + 'px';
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);

  function toLogical(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) / r.width * HT.VIEW.w,
      y: (clientY - r.top) / r.height * HT.VIEW.h
    };
  }

  /* ---------------- reduced motion ---------------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  HT.reduceMotion = !!(mq && mq.matches);
  function syncMotionBtn() {
    el.btnMotion.textContent = HT.reduceMotion ? '✳' : '✳';
    el.btnMotion.classList.toggle('on', HT.reduceMotion);
    el.btnMotion.title = HT.reduceMotion ? 'Reduced motion: ON' : 'Reduced motion: OFF';
    document.body.classList.toggle('reduced', HT.reduceMotion);
  }
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { HT.reduceMotion = e.matches; syncMotionBtn(); });

  /* ---------------- input ---------------- */
  var P = G.pointer;

  function inTank(x, y) { return x > T.x && x < T.r && y > T.y && y < T.b; }
  function onFrame(x, y) {
    var pad = 30;
    var outer = x > T.x - pad && x < T.r + pad && y > T.y - pad && y < T.b + pad;
    return outer && !inTank(x, y);
  }

  /* Keyboard feeding goes through the same boundary gate as pointer feeding:
   * outside the glass is not a place you can put fish food. */
  function feedAtCursor() {
    if (G.state !== 'playing') return false;
    if (!inTank(P.x, P.y)) {
      A.ui(false);
      announce('Cursor is outside the tank. Move it over the water to feed.');
      G.setBanner('AIM INSIDE THE TANK TO FEED', 1.2, '#ff9a9a');
      return false;
    }
    if (!FD.drop(P.x, P.y)) { A.ui(false); return false; }
    return true;
  }

  function press(x, y) {
    A.resume();
    P.kb = false;
    if (G.state !== 'playing') return;
    P.x = x; P.y = y; P.down = true;
    if (B.grab(x, y)) { P.holding = true; return; }
    if (inTank(x, y)) {
      if (!FD.drop(x, y)) A.ui(false);
      return;
    }
    if (onFrame(x, y)) G.tapGlassHit();
  }
  function move(x, y) {
    P.x = x; P.y = y;
    if (P.holding) B.drag(x, y);
  }
  function lift() {
    P.down = false;
    if (P.holding) { P.holding = false; B.release(); }
  }

  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    var p = toLogical(e.clientX, e.clientY);
    press(p.x, p.y);
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = toLogical(e.clientX, e.clientY);
    move(p.x, p.y);
  });
  window.addEventListener('pointerup', function () { lift(); });
  window.addEventListener('pointercancel', function () { lift(); });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('dblclick', function (e) {
    var p = toLogical(e.clientX, e.clientY);
    if (onFrame(p.x, p.y) && G.state === 'playing') G.tapGlassHit();
  });

  // keyboard
  var keys = {};
  window.addEventListener('keydown', function (e) {
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    A.resume();
    var c = e.code;
    if (c === 'KeyM') { toggleMute(); e.preventDefault(); return; }
    if (c === 'KeyH') { toggleHelp(); e.preventDefault(); return; }
    if (c === 'KeyP' || c === 'Escape') { togglePause(); e.preventDefault(); return; }
    if (c === 'KeyR') { if (G.state !== 'title') { startGame(); } e.preventDefault(); return; }
    if (c === 'Enter') {
      if (G.state === 'title' || G.state === 'over' || G.state === 'win') { startGame(); e.preventDefault(); return; }
    }
    if (G.state !== 'playing') return;
    if (c === 'Space' || c === 'KeyE') {
      e.preventDefault();
      P.kb = true; P.kbShow = 3;
      if (P.holding) { P.holding = false; P.down = false; B.release(); }
      else {
        P.x = B.x; P.y = B.y;
        if (B.grab(B.x, B.y)) { P.holding = true; P.down = true; }
      }
      return;
    }
    if (c === 'KeyF') { e.preventDefault(); P.kb = true; P.kbShow = 3; feedAtCursor(); return; }
    if (c === 'KeyQ') {
      // crisis targeting: jump the cursor to the most urgent leak
      e.preventDefault(); P.kb = true; P.kbShow = 3.5;
      var tgt = G.cycleTarget();
      if (tgt) {
        P.x = tgt.x; P.y = tgt.y;
        if (P.holding) B.drag(P.x, P.y);
        announce(tgt.label);
      } else {
        A.ui(false);
        announce('No leaks to target.');
      }
      return;
    }
    if (e.key && e.key.length === 1 && /[a-z]/i.test(e.key)) G.typeKey(e.key);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; lift(); });

  function keyboardMove(dt) {
    var dx = 0, dy = 0;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (!dx && !dy) return;
    var sp = (keys.ShiftLeft || keys.ShiftRight ? 1500 : 940) * dt;
    var l = Math.sqrt(dx * dx + dy * dy);
    P.x = HT.clamp(P.x + dx / l * sp, 8, HT.VIEW.w - 8);
    P.y = HT.clamp(P.y + dy / l * sp, 8, HT.VIEW.h - 8);
    P.kb = true; P.kbShow = 3;
    if (P.holding) B.drag(P.x, P.y);
  }

  /* ---------------- UI ---------------- */
  function show(node, on) { node.classList.toggle('show', on); }
  function anyOverlay() {
    return el.ovTitle.classList.contains('show') || el.ovPause.classList.contains('show') ||
      el.ovHelp.classList.contains('show') || el.ovEnd.classList.contains('show');
  }

  function startGame() {
    show(el.ovTitle, false); show(el.ovPause, false); show(el.ovEnd, false); show(el.ovHelp, false);
    G.start(false);
    announce('Shift started. Drag Bloopy onto leaks, click the water to feed the fish.');
  }
  function togglePause() {
    if (G.state === 'playing') {
      G.state = 'paused'; show(el.ovPause, true); A.ui(false);
    } else if (G.state === 'paused') {
      G.state = 'playing'; show(el.ovPause, false); A.ui(true); A.resume();
    }
  }
  function toggleHelp() {
    var on = !el.ovHelp.classList.contains('show');
    show(el.ovHelp, on);
    if (on && G.state === 'playing') { G.state = 'paused'; }
    else if (!on && G.state === 'paused' && !el.ovPause.classList.contains('show')) { G.state = 'playing'; }
    A.ui(on);
  }
  function toggleMute() {
    A.resume();
    A.setMuted(!A.muted);
    el.btnMute.textContent = A.muted ? '🔇' : '🔊';
    el.btnMute.classList.toggle('on', A.muted);
  }

  function bind(id, fn) {
    $(id).addEventListener('click', function (e) { e.currentTarget.blur(); fn(); });
  }
  bind('btnStart', startGame);
  bind('btnAgain', startGame);
  bind('btnResume', togglePause);
  bind('btnRestart2', startGame);
  bind('btnHelpClose', toggleHelp);
  bind('btnHelp', toggleHelp);
  bind('btnPause', togglePause);
  bind('btnMute', toggleMute);
  bind('btnMotion', function () {
    HT.reduceMotion = !HT.reduceMotion; syncMotionBtn(); A.ui(!HT.reduceMotion);
  });
  bind('btnRescue', function () {
    show(el.ovEnd, false);
    G.resumeAfterFail();
    announce('Bucket brigade. Water restored, half the leaks patched.');
  });

  function announce(msg) { el.live.textContent = msg; }

  G.onEnd = function (won, s) {
    el.endRank.textContent = s.rank;
    el.endRank.className = 'rank r' + s.rank;
    el.endTitle.textContent = won ? 'SUNRISE' : 'THE TANK RAN DRY';
    el.endSub.textContent = won
      ? (s.rescues ? 'You made it. Soggy, but alive.' : 'Not one drop wasted that mattered. Bloopy is very tired.')
      : 'The fish are extremely disappointed in you.';
    el.btnRescue.style.display = won ? 'none' : 'inline-block';
    var rows = [
      ['Repairs sealed', s.repairs],
      ['Bubbles delivered', s.delivers],
      ['Fish fed', s.feeds],
      ['Best combo', 'x' + s.maxCombo],
      ['Time held as a plug', s.plugTime.toFixed(1) + 's'],
      ['Secrets found', s.secrets + ' / 5'],
      ['—', ''],
      ['Action score', s.base],
      ['Water saved (' + Math.round(s.water * 100) + '%)', '+' + s.waterPts],
      ['Fish happiness (' + Math.round(s.happy * 100) + '%)', '+' + s.happyPts],
      ['Combo bonus', '+' + s.comboPts],
      ['Bucket brigades', s.rescues ? '−' + (s.rescues * 400) : '0'],
      ['TOTAL', s.total]
    ];
    el.endTally.innerHTML = rows.map(function (r) {
      if (r[0] === '—') return '<tr class="sep"><td colspan="2"></td></tr>';
      var cls = r[0] === 'TOTAL' ? ' class="total"' : '';
      return '<tr' + cls + '><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>';
    }).join('');
    show(el.ovEnd, true);
    announce((won ? 'Sunrise. ' : 'Tank ran dry. ') + 'Rank ' + s.rank + ', ' + s.total + ' points.');
  };

  /* ---------------- HUD refresh ---------------- */
  var lastHud = {};
  function setText(node, v) { if (lastHud[node.id] !== v) { lastHud[node.id] = v; node.textContent = v; } }

  function updateHud() {
    var lv = W.level;
    el.waterFill.style.width = (lv * 100).toFixed(1) + '%';
    el.waterFill.style.background = lv < HT.CFG.critLevel ? 'linear-gradient(90deg,#ff5c5c,#ff9a6b)'
      : (lv < 0.45 ? 'linear-gradient(90deg,#ffb347,#ffe08a)' : 'linear-gradient(90deg,#37c8f0,#7ef0d8)');
    setText(el.waterVal, Math.round(lv * 100) + '%');
    el.waterPill.classList.toggle('danger', lv < HT.CFG.critLevel);

    var prog = HT.clamp(G.shiftT / HT.CFG.shiftSeconds, 0, 1);
    el.dawnFill.style.width = (prog * 100).toFixed(1) + '%';
    var remain = Math.max(0, HT.CFG.shiftSeconds - G.shiftT);
    setText(el.timeVal, Math.floor(remain / 60) + ':' + ('0' + Math.floor(remain % 60)).slice(-2));

    setText(el.leakVal, String(L.activeCount()));
    setText(el.scoreVal, String(G.score));
    setText(el.comboVal, 'x' + G.combo);
    el.comboPill.classList.toggle('hot', G.combo >= 2);
    el.happyFill.style.width = (FI.avgHappy() * 100).toFixed(0) + '%';
    setText(el.secretVal, Object.keys(G.secrets).length + '/5');

    var note = '';
    var blocked = FI.blocked();
    if (G.state === 'playing') {
      if (blocked > 0) note = blocked + ' FISH BLOCKED BY SPRAY — PLUG A LEAK';
      else if (B.state === 'blowout') note = 'BLOOPY IS SEEING STARS';
      else if (B.state === 'plugged') note = 'HOLDING — ' + Math.round(B.stamina) + '% GRIP';
      else if (B.stamina < 60) note = 'BLOOPY RECOVERING — ' + Math.round(B.stamina) + '%';
      else if (FI.carriers() > 0) note = FI.carriers() + ' FISH CARRYING REPAIR BUBBLES';
    }
    setText(el.stamNote, note);
    el.stamNote.classList.toggle('warn',
      blocked > 0 || (B.state === 'plugged' && B.stamina < 35));
  }

  // minimal surface for js/selftest.js so tests drive the real input path
  window.HT_INPUT = {
    setCursor: function (x, y) { P.x = x; P.y = y; P.kb = true; },
    feedAtCursor: feedAtCursor,
    inTank: inTank,
    onFrame: onFrame
  };

  /* ---------------- loop ---------------- */
  var last = performance.now();
  var acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var real = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (stage.clientWidth !== lastStageW || stage.clientHeight !== lastStageH) resize();

    if (FX.hitstop > 0) {
      FX.hitstop -= real;
      G.draw(ctx);
      updateHud();
      return;
    }

    if (G.state === 'playing') keyboardMove(real);

    var dt = real;
    if (G.state === 'paused') dt = 0;
    if (dt > 0) {
      // fixed sub-steps keep the soft body stable on slow frames
      var steps = Math.min(3, Math.ceil(dt / 0.0225));
      var sdt = dt / steps;
      for (var i = 0; i < steps; i++) G.update(sdt);
    } else {
      G.audioState(real);
    }
    G.draw(ctx);
    updateHud();
  }

  /* ---------------- boot ---------------- */
  HT.Game.reset(false);
  syncMotionBtn();
  resize();
  requestAnimationFrame(frame);

  // let the title screen breathe with a live aquarium behind it
  G.state = 'title';
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && G.state === 'playing') togglePause();
  });
})();
