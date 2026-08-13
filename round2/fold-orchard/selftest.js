(function (root, factory) {
  'use strict';
  var rules = root.FoldOrchardRules;
  if (!rules && typeof require === 'function') { rules = require('./rules.js'); }
  var api = factory(rules);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.FoldOrchardSelfTest = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R) {
  'use strict';

  function run() {
    var results = [];
    function test(name, fn) {
      try {
        fn();
        results.push({ name: name, ok: true });
      } catch (error) {
        results.push({ name: name, ok: false, error: error.message || String(error) });
      }
    }
    function equal(actual, expected, message) {
      var a = JSON.stringify(actual);
      var e = JSON.stringify(expected);
      if (a !== e) { throw new Error((message || 'mismatch') + ': got ' + a + ', expected ' + e); }
    }
    function ok(value, message) {
      if (!value) { throw new Error(message || 'expected truthy value'); }
    }

    test('magnetic widths expose exactly three ordered creases', function () {
      equal(R.MAGNETS, [0.32, 0.52, 0.74]);
    });
    test('magnetic width snaps inside radius', function () {
      var result = R.magneticWidth(0.335);
      equal([result.locked, result.index, result.ratio], [true, 0, 0.32]);
    });
    test('magnetic width remains continuous outside radius', function () {
      var result = R.magneticWidth(0.42);
      equal(result.locked, false);
      equal(result.ratio, 0.42);
    });
    test('magnetic width clamps unsafe extremes', function () {
      equal(R.magneticWidth(-4).raw, 0.24);
      equal(R.magneticWidth(4).raw, 0.8);
    });
    test('keyboard Home and End traverse every intermediate crease', function () {
      equal(R.magnetPath(2, 0), [1, 0]);
      equal(R.magnetPath(0, 2), [1, 2]);
      equal(R.magnetPath(1, 1), []);
    });

    test('away entry queues one neutral topology', function () {
      var model = R.beginAway(R.createTopology(71, 0));
      ok(model.away);
      ok(model.pending !== null);
      ok(model.pending !== model.current);
    });
    test('unlimited away events coalesce without changing selection', function () {
      var model = R.beginAway(R.createTopology(71, 0));
      var selected = model.pending;
      for (var i = 0; i < 1000; i++) { model = R.noteAwayPhase(model); }
      equal(model.pending, selected);
      equal(model.coalesced, 1000);
    });
    test('focused task phases cannot alter topology', function () {
      var model = R.createTopology(71, 2);
      var after = R.noteAwayPhase(model);
      equal(after, model);
    });
    test('return applies once and clears pending shift', function () {
      var away = R.beginAway(R.createTopology(71, 0));
      var selected = away.pending;
      var returned = R.returnFocus(away);
      equal([returned.away, returned.pending, returned.current, returned.shifted], [false, null, selected, true]);
    });
    test('coalesced event count resets for each away epoch', function () {
      var model = R.beginAway(R.createTopology(91, 0));
      model = R.noteAwayPhase(R.noteAwayPhase(model));
      equal(model.coalesced, 2);
      model = R.returnFocus(model);
      model = R.beginAway(model);
      equal(model.coalesced, 0);
    });

    test('route state table follows inspect, fall, splat, cool sequence', function () {
      var state = R.routeTransition('rest', 'grab');
      state = R.routeTransition(state, 'magnet');
      state = R.routeTransition(state, 'move');
      state = R.routeTransition(state, 'releaseReady');
      state = R.routeTransition(state, 'land');
      state = R.routeTransition(state, 'recover');
      state = R.routeTransition(state, 'settle');
      equal(state, 'rest');
    });
    test('fold becomes ready only after all three widths', function () {
      var fold = R.startFold(2);
      fold = R.visitMagnet(fold, 1);
      equal(fold.ready, false);
      fold = R.resumeFold(fold);
      fold = R.visitMagnet(fold, 0);
      equal([fold.ready, fold.visited.sort()], [true, [0, 1, 2]]);
    });
    test('ready release commits into falling state', function () {
      var fold = R.visitMagnet(R.visitMagnet(R.startFold(2), 1), 0);
      var released = R.releaseFold(fold);
      equal([released.committed, released.routeState], [true, 'falling']);
    });
    test('early release safely unfolds', function () {
      var fold = R.visitMagnet(R.startFold(2), 1);
      var released = R.releaseFold(fold);
      equal([released.committed, released.routeState, released.currentIndex], [false, 'rest', 2]);
    });

    test('artifact specification is deterministic', function () {
      var a = R.artifactSpec(20260808, 1, [2, 1, 0]);
      var b = R.artifactSpec(20260808, 1, [2, 1, 0]);
      equal(a, b);
    });
    test('artifact always contains all three width layers', function () {
      var artifact = R.artifactSpec(20260808, 2, [0, 1, 2]);
      equal(artifact.layers.map(function (layer) { return layer.ratio; }), R.MAGNETS);
      equal(artifact.layers.length, 3);
    });
    test('topology and route alter artifact identity', function () {
      var a = R.artifactSpec(20260808, 0, [2, 1, 0]);
      var b = R.artifactSpec(20260808, 1, [2, 1, 0]);
      var c = R.artifactSpec(20260808, 0, [0, 1, 2]);
      ok(a.code !== b.code);
      ok(a.code !== c.code);
    });
    test('artifact pet mark is warm, deterministic, and order-derived only', function () {
      var a = R.artifactSpec(3, 0, [2, 1, 0]);
      var b = R.artifactSpec(999, 2, [2, 1, 0]);
      var c = R.artifactSpec(3, 0, [0, 1, 2]);
      equal(a.petMark, b.petMark);
      ok(/^BLOOPY’S /.test(a.petMark.name));
      ok(a.petMark.name !== c.petMark.name || a.petMark.notch !== c.petMark.notch);
    });

    test('absolute commit clock owns fall, splat, cool, and completion', function () {
      var t = R.COMMIT_TIMELINE;
      equal(R.commitAt(1000, 1000).stage, 'falling');
      equal(R.commitAt(1000, 1000 + t.fallEnd).stage, 'splat');
      equal(R.commitAt(1000, 1000 + t.splatEnd).stage, 'cool');
      equal(R.commitAt(1000, 1000 + t.complete), {
        elapsed: t.complete, stage: 'complete', complete: true, progress: 1, fallProgress: 1
      });
    });
    test('large hidden-time jump reconciles directly to complete', function () {
      var sample = R.commitAt(200, 200 + R.COMMIT_TIMELINE.complete + 60000);
      equal([sample.stage, sample.complete, sample.progress], ['complete', true, 1]);
    });
    test('visibility debounce ignores short hides and accepts sustained hides', function () {
      equal(R.hideCounts(649, 650), false);
      equal(R.hideCounts(650, 650), true);
      equal(R.hideCounts(60000, 650), true);
    });
    test('pet geometry helper always emits whole CSS pixels', function () {
      equal(R.wholePixelPoint(12.49, -7.6), { x: 12, y: -8 });
      ok(R.isIntegerScale(1) && R.isIntegerScale(3));
      ok(!R.isIntegerScale(1.5) && !R.isIntegerScale(0));
    });

    test('interruption preserves prior artifact and resets transient route', function () {
      var prior = R.artifactSpec(3, 0, [2, 1, 0]);
      var fold = R.visitMagnet(R.startFold(2, prior), 1);
      var interrupted = R.interruptFold(fold);
      equal(interrupted.artifact, prior);
      equal([interrupted.routeState, interrupted.ready, interrupted.committed, interrupted.currentIndex], ['rest', false, false, 2]);
      equal(interrupted.visited, []);
    });
    test('invalid route event cannot corrupt state', function () {
      equal(R.routeTransition('falling', 'cancel'), 'falling');
      equal(R.routeTransition('rest', 'releaseReady'), 'rest');
    });

    var passed = results.filter(function (result) { return result.ok; }).length;
    return {
      passed: passed,
      total: results.length,
      ok: passed === results.length,
      results: results
    };
  }

  function render(result) {
    if (typeof document === 'undefined') { return; }
    var target = document.getElementById('selftestSummary');
    if (!target) { return; }
    target.textContent = 'SELFTEST: ' + result.passed + '/' + result.total + (result.ok ? ' PASS' : ' FAIL');
    target.classList.toggle('is-pass', result.ok);
    target.classList.toggle('is-fail', !result.ok);
    if (!result.ok) {
      target.title = result.results.filter(function (item) { return !item.ok; }).map(function (item) {
        return item.name + ': ' + item.error;
      }).join('\n');
    }
  }

  function runBrowser(hooks) {
      var base = run();
      var extra = [];
      function test(name, fn) {
        try { fn(); extra.push({ name: name, ok: true }); }
        catch (error) { extra.push({ name: name, ok: false, error: error.message || String(error) }); }
      }
      function ok(value, message) { if (!value) { throw new Error(message || 'expected truthy value'); } }
      function integerCss(value) { return /^-?\d+px$/.test(String(value || '')); }

      test('browser: machine and playable divider begin in the first viewport', function () {
        var machineRect = hooks.machine.getBoundingClientRect();
        var dividerRect = hooks.divider.getBoundingClientRect();
        var viewportH = Math.max(document.documentElement.clientHeight, window.innerHeight || 0);
        if (!viewportH && window.screen) { viewportH = window.screen.height; }
        ok(machineRect.top < viewportH * 0.35, 'machine begins too low: ' + machineRect.top);
        ok(dividerRect.top < viewportH && dividerRect.bottom > 0, 'divider is outside first viewport');
      });
      test('browser: pet uses integer scale and whole-pixel anchor positions', function () {
        ok(R.isIntegerScale(hooks.pet.scale), 'non-integer scale ' + hooks.pet.scale);
        ok(integerCss(hooks.anchor.style.left), 'left is not whole-pixel CSS: ' + hooks.anchor.style.left);
        ok(integerCss(hooks.anchor.style.top), 'top is not whole-pixel CSS: ' + hooks.anchor.style.top);
      });
      test('browser: shared pet is not transformed, tinted, or smoothed', function () {
        var style = getComputedStyle(hooks.pet.element);
        ok(style.transform === 'none', 'pet transform: ' + style.transform);
        ok(style.filter === 'none', 'pet filter: ' + style.filter);
        var active = hooks.pet.body && hooks.pet.body.active;
        ok(active && active.ctx && active.ctx.imageSmoothingEnabled === false, 'pet canvas smoothing is enabled');
      });
      test('browser: tracking vocabulary remains exactly idle/rendering/clapping', function () {
        var tracked = Object.keys(window.BloopySprite.STATES).filter(function (name) {
          return window.BloopySprite.STATES[name].track;
        }).sort();
        ok(JSON.stringify(tracked) === JSON.stringify(['clapping', 'idle', 'rendering']), 'tracking set changed');
      });
      test('browser: shared runtime and assets are referenced outside prototype', function () {
        var css = document.querySelector('link[href="../shared/pet-sprite.css"]');
        ok(!!css, 'shared pet stylesheet missing');
        ok(hooks.pet.assetPath === '../shared/assets/chatPet/', 'pet asset path copied or changed');
      });
      test('browser: motion=reduced reaches both app and shared pet runtime', function () {
        if (hooks.motionQuery === 'reduced') {
          ok(hooks.state().motion === 'reduced', 'app motion not reduced');
          ok(hooks.pet.isReducedMotion(), 'pet motion not reduced');
        }
      });
      test('browser: current layout has no horizontal overflow', function () {
        var viewportW = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
        if (!viewportW && window.screen) { viewportW = window.screen.width; }
        ok(document.documentElement.scrollWidth <= viewportW, 'horizontal overflow');
      });
      test('browser: Home then Enter traverses all creases and begins commit', function () {
        hooks.reset();
        hooks.divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
        var ready = hooks.state();
        ok(ready.fold && ready.fold.ready, 'Home did not cross all creases');
        ok(JSON.stringify(ready.fold.order) === JSON.stringify([2, 1, 0]), 'wrong Home route');
        hooks.divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        var committing = hooks.state();
        ok(!!committing.pendingArtifact, 'Enter did not begin artifact commit');
        ok(committing.commit && committing.commit.stage === 'falling', 'commit clock did not start');
      });
      test('browser: away plus replaced pet cannot soft-lock pending artifact', function () {
        hooks.simulateAway({ phases: 5, return: false, replacePetState: 'sleep' });
        var interrupted = hooks.state();
        ok(interrupted.commit && interrupted.pet.state === interrupted.commit.stage,
          'commit did not reassert pet state after replacement');
        hooks.advanceCommit(R.COMMIT_TIMELINE.complete + 1);
        var landed = hooks.state();
        ok(landed.artifact && !landed.pendingArtifact && !landed.commit, 'artifact remained pending');
        ok(landed.topology.away && landed.pet.state === 'sleep', 'deferred sleep was not applied after landing');
        hooks.simulateAway({ phases: 0, return: true });
        hooks.reset();
      });

      var results = base.results.concat(extra);
      var passed = results.filter(function (result) { return result.ok; }).length;
      var combined = { passed: passed, total: results.length, ok: passed === results.length, results: results };
      render(combined);
    return combined;
  }

  var current = run();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { render(current); });
    } else {
      render(current);
    }
  }

  if (typeof module === 'object' && module.exports && typeof require === 'function' && require.main === module) {
    current.results.forEach(function (result) {
      console.log((result.ok ? 'PASS ' : 'FAIL ') + result.name + (result.error ? ' — ' + result.error : ''));
    });
    console.log('\n' + current.passed + '/' + current.total + ' tests passed');
    if (!current.ok) { process.exitCode = 1; }
  }

  return { run: run, runBrowser: runBrowser, current: current };
});
