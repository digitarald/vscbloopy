/* NIGHTSTONE — selftest.js
 * Runs headless in node (`node selftest.js`) and in the browser (loaded by
 * index.html, results printed to console + a small on-page panel).
 *
 * Covers the jury's required properties:
 *   1. pressure pocket  — continuous hold resonates within 6–10s, one facet+note
 *   2. early release    — releasing before resonance stamps nothing; seat springs back
 *   3. one gift / epoch — a focus-away epoch adds at most one gift facet
 *   4. random equivalence — agent signals (incl. random) never alter the keepsake
 *   5. determinism      — same seed → same stone, phrase, name, slots
 */
(function () {
  'use strict';
  var NS = (typeof module === 'object' && module.exports)
    ? require('./js/ns-core.js')
    : window.Nightstone;

  var results = [];
  function ok(name, cond, detail) {
    results.push({ name: name, pass: !!cond, detail: detail || '' });
  }
  function approx(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-9); }
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  /* --- 5. determinism ------------------------------------------------- */
  (function () {
    var a = NS.buildStone(12345);
    var b = NS.buildStone(12345);
    var c = NS.buildStone(99999);
    ok('determinism: same seed → identical name', a.name === b.name, a.name);
    ok('determinism: same seed → identical phrase', eq(a.phraseMidi, b.phraseMidi), a.phraseMidi.join(','));
    ok('determinism: same seed → identical press slots', eq(a.pressSlots, b.pressSlots));
    ok('determinism: same seed → identical gift slots', eq(a.giftSlots, b.giftSlots));
    ok('determinism: same seed → identical silhouette', eq(a.verts, b.verts));
    ok('determinism: different seed → different name/phrase',
      a.name !== c.name || !eq(a.phraseMidi, c.phraseMidi));
    ok('awkward phrase: four uneasy intervals from root (subset of m2/TT/m6/M7)',
      a.phraseMidi.length === 4 &&
      a.phraseMidi.every(function (m) { return [1, 6, 8, 11].indexOf(m - a.baseMidi) >= 0; }),
      a.phraseMidi.map(function (m) { return m - a.baseMidi; }).join(','));
  })();

  /* --- 1. pressure pocket: continuous hold resonates in 6–10s -------- */
  (function () {
    var dt = 1 / 60, worst = { min: Infinity, max: -Infinity };
    for (var seed = 0; seed < 120; seed++) {
      for (var idx = 0; idx < 4; idx++) {
        var pm = new NS.PressModel(seed, idx);
        var elapsed = 0, res = false, guard = 0;
        while (!res && guard++ < 60 * 30) {
          var r = pm.update(dt, true);
          elapsed += dt;
          if (r.resonance) res = true;
        }
        worst.min = Math.min(worst.min, elapsed);
        worst.max = Math.max(worst.max, elapsed);
        if (!res) { ok('pocket: seed ' + seed + '/' + idx + ' resonates', false); return; }
      }
    }
    ok('pocket: continuous hold always resonates within advertised 6–10 s',
      worst.min >= 6 && worst.max <= 10,
      'observed [' + worst.min.toFixed(2) + ', ' + worst.max.toFixed(2) + '] s across 120×4 presses');
    ok('pocket: presses vary subtly across the range (no tiers, but not identical)',
      worst.min <= 7.2 && worst.max >= 9 && (worst.max - worst.min) >= 1.5,
      'spread ' + (worst.max - worst.min).toFixed(2) + ' s');

    // exactly one facet + one note per completed press
    var s = new NS.SessionCore(777);
    var f = s.stampPress();
    ok('pocket: a completed press stamps exactly one facet',
      s.awoken.length === 1 && s.pressCount === 1);
    ok('pocket: that facet carries exactly one note (a phrase pitch)',
      f && f.note != null && approx(f.note, s.stone.phrase[0], 1e-6));

    // three detents are felt before resonance
    var pm2 = new NS.PressModel(3, 0), detents = 0, g = 0, done = false;
    while (!done && g++ < 60 * 30) { var rr = pm2.update(dt, true); if (rr.detent) detents++; if (rr.resonance) done = true; }
    ok('pocket: three detents settle before resonance', detents === 3, 'detents=' + detents);
  })();

  /* --- 2. early release is HUMANE (grace + earned-detent floor) ------- */
  (function () {
    var dt = 1 / 60, i;
    // Hold ~4s (past at least one detent), then a 0.5s slip within grace.
    var pm = new NS.PressModel(5, 0);
    for (i = 0; i < Math.round(4 / dt); i++) pm.update(dt, true);
    var heldSeat = pm.seat, heldDet = pm.detentIdx;
    ok('humane: reaches a detent before release', heldDet >= 1 && heldSeat > NS.CFG.DETENTS[0] - 1e-9,
      'seat=' + heldSeat.toFixed(3) + ' det=' + heldDet);
    for (i = 0; i < Math.round(0.5 / dt); i++) pm.update(dt, false);   // 0.5s slip
    ok('humane: a 0.5 s slip within grace loses nothing (no 8 s erased)',
      approx(pm.seat, heldSeat, 1e-6) && !pm.resonated, 'seat=' + pm.seat.toFixed(3));
    // Long release settles only to the earned detent floor, never to 0.
    for (i = 0; i < Math.round(4 / dt); i++) pm.update(dt, false);
    ok('humane: long release settles to the earned detent floor, not 0',
      approx(pm.seat, pm.floor(), 1e-6) && pm.seat >= NS.CFG.DETENTS[0] - 1e-9,
      'seat=' + pm.seat.toFixed(3) + ' floor=' + pm.floor().toFixed(3));
    // Re-hold resumes from the floor and still resonates (in range).
    var t = 0, done = false, g = 0;
    while (!done && g++ < 60 * 30) { if (pm.update(dt, true).resonance) done = true; t += dt; }
    ok('humane: re-holding resumes from the floor and resonates', done && t < 9, 'resume ' + t.toFixed(2) + ' s');

    // A slip BEFORE any detent decays gently to 0 (still no facet), which is fine.
    var pm2 = new NS.PressModel(6, 0);
    for (i = 0; i < Math.round(1.0 / dt); i++) pm2.update(dt, true);   // ~1s, before first detent
    ok('humane: pre-detent hold has no floor yet', pm2.detentIdx === 0 && pm2.floor() === 0);
    for (i = 0; i < Math.round(3 / dt); i++) pm2.update(dt, false);
    ok('humane: pre-detent slip settles to 0, nothing stamped', approx(pm2.seat, 0, 1e-6) && !pm2.resonated);

    var s = new NS.SessionCore(9);
    ok('humane: no completed press → no facets, phrase intact', s.awoken.length === 0 && s.phrase().length === 4);
  })();

  /* --- 2b. FocusGate dedupe (real + mock share one epoch stream) ------ */
  (function () {
    var gate = new NS.FocusGate(true);
    ok('focus gate: redundant present is ignored', gate.set(true).changed === false);
    var away = gate.set(false);
    ok('focus gate: first away is a change', away.changed === true && away.focused === false);
    ok('focus gate: duplicate away (e.g. blur + visibilitychange) is ignored', gate.set(false).changed === false);
    ok('focus gate: return is a change', gate.set(true).changed === true);
    // A blur+visibility+mock triple only yields ONE away epoch via the gate.
    var g2 = new NS.FocusGate(true), epochs = 0, gm = new NS.GiftModel(), gifts = 0;
    ['blur:false', 'vis:false', 'mock:false'].forEach(function () { if (g2.set(false).changed) { epochs++; gm.onFocusChange(false); } });
    if (g2.set(true).changed) { gm.onFocusChange(false); if (gm.onFocusChange(true).gift) gifts++; }
    ok('focus gate: three simultaneous away signals = one epoch', epochs === 1, 'epochs=' + epochs);
  })();

  /* --- 3. one gift per focus-away epoch ------------------------------ */
  (function () {
    var gm = new NS.GiftModel();
    var g1 = gm.onFocusChange(false).gift;         // leave
    var g2 = gm.onFocusChange(true).gift;          // return  → gift #1
    var g3 = gm.onFocusChange(true).gift;          // return again, no away → none
    var g4 = gm.onFocusChange(false).gift;         // leave
    var g5 = gm.onFocusChange(true).gift;          // return  → gift #2
    ok('gift: leaving does not gift', g1 === false);
    ok('gift: returning from an away epoch gifts exactly once', g2 === true && g3 === false);
    ok('gift: a new away epoch gifts again', g4 === false && g5 === true);

    // integration: at most one gift facet added per epoch, independent of results
    var s = new NS.SessionCore(4242);
    var gm2 = new NS.GiftModel();
    var giftsAdded = 0;
    function away() { gm2.onFocusChange(false); }
    function back(workEvents) {
      (workEvents || []).forEach(function (e) { s.applyAgentEvent(e); });
      if (gm2.onFocusChange(true).gift) { s.addGift(); giftsAdded++; }
    }
    away(); back([{ type: 'task.completed', ok: true }, { type: 'task.completed', ok: false }]); // 1
    back([]);                                                                                     // +0 (no away)
    away(); back([{ type: 'task.started' }]);                                                     // 2
    ok('gift: two epochs → exactly two gift facets, regardless of pass/fail',
      giftsAdded === 2 && s.giftCount === 2, 'gifts=' + s.giftCount);
    ok('gift: gift facets are quiet (no note) and never touch the 4-note phrase',
      s.awoken.filter(function (f) { return f.kind === 'gift'; }).every(function (f) { return f.note == null; }) &&
      s.phrase().length === 4);

    // Gift facets are finite: after the pool is exhausted, later epochs add none
    // (main.js acknowledges this peacefully rather than anxiously).
    var s2 = new NS.SessionCore(4242);
    var added = 0;
    for (var e = 0; e < 8; e++) { if (s2.addGift()) added++; }
    ok('gift: pool is finite; extra away epochs peacefully add nothing',
      added === s2.stone.giftSlots.length && s2.addGift() === null,
      'added=' + added + ' / slots=' + s2.stone.giftSlots.length);
  })();

  /* --- 3b. visual caps + imminent cue (legible, non-strobe) ---------- */
  (function () {
    var dt = 1 / 60;
    var pm = new NS.PressModel(2, 0), maxVis = 0, sawImm = false, immOnlyLate = true;
    for (var i = 0; i < 60 * 12; i++) {
      var before = pm.detentIdx;
      pm.update(dt, true);
      maxVis = Math.max(maxVis, pm.visBeatHz(false));
      var imm = pm.imminent();
      if (imm > 0) { sawImm = true; if (pm.detentIdx < 3) immOnlyLate = false; }
      if (pm.resonated) break;
    }
    ok('visual: throb frequency is capped ≤ 3 Hz (never a strobe)', maxVis <= 3 + 1e-9, 'maxVis=' + maxVis.toFixed(2));
    ok('visual: reduced motion eliminates the throb (0 Hz)', new NS.PressModel(2, 0).visBeatHz(true) === 0);
    ok('visual: an imminent-resonance cue exists only in the final approach', sawImm && immOnlyLate);
  })();

  /* --- 4. random-signal equivalence --------------------------------- */
  (function () {
    var SEED = 20260808;
    // Run A: four presses, no agent events at all.
    var A = new NS.SessionCore(SEED);
    for (var i = 0; i < 4; i++) A.stampPress();

    // Run B: same presses, but a heavy RANDOM agent stream interleaved.
    var B = new NS.SessionCore(SEED);
    var rnd = NS.makeRng(0xBADC0DE);
    var kinds = ['task.started', 'task.completed', 'approval.requested',
      'approval.resolved', 'human.input', 'state.changed', 'host.focus'];
    var moods = ['idle', 'working', 'blocked', 'drafting', 'asleep'];
    for (var p = 0; p < 4; p++) {
      for (var k = 0; k < 25; k++) {
        var t = kinds[Math.floor(rnd() * kinds.length)];
        B.applyAgentEvent({
          type: t,
          ok: rnd() < 0.5,
          approved: rnd() < 0.5,
          focused: rnd() < 0.5,
          state: moods[Math.floor(rnd() * moods.length)]
        });
      }
      B.stampPress();
    }

    ok('random equivalence: keepsake snapshot identical with vs without signals',
      eq(A.snapshot(), B.snapshot()));
    ok('random equivalence: name identical', A.name() === B.name());
    ok('random equivalence: phrase identical', eq(A.phrase(), B.phrase()));
    ok('random equivalence: signals DID move the weather (proving they were applied)',
      B.weather.gusts === 100 && A.weather.gusts === 0,
      'B.gusts=' + B.weather.gusts + ', A.gusts=' + A.weather.gusts);
    // no valence: a pass and a fail produce identical weather deltas
    var W1 = new NS.SessionCore(1); W1.applyAgentEvent({ type: 'task.completed', ok: true });
    var W2 = new NS.SessionCore(1); W2.applyAgentEvent({ type: 'task.completed', ok: false });
    ok('no valence: task pass and fail move the weather identically',
      eq(W1.weather, W2.weather));
  })();

  /* --- report -------------------------------------------------------- */
  var passed = results.filter(function (r) { return r.pass; }).length;
  var failed = results.length - passed;
  results.forEach(function (r) {
    var line = (r.pass ? '  ok  ' : ' FAIL ') + r.name + (r.detail ? '  — ' + r.detail : '');
    if (typeof console !== 'undefined') console.log(line);
  });
  var summary = '\nNIGHTSTONE selftest: ' + passed + '/' + results.length + ' passed' +
    (failed ? ('  (' + failed + ' FAILED)') : '  — ALL PASSED');
  if (typeof console !== 'undefined') console.log(summary);

  if (typeof module === 'object' && module.exports) {
    if (failed) process.exitCode = 1;
  } else {
    window.__NIGHTSTONE_SELFTEST__ = { passed: passed, failed: failed, results: results };
  }
})();
