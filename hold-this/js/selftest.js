/* BLOOPY, HOLD THIS! — selftest.js
 * Dependency-free regression checks. Inert unless the page is opened with
 * ?selftest=1 (works over file:// too). Results go to the console, to
 * window.HT_SELFTEST, and to an on-screen panel.
 *
 * Added after a review found that Bucket Brigade could leave a leak flagged
 * `plugged` with nobody plugging it — a free, permanent, invisible repair.
 */
(function () {
  'use strict';
  var HT = window.HT;
  if (!HT) return;
  if (!/[?&]selftest=1\b/.test(location.search)) return;

  var results = [];
  function check(name, fn) {
    var ok = false, detail = '';
    try {
      var r = fn();
      ok = r === true || r === undefined;
      if (typeof r === 'string') { ok = false; detail = r; }
    } catch (e) {
      ok = false; detail = e && e.message ? e.message : String(e);
    }
    results.push({ name: name, ok: ok, detail: detail });
    return ok;
  }
  function eq(a, b, label) {
    if (a !== b) return (label || '') + ' expected ' + b + ', got ' + a;
    return true;
  }

  var G = HT.Game, L = HT.Leaks, B = HT.Bloopy, W = HT.World, FI = HT.Fish, FD = HT.Food, T = HT.TANK;

  function freshRun() {
    G.start(false);
    L.reset();
    G.burst = null; G.pendingSingle = undefined;
    G.bannerT = 0; G.tipT = 0; G.warnT = 0;
  }

  function countPlugged() {
    var n = 0;
    for (var i = 0; i < L.list.length; i++) if (L.list[i].plugged) n++;
    return n;
  }

  /* ---- 1. Bucket Brigade must never leave a phantom plug ------------- */
  check('bucket brigade clears every plugged flag', function () {
    freshRun();
    // one leak of each severity; Bloopy holds the WEAKEST so the mercy-seal
    // (which heals the worst half) is guaranteed to skip his leak.
    var weak = L.spawn(0, 'left');
    L.spawn(2, 'right');
    L.spawn(2, 'bottom');
    B.tryPlug(weak, G);
    L.syncPlugs();
    if (countPlugged() !== 1) return 'setup failed: expected exactly 1 plugged leak';
    if (weak.sealed) return 'setup failed: the held leak should not be sealed yet';

    G.state = 'playing';
    G.resumeAfterFail();

    var e1 = eq(countPlugged(), 0, 'plugged leaks after brigade');
    if (e1 !== true) return e1;
    var e2 = eq(B.leak, null, 'Bloopy.leak after brigade');
    if (e2 !== true) return e2;
    if (B.state === 'plugged') return 'Bloopy still in plugged state';
    // the survivor must actually be leaking again, not silently corked
    var survivor = null;
    for (var i = 0; i < L.list.length; i++) if (!L.list[i].sealed) survivor = L.list[i];
    if (survivor && L.pressure(survivor) > 0 && L.sprayPower(survivor) <= 0) {
      return 'an unsealed, submerged leak has zero spray — it is still corked';
    }
    return true;
  });

  /* ---- 2. the plug invariant survives arbitrary state mangling ------- */
  check('L.syncPlugs restores the plug invariant', function () {
    freshRun();
    var a = L.spawn(1, 'left');
    var b = L.spawn(1, 'bottom');
    a.plugged = true; b.plugged = true;   // corrupt on purpose
    B.state = 'free'; B.leak = null;
    L.update(0.016, G);
    return eq(countPlugged(), 0, 'plugged leaks after a corrupt frame');
  });

  check('plug invariant holds while Bloopy is genuinely seated', function () {
    freshRun();
    var a = L.spawn(1, 'left');
    var b = L.spawn(1, 'bottom');
    B.tryPlug(a, G);
    L.update(0.016, G);
    if (!a.plugged) return 'the leak Bloopy holds lost its plugged flag';
    if (b.plugged) return 'an untouched leak became plugged';
    return true;
  });

  check('blowout releases the leak', function () {
    freshRun();
    var a = L.spawn(2, 'left');
    B.tryPlug(a, G);
    B.stamina = 0.5;
    B.update(0.05, G, G.pointer);
    L.syncPlugs();
    if (B.state !== 'blowout') return 'expected blowout, got ' + B.state;
    return eq(countPlugged(), 0, 'plugged leaks after blowout');
  });

  check('sealing a leak releases Bloopy', function () {
    freshRun();
    var a = L.spawn(0, 'left');
    B.tryPlug(a, G);
    L.seal(a, G);
    L.syncPlugs();
    if (a.plugged) return 'a sealed leak is still flagged plugged';
    if (B.leak === a) return 'Bloopy is still bound to a sealed leak';
    return true;
  });

  /* ---- 3. feeding boundary parity ------------------------------------ */
  check('food never spawns outside the tank', function () {
    freshRun();
    var before = FD.list.length;
    // deliberately absurd inputs; drop() clamps, callers gate
    FD.drop(-500, -500);
    FD.drop(T.r + 900, T.b + 900);
    for (var i = 0; i < FD.list.length; i++) {
      var f = FD.list[i];
      if (f.x < T.x || f.x > T.r || f.y < T.y || f.y > T.b) {
        return 'pellet at ' + Math.round(f.x) + ',' + Math.round(f.y) + ' is outside the tank';
      }
    }
    return FD.list.length > before ? true : 'no pellets were created';
  });

  check('keyboard feed honours the tank boundary', function () {
    freshRun();
    FD.reset();
    var api = window.HT_INPUT;
    if (!api || typeof api.feedAtCursor !== 'function') return 'HT_INPUT.feedAtCursor missing';
    api.setCursor(T.x - 60, T.y + 40);          // outside, on the room wall
    var outsideAccepted = api.feedAtCursor();
    var afterOutside = FD.list.length;
    api.setCursor(T.x + T.w * 0.5, T.y + T.h * 0.6);   // inside the water
    var insideAccepted = api.feedAtCursor();
    if (outsideAccepted) return 'feeding was accepted outside the tank';
    if (afterOutside !== 0) return 'a pellet was created outside the tank';
    if (!insideAccepted) return 'feeding was rejected inside the tank';
    return eq(FD.list.length, 1, 'pellets after one valid feed');
  });

  /* ---- 4. fear radius can never blanket the whole tank --------------- */
  check('fear radius shrinks as the tank empties', function () {
    freshRun();
    var lk = L.spawn(2, 'left');
    lk.y = T.b - 40;
    W.level = 0.95;
    var wide = L.fearRadius(lk);
    W.level = 0.22;
    var narrow = L.fearRadius(lk);
    if (!(narrow < wide)) return 'fear did not shrink (' + wide.toFixed(1) + ' -> ' + narrow.toFixed(1) + ')';
    if (L.fearScale() < 0.4) return 'fear scale collapsed below the floor';
    return true;
  });

  /* ---- 5. keyboard targeting ---------------------------------------- */
  check('Q targeting reaches every live leak', function () {
    freshRun();
    L.spawn(0, 'left'); L.spawn(1, 'right'); L.spawn(2, 'bottom');
    var seen = {};
    for (var i = 0; i < 6; i++) {
      var t = G.cycleTarget();
      if (!t) return 'cycleTarget returned nothing with 3 live leaks';
      seen[t.leak.id] = true;
    }
    return eq(Object.keys(seen).length, 3, 'distinct leaks reached');
  });

  check('Q targeting is safe with no leaks', function () {
    freshRun();
    return eq(G.cycleTarget(), null, 'cycleTarget with an empty tank');
  });

  /* ---- 6. restart is a clean slate ----------------------------------- */
  check('restart clears leaks, plugs and food', function () {
    freshRun();
    var a = L.spawn(2, 'left');
    B.tryPlug(a, G);
    FD.drop(T.x + 200, T.y + 200);
    G.start(false);
    if (L.list.length !== 0) return 'leaks survived a restart';
    if (FD.list.length !== 0) return 'food survived a restart';
    if (B.leak !== null) return 'Bloopy is still bound to a leak';
    if (B.state === 'plugged') return 'Bloopy restarted in the plugged state';
    return eq(Math.round(W.level * 100), Math.round(HT.CFG.startLevel * 100), 'water level');
  });

  /* ---- 7. opening grace does not flatten the late curve -------------- */
  check('grace ramp only softens the opening', function () {
    freshRun();
    G.shiftT = 0; G.update(0.016);
    var early = G.difficulty;
    G.shiftT = 20; G.update(0.016);
    var mid = G.difficulty;
    G.shiftT = HT.CFG.shiftSeconds - 1; G.update(0.016);
    var late = G.difficulty;
    if (!(early < mid && mid < late)) {
      return 'difficulty not monotonic: ' + early.toFixed(2) + ' / ' + mid.toFixed(2) + ' / ' + late.toFixed(2);
    }
    if (late < 1.4) return 'late difficulty was softened to ' + late.toFixed(2);
    if (early > 0.75) return 'opening grace is not actually gentler (' + early.toFixed(2) + ')';
    return true;
  });

  /* ---- report -------------------------------------------------------- */
  var passed = results.filter(function (r) { return r.ok; }).length;
  var summary = passed + '/' + results.length + ' checks passed';
  window.HT_SELFTEST = { passed: passed, total: results.length, results: results, ok: passed === results.length };

  results.forEach(function (r) {
    var line = (r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '  — ' + r.detail : '');
    if (r.ok) console.log(line); else console.error(line);
  });
  console.log('SELFTEST ' + summary);

  var panel = document.createElement('div');
  panel.id = 'selftest';
  panel.setAttribute('role', 'status');
  panel.innerHTML =
    '<h4>' + (window.HT_SELFTEST.ok ? '✓ ' : '✕ ') + summary + '</h4>' +
    results.map(function (r) {
      return '<div class="' + (r.ok ? 'p' : 'f') + '">' + (r.ok ? '✓' : '✕') + ' ' + r.name +
        (r.detail ? '<em>' + r.detail + '</em>' : '') + '</div>';
    }).join('');
  panel.className = window.HT_SELFTEST.ok ? 'ok' : 'bad';
  document.body.appendChild(panel);

  // leave the tank in a sane state for anyone who keeps playing
  G.reset(false);
  G.state = 'title';
})();
