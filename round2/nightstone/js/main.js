/* NIGHTSTONE — main.js
 * Wires the shared pixel pet (BloopySprite) and agent signals (BloopyAmbient)
 * to the Nightstone model, audio, and renderer.
 *
 * The ritual: drag Bloopy against the stone's crown (a forgiving pocket) and
 * hold. Harmonic beating slows as the press seats; three detents catch; at
 * resonance (6–10s) the pet plays `buttonPress` to stamp exactly one facet and
 * one note, then `love`. Early release is harmless. Agent signals only stir the
 * neutral weather. A focus-away epoch may leave at most one quiet gift facet.
 * Four press facets name the specimen and unlock the (awkward) lullaby.
 */
(function () {
  'use strict';
  var NS = window.Nightstone;

  // ---- seed (URL ?seed= or a stable default) + persistence ------------
  function seedFromEnv() {
    var m = /[?&]seed=([^&]+)/.exec(location.search);
    if (m) { var n = parseInt(m[1], 36); if (!isNaN(n)) return n >>> 0; }
    return 0x4e49474854 >>> 0; // "NIGHT" — one persistent specimen by default
  }
  var SEED = seedFromEnv();
  var STORE_KEY = 'nightstone.v1.' + SEED.toString(36);

  // ---- DOM refs -------------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };
  var scene = $('scene');
  var canvas = $('stone-canvas');
  var petHolder = $('pet-holder');
  var hint = $('hint');
  var elMute = $('mute-btn'), elReduce = $('reduce-btn'), elReplay = $('replay-btn');
  var elReveal = $('reveal-btn');

  // ---- engines --------------------------------------------------------
  var render = new window.NightstoneRender(canvas);
  var audio = new window.NightstoneAudio();
  var session = new NS.SessionCore(SEED);
  render.setStone(session.stone);
  render.awokenList = session.awoken;

  // restore a remembered specimen (facets are deterministic by index)
  (function restore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      for (var i = 0; i < (s.pressCount || 0); i++) session.stampPress();
      for (var g = 0; g < (s.giftCount || 0); g++) session.addGift();
    } catch (e) {}
  })();
  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ pressCount: session.pressCount, giftCount: session.giftCount })); } catch (e) {}
  }

  // ---- pet ------------------------------------------------------------
  var SCALE = 2;
  var PET = 48 * SCALE;
  var pet = window.BloopySprite.create({
    parent: petHolder,
    assetPath: '../shared/assets/chatPet/',
    scale: SCALE,
    state: 'idle'
  });
  if (window.BloopySprite.preload) {
    window.BloopySprite.preload({ assetPath: '../shared/assets/chatPet/' }).catch(function () {});
  }

  // ---- reduced motion -------------------------------------------------
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reducedForced = null;
  // Contract: accept ?motion=reduced (or full) and forward it to the pet + engines.
  (function () {
    var m = /[?&]motion=(reduced|full)/.exec(location.search);
    if (m) { reducedForced = (m[1] === 'reduced'); }
  })();
  function reduced() { return reducedForced == null ? mq.matches : reducedForced; }
  function applyReduced() {
    var r = reduced();
    pet.setReducedMotion(reducedForced == null ? 'auto' : r);
    audio.setReduced(r);
    elReduce.setAttribute('aria-pressed', String(r));
    elReduce.textContent = r ? 'Motion: reduced' : 'Motion: full';
  }

  // ---- audio bootstrap ------------------------------------------------
  var audioReady = false;
  function ensureAudio() { if (audioReady) return; audioReady = true; audio.start(); audio.setMuted(muted); audio.setReduced(reduced()); }
  var muted = false;
  function toggleMute() { muted = !muted; audio.setMuted(muted); elMute.textContent = muted ? 'Sound: off' : 'Sound: on'; elMute.setAttribute('aria-pressed', String(muted)); }
  elMute.addEventListener('click', function () { ensureAudio(); toggleMute(); });
  elReduce.addEventListener('click', function () { reducedForced = !reduced(); applyReduced(); });
  mq.addEventListener && mq.addEventListener('change', function () { if (reducedForced == null) applyReduced(); });

  // ---- layout / holder placement -------------------------------------
  var holder = { x: 0, y: 0, rx: 0, ry: 0 };
  function setHolder(x, y) { holder.x = x; holder.y = y; petHolder.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
  function restPos() {
    var L = render.layout();
    return { x: L.cx + L.R * 1.15 - PET / 2, y: L.cy + L.R * 0.35 - PET / 2 };
  }
  function bodyCenter() { return { x: holder.x + PET / 2, y: holder.y + PET / 2 }; }

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    render.resize(w, h, dpr);
    var rp = restPos(); holder.rx = rp.x; holder.ry = rp.y;
    if (!dragging) setHolder(rp.x, rp.y);
  }
  window.addEventListener('resize', resize);

  // ---- ambient: WEATHER ONLY (+ focus side-channel) -------------------
  var source = new window.BloopyAmbient.AmbientSource();
  var gm = new NS.GiftModel();
  var focusGate = new NS.FocusGate(true);   // dedupes real + mock focus → one epoch stream
  var mock = new window.BloopyAmbient.MockAgentSource({ loop: true, speed: 1 });
  var randomTimer = null;

  function onAgentEvent(e) {
    // Everything an agent does is neutral weather. pass/fail identical.
    session.applyAgentEvent(e);
    if (e.type === 'host.focus') onFocus(e.focused);
  }
  source.subscribe(onAgentEvent);
  mock.subscribe(onAgentEvent);

  // Real window blur/focus + visibilitychange AND the mock panel all flow through
  // ONE gate, so redundant same-value events never open a second focus epoch.
  function setHostFocus(focused) {
    var g = focusGate.set(focused);
    if (!g.changed) return;                 // duplicate → ignored (no extra epoch)
    source.setFocused(g.focused);           // → host.focus → onAgentEvent → onFocus (once)
    var fb = document.getElementById('sig-focus');
    if (fb) fb.textContent = g.focused ? 'Focus: present' : 'Focus: away';
  }
  window.addEventListener('blur', function () { setHostFocus(false); });
  window.addEventListener('focus', function () { setHostFocus(true); });
  document.addEventListener('visibilitychange', function () { setHostFocus(!document.hidden); });

  // ---- focus: sleep / waking around absence + one gift per epoch ------
  var asleep = false;
  function onFocus(focused) {
    if (!focused) {
      gm.onFocusChange(false);
      releaseAllHolding('away');            // end any hold: nothing completes unattended
      if (!dragging && !pressingAudio && !revealing && !completing) { asleep = true; pet.setState('sleep'); }
    } else {
      var g = gm.onFocusChange(true);
      if (asleep) { asleep = false; wake(); }
      if (g.gift) { giveGift(); }
      else if (session.isComplete()) { flash(hint, 'Bloopy kept watch over the finished stone. All is well.'); }
    }
  }
  function wake() {
    // Explicit back:'idle' so this one-shot can never revert to the sleep pose.
    pet.play('waking', { back: 'idle', onComplete: function () { pet.setState('idle'); } });
  }
  function giveGift() {
    ensureAudio();
    var f = session.addGift();
    if (f) {
      persist();
      // a quiet, low, un-showy sound — the gift is "his", not a fanfare
      audio.strike(session.stone.f0 * 0.75, { gain: reduced() ? 0.06 : 0.09, decay: 1.6 });
      flash(hint, 'A quiet gift, left while you were away.');
    } else {
      // No more gift facets fit — acknowledged peacefully, never anxiously.
      flash(hint, 'Bloopy watched the dark and left the stone as it is. Nothing was needed.');
    }
  }

  // ---- the press ------------------------------------------------------
  var dragging = false, pressingAudio = false, revealing = false, completing = false;
  var pm = null;                 // persistent PressModel (survives brief releases)
  var kbHolding = false;         // keyboard hold (Space/Enter)
  var pointerId = null, grabDX = 0, grabDY = 0;
  var easeBack = false;
  var lastReplay = -1e9;

  function inPocket() {
    var b = bodyCenter(), p = render.pocket();
    return Math.hypot(b.x - p.x, b.y - p.y) <= p.r;
  }
  // Holding requires Bloopy to actually be IN the pocket — for pointer AND keyboard.
  function holdingNow() { return inPocket() && (dragging || kbHolding); }

  // End every kind of hold immediately. Used by blur/visibility/pointercancel/keyup
  // so a press can never advance or complete while unattended. pm persists at its
  // earned floor so returning and re-holding resumes — it just cannot finish alone.
  function releaseAllHolding() {
    dragging = false; kbHolding = false; pointerId = null;
    if (!completing) easeBack = true;
    if (pressingAudio) { audio.pressEnd(false); pressingAudio = false; }
  }

  petHolder.addEventListener('pointerdown', function (e) {
    ensureAudio();
    dragging = true; easeBack = false; pointerId = e.pointerId;
    grabDX = e.clientX - holder.x; grabDY = e.clientY - holder.y;
    if (asleep) { asleep = false; wake(); }
    try { petHolder.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var x = e.clientX - grabDX, y = e.clientY - grabDY;
    x = Math.max(-PET * 0.3, Math.min(window.innerWidth - PET * 0.7, x));
    y = Math.max(-PET * 0.3, Math.min(window.innerHeight - PET * 0.7, y));
    setHolder(x, y);
  });
  window.addEventListener('pointerup', function () { if (dragging) { dragging = false; pointerId = null; easeBack = true; } });
  window.addEventListener('pointercancel', releaseAllHolding);
  petHolder.addEventListener('pointercancel', releaseAllHolding);
  // Global safety: losing the window or tab ends holding no matter what.
  window.addEventListener('blur', releaseAllHolding);
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAllHolding(); });
  window.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') kbHolding = false; });

  // keyboard ritual (accessible): focus the pet, nudge into the pocket, hold Space
  petHolder.setAttribute('tabindex', '0');
  petHolder.setAttribute('role', 'button');
  petHolder.setAttribute('aria-label', 'Bloopy. Use arrow keys to move him onto the stone, then hold Space or Enter — about six to ten seconds — until it resonates.');
  petHolder.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter') {
      ensureAudio();
      if (asleep) { asleep = false; wake(); }
      kbHolding = true;
      if (!inPocket()) flash(hint, 'Move Bloopy onto the stone first (arrow keys), then hold.');
      e.preventDefault();
    } else if (e.key.indexOf('Arrow') === 0) {
      var s = 18, x = holder.x, y = holder.y;
      if (e.key === 'ArrowLeft') x -= s; if (e.key === 'ArrowRight') x += s;
      if (e.key === 'ArrowUp') y -= s; if (e.key === 'ArrowDown') y += s;
      easeBack = false; setHolder(x, y); e.preventDefault();
    }
  });

  function completePress() {
    completing = true;
    if (pressingAudio) { pressingAudio = false; }
    audio.pressEnd(true);
    // the pet presses the stone (authored sprite timing), stamping as it lands.
    // Explicit back:'idle' so these one-shots never revert to sleep/buttonPress.
    pet.play('buttonPress', { back: 'idle', onComplete: function () { pet.play('love', { back: 'idle' }); scheduleEaseBack(1400); } });
    setTimeout(function () { applyStamp(); pm = null; completing = false; }, 850);
  }

  // Wake exactly one facet + one note; reveal when the fourth press lands.
  function applyStamp() {
    var facet = session.stampPress();
    if (!facet) return null;
    ensureAudio();
    audio.resonance(facet.note, session.stone.f0);
    render.bloom = Math.min(1, render.bloom + 0.5);
    persist();
    if (session.isComplete()) setTimeout(doReveal, 600);
    else flash(hint, 'A facet wakes. ' + (4 - session.pressCount) + ' to go.');
    return facet;
  }

  // Post-completion interaction: holding the finished stone makes it sing.
  function replayOnHold() {
    var now = performance.now();
    if (now - lastReplay < 3800) return;
    lastReplay = now;
    ensureAudio();
    audio.playPhrase(session.stone.phrase);
    render.bloom = Math.min(1, render.bloom + 0.3);
    pet.play('love', { back: 'idle' });
    flash(hint, 'The finished stone sings when you hold it.');
  }

  function doReveal() {
    revealing = true;
    render.reveal();
    // Explicit back:'idle' so the reveal clap cannot revert to sleep/buttonPress.
    pet.play('clapping', { back: 'idle', holdMs: 2600, onComplete: function () { pet.setState('idle'); revealing = false; } });
    // Safety: never depend solely on a pet callback to clear a state flag.
    setTimeout(function () { revealing = false; }, 3200);
    audio.playPhrase(session.stone.phrase);
    elReplay.hidden = false; elReveal.hidden = false;
    flash(hint, 'The specimen is named: ' + session.stone.name);
  }

  elReplay.addEventListener('click', function () { ensureAudio(); audio.playPhrase(session.stone.phrase); });
  elReveal.addEventListener('click', function () {
    if (!session.isComplete()) return;
    ensureAudio(); render.reveal();
    pet.play('clapping', { back: 'idle', holdMs: 2200, onComplete: function () { pet.setState('idle'); } });
    audio.playPhrase(session.stone.phrase);
  });

  function scheduleEaseBack(ms) { setTimeout(function () { if (!dragging) easeBack = true; }, ms); }

  // ---- collapsible mock agent / focus panel ---------------------------
  (function panel() {
    var toggle = $('panel-toggle'), body = $('panel-body');
    toggle.addEventListener('click', function () {
      var open = body.hasAttribute('hidden');
      if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', '');
      toggle.setAttribute('aria-expanded', String(open));
    });
    var focusBtn = $('sig-focus');
    focusBtn.addEventListener('click', function () { ensureAudio(); setHostFocus(!focusGate.focused); });
    $('sig-task').addEventListener('click', function () { ensureAudio(); source.startTask(); });
    $('sig-done-ok').addEventListener('click', function () { ensureAudio(); source.completeTask(true); });
    $('sig-done-fail').addEventListener('click', function () { ensureAudio(); source.completeTask(false); });
    $('sig-approve').addEventListener('click', function () { ensureAudio(); source.requestApproval('demo'); });
    $('sig-resolve').addEventListener('click', function () { ensureAudio(); source.resolveApproval(true); });
    var draft = false;
    $('sig-draft').addEventListener('click', function () { ensureAudio(); draft = !draft; source.setDrafting(draft); $('sig-draft').setAttribute('aria-pressed', String(draft)); });

    var scriptOn = false;
    $('sig-script').addEventListener('click', function () {
      ensureAudio(); scriptOn = !scriptOn;
      if (scriptOn) mock.start(); else mock.stop();
      $('sig-script').textContent = scriptOn ? 'Scripted agent: on' : 'Scripted agent: off';
      $('sig-script').setAttribute('aria-pressed', String(scriptOn));
    });
    var rndBtn = $('sig-random');
    rndBtn.addEventListener('click', function () {
      ensureAudio();
      if (randomTimer) { clearInterval(randomTimer); randomTimer = null; }
      else {
        randomTimer = setInterval(function () {
          var r = Math.random();
          if (r < 0.3) source.startTask();
          else if (r < 0.55) source.completeTask(Math.random() < 0.5);
          else if (r < 0.7) source.requestApproval('x');
          else if (r < 0.82) source.resolveApproval(Math.random() < 0.5);
          else if (r < 0.94) source.setDrafting(Math.random() < 0.5);
          else source.humanInput();
        }, 420);
      }
      rndBtn.textContent = randomTimer ? 'Random signals: on' : 'Random signals: off';
      rndBtn.setAttribute('aria-pressed', String(!!randomTimer));
    });
  })();

  // ---- hint helper ----------------------------------------------------
  var hintT = 0;
  function flash(el, msg) { el.textContent = msg; el.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(function () { el.classList.remove('show'); }, 3200); }

  // ---- main loop ------------------------------------------------------
  var last = performance.now();
  function step(dt) {
    var holding = holdingNow();

    if (session.isComplete()) {
      // Post-completion: holding the finished stone replays its lullaby (debounced).
      if (holding && !revealing) replayOnHold();
    } else if (holding && !completing && !revealing) {
      if (!pm) pm = new NS.PressModel(SEED, session.pressCount); // resume-or-create
      if (!pressingAudio) { ensureAudio(); audio.pressStart(session.stone.f0); pressingAudio = true; flash(hint, 'Hold\u2026 feel the beat slow.'); }
      var r = pm.update(dt, true);
      if (r.detent) { audio.detent(); render.detentSettle(); }
      if (r.resonance) { completePress(); }
      else { audio.pressUpdate(pm.beatHz(), pm.seat); }
    } else {
      // Not holding: stop beating; let the press settle humanely (grace → floor).
      if (pressingAudio) { audio.pressEnd(false); pressingAudio = false; }
      if (pm && !pm.resonated) {
        pm.update(dt, false);
        if (pm.seat <= 0.0001 && pm.detentIdx === 0 && pm.grace <= 0) pm = null; // fully abandoned
      }
    }

    // ease the pet back to rest when not dragging/pressing
    if (easeBack && !dragging) {
      var nx = holder.x + (holder.rx - holder.x) * Math.min(1, dt * 6);
      var ny = holder.y + (holder.ry - holder.y) * Math.min(1, dt * 6);
      setHolder(nx, ny);
      if (Math.hypot(holder.rx - nx, holder.ry - ny) < 0.5) { setHolder(holder.rx, holder.ry); easeBack = false; }
    }

    // gaze: look at the stone (or the pressed contact); never while asleep
    if (!asleep) {
      var L = render.layout();
      var look = (pressingAudio || (dragging && inPocket())) ? render.pocket() : { x: L.cx, y: L.cy };
      pet.lookAt(look.x, look.y);
    }

    // render view — visual "holding" = actively beating; beat is capped/steady.
    var isPressing = pressingAudio && pm && !pm.resonated;
    var contact = render.pocket();
    var view = {
      seat: pm ? pm.seat : 0,
      holding: isPressing,
      beatHz: pm ? pm.visBeatHz(reduced()) : 0,     // ≤3 Hz, 0 when reduced motion
      detentIndex: pm ? pm.detentIdx : 0,
      imminent: pm ? pm.imminent() : 0,
      contact: { x: contact.x, y: contact.y + PET * 0.15 },
      weather: { mood: source.getMood(), gusts: session.weather.gusts },
      reduced: reduced()
    };
    render.update(dt, view);
    render.draw(view);

    // panel readout
    var read = $('panel-read');
    if (read) read.textContent = 'weather: ' + source.getMood() + ' · gusts ' + session.weather.gusts + ' · keepsake untouched by signals';
  }
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 1 / 20); last = now;
    step(dt);
    requestAnimationFrame(frame);
  }

  // ---- shared debug/contract surface ----------------------------------
  function gameState() {
    return {
      pressCount: session.pressCount, giftCount: session.giftCount,
      complete: session.isComplete(), name: session.stone.name,
      phrase: session.stone.phraseMidi.slice(),
      mood: source.getMood(), gusts: session.weather.gusts,
      seat: pm ? +pm.seat.toFixed(3) : 0, detent: pm ? pm.detentIdx : 0,
      imminent: pm ? +pm.imminent().toFixed(3) : 0,
      pressing: pressingAudio, revealing: revealing, completing: completing,
      asleep: asleep, hostFocused: focusGate.focused, inPocket: inPocket(),
      grace: pm ? +pm.grace.toFixed(3) : 0, reduced: reduced(), muted: muted
    };
  }
  // Run one complete focus-away epoch (sleep → wake, applying any single gift).
  function simulateAway() {
    var before = session.giftCount;
    setHostFocus(false);
    setHostFocus(true);
    return { gift: session.giftCount > before, giftCount: session.giftCount, complete: session.isComplete(), state: gameState() };
  }
  // Clear this specimen's progress back to a fresh (same-seed) stone. Not a new
  // stone or a collection — just an un-pressing, for audits/tests.
  function reset() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    session = new NS.SessionCore(SEED);
    gm = new NS.GiftModel();
    render.setStone(session.stone);
    render.awokenList = session.awoken;
    render.revealT = 0; render.bloom = 0; render.dust.length = 0;
    pm = null; pressingAudio = false; completing = false; revealing = false;
    dragging = false; kbHolding = false; asleep = false; easeBack = true;
    elReplay.hidden = true; elReveal.hidden = true;
    pet.setState('idle');
    flash(hint, 'Drag Bloopy onto the stone and hold. (Arrow keys + Space also work.)');
    return gameState();
  }

  // ---- go -------------------------------------------------------------
  resize();
  applyReduced();
  elMute.textContent = 'Sound: on';
  // Collapse the signal panel by default on narrow screens so it can't overlap the stone.
  if (window.innerWidth <= 640) { var pb = $('panel-body'); var pt = $('panel-toggle'); if (pb) { pb.setAttribute('hidden', ''); } if (pt) { pt.setAttribute('aria-expanded', 'false'); } }
  if (session.isComplete()) {
    // Correct hint for a finished specimen on reload — and its replay affordances.
    render.revealT = 2.0; elReplay.hidden = false; elReveal.hidden = false;
    flash(hint, 'Your specimen is finished: ' + session.stone.name + '. Hold Bloopy, or press Reveal, to hear its lullaby.');
  } else {
    flash(hint, 'Drag Bloopy onto the stone and hold. (Arrow keys + Space also work.)');
  }

  // Optional test handle (only with ?debug=1). Off by default; harmless.
  if (/[?&]debug=1/.test(location.search)) {
    window.__ns = {
      state: gameState,
      holdStart: function () { ensureAudio(); kbHolding = true; },
      holdEnd: function () { kbHolding = false; },
      putInPocket: function () { var p = render.pocket(); setHolder(Math.round(p.x - PET / 2), Math.round(p.y - PET / 2)); },
      putRest: function () { setHolder(holder.rx, holder.ry); },
      step: function (dt) { step(dt || 1 / 60); },
      stampOne: function () { return applyStamp(); },
      focus: function (b) { setHostFocus(b); },
      simulateAway: simulateAway,
      reset: reset,
      dispatchBlur: function () { window.dispatchEvent(new Event('blur')); },
      dispatchVisibilityHidden: function () { document.dispatchEvent(new Event('visibilitychange')); },
      layoutAt: function (w, h) { var W = render.w, H = render.h; render.w = w; render.h = h; var L = render.layout(); render.w = W; render.h = H; return L; },
      reduced: function () { return reduced(); },
      muted: function () { return muted; },
      snapshot: function () { return session.snapshot(); }
    };
    // Standardized cross-prototype contract surface.
    window.__game = {
      state: gameState,
      snapshot: function () { return session.snapshot(); },
      simulateAway: simulateAway,
      reset: reset
    };
  }
  requestAnimationFrame(frame);
})();
