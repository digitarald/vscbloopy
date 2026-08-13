/* =============================================================================
 * selftest.js — dependency-free tests for BloopySprite + BloopyAmbient.
 * Runs headless in Node (`node selftest.js`) and in the browser (demo.html).
 * Pure logic + asset-manifest integrity only; no DOM required.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Sprite = global.BloopySprite || (typeof require === 'function' ? require('./pet-sprite.js') : null);
  var Ambient = global.BloopyAmbient || (typeof require === 'function' ? require('./ambient-source.js') : null);
  var Contract = global.BloopyContract || (typeof require === 'function' ? require('./contract.js') : null);

  function runTests(opts) {
    opts = opts || {};
    var results = [];
    function t(name, fn) {
      try { fn(); results.push({ name: name, ok: true }); }
      catch (e) { results.push({ name: name, ok: false, err: e && e.message ? e.message : String(e) }); }
    }
    function eq(a, b, msg) {
      var A = JSON.stringify(a), B = JSON.stringify(b);
      if (A !== B) { throw new Error((msg || 'mismatch') + ': got ' + A + ' expected ' + B); }
    }
    function ok(v, msg) { if (!v) { throw new Error(msg || 'expected truthy'); } }

    /* ---- frameAt: drift-free timing ------------------------------------ */

    t('frameAt: empty durations -> done immediately', function () {
      eq(Sprite.frameAt([], 0, false), { frame: 0, done: true, nextDelay: 0 });
    });

    t('frameAt: picks correct frame inside a cycle', function () {
      var d = [100, 200, 300];               // total 600
      eq(Sprite.frameAt(d, 0, false).frame, 0);
      eq(Sprite.frameAt(d, 99, false).frame, 0);
      eq(Sprite.frameAt(d, 100, false).frame, 1);
      eq(Sprite.frameAt(d, 299, false).frame, 1);
      eq(Sprite.frameAt(d, 300, false).frame, 2);
      eq(Sprite.frameAt(d, 599, false).frame, 2);
    });

    t('frameAt: nextDelay lands exactly on the frame boundary', function () {
      var d = [100, 200, 300];
      eq(Sprite.frameAt(d, 0, false).nextDelay, 100);
      eq(Sprite.frameAt(d, 50, false).nextDelay, 50);
      eq(Sprite.frameAt(d, 100, false).nextDelay, 200);
      eq(Sprite.frameAt(d, 250, false).nextDelay, 50);
    });

    t('frameAt: loops without drift over many cycles', function () {
      var d = [100, 200, 300];               // 600ms
      // 1000 cycles in: must be identical to cycle 0. This is the property a
      // counter-incrementing scheduler would fail.
      eq(Sprite.frameAt(d, 600 * 1000 + 250, false).frame, Sprite.frameAt(d, 250, false).frame);
      eq(Sprite.frameAt(d, 600 * 1000 + 250, false).nextDelay, Sprite.frameAt(d, 250, false).nextDelay);
    });

    t('frameAt: one-shot holds the last frame and reports done', function () {
      var d = [100, 200];                    // total 300
      eq(Sprite.frameAt(d, 299, true).done, false);
      var end = Sprite.frameAt(d, 300, true);
      eq(end.done, true);
      eq(end.frame, 1);
      eq(Sprite.frameAt(d, 99999, true).frame, 1);
    });

    t('frameAt: looping never reports done', function () {
      eq(Sprite.frameAt([100, 200], 99999, false).done, false);
    });

    t('frameAt: negative elapsed clamps to frame 0', function () {
      eq(Sprite.frameAt([100, 200], -50, false).frame, 0);
    });

    /* ---- gaze: 9-direction quantization -------------------------------- */

    t('gazeDirection: centre -> [0,0]', function () {
      eq(Sprite.gazeDirection(10, 10, 10, 10), [0, 0]);
    });

    t('gazeDirection: cardinals', function () {
      eq(Sprite.gazeDirection(100, 0, 0, 0), [1, 0], 'right');
      eq(Sprite.gazeDirection(-100, 0, 0, 0), [-1, 0], 'left');
      eq(Sprite.gazeDirection(0, 100, 0, 0), [0, 1], 'down');
      eq(Sprite.gazeDirection(0, -100, 0, 0), [0, -1], 'up');
    });

    t('gazeDirection: diagonal -> [1,1]', function () {
      eq(Sprite.gazeDirection(100, 100, 0, 0), [1, 1]);
    });

    t('gazeDirection: only ever yields 9 distinct values', function () {
      var seen = {};
      for (var a = 0; a < 360; a += 3) {
        var r = a * Math.PI / 180;
        var g = Sprite.gazeDirection(Math.cos(r) * 50, Math.sin(r) * 50, 0, 0);
        seen[g[0] + ',' + g[1]] = 1;
      }
      var n = Object.keys(seen).length;
      ok(n <= 9, 'expected <=9 distinct gaze directions, got ' + n);
      ok(n === 8, 'expected 8 non-centre directions from a circle sweep, got ' + n);
    });

    /* ---- state table integrity ----------------------------------------- */

    t('STATES: every state has complete metadata', function () {
      Sprite.STATE_NAMES.forEach(function (n) {
        var s = Sprite.STATES[n];
        ok(typeof s.sprite === 'string' && s.sprite.length, n + ': sprite');
        ok(typeof s.track === 'boolean', n + ': track');
        ok(s.fw === 96 || s.fw === 160 || s.fw === 168, n + ': fw');
        ok(Array.isArray(s.dur), n + ': dur');
        ok(typeof s.once === 'boolean', n + ': once');
      });
    });

    t('STATES: frame durations match verified upstream totals', function () {
      function total(n) { return Sprite.STATES[n].dur.reduce(function (a, b) { return a + b; }, 0); }
      eq(Sprite.STATES.idle.dur.length, 50, 'idle frames');
      eq(total('idle'), 2000, 'idle total');
      eq(total('rendering'), 2000, 'rendering total');
      eq(Sprite.STATES.sleep.dur.length, 8); eq(total('sleep'), 2400);
      eq(Sprite.STATES.waking.dur.length, 8); eq(total('waking'), 880);
      eq(Sprite.STATES.typing.dur.length, 2); eq(total('typing'), 1000);
      eq(Sprite.STATES.buttonPress.dur.length, 6); eq(total('buttonPress'), 2850);
      eq(Sprite.STATES.clapping.dur.length, 13); eq(total('clapping'), 680);
      eq(Sprite.STATES.love.dur.length, 6); eq(total('love'), 2940);
      eq(Sprite.STATES.cool.dur.length, 9); eq(total('cool'), 3000);
      eq(Sprite.STATES.falling.dur.length, 4); eq(total('falling'), 480);
      eq(Sprite.STATES.splat.dur.length, 4); eq(total('splat'), 520);
      eq(Sprite.STATES.searching.dur.length, 4); eq(total('searching'), 2000);
      eq(Sprite.SPEECH.dur.length, 6); 
    });

    t('STATES: terminal holds preserved (the comedy timing)', function () {
      var love = Sprite.STATES.love.dur;
      var cool = Sprite.STATES.cool.dur;
      var btn = Sprite.STATES.buttonPress.dur;
      eq(love[love.length - 1], 1980, 'love hold');
      eq(cool[cool.length - 1], 1640, 'cool hold');
      eq(btn[btn.length - 1], 1000, 'buttonPress hold');
    });

    t('STATES: one-shots are exactly the upstream set', function () {
      var once = Sprite.STATE_NAMES.filter(function (n) { return Sprite.STATES[n].once; }).sort();
      eq(once, ['buttonPress', 'cool', 'searching', 'splat', 'waking']);
    });

    t('STATES: tracking states are exactly the ones with -tracking art', function () {
      var tr = Sprite.STATE_NAMES.filter(function (n) { return Sprite.STATES[n].track; }).sort();
      eq(tr, ['clapping', 'idle', 'rendering']);
    });

    t('STATES: wide frames are typing(168) and buttonPress(160)', function () {
      var wide = Sprite.STATE_NAMES
        .filter(function (n) { return Sprite.STATES[n].fw !== 96; })
        .map(function (n) { return n + ':' + Sprite.STATES[n].fw; }).sort();
      eq(wide, ['buttonPress:160', 'typing:168']);
    });

    /* ---- geometry: must match upstream CSS at scale 1 ------------------- */

    t('EYE_GEOMETRY: source rects match the verified pixel diff', function () {
      var E = Sprite.EYE_GEOMETRY;
      // Verified by diffing the eyed vs -tracking art: the ONLY difference is
      // two 8x8 pupil squares at source (40,64) and (64,64).
      eq(E.leftX + E.pupilInset, 40, 'left pupil source x');
      eq(E.rightX + E.pupilInset, 64, 'right pupil source x');
      eq(E.y + E.pupilInset, 64, 'pupil source y');
      eq(E.pupilSize, 8, 'pupil source size');
    });

    t('EYE_GEOMETRY: scale 1 reproduces upstream CSS px exactly', function () {
      var E = Sprite.EYE_GEOMETRY;
      var f = Sprite.BASE_DISPLAY / Sprite.SOURCE_SIZE;   // 48/96 = 0.5
      eq(E.leftX * f, 18, 'eye left');
      eq(E.rightX * f, 30, 'eye right');
      eq(E.y * f, 30, 'eye top');
      eq(E.size * f, 8, 'eye box');
      eq(E.pupilInset * f, 2, 'pupil inset');
      eq(E.pupilSize * f, 4, 'pupil size');
      eq(E.pupilTravel * f, 2, 'pupil travel (upstream translates +/-2px)');
    });

    /* ---- source resolution --------------------------------------------- */

    t('resolveSources: tracking states use the -tracking suffix', function () {
      var s = Sprite.resolveSources(Sprite.STATES.idle, 'stable', 'a/');
      eq(s.animated.url, 'a/buddy-idle-stable-tracking-96.spritesheet.png');
      eq(s.reduced.url, 'a/buddy-idle-stable-tracking-96.png');
    });

    t('resolveSources: non-tracking states use the plain suffix', function () {
      var s = Sprite.resolveSources(Sprite.STATES.sleep, 'stable', 'a/');
      eq(s.animated.url, 'a/buddy-sleep-stable-96.spritesheet.png');
      eq(s.reduced.url, 'a/buddy-sleep-stable-96.png');
    });

    t('resolveSources: reduced source is always a 1-frame still', function () {
      Sprite.STATE_NAMES.forEach(function (n) {
        var s = Sprite.resolveSources(Sprite.STATES[n], 'stable', '');
        eq(s.reduced.dur.length, 0, n + ' reduced must be a still');
        ok(/\.png$/.test(s.reduced.url) && !/spritesheet/.test(s.reduced.url), n + ' reduced url');
      });
    });

    t('resolveSources: still-only states reuse the still for animated', function () {
      var s = Sprite.resolveSources(Sprite.STATES.onTheRun, 'stable', '');
      eq(s.animated.url, s.reduced.url);
    });

    t('resolveSources: frame width propagates to both sources', function () {
      var s = Sprite.resolveSources(Sprite.STATES.typing, 'stable', '');
      eq(s.animated.fw, 168); eq(s.reduced.fw, 168);
    });

    /* ---- ambient reducer ------------------------------------------------ */

    t('moodFrom: default is idle', function () {
      eq(Ambient.moodFrom({}), 'idle');
    });

    t('moodFrom: approval outranks busy', function () {
      eq(Ambient.moodFrom({ busy: true, awaitingApproval: true }), 'blocked');
    });

    t('moodFrom: busy outranks idle timeout', function () {
      eq(Ambient.moodFrom({ busy: true, idleMs: 999999 }), 'working');
    });

    t('moodFrom: idle timeout outranks drafting', function () {
      eq(Ambient.moodFrom({ drafting: true, idleMs: 999999 }), 'asleep');
    });

    t('moodFrom: drafting when recently active', function () {
      eq(Ambient.moodFrom({ drafting: true, idleMs: 0 }), 'drafting');
    });

    t('moodFrom: idle threshold boundary is inclusive', function () {
      var L = Ambient.IDLE_SLEEP_MS;
      eq(Ambient.moodFrom({ idleMs: L - 1 }), 'idle');
      eq(Ambient.moodFrom({ idleMs: L }), 'asleep');
    });

    t('moodFrom: custom idle threshold honoured', function () {
      eq(Ambient.moodFrom({ idleMs: 500 }, 400), 'asleep');
      eq(Ambient.moodFrom({ idleMs: 300 }, 400), 'idle');
    });

    t('MOOD_TO_STATE: every mood maps to a real sprite state', function () {
      Ambient.MOODS.forEach(function (m) {
        var s = Ambient.MOOD_TO_STATE[m];
        ok(s, 'no mapping for mood ' + m);
        ok(Sprite.STATES[s], 'mood ' + m + ' -> unknown state ' + s);
      });
    });

    /* ---- ambient source behaviour --------------------------------------- */

    t('AmbientSource: emits state.changed only on mood transitions', function () {
      var s = new Ambient.AmbientSource();
      var seen = [];
      s.subscribe(function (e) { if (e.type === 'state.changed') { seen.push(e.state); } });
      s.patch({ drafting: true });     // idle -> drafting
      s.patch({ drafting: true });     // no change
      s.patch({ busy: true });         // drafting -> working
      s.patch({ approvalDetail: 'x' }); // no mood change
      eq(seen, ['drafting', 'working']);
    });

    t('AmbientSource: pulses reach subscribers', function () {
      var s = new Ambient.AmbientSource();
      var types = [];
      s.subscribe(function (e) { types.push(e.type); });
      s.humanInput();
      s.startTask();
      s.requestApproval('Run tests?');
      s.resolveApproval(true);
      s.completeTask(true);
      ok(types.indexOf('human.input') !== -1, 'human.input');
      ok(types.indexOf('task.started') !== -1, 'task.started');
      ok(types.indexOf('approval.requested') !== -1, 'approval.requested');
      ok(types.indexOf('approval.resolved') !== -1, 'approval.resolved');
      ok(types.indexOf('task.completed') !== -1, 'task.completed');
    });

    t('AmbientSource: unsubscribe stops delivery', function () {
      var s = new Ambient.AmbientSource();
      var n = 0;
      var off = s.subscribe(function () { n++; });
      s.humanInput(); var afterFirst = n;
      off();
      s.humanInput();
      eq(n, afterFirst, 'no delivery after unsubscribe');
    });

    t('AmbientSource: handler may unsubscribe during dispatch', function () {
      var s = new Ambient.AmbientSource();
      var calls = 0;
      var off = s.subscribe(function () { calls++; off(); });
      s.subscribe(function () { calls++; });
      s.humanInput();
      eq(calls, 2, 'both handlers ran despite mid-dispatch unsubscribe');
    });

    t('AmbientSource: approval sets and clears detail', function () {
      var s = new Ambient.AmbientSource();
      s.requestApproval('Delete file?');
      eq(s.state.awaitingApproval, true);
      eq(s.state.approvalDetail, 'Delete file?');
      eq(s.getMood(), 'blocked');
      s.resolveApproval(true);
      eq(s.state.awaitingApproval, false);
      eq(s.state.approvalDetail, null);
    });

    t('AmbientSource: tickIdle accumulates and trips sleep', function () {
      var s = new Ambient.AmbientSource();
      s.tickIdle(Ambient.IDLE_SLEEP_MS - 1);
      eq(s.getMood(), 'idle');
      s.tickIdle(1);
      eq(s.getMood(), 'asleep');
      s.humanInput();
      eq(s.getMood(), 'idle');
    });

    t('AmbientSource: completeTask clears busy and approval', function () {
      var s = new Ambient.AmbientSource();
      s.startTask(); s.requestApproval('x');
      s.completeTask(true);
      eq(s.state.busy, false); eq(s.state.awaitingApproval, false);
      eq(s.getMood(), 'idle');
    });

    /* ---- mock source ---------------------------------------------------- */

    t('MockAgentSource: every default script action is valid', function () {
      var m = new Ambient.MockAgentSource();
      Ambient.DEFAULT_SCRIPT.forEach(function (s) { m.step(s.do, s); });
    });

    t('MockAgentSource: rejects unknown actions', function () {
      var m = new Ambient.MockAgentSource();
      var threw = false;
      try { m.step('nope'); } catch (e) { threw = true; }
      ok(threw, 'expected throw on unknown action');
    });

    t('MockAgentSource: default script visits every mood', function () {
      var m = new Ambient.MockAgentSource({ idleSleepMs: 1000 });
      var moods = {};
      Ambient.DEFAULT_SCRIPT.forEach(function (s) { m.step(s.do, s); moods[m.getMood()] = 1; });
      Ambient.MOODS.forEach(function (mood) { ok(moods[mood], 'script never reached mood: ' + mood); });
    });

    t('MockAgentSource: script is monotonically ordered', function () {
      var last = -1;
      Ambient.DEFAULT_SCRIPT.forEach(function (s) {
        ok(typeof s.at === 'number' && s.at >= last, 'script out of order at ' + s.do);
        last = s.at;
      });
    });

    t('MockAgentSource: start/stop is idempotent and clears timers', function () {
      var m = new Ambient.MockAgentSource({ loop: false, autoIdle: false });
      m.start(); m.start();
      ok(m.isRunning(), 'running');
      m.stop();
      ok(!m.isRunning(), 'stopped');
      eq(m._timers.length, 0, 'timers cleared');
      m.stop();
    });

    /* ---- asset manifest ------------------------------------------------- */

    t('assetManifest: is deduplicated and sorted', function () {
      var m = Sprite.assetManifest('stable', '');
      var sorted = m.slice().sort();
      eq(m, sorted, 'sorted');
      eq(m.length, new Set(m).size, 'deduplicated');
    });

    t('assetManifest: covers exactly the expected 30 stable files', function () {
      var m = Sprite.assetManifest('stable', '');
      eq(m.length, 30, 'file count');
      m.forEach(function (u) { ok(/^buddy-[a-z-]+-stable(-tracking)?-96(\.spritesheet)?\.png$/.test(u), 'bad name: ' + u); });
    });

    t('assetManifest: includes the speech overlay pair', function () {
      var m = Sprite.assetManifest('stable', '');
      ok(m.indexOf('buddy-speech-stable-96.png') !== -1, 'speech still');
      ok(m.indexOf('buddy-speech-stable-96.spritesheet.png') !== -1, 'speech sheet');
    });

    t('assetManifest: includes the animated yapping sheet unused upstream', function () {
      var m = Sprite.assetManifest('stable', '');
      ok(m.indexOf('buddy-yapping-stable-96.spritesheet.png') !== -1,
        'the orphaned upstream sheet should be wired up here');
    });

    t('assetManifest: includes the eyed idle used by `complete`', function () {
      var m = Sprite.assetManifest('stable', '');
      ok(m.indexOf('buddy-idle-stable-96.png') !== -1, 'eyed idle still');
      ok(m.indexOf('buddy-idle-stable-96.spritesheet.png') !== -1, 'eyed idle sheet');
    });

    t('assetManifest: honours assetPath prefix', function () {
      var m = Sprite.assetManifest('stable', 'x/y/');
      m.forEach(function (u) { ok(u.indexOf('x/y/') === 0, 'missing prefix: ' + u); });
    });

    /* ---- contract: helpers ---------------------------------------------- */

    t('contract: stableStringify is key-order independent', function () {
      eq(Contract.stableStringify({ b: 1, a: 2 }), Contract.stableStringify({ a: 2, b: 1 }));
      ok(Contract.same({ x: [1, { q: 1, p: 2 }] }, { x: [1, { p: 2, q: 1 }] }), 'nested');
      ok(!Contract.same({ a: 1 }, { a: 2 }), 'genuine difference still detected');
    });

    t('contract: mulberry32 is deterministic and in range', function () {
      var a = Contract.mulberry32(7), b = Contract.mulberry32(7);
      for (var i = 0; i < 50; i++) {
        var v = a();
        eq(v, b(), 'same seed diverged at ' + i);
        ok(v >= 0 && v < 1, 'out of range: ' + v);
      }
    });

    t('contract: adapters are validated, not assumed', function () {
      var threw = 0;
      [['checkRandomSignalEquivalence', {}], ['checkNoOutcomeValence', {}],
       ['checkAbsenceCoalescing', {}], ['checkAdditiveOnly', {}]].forEach(function (p) {
        try { Contract[p[0]](p[1]); } catch (e) { if (/must be a function/.test(e.message)) { threw++; } }
      });
      eq(threw, 4, 'all four should reject a missing adapter');
    });

    /* ---- contract: random-signal equivalence ---------------------------- */

    t('contract: equivalence passes when signals only move ambience', function () {
      var keepsake = { facets: [1, 2] }, gusts = 0;
      var r = Contract.checkRandomSignalEquivalence({
        snapshot: function () { return keepsake; },
        observe: function () { return gusts; },
        emit: function () { gusts++; },
        iterations: 50
      });
      ok(r.pass, r.detail);
      eq(r.keepsakeHeld, true); eq(r.ambienceMoved, true);
    });

    t('contract: equivalence fails when a signal touches the keepsake', function () {
      var keepsake = { facets: [] }, gusts = 0;
      var r = Contract.checkRandomSignalEquivalence({
        snapshot: function () { return { facets: keepsake.facets.slice() }; },
        observe: function () { return gusts; },
        emit: function (rand, i) { gusts++; if (i === 17) { keepsake.facets.push('leak'); } },
        iterations: 50
      });
      ok(!r.pass, 'should have failed');
      eq(r.firstDivergence, 17, 'should name the exact signal');
    });

    t('contract: equivalence rejects a trivially-passing adapter', function () {
      // Signals that move nothing at all would otherwise "pass" vacuously.
      var r = Contract.checkRandomSignalEquivalence({
        snapshot: function () { return 1; },
        observe: function () { return 0; },
        emit: function () { /* ignores signals entirely */ },
        iterations: 10
      });
      ok(!r.pass, 'a no-op adapter must not pass');
      ok(/ambience never moved/.test(r.detail), 'should explain why: ' + r.detail);
    });

    t('contract: equivalence is replayable from its seed', function () {
      function run() {
        var seen = [];
        Contract.checkRandomSignalEquivalence({
          snapshot: function () { return 0; },
          emit: function (rand) { seen.push(rand()); },
          iterations: 20, seed: 1234, requireObservableChange: false
        });
        return seen;
      }
      eq(run(), run(), 'same seed must replay identically');
    });

    /* ---- contract: no outcome valence ----------------------------------- */

    t('contract: valence passes when pass and fail move ambience equally', function () {
      var gusts = 0;
      var r = Contract.checkNoOutcomeValence({
        emitOutcome: function () { gusts++; },
        observe: function () { return gusts; },
        reset: function () { gusts = 0; },
        iterations: 20
      });
      ok(r.pass, r.detail);
      eq(r.passDelta, 20); eq(r.failDelta, 20); eq(r.deltasMatch, true);
    });

    t('contract: valence fails when success is rewarded more', function () {
      var glow = 0;
      var r = Contract.checkNoOutcomeValence({
        emitOutcome: function (okFlag) { glow += okFlag ? 2 : 1; },
        observe: function () { return glow; },
        reset: function () { glow = 0; },
        iterations: 10
      });
      ok(!r.pass, 'should have failed');
      eq(r.passDelta, 20); eq(r.failDelta, 10);
      ok(/this is valence/.test(r.detail), r.detail);
    });

    t('contract: valence fails when an outcome moves the keepsake', function () {
      var trophies = [];
      var r = Contract.checkNoOutcomeValence({
        emitOutcome: function (okFlag) { if (okFlag) { trophies.push(1); } },
        snapshot: function () { return trophies.slice(); },
        reset: function () { trophies.length = 0; },
        iterations: 5
      });
      ok(!r.pass, 'should have failed');
      ok(/moved the keepsake/.test(r.detail), r.detail);
    });

    /* ---- contract: absence coalescing ----------------------------------- */

    function coalescingModel(bad) {
      // `bad` injects the specific violation we want to detect.
      var m = { away: false, pending: 0, granted: 0, epoch: 0 };
      return {
        reset: function () { m.away = false; m.pending = 0; m.granted = 0; m.epoch = 0; },
        beginAway: function () {
          if (m.away) { if (bad === 'stack') { m.epoch++; m.pending++; } return; }
          m.away = true; m.epoch++; m.pending = 1;
        },
        duringAway: function () { if (bad === 'backlog') { m.pending++; } },
        endAway: function () {
          if (!m.away) { if (bad === 'bare') { m.granted++; } return; }
          m.away = false; m.granted += m.pending; m.pending = 0;
        },
        measure: function () { return m.granted; }
      };
    }

    t('contract: coalescing passes on a correct model', function () {
      var r = Contract.checkAbsenceCoalescing(coalescingModel(null));
      ok(r.pass, r.detail);
      eq(r.plain, 1); eq(r.saturated, 1); eq(r.stacked, 1);
    });

    t('contract: coalescing detects an event backlog', function () {
      var r = Contract.checkAbsenceCoalescing(
        Object.assign(coalescingModel('backlog'), { burst: 40 }));
      ok(!r.pass, 'should have failed');
      ok(/backlog/.test(r.detail), r.detail);
      eq(r.plain, 1); eq(r.saturated, 41);
    });

    t('contract: coalescing detects stacked away epochs', function () {
      var r = Contract.checkAbsenceCoalescing(coalescingModel('stack'));
      ok(!r.pass, 'should have failed');
      ok(/stacked/.test(r.detail), r.detail);
    });

    t('contract: coalescing detects a bare return granting something', function () {
      var r = Contract.checkAbsenceCoalescing(coalescingModel('bare'));
      ok(!r.pass, 'should have failed');
      ok(/bare return/.test(r.detail), r.detail);
    });

    /* ---- contract: additive-only ---------------------------------------- */

    t('contract: additive passes for a growing count', function () {
      var n = 0;
      var r = Contract.checkAdditiveOnly({
        step: function () { n++; }, measure: function () { return n; }, iterations: 10
      });
      ok(r.pass, r.detail); eq(r.last, 10);
    });

    t('contract: additive passes when nothing changes at all', function () {
      var r = Contract.checkAdditiveOnly({
        step: function () {}, measure: function () { return 3; }, iterations: 5
      });
      ok(r.pass, 'a state that never moves is still additive-only');
    });

    t('contract: additive detects decay', function () {
      var n = 10;
      var r = Contract.checkAdditiveOnly({
        step: function () { n--; }, measure: function () { return n; }, iterations: 5
      });
      ok(!r.pass, 'should have failed');
      eq(r.violation.at, 0);
      ok(/shrank/.test(r.detail), r.detail);
    });

    t('contract: additive preserves array prefixes (no reordering/rewriting)', function () {
      var items = [];
      var good = Contract.checkAdditiveOnly({
        step: function (i) { items.push('f' + i); }, measure: function () { return items.slice(); }, iterations: 6
      });
      ok(good.pass, good.detail);

      var items2 = ['a', 'b'];
      var bad = Contract.checkAdditiveOnly({
        step: function (i) { items2.push('c' + i); if (i === 2) { items2[0] = 'rewritten'; } },
        measure: function () { return items2.slice(); }, iterations: 5
      });
      ok(!bad.pass, 'rewriting an earlier entry is not additive');
      eq(bad.violation.at, 2);
    });

    t('contract: additive detects an expiring entry', function () {
      var items = ['keepsake'];
      var r = Contract.checkAdditiveOnly({
        step: function (i) { if (i === 3) { items.shift(); } else { items.push('x' + i); } },
        measure: function () { return items.slice(); }, iterations: 6
      });
      ok(!r.pass, 'expiry is subtraction');
    });

    /* ---- contract: aggregation ------------------------------------------ */

    t('contract: runAll aggregates and format renders', function () {
      var s = Contract.runAll([
        { name: 'a', pass: true, detail: '' },
        function () { return { name: 'b', pass: true, detail: '' }; },
        function () { throw new Error('boom'); }
      ]);
      eq(s.total, 3); eq(s.passed, 2); eq(s.pass, false);
      eq(s.results[2].name, '(threw)');
      ok(/boom/.test(s.results[2].detail), 'thrower is reported, not swallowed');
      var txt = Contract.format(s);
      ok(/2\/3 contract checks passed/.test(txt), txt);
    });

    t('contract: assert variants throw on failure and return on pass', function () {
      var threw = false;
      try {
        Contract.assertAdditiveOnly({ step: function () {}, measure: (function () { var n = 5; return function () { return n--; }; })(), iterations: 3 });
      } catch (e) { threw = true; }
      ok(threw, 'assert should throw');
      var r = Contract.assertAdditiveOnly({ step: function () {}, measure: function () { return 1; }, iterations: 3 });
      ok(r && r.pass, 'assert should return the result on success');
    });

    /* ---- contract: the real AmbientSource satisfies its own contract ----- */

    t('contract: BloopyAmbient passes equivalence against an inert keepsake', function () {
      var src = new Ambient.AmbientSource();
      var keepsake = { facets: ['a', 'b'] };
      var events = 0;
      src.subscribe(function () { events++; });
      var r = Contract.checkRandomSignalEquivalence({
        snapshot: function () { return keepsake; },
        observe: function () { return events; },
        emit: function (rand) {
          var v = rand();
          if (v < 0.2) { src.startTask(); }
          else if (v < 0.45) { src.completeTask(rand() < 0.5); }
          else if (v < 0.6) { src.requestApproval('x'); }
          else if (v < 0.75) { src.resolveApproval(rand() < 0.5); }
          else if (v < 0.9) { src.setDrafting(rand() < 0.5); }
          else { src.humanInput(); }
        },
        iterations: 150
      });
      ok(r.pass, r.detail);
    });

    t('contract: BloopyAmbient treats task success and failure identically', function () {
      var src = new Ambient.AmbientSource();
      var moods = [];
      src.subscribe(function (e) { if (e.type === 'state.changed') { moods.push(e.state); } });
      var r = Contract.checkNoOutcomeValence({
        emitOutcome: function (okFlag) { src.startTask(); src.completeTask(okFlag); },
        observe: function () { return moods.slice(); },
        reset: function () { moods.length = 0; src.patch({ busy: false, awaitingApproval: false, drafting: false, idleMs: 0 }); },
        iterations: 8
      });
      ok(r.pass, r.detail);
    });

    /* ---- optional: filesystem check (Node only) ------------------------- */
    if (opts.files) {
      t('assetManifest: every referenced file exists on disk', function () {
        var missing = Sprite.assetManifest('stable', '').filter(function (u) {
          return opts.files.indexOf(u) === -1;
        });
        eq(missing, [], 'missing files');
      });
      t('no unreferenced files were copied', function () {
        var m = Sprite.assetManifest('stable', '');
        var extra = opts.files.filter(function (f) { return m.indexOf(f) === -1; });
        eq(extra, [], 'unreferenced files');
      });
    }

    return results;
  }

  var api = { runTests: runTests };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  global.BloopySelfTest = api;

  /* Node entry point */
  if (typeof module === 'object' && module.exports && typeof require === 'function' && require.main === module) {
    var fs = require('fs'), path = require('path');
    var dir = path.join(__dirname, 'assets', 'chatPet');
    var files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(function (f) { return /\.png$/.test(f); }) : [];
    var res = runTests({ files: files });
    var pass = res.filter(function (r) { return r.ok; }).length;
    res.forEach(function (r) {
      console.log((r.ok ? '  ok  ' : '  FAIL') + '  ' + r.name + (r.ok ? '' : '\n          ' + r.err));
    });
    console.log('\n' + pass + '/' + res.length + ' passed' + (files.length ? '  (' + files.length + ' asset files checked)' : ''));
    process.exit(pass === res.length ? 0 : 1);
  }

})(typeof window !== 'undefined' ? window : globalThis);
