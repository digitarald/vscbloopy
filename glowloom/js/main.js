/* GLOWLOOM POND — main.js
 * Bootstraps the canvas, wires pointer + keyboard (a virtual cursor Bloopy
 * follows), the HUD/overlays, audio + reduced-motion toggles, and runs the loop.
 */
(function () {
  'use strict';
  const GL = window.GL;
  const U = GL.util;

  const canvas = document.getElementById('pond');
  const ctx = canvas.getContext('2d');

  // ---- DOM refs -------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const el = {
    score: $('score'), time: $('time'), streak: $('streak'),
    warmthFill: $('warmth-fill'), habitats: $('habitats'),
    toast: $('toast'), hint: $('hint'), live: $('aria-live'),
    start: $('start-overlay'), begin: $('begin-btn'),
    end: $('end-overlay'), gardenName: $('garden-name'),
    finalScore: $('final-score'), statList: $('stat-list'), bestLine: $('best-line'),
    replay: $('replay-btn'), replaySeed: $('replay-seed-btn'), save: $('save-btn'),
    viewGarden: $('view-garden-btn'), summaryBtn: $('summary-btn'), seedTag: $('seed-tag'),
    toastStack: $('toast-stack'),
    mute: $('mute-btn'), reduced: $('reduced-btn'), help: $('help-btn'),
    helpPanel: $('help-panel'), closeHelp: $('close-help'),
    pause: $('pause-indicator'),
  };

  // ---- Canvas sizing --------------------------------------------------
  let game = null;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (game) game.resize(w, h);
  }
  window.addEventListener('resize', resize);

  // ---- Audio & reduced motion ----------------------------------------
  const audio = new GL.AudioEngine();
  let reducedForced = null; // null = follow system, true/false = user override
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reducedActive() {
    return reducedForced == null ? mqReduce.matches : reducedForced;
  }

  // ---- Toast stack — queued messages so closure breakdowns aren't erased ----
  const MAX_TOASTS = 5;
  function toast(msg, opts) {
    const o = typeof opts === 'string' ? { color: opts } : (opts || {});
    const node = document.createElement('div');
    node.className = 'toast-item' + (o.kind ? ' toast-' + o.kind : '');
    const title = document.createElement('div');
    title.className = 'toast-title';
    title.textContent = msg;
    title.style.color = o.color || '#eafcff';
    node.appendChild(title);
    if (o.breakdown && o.breakdown.length) {
      const row = document.createElement('div');
      row.className = 'toast-breakdown';
      for (const part of o.breakdown) {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.innerHTML = `<i>${part.label}</i><b>${part.val}</b>`;
        row.appendChild(chip);
      }
      node.appendChild(row);
    }
    el.toastStack.appendChild(node);
    // Cap the stack; oldest fall off.
    while (el.toastStack.children.length > MAX_TOASTS) {
      el.toastStack.removeChild(el.toastStack.firstChild);
    }
    // Animate in, then fade + remove independently.
    requestAnimationFrame(() => node.classList.add('show'));
    const life = o.kind === 'closure' ? 4200 : 3200;
    setTimeout(() => {
      node.classList.remove('show');
      node.classList.add('leaving');
      setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 500);
    }, life);
  }
  function announce(msg) { el.live.textContent = msg; }
  function setHint(msg) {
    el.hint.textContent = msg || '';
    el.hint.classList.toggle('show', !!msg);
  }

  // ---- HUD ------------------------------------------------------------
  function updateHUD(s) {
    el.score.textContent = s.score.toLocaleString();
    el.time.textContent = s.time + 's';
    // Before the run is armed, the clock is deliberately paused (warm-up).
    const warming = s.phase === 'play' && !s.armed;
    el.time.classList.toggle('warming', warming);
    if (s.streak >= 2) {
      el.streak.textContent = '×' + s.streak;
      el.streak.classList.add('show');
    } else {
      el.streak.classList.remove('show');
    }
    el.warmthFill.style.width = Math.round(U.clamp(s.warmth, 0, 1) * 100) + '%';
    el.habitats.textContent = s.habitats;
    if (s.armed && s.time <= 10 && s.phase === 'play') el.time.classList.add('urgent');
    else el.time.classList.remove('urgent');
  }

  // ---- Collectible / end screen --------------------------------------
  let lastCollectible = null;
  const BEST_KEY = 'glowloom.best.v1';
  function getBest() {
    try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function setBest(v) {
    try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) {}
  }
  function showEnd(c) {
    lastCollectible = c;
    el.gardenName.textContent = c.title;
    el.finalScore.textContent = c.score.toLocaleString();
    el.seedTag.textContent = 'seed ' + c.seed.toString(36);
    // Persist a meaningful best (Resonance) and celebrate new records.
    const prevBest = getBest();
    const isBest = c.score > prevBest;
    const best = Math.max(prevBest, c.score);
    if (isBest) setBest(best);
    el.bestLine.textContent = isBest ? 'a new best ✦' : 'best ' + best.toLocaleString();
    el.bestLine.classList.toggle('new-best', isBest);
    const rows = [
      ['Habitats woven', c.habitats],
      ['Pearls bonded', c.pearls],
      ['Woven area', c.totalArea.toLocaleString() + ' px²'],
      ['Peak streak', '×' + Math.max(1, c.peakStreak)],
      ['Morsels shared', c.feeds],
      ['Golden loops', c.golden],
      ['Wonders witnessed', c.surprises],
    ];
    el.statList.innerHTML = rows
      .map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`)
      .join('');
    el.summaryBtn.classList.add('hidden');
    el.end.classList.add('show');
    el.end.setAttribute('aria-hidden', 'false');
    announce(`Your night garden is complete: ${c.title}. Resonance ${c.score}.${isBest ? ' A new best.' : ''}`);
    // Move focus to replay for keyboard users.
    setTimeout(() => el.replay.focus(), 60);
  }
  function dismissEndToView() {
    el.end.classList.remove('show');
    el.end.setAttribute('aria-hidden', 'true');
    el.summaryBtn.classList.remove('hidden');
    setTimeout(() => el.summaryBtn.focus(), 40);
  }
  function reopenSummary() {
    el.summaryBtn.classList.add('hidden');
    el.end.classList.add('show');
    el.end.setAttribute('aria-hidden', 'false');
    setTimeout(() => el.replay.focus(), 40);
  }

  // ---- Game -----------------------------------------------------------
  resize();
  game = new GL.Game(canvas, ctx, {
    audio,
    hooks: { announce, toast, hint: setHint, hud: updateHUD, onEnd: showEnd },
  });
  game.setReduced(reducedActive());

  // ---- Input: pointer -------------------------------------------------
  // Steering happens on move/drag; feeding happens only on a *tap* (small,
  // brief press) so touch-steering never feeds by accident.
  let mode = 'pointer';
  const TAP_SLOP = 12;     // px of movement still considered a tap
  const TAP_TIME = 320;    // ms max for a tap
  const press = { active: false, startX: 0, startY: 0, startT: 0, moved: false, id: null };
  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointermove', (e) => {
    mode = 'pointer';
    const p = pointerPos(e);
    game.setPointer(p.x, p.y);
    if (press.active) {
      if (Math.hypot(p.x - press.startX, p.y - press.startY) > TAP_SLOP) press.moved = true;
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    mode = 'pointer';
    const p = pointerPos(e);
    game.setPointer(p.x, p.y);         // begin steering immediately
    press.active = true; press.moved = false;
    press.startX = p.x; press.startY = p.y; press.startT = performance.now(); press.id = e.pointerId;
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
    e.preventDefault();               // do NOT feed here — wait to see tap vs drag
  });
  function endPress(e) {
    if (!press.active) return;
    press.active = false;
    const p = pointerPos(e);
    const dt = performance.now() - press.startT;
    const dragged = press.moved || Math.hypot(p.x - press.startX, p.y - press.startY) > TAP_SLOP;
    // A short, near-stationary press = a deliberate tap → feed the koi.
    if (!dragged && dt <= TAP_TIME) game.dropFood(press.startX, press.startY);
  }
  canvas.addEventListener('pointerup', endPress);
  canvas.addEventListener('pointercancel', () => { press.active = false; });
  // Prevent long-press context menu on touch for smoother play.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- Input: keyboard (virtual cursor Bloopy follows) ---------------
  const keys = new Set();
  const kb = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const MOVE_KEYS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k in MOVE_KEYS) {
      if (mode !== 'kb') { kb.x = game.pointer.x; kb.y = game.pointer.y; }
      mode = 'kb';
      keys.add(k);
      e.preventDefault();
      ensureAudio();
      return;
    }
    if (k === ' ' || k === 'f' || k === 'F') {
      ensureAudio();
      if (game.phase === 'idle') { beginGame(); }
      else if (mode === 'kb') game.dropFood(kb.x, kb.y);
      else game.dropFood(game.pointer.x, game.pointer.y);
      e.preventDefault();
      return;
    }
    if (k === 'm' || k === 'M') { toggleMute(); }
    else if (k === 'p' || k === 'P') { togglePause(); }
    else if (k === 'h' || k === 'H' || k === '?') { toggleHelp(); }
    else if (k === 'r' || k === 'R') { if (game.phase === 'frozen') replay(); }
    else if (k === 'Escape') { if (!el.helpPanel.classList.contains('hidden')) toggleHelp(); }
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key); });

  function integrateKeyboard(dt) {
    if (mode !== 'kb') return;
    let vx = 0, vy = 0;
    keys.forEach((k) => {
      const v = MOVE_KEYS[k];
      if (v) { vx += v[0]; vy += v[1]; }
    });
    if (vx || vy) {
      const len = Math.hypot(vx, vy) || 1;
      const speed = 560;
      kb.x = U.clamp(kb.x + (vx / len) * speed * dt, 0, game.width);
      kb.y = U.clamp(kb.y + (vy / len) * speed * dt, 0, game.height);
      game.setPointer(kb.x, kb.y);
    }
  }

  // ---- Audio bootstrap ------------------------------------------------
  let audioReady = false;
  function ensureAudio() {
    if (audioReady) return;
    audioReady = true;
    audio.start();
    audio.setMuted(muted);
    audio.setReduced(reducedActive());
  }

  // ---- Controls -------------------------------------------------------
  let muted = false;
  function toggleMute() {
    muted = !muted;
    audio.setMuted(muted);
    el.mute.textContent = muted ? '🔇' : '🔊';
    el.mute.setAttribute('aria-pressed', String(muted));
    el.mute.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  }
  el.mute.addEventListener('click', () => { ensureAudio(); toggleMute(); });

  function applyReduced() {
    const r = reducedActive();
    game.setReduced(r);
    el.reduced.setAttribute('aria-pressed', String(r));
    el.reduced.textContent = r ? '➰ Motion: reduced' : '〰 Motion: full';
  }
  el.reduced.addEventListener('click', () => {
    reducedForced = !reducedActive();
    applyReduced();
  });
  mqReduce.addEventListener && mqReduce.addEventListener('change', () => {
    if (reducedForced == null) applyReduced();
  });

  let paused = false;
  let autoPaused = false;
  function togglePause() {
    if (game.phase === 'idle' || game.phase === 'frozen') return;
    paused = !paused;
    autoPaused = false;
    el.pause.classList.toggle('show', paused);
    if (!paused) lastT = performance.now();
  }

  function toggleHelp() {
    const hidden = el.helpPanel.classList.toggle('hidden');
    el.helpPanel.setAttribute('aria-hidden', String(hidden));
    if (!hidden) setTimeout(() => el.closeHelp.focus(), 40);
    else el.help.focus();
  }
  el.help.addEventListener('click', toggleHelp);
  el.closeHelp.addEventListener('click', toggleHelp);

  // ---- Start / replay -------------------------------------------------
  function beginGame() {
    ensureAudio();
    el.start.classList.remove('show');
    el.start.setAttribute('aria-hidden', 'true');
    game.begin();
    canvas.focus();
  }
  el.begin.addEventListener('click', beginGame);

  function replay(seed) {
    el.end.classList.remove('show');
    el.end.setAttribute('aria-hidden', 'true');
    el.summaryBtn.classList.add('hidden');
    paused = false;
    el.pause.classList.remove('show');
    game.newGarden(seed);   // undefined = fresh garden; a number = replay that seed
    game.begin();
    mode = 'pointer';
    canvas.focus();
  }
  el.replay.addEventListener('click', () => replay());
  el.replaySeed.addEventListener('click', () => {
    replay(lastCollectible ? lastCollectible.seed : undefined);
  });
  el.viewGarden.addEventListener('click', dismissEndToView);
  el.summaryBtn.addEventListener('click', reopenSummary);

  el.save.addEventListener('click', () => {
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const name = (el.gardenName.textContent || 'glowloom-garden')
        .replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      a.href = url;
      a.download = name + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Saved your night garden ✶', '#c7ffe6');
    } catch (err) {
      toast('Could not save image here', '#ffb3b3');
    }
  });

  // ---- Auto-pause on tab hidden; auto-resume when returning ----------
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (game.phase === 'play' && !paused) {
        paused = true; autoPaused = true; el.pause.classList.add('show');
      }
    } else {
      lastT = performance.now();
      if (autoPaused) { paused = false; autoPaused = false; el.pause.classList.remove('show'); }
    }
  });

  // ---- Main loop ------------------------------------------------------
  let lastT = performance.now();
  function frame(now) {
    const dt = (now - lastT) / 1000;
    lastT = now;
    if (!paused) {
      integrateKeyboard(dt);
      game.update(Math.max(0, dt));
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.draw(ctx);
    requestAnimationFrame(frame);
  }

  // Initialise control labels and go.
  applyReduced();
  el.mute.setAttribute('aria-pressed', 'false');
  requestAnimationFrame(frame);
})();
