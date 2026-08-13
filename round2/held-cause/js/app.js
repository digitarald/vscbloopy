/* THE HELD CAUSE — app.js
 * DOM, canvas, the mock agent panel, and the attention plumbing.
 *
 * Sprite states used, and nothing else:
 *   sleep · waking · idle · buttonPress · falling · splat · cool
 */
(function () {
  'use strict';

  var HC = window.HeldCause;
  var $ = function (id) { return document.getElementById(id); };
  var STORE = 'heldcause-hc0447-v1';
  var AWAY_MS = 900;              // how long a blur must last to count as absence

  var el = {
    caseId: $('caseId'), caseProp: $('caseProp'), caseStatus: $('caseStatus'),
    sheet: $('contactSheet'), phaseOut: $('phaseOut'), caption: $('caption'),
    ring: $('ringCanvas'), ringHint: $('ringHint'), prop: $('propCanvas'),
    stage: $('petStage'), clauses: $('clauseStrip'), live: $('live'),
    tableauNote: $('tableauNote'),
    viewer: $('viewer'), benchFloor: $('benchFloor'), playTag: $('playTag'),
    panel: $('panel'), panelToggle: $('panelToggle'), panelDot: $('panelDot'),
    moodOut: $('moodOut'), focusOut: $('focusOut'), pendingOut: $('pendingOut'),
    log: $('log'), keepsake: $('keepsake'), keepId: $('keepId'), keepName: $('keepName'),
    leftCause: $('leftCause'), leftOutcome: $('leftOutcome'),
    rightCause: $('rightCause'), rightOutcome: $('rightOutcome'),
    btnReenact: $('btnReenact'), btnReplayLeft: $('btnReplayLeft'),
    btnReplayRight: $('btnReplayRight'), btnTask: $('btnTask'), btnDone: $('btnDone'),
    btnAway: $('btnAway'), btnReset: $('btnReset'), btnForget: $('btnForget')
  };

  /* ------------------------------------------------------------ pixel drawing
   * Everything is drawn at low resolution and scaled with smoothing off, so
   * the whole bench is genuinely pixel art rather than crisp vectors. */
  function px(ctx) { ctx.imageSmoothingEnabled = false; return ctx; }
  function rect(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

  var PAL = {
    ink: '#0a0b0e', line: '#3a4150', dim: '#6d768a', paper: '#e6d9b8',
    amber: '#d9a327', red: '#d8452f', brass: '#c9922b', brassLit: '#f0c65a',
    lamp: '#cfe6ea'
  };

  /* --- exhibit A: the resonance pin, bent ---------------------------------- */
  function drawProp() {
    var c = el.prop, ctx = px(c.getContext('2d'));
    var S = 4, W = c.width / S, H = c.height / S;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save(); ctx.scale(S, S);
    rect(ctx, 0, 0, W, H, '#0b0d11');
    // mat grid
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var g = 0; g < W; g += 5) { ctx.fillRect(g, 0, 1, H); }
    for (var g2 = 0; g2 < H; g2 += 5) { ctx.fillRect(0, g2, W, 1); }
    // shadow
    rect(ctx, 6, 24, 18, 2, 'rgba(0,0,0,.6)');
    // pin body
    rect(ctx, 13, 8, 4, 16, PAL.brass);
    rect(ctx, 13, 8, 1, 16, PAL.brassLit);
    // the two tines — one straight, one bent (the damage)
    rect(ctx, 10, 4, 2, 6, PAL.brass);
    rect(ctx, 18, 5, 2, 5, PAL.brass);
    rect(ctx, 20, 3, 2, 2, PAL.brass);           // the bend
    // collar
    rect(ctx, 12, 15, 6, 2, PAL.brassLit);
    // witness mark, scored past
    rect(ctx, 12, 20, 6, 1, PAL.red);
    ctx.restore();
  }

  /* --- the three frozen frames -------------------------------------------- */
  function frameCanvas(kind) {
    var c = document.createElement('canvas');
    c.width = 96; c.height = 64;
    var ctx = px(c.getContext('2d'));
    rect(ctx, 0, 0, 96, 64, '#070809');
    // faint bench grid in every frame
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var g = 0; g < 96; g += 8) { ctx.fillRect(g, 0, 1, 64); }

    function blob(x, y, squash) {
      var h = 12 - (squash || 0), w = 14 + (squash || 0) * 2;
      rect(ctx, x - w / 2, y - h, w, h, '#4a8f96');
      rect(ctx, x - w / 2, y - h, w, 2, '#6fb9bf');
      rect(ctx, x - 4, y - h + 4, 2, 2, PAL.ink);
      rect(ctx, x + 2, y - h + 4, 2, 2, PAL.ink);
    }
    function pin(x, y, bent) {
      rect(ctx, x, y, 2, 9, PAL.brass);
      rect(ctx, x - 3, y - 4, 2, 5, PAL.brass);
      rect(ctx, x + 3, y - 4, 2, bent ? 3 : 5, PAL.brass);
      if (bent) { rect(ctx, x + 5, y - 6, 2, 2, PAL.brass); }
    }

    if (kind === 'held') {
      blob(40, 50, 0);
      pin(56, 34, false);
      // ring lines: it is still singing
      ctx.fillStyle = PAL.lamp;
      [6, 11, 16].forEach(function (r, i) {
        ctx.globalAlpha = 0.5 - i * 0.13;
        ctx.beginPath(); ctx.arc(57, 38, r, 0, Math.PI * 2); ctx.lineWidth = 1;
        ctx.strokeStyle = PAL.lamp; ctx.stroke();
      });
      ctx.globalAlpha = 1;
      rect(ctx, 47, 43, 9, 2, PAL.paper);            // the committed hands
    } else if (kind === 'tried') {
      blob(34, 50, 2);
      pin(58, 34, false);
      // winding arc past the witness mark
      ctx.strokeStyle = PAL.amber; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(59, 38, 15, -2.6, 0.5); ctx.stroke();
      rect(ctx, 74, 33, 2, 2, PAL.amber);
      rect(ctx, 59, 21, 1, 5, PAL.red);              // witness mark
      rect(ctx, 63, 22, 1, 3, PAL.red);              // overshoot
      rect(ctx, 66, 23, 1, 2, PAL.red);
    } else {
      // outcome: the fall arc and the landing
      ctx.strokeStyle = PAL.dim; ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(58, 26); ctx.quadraticCurveTo(48, 44, 34, 54); ctx.stroke();
      ctx.setLineDash([]);
      pin(70, 46, true);
      blob(30, 60, 5);
      rect(ctx, 18, 58, 26, 1, PAL.red);
      ctx.fillStyle = PAL.red;
      [[16, 55], [46, 56], [22, 52], [40, 53]].forEach(function (p) {
        ctx.fillRect(p[0], p[1], 1, 1);
      });
    }
    // frame edge + corner ticks
    ctx.strokeStyle = '#20242e'; ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 95, 63);
    return c;
  }

  function buildSheet() {
    var inc = HC.INCIDENT;
    el.sheet.innerHTML = '';
    inc.frames.forEach(function (f) {
      var d = document.createElement('figure');
      d.className = 'frame';
      d.innerHTML = '<div class="slug">' + f.slug + '</div>';
      d.appendChild(frameCanvas(f.key));
      var cap = document.createElement('figcaption');
      cap.innerHTML = '<p class="cap">' + f.caption + '</p><p class="det">' + f.detail + '</p>';
      d.appendChild(cap);
      el.sheet.appendChild(d);
    });
  }

  /* ------------------------------------------------------------- the machine */
  var ring = new HC.Ring();
  var machine = new HC.Machine({ ring: ring, onEvent: onMachineEvent });
  var pet = null;

  /* --------------------------------------------------------- motion policy
   * `?motion=reduced` / `?motion=full` force the mode; anything else follows
   * the OS. Whatever we decide is forwarded to the shared pet runtime so its
   * frame timing agrees with ours instead of drifting from it.
   * Reduced motion never removes the mechanic — the ring still resists, the
   * 5s outcome still plays. It removes the optical noise layered on top:
   * grain, the doubled gel lag, and the suspended flecks. */
  var MOTION_MQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var motionParam = (/[?&]motion=([a-z]+)/i.exec(location.search) || [])[1];
  var motionMode = (motionParam === 'reduced' || motionParam === 'reduce') ? 'reduced'
    : (motionParam === 'full' || motionParam === 'none') ? 'full'
      : 'auto';
  var reduced = motionMode === 'reduced' || (motionMode === 'auto' && MOTION_MQ.matches);

  function applyMotion() {
    reduced = motionMode === 'reduced' || (motionMode === 'auto' && MOTION_MQ.matches);
    document.documentElement.classList.toggle('reduced', reduced);
    document.documentElement.setAttribute('data-motion', motionMode);
    if (pet && pet.setReducedMotion) {
      pet.setReducedMotion(motionMode === 'auto' ? 'auto' : reduced);
    }
    return reduced;
  }
  applyMotion();
  if (MOTION_MQ.addEventListener) {
    MOTION_MQ.addEventListener('change', function () { if (motionMode === 'auto') { applyMotion(); } });
  }

  /* ------------------------------------------------------------ pixel snap
   * Flex centring and clamp()-based gutters put the sprite on fractional
   * device pixels, which is what makes crisp art look soft. The runtime only
   * writes CSS custom properties on the root, so `transform` is ours: cancel
   * whatever sub-pixel offset layout produced and leave the sprite on whole
   * pixels at every viewport width. */
  var snapDX = 0, snapDY = 0;
  function snapPet() {
    if (!pet || !pet.element) { return; }
    var e = pet.element;
    e.style.transform = 'translate(0px, 0px)';
    var r = e.getBoundingClientRect();
    snapDX = Math.round(r.left) - r.left;
    snapDY = Math.round(r.top) - r.top;
    e.style.transform = 'translate(' + snapDX.toFixed(3) + 'px, ' + snapDY.toFixed(3) + 'px)';
  }
  window.addEventListener('resize', snapPet);

  var CAPTIONS = {
    DORMANT: function () {
      if (machine.parked) {
        return 'Parked mid-sentence. The ring kept your place — nothing was undone.';
      }
      return 'He is asleep beside the exhibit. The incident will keep.';
    },
    REENACT: function () { return machine.stageLine(); },
    WAKING: function () { return 'He surfaces. The ring is warm where you touched it.'; },
    AMENDING: function () {
      var n = ring.detentsPassed;
      if (n === 0) { return 'Turn slowly. The ring is thick — it will not be hurried.'; }
      return 'Amended cause: ' + HC.amendedCause(n);
    },
    COMMITTING: function () { return 'He sets the amended cause into the bench.'; },
    RESIM: function () { return machine.stageLine(); },
    SEALED: function () { return 'Both outcomes are filed. Neither is the correct one.'; },
    REPLAY_LEFT: function () { return machine.stageLine(); },
    REPLAY_RIGHT: function () { return machine.stageLine(); }
  };

  /* stencilled placard under the bench — always describes what he is doing now */
  var NOTES = {
    DORMANT: function () {
      return machine.parked ? 'DOZED OFF MID-AMENDMENT' : 'ASLEEP BESIDE EXHIBIT A';
    },
    REENACT: function () { return 'REPLAYING — WHAT HAPPENED'; },
    WAKING: function () { return 'WAKING — RING IS WARM'; },
    AMENDING: function () {
      var n = ring.detentsPassed;
      return n === 0 ? 'WATCHING YOU TURN' : 'HOLDING ' + n + ' OF 3 DETENTS';
    },
    COMMITTING: function () { return 'SETTING THE AMENDED CAUSE'; },
    RESIM: function () { return 'WATCHING WHAT NEARLY HAPPENED'; },
    SEALED: function () { return 'BOTH OUTCOMES ON FILE'; },
    REPLAY_LEFT: function () { return 'REPLAYING — WHAT HAPPENED'; },
    REPLAY_RIGHT: function () { return 'REPLAYING — WHAT NEARLY HAPPENED'; }
  };

  function log(msg, hi) {
    var li = document.createElement('li');
    li.textContent = msg;
    if (hi) { li.className = 'hi'; }
    el.log.appendChild(li);
    while (el.log.children.length > 40) { el.log.removeChild(el.log.firstChild); }
    el.log.scrollTop = el.log.scrollHeight;
  }
  function announce(m) { el.live.textContent = ''; setTimeout(function () { el.live.textContent = m; }, 20); }

  function onMachineEvent(type, p) {
    if (type === 'pet' && pet) { pet.setState(p.state); snapPet(); }
    if (type === 'phase') {
      el.phaseOut.textContent = p.phase;
      syncControls();
      if (p.phase === 'AMENDING') {
        el.ringHint.textContent = 'TURN THE RING';
        if (ptr.down) { beginGrab(); }              // hand the gesture over
      }
      if (p.phase === 'DORMANT') { el.ringHint.textContent = machine.parked ? 'RESUME THE TURN' : 'TOUCH THE RING'; }
      if (p.phase === 'WAKING') { el.ringHint.textContent = 'HE IS WAKING\u2026'; }
      if (p.phase === 'COMMITTING') { el.ringHint.textContent = 'CAUSE SET · 8.0°'; }
      if (p.phase === 'RESIM') { el.ringHint.textContent = 'HOLDING THE AMENDMENT'; }
      if (p.phase === 'REENACT') { el.ringHint.textContent = 'HOLDING THE RECORD'; }
      if (p.phase === 'SEALED' || p.phase === 'DORMANT') { hidePlayback(); }
      if (p.phase === 'SEALED') { el.ringHint.textContent = 'CASE SEALED'; }
    }
    if (type === 'detent') { /* handled by ring callbacks */ }
    if (type === 'dwell') { log('the incident sat a while longer'); persist(); }
    if (type === 'absence') {
      if (p.result === 'coalesced') { log('absence folded into the open incident'); }
      if (p.result === 'ignored') { log('absence ignored — the case is sealed'); }
      if (p.result === 'parked') { log('gesture parked, nothing undone'); }
      if (p.result === 'held') { log('still held mid-outcome — nothing counted twice'); }
      el.pendingOut.textContent = String(machine.pendingIncidents);
      persist();
    }
    if (type === 'dwellLocked') { persist(); }
    if (type === 'paused') { log('held in place until you are back'); persist(); }
    if (type === 'resumed') { persist(); }
    if (type === 'sealed') { showKeepsake(p.keepsake); }
  }

  ring.onDetent = function (n) {
    var clause = document.querySelector('.clause[data-i="' + (n - 1) + '"]');
    if (clause) { clause.classList.add('on'); }
    el.ring.setAttribute('aria-valuenow', String(n));
    el.ring.setAttribute('aria-valuetext', HC.amendedCause(n));
    log('clause ' + n + ' seated — ' + HC.INCIDENT.clauses[n - 1], true);
    announce('Clause ' + n + ' of 3. ' + HC.amendedCause(n));
    blip(340 + n * 90);
    persist();                      // a seated clause is written the instant it lands
  };

  /* -------------------------------------------------------------- tiny audio
   * One oscillator per detent. Silent until the first deliberate touch. */
  var actx = null, audioArmed = false;
  function blip(freq) {
    if (!audioArmed) { return; }
    try {
      if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); }
      var t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.14);
    } catch (e) { /* audio is optional */ }
  }

  /* ---------------------------------------------------------- the time ring */
  var ringCtx = el.ring.getContext('2d');
  function drawRing(t) {
    var c = el.ring, ctx = ringCtx, W = c.width, H = c.height;
    var cx = W / 2, cy = H / 2, R = 150;
    ctx.clearRect(0, 0, W, H);

    var a = ring.angle * Math.PI / 180;
    var prog = ring.progress();

    // well
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath(); ctx.arc(cx, cy, R + 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a3040'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R + 24, 0, Math.PI * 2); ctx.stroke();

    // dwell bands — texture recording that the incident sat, never a number
    for (var d = 0; d < machine.dwell; d++) {
      ctx.strokeStyle = 'rgba(217,163,39,' + (0.07 + d * 0.03) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, R - 46 - d * 9, 0, Math.PI * 2); ctx.stroke();
    }

    // the viscous gel: lags the bezel, which is what "thick" looks like
    var lag = reduced ? 0 : (ring.target - ring.angle) * 0.5 * Math.PI / 180;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(a - lag);
    var gel = ctx.createRadialGradient(0, -20, 8, 0, 0, R);
    gel.addColorStop(0, 'rgba(120,190,196,.20)');
    gel.addColorStop(0.7, 'rgba(60,110,120,.13)');
    gel.addColorStop(1, 'rgba(20,40,48,.05)');
    ctx.fillStyle = gel;
    ctx.beginPath(); ctx.arc(0, 0, R - 6, 0, Math.PI * 2); ctx.fill();
    // suspended flecks so the rotation is legible at 8 degrees
    for (var f = 0; f < (reduced ? 10 : 26); f++) {
      var fa = f * 2.4, fr = 26 + ((f * 37) % (R - 60));
      ctx.fillStyle = f % 5 === 0 ? 'rgba(217,163,39,.5)' : 'rgba(207,230,234,.28)';
      ctx.fillRect(Math.cos(fa) * fr - 1, Math.sin(fa) * fr - 1, 3, 3);
    }
    ctx.restore();

    // bezel: knurled, rotates the true 8 degrees
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(a);
    ctx.strokeStyle = '#59647a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    for (var k = 0; k < 90; k++) {
      var ka = (k / 90) * Math.PI * 2;
      ctx.strokeStyle = k % 5 === 0 ? '#8e9bb2' : '#39415200';
      ctx.lineWidth = k % 5 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ka) * (R - (k % 5 === 0 ? 14 : 8)), Math.sin(ka) * (R - (k % 5 === 0 ? 14 : 8)));
      ctx.lineTo(Math.cos(ka) * R, Math.sin(ka) * R);
      ctx.strokeStyle = k % 5 === 0 ? '#8e9bb2' : '#394152';
      ctx.stroke();
    }
    // grip notch so the 8 degrees are unmistakable
    ctx.fillStyle = '#e6d9b8';
    ctx.fillRect(-4, -R - 10, 8, 20);
    ctx.restore();

    // fixed witness mark
    ctx.fillStyle = PAL.red;
    ctx.fillRect(cx - 1, cy - R - 22, 2, 16);

    // geared vernier: the 8 degree span magnified across 150 degrees of arc.
    // the ring is honest; only the indicator is geared.
    var v0 = Math.PI * 0.75, v1 = v0 + Math.PI * 0.83;
    ctx.lineWidth = 8; ctx.lineCap = 'butt';
    ctx.strokeStyle = '#1d2230';
    ctx.beginPath(); ctx.arc(cx, cy, R - 30, v0, v1); ctx.stroke();
    ctx.strokeStyle = PAL.amber;
    ctx.beginPath(); ctx.arc(cx, cy, R - 30, v0, v0 + (v1 - v0) * prog); ctx.stroke();

    // detent notches on the vernier
    ring.detents.forEach(function (dg, i) {
      var p = dg / ring.maxAngle, ang = v0 + (v1 - v0) * p;
      var passed = ring.detentsPassed > i;
      ctx.strokeStyle = passed ? '#f2ecd9' : '#4b5468';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (R - 40), cy + Math.sin(ang) * (R - 40));
      ctx.lineTo(cx + Math.cos(ang) * (R - 18), cy + Math.sin(ang) * (R - 18));
      ctx.stroke();
      ctx.fillStyle = passed ? PAL.amber : '#39415a';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * (R - 10), cy + Math.sin(ang) * (R - 10), passed ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // centre plate
    ctx.fillStyle = '#12151c';
    ctx.beginPath(); ctx.arc(cx, cy, 54, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#39415a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 54, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = PAL.paper;
    ctx.font = '700 22px ' + (getComputedStyle(document.body).fontFamily || 'monospace');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ring.angle.toFixed(1) + '°', cx, cy - 6);
    ctx.font = '700 9px monospace';
    ctx.fillStyle = PAL.dim;
    ctx.fillText(ring.detentsPassed + ' / 3 CLAUSES', cx, cy + 16);
  }

  /* --------------------------------------------------------- ring input ---- */
  function pointerAngleDeg(ev) {
    var r = el.ring.getBoundingClientRect();
    var x = ev.clientX - (r.left + r.width / 2);
    var y = ev.clientY - (r.top + r.height / 2);
    return Math.atan2(y, x) * 180 / Math.PI;
  }
  var lastPointerDeg = 0, unwrapped = 0;
  var ptr = { down: false, x: 0, y: 0 };

  /* --- the early twist ----------------------------------------------------
   * He takes 880 ms to wake. An eager hand is already turning inside that
   * window, and throwing that motion away makes the first turn feel dead. So
   * the twist made during WAKING is BANKED: we keep accumulating pointer angle
   * from the moment of pointerdown and hand the whole accumulated arc to the
   * ring the instant AMENDING opens. Nothing you do is swallowed.
   * The material still governs the pace — banked degrees are fed to the same
   * rate-limited ring, so an early twist buys position, never speed. */
  var bank = { active: false, deg: 0, last: 0 };

  function beginBank() {
    bank.active = true; bank.deg = 0;
    bank.last = pointerAngleDeg({ clientX: ptr.x, clientY: ptr.y });
  }
  function bankMove(ev) {
    var d = pointerAngleDeg(ev), delta = d - bank.last;
    if (delta > 180) { delta -= 360; } else if (delta < -180) { delta += 360; }
    bank.deg += delta; bank.last = d;
    el.ringHint.textContent = Math.abs(bank.deg) > 2
      ? 'HOLDING YOUR TURN\u2026' : 'HE IS WAKING\u2026';
  }

  function beginGrab() {
    lastPointerDeg = pointerAngleDeg({ clientX: ptr.x, clientY: ptr.y });
    unwrapped = 0;
    ring.grab(0);
    if (bank.active && Math.abs(bank.deg) > 0.5) {
      unwrapped = bank.deg;                 // hand the banked arc straight over
      ring.dragTo(unwrapped);
      log('early twist applied — ' + bank.deg.toFixed(0) + '\u00b0 of hand travel kept');
      announce('Your early turn was kept.');
    }
    bank.active = false; bank.deg = 0;
  }

  function ringDown(ev) {
    ptr.down = true; ptr.x = ev.clientX; ptr.y = ev.clientY;
    if (machine.phase === 'DORMANT') {
      audioArmed = true;
      machine.touchRing();
      beginBank();                  // start banking before he is even awake
      log('ring touched — he is waking', true);
      ev.preventDefault();
      return;                       // the hand-off happens when AMENDING opens
    }
    if (machine.phase !== 'AMENDING') { return; }
    el.ring.setPointerCapture && el.ring.setPointerCapture(ev.pointerId);
    beginGrab();
    ev.preventDefault();
  }
  function ringMove(ev) {
    ptr.x = ev.clientX; ptr.y = ev.clientY;
    if (bank.active && machine.phase === 'WAKING') { bankMove(ev); ev.preventDefault(); return; }
    if (!ring.held || machine.phase !== 'AMENDING') { return; }
    var d = pointerAngleDeg(ev), delta = d - lastPointerDeg;
    if (delta > 180) { delta -= 360; } else if (delta < -180) { delta += 360; }
    unwrapped += delta;
    lastPointerDeg = d;
    ring.dragTo(unwrapped);
    if (pet) { pet.lookAt(ev.clientX, ev.clientY); }
    ev.preventDefault();
  }
  function ringUp() {
    ptr.down = false;
    bank.active = false;            // let go before he woke: the bank is dropped
    if (ring.held) { ring.release(); }
  }

  el.ring.addEventListener('pointerdown', ringDown);
  window.addEventListener('pointermove', ringMove);
  window.addEventListener('pointerup', ringUp);
  window.addEventListener('pointercancel', ringUp);

  el.ring.addEventListener('keydown', function (e) {
    var fwd = e.key === 'ArrowRight' || e.key === 'ArrowUp';
    var back = e.key === 'ArrowLeft' || e.key === 'ArrowDown';
    if (!fwd && !back && e.key !== 'Enter' && e.key !== ' ') { return; }
    e.preventDefault();
    audioArmed = true;
    if (machine.phase === 'DORMANT') { machine.touchRing(); log('ring touched — he is waking', true); return; }
    if (machine.phase !== 'AMENDING') { return; }
    ring.held = true;                       // keyboard counts as engaged
    ring.nudge(fwd ? 0.55 : -0.55);
  });
  el.ring.addEventListener('blur', ringUp);

  /* ------------------------------------------------------- mock agent panel */
  var ambient = new BloopyAmbient.AmbientSource();
  var away = false, awayStart = 0;

  function syncPanel() {
    var mood = ambient.getMood();
    el.moodOut.textContent = mood;
    el.focusOut.textContent = away ? 'AWAY' : 'HERE';
    el.pendingOut.textContent = String(machine.pendingIncidents);
    el.panelDot.className = 'dot' + (away ? ' away' : (ambient.state.busy ? ' busy' : ''));
  }

  el.panelToggle.addEventListener('click', function () {
    var open = !el.panel.classList.toggle('collapsed');
    el.panelToggle.setAttribute('aria-expanded', String(open));
  });

  el.btnTask.addEventListener('click', function () {
    ambient.startTask(); syncPanel(); log('mock agent: task running');
  });
  el.btnDone.addEventListener('click', function () {
    ambient.completeTask(true); syncPanel(); log('mock agent: task ended');
  });
  el.btnAway.addEventListener('click', function () { simulateAway(); });
  el.btnReset.addEventListener('click', function () { resetCase(); });
  el.btnForget.addEventListener('click', function () {
    try { localStorage.removeItem(STORE); } catch (e) {}
    resetCase(); log('local record forgotten', true);
  });

  el.btnReenact.addEventListener('click', function () {
    audioArmed = true;
    if (machine.reenact()) { log('re-enacting the original'); showPlayback('WHAT HAPPENED'); }
  });
  el.btnReplayLeft.addEventListener('click', function () {
    if (machine.replay('left')) { showPlayback('WHAT HAPPENED'); }
  });
  el.btnReplayRight.addEventListener('click', function () {
    if (machine.replay('right')) { showPlayback('WHAT NEARLY HAPPENED'); }
  });

  /* Replay happens on the bench, which can sit off-screen when you press the
   * button down in the sealed card. Bring the bench into view, mark it as
   * playing, and say so out loud. Never replay something nobody can see. */
  function showPlayback(label) {
    el.viewer.classList.add('is-playing');
    var r = el.benchFloor.getBoundingClientRect();
    var offscreen = r.top < 0 || r.bottom > (window.innerHeight || 0);
    if (offscreen && el.viewer.scrollIntoView) {
      try { el.viewer.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
      catch (e) { el.viewer.scrollIntoView(); }
    }
    el.playTag.textContent = 'PLAYING \u2014 ' + label;
    el.playTag.hidden = false;
    announce('Playing ' + label + ' on the bench. Five seconds.');
  }
  function hidePlayback() {
    el.viewer.classList.remove('is-playing');
    el.playTag.hidden = true;
  }

  function goAway() {
    if (away) { return; }
    away = true; awayStart = Date.now();
    ambient.setFocused(false);
    machine.leaveFocus();
    syncPanel(); syncControls();
    persist();                      // an away transition is written immediately
    log('focus left the bench');
  }
  function comeBack() {
    if (!away) { return; }
    var ms = Date.now() - awayStart;
    away = false;
    ambient.setFocused(true);
    var r = machine.returnFocus(ms, AWAY_MS);
    if (r === 'resumed') { log('picked up exactly where it stopped'); }
    syncPanel(); syncControls(); persist();
  }
  function simulateAway() {
    goAway();
    awayStart = Date.now() - AWAY_MS - 1;
    setTimeout(comeBack, 620);
  }

  window.addEventListener('blur', goAway);
  window.addEventListener('focus', comeBack);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { goAway(); } else { comeBack(); }
  });

  /* -------------------------------------------------------------- keepsake */
  function showKeepsake(k) {
    el.keepsake.hidden = false;
    el.keepId.textContent = k.id;
    el.keepName.textContent = k.name;
    el.leftCause.textContent = k.left.cause;
    el.leftOutcome.textContent = k.left.outcome;
    el.rightCause.textContent = k.right.cause;
    el.rightOutcome.textContent = k.right.outcome;
    el.keepsake.style.setProperty('--keep-hue', k.hue);
    el.caseStatus.textContent = 'SEALED';
    el.caseStatus.classList.add('sealed');
    log('sealed: ' + k.name + ' (' + k.id + ')', true);
    announce('Sealed. ' + k.name + '. Both outcomes kept.');
    persist();
  }

  function syncControls() {
    el.btnReenact.disabled = machine.phase !== 'DORMANT';
    el.btnReplayLeft.disabled = machine.phase !== 'SEALED';
    el.btnReplayRight.disabled = machine.phase !== 'SEALED';
    el.caption.textContent = (CAPTIONS[machine.phase] || function () { return ''; })();
    if (el.tableauNote) {
      el.tableauNote.textContent = (NOTES[machine.phase] || function () { return ''; })();
    }
  }

  function resetCase() {
    machine.reset();
    ring.reset();
    [].forEach.call(document.querySelectorAll('.clause'), function (c) { c.classList.remove('on'); });
    el.keepsake.hidden = true;
    el.caseStatus.textContent = 'OPEN';
    el.caseStatus.classList.remove('sealed');
    el.ring.setAttribute('aria-valuenow', '0');
    el.ring.setAttribute('aria-valuetext', 'untouched');
    el.ringHint.textContent = 'TOUCH THE RING';
    if (pet) { pet.setState('sleep'); }
    syncControls(); syncPanel(); persist();
    log('case reset');
  }

  /* ------------------------------------------------------------ persistence */
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(machine.serialize())); } catch (e) {}
  }
  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(STORE); } catch (e) { return; }
    if (!raw) { return; }
    var data;
    try { data = JSON.parse(raw); } catch (e) { return; }
    if (!machine.restore(data)) { return; }
    for (var i = 0; i < ring.detentsPassed; i++) {
      var cl = document.querySelector('.clause[data-i="' + i + '"]');
      if (cl) { cl.classList.add('on'); }
    }
    if (machine.keepsake && machine.phase === 'SEALED') { showKeepsake(machine.keepsake); }
    else if (machine.parked) { log('picked up where you left it'); }
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    el.caseId.textContent = HC.INCIDENT.id;
    el.caseProp.textContent = HC.INCIDENT.prop;
    buildSheet();
    drawProp();

    pet = BloopySprite.create({
      parent: el.stage,
      assetPath: '../shared/assets/chatPet/',
      scale: 3,
      state: 'sleep',
      speech: false,
      pauseWhenHidden: true
    });
    window.__pet = pet;
    applyMotion();                 // hand the resolved policy to the runtime
    snapPet();

    document.addEventListener('pointermove', function (e) {
      if (machine.phase === 'AMENDING' || machine.phase === 'SEALED') { pet.lookAt(e.clientX, e.clientY); }
    });

    restore();
    syncControls(); syncPanel();
    log('bench ready — one incident on file');

    var last = performance.now(), snapTick = 0;
    (function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min(120, now - last); last = now;
      if (!away) { machine.tick(dt); }
      var ph = machine.phase;
      if (ph === 'RESIM' || ph === 'REENACT' || ph === 'REPLAY_LEFT' || ph === 'REPLAY_RIGHT') {
        el.caption.textContent = machine.stageLine();
      }
      if (ph === 'AMENDING') {
        el.caption.textContent = CAPTIONS.AMENDING();
        el.tableauNote.textContent = NOTES.AMENDING();
      }
      if (++snapTick % 45 === 0) { snapPet(); }   // self-heals after any reflow
      drawRing(now);
    })(last);
  }

  /* ------------------------------------------------------------ debug handle
   * The portfolio contract: `?debug=1` exposes exactly this shape and nothing
   * is exposed without it. */
  function buildDebugApi() {
    return {
      state: function () {
        return {
          phase: machine.phase,
          pet: pet ? pet.getState() : null,
          paused: machine.paused,
          parked: machine.parked,
          away: away,
          dwell: machine.dwell,
          dwellLocked: machine.dwellLocked,
          detents: ring.detentsPassed,
          angle: +ring.angle.toFixed(3),
          pending: machine.pendingIncidents,
          sealed: !!machine.keepsake,
          motion: motionMode,
          reduced: reduced
        };
      },
      snapshot: function () { return JSON.parse(JSON.stringify(machine.serialize())); },
      simulateAway: function () { simulateAway(); },
      reset: function () { resetCase(); }
    };
  }
  if (/[?&]debug=1\b/.test(location.search)) { window.__game = buildDebugApi(); }

  // exposed for the selftest harness
  window.HeldCauseApp = {
    machine: machine, ring: ring, get pet() { return pet; },
    goAway: goAway, comeBack: comeBack, simulateAway: simulateAway,
    resetCase: resetCase, persist: persist, STORE: STORE,
    showPlayback: showPlayback, snapPet: snapPet,
    buildDebugApi: buildDebugApi,
    motionMode: function () { return motionMode; },
    isReduced: function () { return reduced; },
    isAway: function () { return away; },
    bank: function () { return { active: bank.active, deg: bank.deg }; }
  };

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
