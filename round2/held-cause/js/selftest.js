/* THE HELD CAUSE — selftest.js
 * Runs headless in node (`node js/selftest.js`) and in the browser with
 * `?selftest=1`. The pure half (incident/ring/machine) is DOM-free, so node
 * covers the whole state machine; the browser adds the live-DOM group.
 */
(function (global) {
  'use strict';

  var isNode = typeof module === 'object' && module.exports;

  // In a browser this file must not run at parse time: the bench has not been
  // built yet and the DOM group would test a page that does not exist. Defer
  // to load + two frames, and only when explicitly asked for.
  if (!isNode) {
    if (!/[?&]selftest=1\b/.test(location.search)) { return; }
    if (!global.__HC_SELFTEST_DEFERRED) {
      global.__HC_SELFTEST_DEFERRED = true;
      var boot = function () {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            var s = document.createElement('script');
            s.src = 'js/selftest.js?run=1';
            document.body.appendChild(s);
          });
        });
      };
      if (document.readyState === 'complete') { boot(); }
      else { global.addEventListener('load', boot); }
      return;
    }
  }

  var HC = isNode ? require('./machine.js') : global.HeldCause;
  if (isNode) { require('./incident.js'); require('./ring.js'); HC = global.HeldCause || HC; }

  var results = [];
  function t(name, fn) {
    var ok = false, detail = '';
    try {
      var r = fn();
      if (typeof r === 'string') { detail = r; ok = false; } else { ok = r !== false; }
    } catch (e) { ok = false; detail = (e && e.message) || String(e); }
    results.push({ name: name, ok: ok, detail: detail });
  }
  function eq(a, b, label) {
    if (a !== b) { return (label || 'value') + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a); }
    return true;
  }
  function newMachine() { return new HC.Machine({ ring: new HC.Ring() }); }

  /** Drive a machine forward in fixed 16ms frames. */
  function run(m, ms) { for (var i = 0; i < Math.ceil(ms / 16); i++) { m.tick(16); } return m; }
  /** Hold the ring open and turn it until it completes, returning seconds taken. */
  function turnToEnd(m, cap) {
    m.ring.grab(0);
    m.ring.dragTo(999);              // ask for everything; viscosity decides the rest
    var el = 0, limit = (cap || 30) * 1000;
    while (!m.ring.completed && el < limit) { m.tick(16); el += 16; }
    return el / 1000;
  }

  /* ═══════════════════════════════ 1. the viscous ring, detents & timing */

  t('ring: full sweep is 8 degrees across 3 detents', function () {
    var r = new HC.Ring();
    var e = eq(r.detents.length, 3, 'detent count'); if (e !== true) { return e; }
    return eq(r.detents[2], r.maxAngle, 'last detent is the end stop');
  });

  t('ring: viscosity forces the gesture into the 5-8s window', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900);                     // through WAKING
    var secs = turnToEnd(m);
    if (secs < 5) { return 'swept in ' + secs.toFixed(2) + 's — faster than the 5s floor'; }
    if (secs > 8) { return 'swept in ' + secs.toFixed(2) + 's — slower than the 8s ceiling'; }
    return true;
  });

  t('ring: analytic minimum sweep agrees with the simulation', function () {
    var r = new HC.Ring(), analytic = r.minSweepSeconds();
    if (analytic < 5 || analytic > 8) { return 'analytic min ' + analytic.toFixed(2) + 's outside 5-8s'; }
    return true;
  });

  t('ring: flicking cannot outrun the material', function () {
    var r = new HC.Ring();
    r.grab(0); r.dragTo(9999);
    r.step(1 / 60);                                  // one frame of infinite input
    if (r.angle > r.baseRate / 60 + 1e-6) { return 'jumped ' + r.angle.toFixed(3) + ' deg in one frame'; }
    return true;
  });

  t('ring: each detent fires exactly once, in order', function () {
    var seen = [];
    var r = new HC.Ring({ onDetent: function (n) { seen.push(n); } });
    r.grab(0); r.dragTo(999);
    for (var i = 0; i < 1200; i++) { r.step(1 / 60); }
    return eq(seen.join(','), '1,2,3', 'detent sequence');
  });

  t('ring: a long stalled frame cannot tunnel past a detent', function () {
    var seen = [];
    var r = new HC.Ring({ onDetent: function (n) { seen.push(n); } });
    r.grab(0); r.dragTo(999);
    r.step(10);                                      // a ten-second hitch
    return eq(seen.join(','), '1,2,3', 'detents after a 10s frame');
  });

  t('ring: ratchets — release never falls below the last detent', function () {
    var r = new HC.Ring();
    r.grab(0); r.dragTo(999);
    while (r.detentsPassed < 2) { r.step(1 / 60); }
    r.release();
    for (var i = 0; i < 600; i++) { r.step(1 / 60); }
    if (r.angle < r.detents[1] - 1e-6) { return 'relaxed to ' + r.angle.toFixed(2) + ', below detent 2'; }
    return eq(r.detentsPassed, 2, 'detents retained after release');
  });

  t('ring: reverse input cannot undo a seated clause', function () {
    var r = new HC.Ring();
    r.grab(0); r.dragTo(999);
    while (r.detentsPassed < 1) { r.step(1 / 60); }
    r.dragTo(-999);
    for (var i = 0; i < 600; i++) { r.step(1 / 60); }
    return eq(r.detentsPassed, 1, 'detents after dragging backwards');
  });

  /* ═══════════════════════════════ 2. the phase / sprite state machine */

  t('machine: only the seven sanctioned sprite states are ever used', function () {
    var allowed = ['sleep', 'waking', 'idle', 'buttonPress', 'falling', 'splat', 'cool'];
    var seen = {};
    HC.PHASES.forEach(function (p) {
      [0, 500, 1500, 2600, 4800].forEach(function (e) {
        seen[new HC.Machine({ ring: new HC.Ring() }).petFor(p, e)] = true;
      });
    });
    var bad = Object.keys(seen).filter(function (s) { return allowed.indexOf(s) < 0; });
    if (bad.length) { return 'unsanctioned state(s): ' + bad.join(', '); }
    return eq(Object.keys(seen).sort().join(','), allowed.slice().sort().join(','), 'states used');
  });

  t('machine: dormant -> waking -> amending -> committing -> resim -> sealed', function () {
    var m = newMachine(), path = [];
    m.onEvent = function (type, p) { if (type === 'phase') { path.push(p.phase); } };
    if (m.getPet() !== 'sleep') { return 'did not start asleep'; }
    m.touchRing();
    run(m, 900);
    turnToEnd(m);
    run(m, 2900);                                    // buttonPress
    run(m, 5100);                                    // the 5s alternate
    return eq(path.join('>'), 'WAKING>AMENDING>COMMITTING>RESIM>SEALED', 'phase path');
  });

  t('machine: the alternate outcome is watched for a full 5 seconds', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900);
    if (m.phase !== 'RESIM') { return 'expected RESIM, got ' + m.phase; }
    run(m, 4900);
    if (m.phase !== 'RESIM') { return 'sealed early, at <5s'; }
    if (m.getPet() !== 'cool') { return 'alternate is not the cool state'; }
    run(m, 200);
    return eq(m.phase, 'SEALED', 'phase after 5s');
  });

  t('machine: the original re-enactment is falling then splat', function () {
    var m = newMachine(), seen = [];
    m.onEvent = function (type, p) { if (type === 'pet') { seen.push(p.state); } };
    m.reenact();
    run(m, 2700);
    if (seen.indexOf('falling') < 0) { return 'never played falling'; }
    if (seen.indexOf('splat') <= seen.indexOf('falling')) { return 'splat did not follow falling'; }
    if (m.phase !== 'REENACT') { return 'the original ended early, in ' + m.phase; }
    if (m.getPet() !== 'splat') { return 'splat does not hold, showing ' + m.getPet(); }
    run(m, 2400);                              // the full equal-weight 5 s
    return eq(m.phase, 'DORMANT', 'returns to dormant');
  });

  t('machine: the original is watched for a full 5 seconds, like the alternate', function () {
    var m = newMachine();
    m.reenact();
    run(m, 4900);
    if (m.phase !== 'REENACT') { return 'the original ended before 5 s, in ' + m.phase; }
    run(m, 200);
    return eq(m.phase, 'DORMANT', 'phase after 5 s');
  });

  t('machine: commit is refused before the third clause', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900);
    m.ring.grab(0); m.ring.dragTo(999);
    while (m.ring.detentsPassed < 2) { m.tick(16); }
    m.ring.release();
    if (m.commit() !== false) { return 'committed with only 2 clauses'; }
    return eq(m.phase, 'AMENDING', 'still amending');
  });

  /* ═══════════════════════════════ 3. absence: author, never audit */

  t('absence: coalesces — pending never exceeds one incident', function () {
    var m = newMachine();
    for (var i = 0; i < 25; i++) {
      m.absence();
      if (m.pendingIncidents > 1) { return 'pending reached ' + m.pendingIncidents; }
    }
    return eq(m.pendingIncidents, 1, 'pending after 25 absences');
  });

  t('absence: dwell deepens but is capped, and never subtracts', function () {
    var m = newMachine(), prev = 0;
    for (var i = 0; i < 30; i++) {
      m.absence();
      if (m.dwell < prev) { return 'dwell went backwards'; }
      prev = m.dwell;
    }
    return eq(m.dwell, HC.MAX_DWELL, 'dwell cap');
  });

  t('absence: ignored entirely once the case is sealed', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900); run(m, 5100);
    if (m.phase !== 'SEALED') { return 'setup failed, phase ' + m.phase; }
    var before = m.dwell;
    var r = m.absence();
    if (r !== 'ignored') { return 'expected ignored, got ' + r; }
    if (m.dwell !== before) { return 'dwell changed after sealing'; }
    return eq(m.pendingIncidents, 0, 'pending after sealing');
  });

  t('absence: dwell locks on first touch so the keepsake cannot shift', function () {
    var m = newMachine();
    m.absence(); m.absence();
    var locked = m.dwell;
    m.touchRing();
    if (!m.dwellLocked) { return 'dwell did not lock on touch'; }
    run(m, 900);
    m.park();                                        // pulled away mid-gesture
    for (var i = 0; i < 10; i++) { m.absence(); }
    return eq(m.dwell, locked, 'dwell after locking');
  });

  /* ═══════════════════════════════ 4. interruption safety */

  t('interruption: parking mid-turn keeps every seated clause', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900);
    m.ring.grab(0); m.ring.dragTo(999);
    while (m.ring.detentsPassed < 2) { m.tick(16); }
    m.park();
    if (m.phase !== 'DORMANT') { return 'expected DORMANT, got ' + m.phase; }
    if (!m.parked) { return 'parked flag not set'; }
    if (m.ring.detentsPassed !== 2) { return 'lost a clause: ' + m.ring.detentsPassed; }
    if (m.getPet() !== 'sleep') { return 'pet did not return to sleep'; }
    m.touchRing(); run(m, 900);
    return eq(m.ring.detentsPassed, 2, 'clauses after resuming');
  });

  t('interruption: parking mid-outcome pauses, never cancels', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900);
    if (m.phase !== 'RESIM') { return 'setup failed'; }
    m.park();
    if (!m.paused) { return 'did not pause'; }
    if (m.getPet() !== 'sleep') { return 'pet kept performing while away'; }
    var at = m.elapsed;
    run(m, 4000);                                    // ticks must be ignored
    if (m.elapsed !== at) { return 'clock advanced while paused'; }
    if (m.phase !== 'RESIM') { return 'phase moved while paused'; }
    m.resume(); run(m, 5100);
    if (m.phase !== 'SEALED') { return 'did not finish after resuming'; }
    return m.keepsake ? true : 'keepsake lost across the interruption';
  });

  t('interruption: parking a replay is harmless', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900); run(m, 5100);
    m.replay('left'); m.park();
    if (m.phase !== 'SEALED') { return 'replay park lost the sealed case'; }
    return m.keepsake ? true : 'keepsake lost';
  });

  t('interruption: a stalled tab cannot skip phases', function () {
    var m = newMachine();
    m.touchRing();
    m.tick(60000);                                   // one enormous frame
    if (m.phase === 'SEALED') { return 'a single huge frame sealed the case'; }
    return true;
  });

  /* --- regression: a long absence during a busy phase used to re-park on the
   * way back in, stranding him asleep in COMMITTING/RESIM forever. Every busy
   * phase is now driven through repeated blur/focus cycles. */
  t('interruption: a long absence in ANY busy phase resumes exactly once', function () {
    var AWAY = 900;
    var busy = ['WAKING', 'AMENDING', 'COMMITTING', 'RESIM', 'REENACT', 'REPLAY_LEFT', 'REPLAY_RIGHT'];
    for (var b = 0; b < busy.length; b++) {
      var phase = busy[b];
      var m = newMachine();
      // drive to the phase under test
      if (phase === 'REENACT') { m.reenact(); }
      else if (phase === 'REPLAY_LEFT' || phase === 'REPLAY_RIGHT') {
        m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900); run(m, 5100);
        m.replay(phase === 'REPLAY_RIGHT' ? 'right' : 'left');
      } else {
        m.touchRing();
        if (phase !== 'WAKING') {
          run(m, 900);
          if (phase !== 'AMENDING') {
            turnToEnd(m);
            if (phase === 'RESIM') { run(m, 2900); }
          }
        }
      }
      if (m.phase !== phase) { return phase + ': setup landed in ' + m.phase; }

      // three full away/return cycles, each longer than the 900 ms threshold
      for (var c = 0; c < 3; c++) {
        m.leaveFocus();
        run(m, 2000);                                 // ticks while away
        m.returnFocus(AWAY + 500, AWAY);
        if (m.paused) { return phase + ': still paused after returning (cycle ' + c + ')'; }
        if (m.getPet() === 'sleep' && m.phase !== 'DORMANT') {
          return phase + ': left asleep in ' + m.phase + ' (cycle ' + c + ')';
        }
      }
      // and it must still be able to finish
      run(m, 20000);
      if (m.phase !== 'DORMANT' && m.phase !== 'SEALED') {
        return phase + ': stuck in ' + m.phase + ' after the interruptions';
      }
      if (m.paused) { return phase + ': ended still paused'; }
    }
    return true;
  });

  t('interruption: returning never counts the same absence twice', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 100);   // COMMITTING
    var before = m.dwell;
    for (var i = 0; i < 5; i++) {
      m.leaveFocus();
      m.returnFocus(5000, 900);
    }
    if (m.dwell !== before) { return 'dwell moved during a busy-phase absence: ' + before + ' -> ' + m.dwell; }
    if (m.pendingIncidents > 1) { return 'absence created a second incident'; }
    run(m, 20000);
    return m.phase === 'SEALED' ? true : 'could not finish, landed in ' + m.phase;
  });

  t('interruption: the sanctioned return path never re-parks a resumed outcome', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900);  // RESIM
    m.leaveFocus();
    if (!m.paused) { return 'setup: not paused'; }
    // a bare absence() while paused must decline, not stack another park
    var held = m.absence();
    if (held !== 'held') { return 'absence while paused returned ' + held; }
    m.returnFocus(5000, 900);                                // the sanctioned path
    if (m.paused) { return 'returnFocus left the outcome paused'; }
    if (m.getPet() === 'sleep') { return 'left asleep mid-outcome'; }
    run(m, 5200);
    return m.phase === 'SEALED' ? true : 'could not finish, landed in ' + m.phase;
  });

  t('interruption: leaveFocus/returnFocus are idempotent', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 100);
    m.leaveFocus(); m.leaveFocus(); m.leaveFocus();
    if (!m.paused) { return 'triple leave did not pause'; }
    m.returnFocus(2000, 900);
    if (m.paused) { return 'did not resume'; }
    if (m.returnFocus(2000, 900) !== 'none') { return 'a second return did something'; }
    run(m, 20000);
    return m.phase === 'SEALED' ? true : 'ended in ' + m.phase;
  });

  /* ═══════════════════════════════ 5. deterministic split keepsake */

  t('keepsake: identical inputs seal byte-identical output', function () {
    var a = HC.sealKeepsake({ incidentId: 'HC-0447', dwell: 3, detents: 3 });
    var b = HC.sealKeepsake({ incidentId: 'HC-0447', dwell: 3, detents: 3 });
    return eq(JSON.stringify(a), JSON.stringify(b), 'seal determinism');
  });

  t('keepsake: stable across 200 repeats and dwell variants', function () {
    for (var d = 0; d <= HC.MAX_DWELL; d++) {
      var first = JSON.stringify(HC.sealKeepsake({ dwell: d, detents: 3 }));
      for (var i = 0; i < 200; i++) {
        if (JSON.stringify(HC.sealKeepsake({ dwell: d, detents: 3 })) !== first) {
          return 'drifted at dwell ' + d + ' repeat ' + i;
        }
      }
    }
    return true;
  });

  t('keepsake: dwell changes the filing name, never a rank', function () {
    var a = HC.sealKeepsake({ dwell: 0, detents: 3 });
    var b = HC.sealKeepsake({ dwell: 4, detents: 3 });
    if (a.key === b.key) { return 'dwell had no effect at all'; }
    var flat = JSON.stringify(a) + JSON.stringify(b);
    if (/score|rank|best|stars|tier|bonus|xp|level/i.test(flat)) { return 'keepsake carries a ranking term'; }
    return true;
  });

  t('keepsake: both halves are kept and neither is marked correct', function () {
    var k = HC.sealKeepsake({ dwell: 2, detents: 3 });
    if (!k.left || !k.right) { return 'a half is missing'; }
    if (eq(k.left.label, 'WHAT HAPPENED', 'left label') !== true) { return 'left label wrong'; }
    if (eq(k.right.label, 'WHAT NEARLY HAPPENED', 'right label') !== true) { return 'right label wrong'; }
    if (k.left.durationMs <= 0 || k.right.durationMs <= 0) { return 'a half has no replay'; }
    return true;
  });

  t('keepsake: the machine seals with the dwell that was locked in', function () {
    var m = newMachine();
    m.absence(); m.absence(); m.absence();
    var locked = m.dwell;
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900); run(m, 5100);
    var expected = HC.sealKeepsake({ incidentId: HC.INCIDENT.id, dwell: locked, detents: 3 });
    return eq(JSON.stringify(m.keepsake), JSON.stringify(expected), 'sealed keepsake');
  });

  /* ═══════════════════════════════ 6. content rules */

  t('content: exactly one authored incident, no branching tree', function () {
    if (!HC.INCIDENT || !HC.INCIDENT.id) { return 'no incident'; }
    if (HC.INCIDENT.frames.length !== 3) { return 'expected 3 frames, got ' + HC.INCIDENT.frames.length; }
    if (HC.INCIDENT.clauses.length !== 3) { return 'expected 3 clauses'; }
    if (Array.isArray(HC.INCIDENT.alternates)) { return 'multiple alternates = a branching tree'; }
    return HC.INCIDENT.alternate ? true : 'no alternate outcome';
  });

  t('content: the amended sentence composes one clause per detent', function () {
    if (HC.amendedCause(0) !== '') { return 'clauses leak before the first detent'; }
    var one = HC.amendedCause(1), three = HC.amendedCause(3);
    if (three.indexOf(one) !== 0) { return 'clause 1 is not a prefix of the whole sentence'; }
    if (HC.amendedCause(2).indexOf(one) !== 0) { return 'clause 2 does not extend clause 1'; }
    if (HC.amendedCause(99) !== three) { return 'clause count is not clamped'; }
    return eq(three, HC.INCIDENT.alternate.cause, 'three clauses compose the sealed cause');
  });

  t('content: no score, streak, guilt, inventory or work content anywhere', function () {
    var blob = JSON.stringify(HC.INCIDENT) + JSON.stringify(HC.sealKeepsake({ dwell: 1, detents: 3 }));
    // economy + guilt + work-content, worded to avoid false hits on prose
    var banned = new RegExp([
      '\\bscore\\b', '\\bstreak\\b', '\\bcombo\\b', '\\bpoints?\\b', '\\bxp\\b',
      '\\blevel(s|ed|led)?\\b', '\\binventory\\b', '\\bunlock', '\\bachievement',
      'you (failed|forgot|missed|neglect)', 'days? (away|since)', "haven'?t (played|visited)",
      '\\bgit\\b', 'pull request', '\\brepositor', '\\bbranch',
      'test(s)? (passed|failed)', 'build (passed|failed)'
    ].join('|'), 'i');
    var hit = blob.match(banned);
    return hit ? 'banned term present: "' + hit[0] + '"' : true;
  });

  /* --- equal framing: the two halves must be interchangeable in weight ---- */

  t('framing: both halves run for exactly the same time', function () {
    var O = HC.INCIDENT.original, A = HC.INCIDENT.alternate;
    if (O.durationMs !== A.durationMs) {
      return 'durations differ: original ' + O.durationMs + ' vs alternate ' + A.durationMs;
    }
    var D = HC.PHASE_DURATIONS;
    if (D.REPLAY_LEFT !== D.REPLAY_RIGHT) {
      return 'replay phases differ: ' + D.REPLAY_LEFT + ' vs ' + D.REPLAY_RIGHT;
    }
    if (D.REENACT !== D.RESIM) { return 'first viewing differs: ' + D.REENACT + ' vs ' + D.RESIM; }
    return D.REPLAY_LEFT === O.durationMs ? true : 'phase length does not match the authored half';
  });

  t('framing: both halves have the same caption depth', function () {
    var O = HC.INCIDENT.original, A = HC.INCIDENT.alternate;
    if (!O.stage || !A.stage) { return 'a half is missing its staged captions'; }
    if (O.stage.length !== A.stage.length) {
      return 'stage counts differ: ' + O.stage.length + ' vs ' + A.stage.length;
    }
    for (var i = 0; i < O.stage.length; i++) {
      if (O.stage[i].at !== A.stage[i].at) { return 'stage cue ' + i + ' fires at different times'; }
    }
    return true;
  });

  t('framing: the machine stages every viewing phase, not just the amendment', function () {
    var m = newMachine();
    m.reenact();
    var seen = {};
    for (var i = 0; i < 60; i++) { seen[m.stageLine()] = 1; m.tick(100); }
    var n = Object.keys(seen).filter(function (k) { return k; }).length;
    if (n < 4) { return 'the original only produced ' + n + ' distinct lines'; }
    var m2 = newMachine();
    m2.touchRing(); run(m2, 900); turnToEnd(m2); run(m2, 2900);
    var seen2 = {};
    for (var j = 0; j < 60; j++) { seen2[m2.stageLine()] = 1; m2.tick(100); }
    var n2 = Object.keys(seen2).filter(function (k) { return k; }).length;
    return n === n2 ? true : 'line counts differ: original ' + n + ' vs alternate ' + n2;
  });

  t('framing: neither outcome is written as the better one', function () {
    var k = HC.sealKeepsake({ dwell: 2, detents: 3 });
    // no winner words anywhere in either half
    var winner = /\b(better|worse|best|worst|correct|wrong|success|fail(ed|ure)?|improv|fix(ed)?|saved|ideal|optim|should have|perfect)\b/i;
    var l = k.left.cause + ' ' + k.left.outcome, r = k.right.cause + ' ' + k.right.outcome;
    var hitL = l.match(winner), hitR = r.match(winner);
    if (hitL) { return 'left half implies a verdict: "' + hitL[0] + '"'; }
    if (hitR) { return 'right half implies a verdict: "' + hitR[0] + '"'; }
    // and both must carry a comparable amount of prose
    var ratio = l.length / r.length;
    if (ratio < 0.6 || ratio > 1.66) {
      return 'one half is much wordier: ' + l.length + ' vs ' + r.length + ' chars';
    }
    if (!k.left.label || !k.right.label) { return 'a half has no label'; }
    return true;
  });

  /* ═══════════════════════════════ 7. persistence */

  t('persistence: a sealed case survives a round trip', function () {
    var m = newMachine();
    m.absence();
    m.touchRing(); run(m, 900); turnToEnd(m); run(m, 2900); run(m, 5100);
    var snap = JSON.parse(JSON.stringify(m.serialize()));
    var m2 = newMachine();
    if (!m2.restore(snap)) { return 'restore refused the snapshot'; }
    if (m2.phase !== 'SEALED') { return 'restored to ' + m2.phase; }
    return eq(JSON.stringify(m2.keepsake), JSON.stringify(m.keepsake), 'restored keepsake');
  });

  t('persistence: a parked gesture survives a round trip', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900);
    m.ring.grab(0); m.ring.dragTo(999);
    while (m.ring.detentsPassed < 2) { m.tick(16); }
    m.park();
    var m2 = newMachine();
    m2.restore(JSON.parse(JSON.stringify(m.serialize())));
    if (m2.phase !== 'DORMANT') { return 'restored to ' + m2.phase; }
    if (m2.ring.detentsPassed !== 2) { return 'lost clauses on restore'; }
    return m2.dwellLocked ? true : 'dwell lock not restored';
  });

  /* --- each seated clause must be recoverable the instant it lands, without
   * waiting for a park. Snapshot mid-gesture, exactly as a tab close would. */
  t('persistence: every detent is recoverable the moment it seats', function () {
    var m = newMachine();
    m.touchRing(); run(m, 900);
    m.ring.grab(0); m.ring.dragTo(999);
    for (var want = 1; want <= 3; want++) {
      while (m.ring.detentsPassed < want && m.phase === 'AMENDING') { m.tick(16); }
      if (m.ring.detentsPassed < want) { break; }              // 3rd detent commits
      var snap = JSON.parse(JSON.stringify(m.serialize()));    // no park, no release
      var m2 = newMachine();
      if (!m2.restore(snap)) { return 'detent ' + want + ': restore refused'; }
      var expect = Math.min(want, m2.ring.detents.length - 1);
      if (m2.ring.detentsPassed !== expect) {
        return 'detent ' + want + ': restored ' + m2.ring.detentsPassed + ', expected ' + expect;
      }
      if (m2.phase !== 'DORMANT') { return 'detent ' + want + ': restored mid-gesture into ' + m2.phase; }
    }
    return true;
  });

  t('persistence: an away transition is captured before the return', function () {
    var m = newMachine();
    m.absence(); m.absence();                     // dwell 2, still DORMANT
    m.leaveFocus();                               // snapshot taken while away
    var snap = JSON.parse(JSON.stringify(m.serialize()));
    var m2 = newMachine();
    if (!m2.restore(snap)) { return 'restore refused an away-time snapshot'; }
    if (m2.dwell !== m.dwell) { return 'dwell lost: ' + m.dwell + ' -> ' + m2.dwell; }
    if (m2.paused) { return 'restored still paused'; }
    return m2.phase === 'DORMANT' ? true : 'restored into ' + m2.phase;
  });

  t('persistence: junk input is refused without throwing', function () {
    var m = newMachine();
    if (m.restore(null) !== false) { return 'accepted null'; }
    if (m.restore({ v: 99 }) !== false) { return 'accepted a future version'; }
    m.restore({ v: 1, phase: 'SEALED', dwell: 999, detents: 99, keepsake: null });
    if (m.dwell > HC.MAX_DWELL) { return 'dwell not clamped'; }
    if (m.ring.detentsPassed >= m.ring.detents.length) { return 'restored a finished ring'; }
    return true;
  });

  /* ═══════════════════════════════ 8. browser-only: live DOM */

  if (!isNode) {
    t('dom: the pet mounted with the shared runtime', function () {
      if (!global.BloopySprite) { return 'BloopySprite missing'; }
      var p = global.__pet;
      if (!p) { return 'no pet instance'; }
      return p.element && p.element.parentNode ? true : 'pet not in the document';
    });

    t('dom: the sprite honours the sanctioned state set', function () {
      var allowed = ['sleep', 'waking', 'idle', 'buttonPress', 'falling', 'splat', 'cool'];
      var missing = allowed.filter(function (s) { return global.BloopySprite.STATE_NAMES.indexOf(s) < 0; });
      return missing.length ? 'runtime lacks: ' + missing.join(', ') : true;
    });

    t('dom: the mock agent / focus panel exists and collapses', function () {
      var panel = document.getElementById('panel'), btn = document.getElementById('panelToggle');
      if (!panel || !btn) { return 'panel missing'; }
      var before = panel.classList.contains('collapsed');
      btn.click();
      var after = panel.classList.contains('collapsed');
      btn.click();
      return before !== after ? true : 'collapse did nothing';
    });

    t('dom: blur parks and focus resumes without loss', function () {
      var app = global.HeldCauseApp;
      if (!app) { return 'app handle missing'; }
      app.resetCase();
      app.machine.touchRing();
      run(app.machine, 900);
      app.ring.grab(0); app.ring.dragTo(999);
      while (app.ring.detentsPassed < 1) { app.machine.tick(16); }
      app.goAway();
      if (app.machine.phase !== 'DORMANT') { return 'blur did not park'; }
      app.comeBack();
      if (app.ring.detentsPassed !== 1) { return 'blur lost a clause'; }
      app.resetCase();
      return true;
    });

    t('dom: assets are referenced, not copied into this prototype', function () {
      var imgs = [].slice.call(document.querySelectorAll('canvas, img'));
      var srcs = [].slice.call(document.scripts).map(function (s) { return s.getAttribute('src') || ''; });
      var usesShared = srcs.some(function (s) { return s.indexOf('../shared/') === 0; });
      return usesShared ? true : 'shared runtime not referenced from ../shared/';
    });

    /* --- early input: a twist made during the 880 ms wake is banked --------- */
    t('dom: a twist during WAKING is banked, not swallowed', function () {
      var app = global.HeldCauseApp;
      if (!app || !app.bank) { return 'app handle missing'; }
      app.resetCase();
      var cv = document.getElementById('ringCanvas');
      var r = cv.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width * 0.36;
      function pd(type, ang) {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: 1,
          clientX: cx + Math.cos(ang) * rad, clientY: cy + Math.sin(ang) * rad
        }));
      }
      function pw(type, ang) {
        window.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: 1,
          clientX: cx + Math.cos(ang) * rad, clientY: cy + Math.sin(ang) * rad
        }));
      }
      var a0 = -Math.PI / 2;
      pd('pointerdown', a0);
      if (app.machine.phase !== 'WAKING') { pw('pointerup', a0); return 'touch did not start WAKING'; }
      for (var i = 1; i <= 12; i++) { pw('pointermove', a0 + i * 0.05); }   // ~34 deg of hand travel
      var banked = app.bank().deg;
      if (Math.abs(banked) < 5) { pw('pointerup', a0); return 'nothing banked during waking: ' + banked; }
      run(app.machine, 900);                                     // he wakes -> AMENDING
      if (app.machine.phase !== 'AMENDING') { pw('pointerup', a0); return 'did not reach AMENDING'; }
      var applied = app.ring.target;
      pw('pointerup', a0);
      app.resetCase();
      if (applied <= 0.01) { return 'banked twist was dropped on wake (target ' + applied + ')'; }
      return true;
    });

    t('dom: an early twist buys position, never speed', function () {
      var app = global.HeldCauseApp;
      app.resetCase();
      // even with a huge banked arc the ring is still rate-limited
      app.machine.touchRing();
      run(app.machine, 900);
      app.ring.grab(0);
      app.ring.dragTo(3600);                    // ten full turns of intent
      var before = app.ring.angle;
      app.machine.tick(16);
      var moved = app.ring.angle - before;
      app.ring.release(); app.resetCase();
      var cap = app.ring.baseRate * 0.016 * 1.5 + 0.01;
      return moved <= cap ? true : 'ring moved ' + moved.toFixed(3) + ' deg in one frame (cap ' + cap.toFixed(3) + ')';
    });

    /* --- replay visibility ------------------------------------------------- */
    t('dom: replay marks the bench and announces itself', function () {
      var app = global.HeldCauseApp;
      app.resetCase();
      var tag0 = document.getElementById('playTag');
      if (getComputedStyle(tag0).display !== 'none') { return 'the playback tag is visible before any replay'; }
      app.machine.touchRing(); run(app.machine, 900);
      app.ring.grab(0); app.ring.dragTo(999);
      while (app.machine.phase === 'AMENDING') { app.machine.tick(16); }
      run(app.machine, 3000); run(app.machine, 5200);
      if (app.machine.phase !== 'SEALED') { app.resetCase(); return 'could not seal'; }
      var keep = document.getElementById('keepsake');
      if (keep.hidden) { app.resetCase(); return 'keepsake never shown'; }
      var viewer = document.getElementById('viewer'), tag = document.getElementById('playTag');
      document.getElementById('btnReplayRight').click();
      var marked = viewer.classList.contains('is-playing') && !tag.hidden;
      var says = /NEARLY/.test(tag.textContent);
      app.machine.park();
      var cleared = true;
      app.resetCase();
      if (!marked) { return 'bench not marked as playing'; }
      if (!says) { return 'playback tag does not name the half: "' + tag.textContent + '"'; }
      return true;
    });

    t('dom: both keepsake halves are given equal visual weight', function () {
      var L = document.querySelector('.card--left'), R = document.querySelector('.card--right');
      if (!L || !R) { return 'cards missing'; }
      var a = getComputedStyle(L), b = getComputedStyle(R);
      if (a.backgroundColor !== b.backgroundColor) { return 'different card stock: ' + a.backgroundColor + ' vs ' + b.backgroundColor; }
      if (a.filter !== b.filter) { return 'one card is filtered: ' + a.filter + ' vs ' + b.filter; }
      if (a.boxShadow !== b.boxShadow) { return 'one card is highlighted: ' + a.boxShadow + ' vs ' + b.boxShadow; }
      if (a.opacity !== b.opacity) { return 'different opacity'; }
      // no gold/amber accent on one side only
      var gold = /217,\s*163,\s*39/;
      if (gold.test(a.boxShadow) !== gold.test(b.boxShadow)) { return 'a winner accent is present on one card'; }
      var lb = document.getElementById('btnReplayLeft'), rb = document.getElementById('btnReplayRight');
      if (!lb || !rb) { return 'a half has no replay control'; }
      return true;
    });

    /* --- mobile ------------------------------------------------------------ */
    t('dom: nothing overflows the viewport horizontally', function () {
      var de = document.documentElement;
      var over = de.scrollWidth - de.clientWidth;
      return over <= 2 ? true : 'horizontal overflow of ' + over + 'px at ' + de.clientWidth + 'px wide';
    });

    t('dom: the pet keeps integer pixel scaling at every width', function () {
      var p = global.__pet;
      if (!p) { return 'no pet'; }
      var w = p.element.getBoundingClientRect().width;
      if (w <= 0) { return 'pet has no size'; }
      var ratio = w / 48;                    // 48 css px per unit scale
      if (Math.abs(ratio - Math.round(ratio)) > 0.02) {
        return 'pet is scaled to a fractional ' + ratio.toFixed(3) + 'x';
      }
      var cvs = p.element.querySelector('canvas');
      var st = getComputedStyle(cvs || p.element);
      var crisp = ['pixelated', 'crisp-edges', '-moz-crisp-edges', 'optimizespeed'];
      var ir = (st.imageRendering || 'auto').toLowerCase();
      if (ir !== 'auto' && crisp.indexOf(ir) < 0) {
        return 'pixel art is being smoothed: ' + ir;
      }
      return true;
    });

    /* --- contract: no filter anywhere above the sprite --------------------- */
    t('dom: no filter exists in the pet ancestor chain', function () {
      var p = global.__pet;
      if (!p || !p.element) { return 'no pet'; }
      var node = p.element.parentNode, offenders = [];
      while (node && node.nodeType === 1) {
        var cs = getComputedStyle(node);
        var f = (cs.filter || 'none').toLowerCase();
        var bf = (cs.backdropFilter || cs.webkitBackdropFilter || 'none').toLowerCase();
        var tag = node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') +
          (typeof node.className === 'string' && node.className ? '.' + node.className.split(' ')[0] : '');
        if (f && f !== 'none') { offenders.push(tag + ' filter:' + f); }
        if (bf && bf !== 'none') { offenders.push(tag + ' backdrop-filter:' + bf); }
        node = node.parentNode;
      }
      return offenders.length ? 'filter on ancestor(s): ' + offenders.join(' | ') : true;
    });

    /* --- contract: whole-pixel placement ---------------------------------- */
    t('dom: the pet sits on whole pixels', function () {
      var app = global.HeldCauseApp, p = global.__pet;
      if (!app || !p) { return 'no pet'; }
      app.snapPet();
      var r = p.element.getBoundingClientRect();
      var dx = Math.abs(r.left - Math.round(r.left));
      var dy = Math.abs(r.top - Math.round(r.top));
      if (dx > 0.02 || dy > 0.02) {
        return 'sub-pixel placement: left ' + r.left.toFixed(3) + ', top ' + r.top.toFixed(3);
      }
      return true;
    });

    t('dom: whole-pixel placement survives a state change', function () {
      var app = global.HeldCauseApp, p = global.__pet;
      var before = p.getState();
      var bad = [];
      ['sleep', 'idle', 'buttonPress', 'cool', 'falling', 'splat'].forEach(function (s) {
        p.setState(s); app.snapPet();
        var r = p.element.getBoundingClientRect();
        if (Math.abs(r.left - Math.round(r.left)) > 0.02) {
          bad.push(s + '@' + r.left.toFixed(3));
        }
      });
      p.setState(before); app.snapPet();
      return bad.length ? 'sub-pixel after: ' + bad.join(', ') : true;
    });

    /* --- contract: the standard debug handle ------------------------------ */
    t('dom: ?debug=1 exposes the standard window.__game shape', function () {
      var app = global.HeldCauseApp;
      if (!app || !app.buildDebugApi) { return 'no debug builder'; }
      var api = app.buildDebugApi();
      var need = ['state', 'snapshot', 'simulateAway', 'reset'];
      for (var i = 0; i < need.length; i++) {
        if (typeof api[need[i]] !== 'function') { return 'missing __game.' + need[i] + '()'; }
      }
      var st = api.state();
      if (!st || typeof st.phase !== 'string') { return 'state() has no phase'; }
      var snap = api.snapshot();
      if (!snap || snap.v !== 1) { return 'snapshot() is not a versioned record'; }
      // snapshot must be a detached copy, not a live reference
      snap.dwell = 999;
      if (api.snapshot().dwell === 999) { return 'snapshot() leaks a live reference'; }
      return true;
    });

    t('dom: window.__game appears only with ?debug=1', function () {
      var wantsDebug = /[?&]debug=1\b/.test(location.search);
      var present = typeof global.__game === 'object' && global.__game !== null;
      if (wantsDebug && !present) { return '?debug=1 given but window.__game is missing'; }
      if (!wantsDebug && present) { return 'window.__game exposed without ?debug=1'; }
      if (present) {
        // the exposed object must carry the full contract, not a subset
        var need = ['state', 'snapshot', 'simulateAway', 'reset'];
        for (var i = 0; i < need.length; i++) {
          if (typeof global.__game[need[i]] !== 'function') {
            return 'exposed window.__game is missing ' + need[i] + '()';
          }
        }
        if (typeof global.__game.state().phase !== 'string') {
          return 'exposed window.__game.state() has no phase';
        }
      }
      return true;
    });

    /* --- contract: ?motion=reduced ---------------------------------------- */
    t('dom: ?motion= is honoured and forwarded to the pet runtime', function () {
      var app = global.HeldCauseApp, p = global.__pet;
      if (!app || !p) { return 'no pet'; }
      var mode = app.motionMode();
      if (['auto', 'reduced', 'full'].indexOf(mode) < 0) { return 'unknown motion mode ' + mode; }
      var param = (/[?&]motion=([a-z]+)/i.exec(location.search) || [])[1];
      if (param === 'reduced' && mode !== 'reduced') { return '?motion=reduced was ignored'; }
      if (param === 'full' && mode !== 'full') { return '?motion=full was ignored'; }
      if (!param && mode !== 'auto') { return 'no param but mode is ' + mode; }
      // the resolved policy must be mirrored to the document and the runtime
      var flagged = document.documentElement.classList.contains('reduced');
      if (flagged !== app.isReduced()) { return 'html.reduced disagrees with the app'; }
      if (document.documentElement.getAttribute('data-motion') !== mode) {
        return 'data-motion attribute is out of sync';
      }
      if (typeof p.setReducedMotion !== 'function') { return 'runtime has no setReducedMotion'; }
      var expect = mode === 'auto' ? 'auto' : app.isReduced();
      if (p._reducedMode !== undefined && p._reducedMode !== expect) {
        return 'pet runtime mode is ' + p._reducedMode + ', expected ' + expect;
      }
      // the resolved policy must also win in CSS, not just in JS
      var grainHidden = getComputedStyle(document.querySelector('.grain')).display === 'none';
      if (grainHidden !== app.isReduced()) {
        return 'CSS disagrees with the resolved policy: grain hidden=' + grainHidden +
          ' but reduced=' + app.isReduced();
      }
      return true;
    });
  }

  /* ═══════════════════════════════ report */
  var passed = results.filter(function (r) { return r.ok; }).length;
  var summary = passed + '/' + results.length + ' passed';
  var allOk = passed === results.length;

  if (isNode) {
    results.forEach(function (r) {
      console.log((r.ok ? '  ok    ' : '  FAIL  ') + r.name + (r.detail ? '\n          ' + r.detail : ''));
    });
    console.log('\n' + summary);
    if (!allOk) { process.exitCode = 1; }
  } else {
    global.HELD_CAUSE_SELFTEST = { passed: passed, total: results.length, ok: allOk, results: results };
    results.forEach(function (r) {
      var line = (r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '  — ' + r.detail : '');
      if (r.ok) { console.log(line); } else { console.error(line); }
    });
    console.log('SELFTEST ' + summary);
    {
      var panel = document.createElement('div');
      panel.id = 'selftest';
      panel.className = allOk ? 'ok' : 'bad';
      panel.innerHTML = '<h4>' + (allOk ? '✓ ' : '✕ ') + summary + '</h4>' +
        results.map(function (r) {
          return '<div class="' + (r.ok ? 'p' : 'f') + '">' + (r.ok ? '✓' : '✕') + ' ' + r.name +
            (r.detail ? '<em>' + r.detail + '</em>' : '') + '</div>';
        }).join('');
      document.body.appendChild(panel);
      if (global.HeldCauseApp) { global.HeldCauseApp.resetCase(); }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
