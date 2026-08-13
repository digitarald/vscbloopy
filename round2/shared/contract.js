/* =============================================================================
 * contract.js — executable conformance checks for the Round 2 ethic.
 * Classic script. Exposes window.BloopyContract. DOM-free: runs in Node.
 *
 * These are not style guidelines. They are the four properties that separate a
 * companion from a productivity dashboard, expressed as things you can run:
 *
 *   1. RANDOM-SIGNAL EQUIVALENCE  Agent/editor signals may move ambience, but
 *                                 must never move the keepsake.
 *   2. NO OUTCOME VALENCE         A success and a failure must be indistinguish-
 *                                 able to the game. A green build is not
 *                                 prettier than a red one.
 *   3. ABSENCE COALESCING         Any amount of absence collapses to at most one
 *                                 pending thing. No queue, no backlog, no reward
 *                                 for being away longer.
 *   4. ADDITIVE-ONLY             Absence and elapsed time may add. They may
 *                                 never subtract, decay, expire, or reorder.
 *
 * Everything is adapted through callbacks, so a prototype's own shape is never
 * assumed. Nothing here imports the sprite runtime or touches the DOM.
 *
 * Each check returns a plain result object:
 *   { name, pass, detail, ...evidence }
 * `assert*` variants throw on failure. `runAll` aggregates.
 * ========================================================================== */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ utils */

  /**
   * Stable JSON: key order can never change the comparison, so "identical"
   * means identical *content*, not identical construction order.
   */
  function stableStringify(value) {
    var seen = [];
    function walk(v) {
      if (v === null || typeof v !== 'object') {
        return typeof v === 'number' && !isFinite(v) ? JSON.stringify(String(v)) : JSON.stringify(v);
      }
      if (seen.indexOf(v) !== -1) { return '"[circular]"'; }
      seen.push(v);
      var out;
      if (Object.prototype.toString.call(v) === '[object Array]') {
        out = '[' + v.map(walk).join(',') + ']';
      } else {
        var keys = Object.keys(v).sort();
        out = '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + walk(v[k]); }).join(',') + '}';
      }
      seen.pop();
      return out;
    }
    return walk(value);
  }

  function same(a, b) { return stableStringify(a) === stableStringify(b); }

  /** Small deterministic PRNG so a failing run can be replayed exactly. */
  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t = (t + 0x6D2B79F5) >>> 0;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function need(opts, key, where) {
    if (typeof opts[key] !== 'function') {
      throw new TypeError(where + ': `' + key + '` must be a function');
    }
    return opts[key];
  }

  function result(name, pass, detail, extra) {
    var r = { name: name, pass: !!pass, detail: detail || '' };
    if (extra) { for (var k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) { r[k] = extra[k]; } } }
    return r;
  }

  /** Truncate long evidence so a failure message stays readable. */
  function brief(v, n) {
    var s = typeof v === 'string' ? v : stableStringify(v);
    n = n || 220;
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  /* ------------------------------------------------- 1. signal equivalence */

  /**
   * Fire a storm of randomized agent signals and prove the keepsake did not
   * move. Optionally prove the ambience DID move, so the test cannot pass
   * trivially by ignoring signals entirely.
   *
   * @param {object} o
   *   snapshot   {function():any}          REQUIRED. The protected state.
   *   emit       {function(rand,i):any}    REQUIRED. Fire one random signal.
   *                                        Receives a [0,1) PRNG and the index.
   *   observe    {function():any}          Optional. Ambience that SHOULD move.
   *   iterations {number}                  Default 200.
   *   seed       {number}                  Default 0x5EED. Deterministic replay.
   *   requireObservableChange {boolean}    Default true when `observe` is given.
   *   label      {string}                  Name override.
   */
  function checkRandomSignalEquivalence(o) {
    o = o || {};
    var snapshot = need(o, 'snapshot', 'checkRandomSignalEquivalence');
    var emit = need(o, 'emit', 'checkRandomSignalEquivalence');
    var observe = typeof o.observe === 'function' ? o.observe : null;
    var n = o.iterations == null ? 200 : o.iterations;
    var seed = o.seed == null ? 0x5EED : o.seed;
    var requireMove = o.requireObservableChange == null ? !!observe : !!o.requireObservableChange;
    var name = o.label || 'random-signal equivalence';

    var rand = mulberry32(seed);
    var before = snapshot();
    var beforeStr = stableStringify(before);
    var ambBefore = observe ? observe() : undefined;

    var firstDivergence = null;
    for (var i = 0; i < n; i++) {
      emit(rand, i);
      if (firstDivergence === null && stableStringify(snapshot()) !== beforeStr) {
        firstDivergence = i;
      }
    }

    var after = snapshot();
    var ambAfter = observe ? observe() : undefined;
    var keepsakeHeld = stableStringify(after) === beforeStr;
    var ambienceMoved = observe ? !same(ambBefore, ambAfter) : null;

    var pass = keepsakeHeld && (!requireMove || ambienceMoved === true);
    var detail;
    if (!keepsakeHeld) {
      detail = 'keepsake changed at signal #' + firstDivergence +
        ' — before ' + brief(before) + ' after ' + brief(after);
    } else if (requireMove && ambienceMoved !== true) {
      detail = 'keepsake held, but ambience never moved across ' + n +
        ' signals — the check would pass even if signals were ignored entirely; ' +
        'point `observe` at something the signals really drive';
    } else {
      detail = n + ' randomized signals: keepsake identical' +
        (observe ? ', ambience moved' : '');
    }
    return result(name, pass, detail, {
      iterations: n, seed: seed, keepsakeHeld: keepsakeHeld,
      ambienceMoved: ambienceMoved, firstDivergence: firstDivergence
    });
  }

  /* ------------------------------------------------------ 2. outcome valence */

  /**
   * Prove a success and a failure are mechanically indistinguishable: the
   * keepsake ignores both, and whatever ambience they DO move, they move by
   * the same amount.
   *
   * @param {object} o
   *   emitOutcome {function(ok,i):any}  REQUIRED. Fire one outcome, ok=true|false.
   *   snapshot    {function():any}      Optional. Protected state (must not move).
   *   observe     {function():any}      Optional. Ambience (deltas must match).
   *   reset       {function():any}      Optional. Called before each arm.
   *   iterations  {number}              Default 20 per arm.
   *   compare     {function(a,b):bool}  Optional custom equality for observe().
   */
  function checkNoOutcomeValence(o) {
    o = o || {};
    var emitOutcome = need(o, 'emitOutcome', 'checkNoOutcomeValence');
    var snapshot = typeof o.snapshot === 'function' ? o.snapshot : null;
    var observe = typeof o.observe === 'function' ? o.observe : null;
    var reset = typeof o.reset === 'function' ? o.reset : null;
    var n = o.iterations == null ? 20 : o.iterations;
    var eq = typeof o.compare === 'function' ? o.compare : same;
    var name = o.label || 'no outcome valence';

    function arm(ok) {
      if (reset) { reset(); }
      var keepBefore = snapshot ? stableStringify(snapshot()) : null;
      var obsBefore = observe ? observe() : null;
      for (var i = 0; i < n; i++) { emitOutcome(ok, i); }
      return {
        keepHeld: snapshot ? stableStringify(snapshot()) === keepBefore : true,
        obsBefore: obsBefore,
        obsAfter: observe ? observe() : null
      };
    }

    var pass_ = arm(true);
    var fail_ = arm(false);

    // Deltas: numeric when possible, structural otherwise.
    function delta(a, b) {
      if (typeof a === 'number' && typeof b === 'number') { return b - a; }
      return { from: a, to: b };
    }
    var dPass = observe ? delta(pass_.obsBefore, pass_.obsAfter) : null;
    var dFail = observe ? delta(fail_.obsBefore, fail_.obsAfter) : null;

    var keepsakeHeld = pass_.keepHeld && fail_.keepHeld;
    var deltasMatch = observe ? eq(dPass, dFail) : true;
    var pass = keepsakeHeld && deltasMatch;

    var detail;
    if (!keepsakeHeld) {
      detail = 'an outcome moved the keepsake (pass arm held=' + pass_.keepHeld +
        ', fail arm held=' + fail_.keepHeld + ')';
    } else if (!deltasMatch) {
      detail = 'success and failure moved ambience differently — pass Δ ' +
        brief(dPass) + ' vs fail Δ ' + brief(dFail) + ' (this is valence)';
    } else {
      detail = n + ' successes and ' + n + ' failures: indistinguishable' +
        (observe ? ' (both Δ ' + brief(dPass) + ')' : '');
    }
    return result(name, pass, detail, {
      iterations: n, keepsakeHeld: keepsakeHeld,
      passDelta: dPass, failDelta: dFail, deltasMatch: deltasMatch
    });
  }

  /* ---------------------------------------------------- 3. absence coalescing */

  /**
   * Prove that absence collapses. Runs three arms and requires all to agree:
   *
   *   A  one away → return                          (the baseline)
   *   B  one away, `burst` events during, → return  (event count must not matter)
   *   C  `stack` beginAway calls with no return     (epochs must not stack)
   *
   * Also checks that a bare return with no preceding absence is a no-op.
   *
   * @param {object} o
   *   reset      {function():any}   REQUIRED. Fresh state.
   *   beginAway  {function():any}   REQUIRED. Focus leaves.
   *   endAway    {function():any}   REQUIRED. Focus returns.
   *   measure    {function():any}   REQUIRED. The thing that may be granted
   *                                 (pending count, gift count, topology id…).
   *   duringAway {function(i):any}  Optional. One event while away.
   *   burst      {number}           Default 500.
   *   stack      {number}           Default 3.
   */
  function checkAbsenceCoalescing(o) {
    o = o || {};
    var reset = need(o, 'reset', 'checkAbsenceCoalescing');
    var beginAway = need(o, 'beginAway', 'checkAbsenceCoalescing');
    var endAway = need(o, 'endAway', 'checkAbsenceCoalescing');
    var measure = need(o, 'measure', 'checkAbsenceCoalescing');
    var during = typeof o.duringAway === 'function' ? o.duringAway : null;
    var burst = o.burst == null ? 500 : o.burst;
    var stack = o.stack == null ? 3 : o.stack;
    var name = o.label || 'absence coalescing';

    // A — plain absence
    reset(); var baseA = measure();
    beginAway(); endAway();
    var afterA = measure();

    // B — same absence, saturated with events
    reset(); var baseB = measure();
    beginAway();
    if (during) { for (var i = 0; i < burst; i++) { during(i); } }
    endAway();
    var afterB = measure();

    // C — many away signals, one return
    reset(); var baseC = measure();
    for (var k = 0; k < stack; k++) { beginAway(); }
    endAway();
    var afterC = measure();

    // D — bare return, no absence at all
    reset(); var baseD = measure();
    endAway();
    var afterD = measure();

    var eventCountIrrelevant = same(afterA, afterB);
    var awaySignalsIrrelevant = same(afterA, afterC);
    var bareReturnIsNoop = same(baseD, afterD);

    var pass = eventCountIrrelevant && awaySignalsIrrelevant && bareReturnIsNoop;
    var parts = [];
    if (!eventCountIrrelevant) {
      parts.push(burst + ' events during absence changed the outcome (' +
        brief(afterA) + ' vs ' + brief(afterB) + ') — that is a backlog');
    }
    if (!awaySignalsIrrelevant) {
      parts.push(stack + ' away signals stacked (' + brief(afterA) + ' vs ' +
        brief(afterC) + ') — epochs must not accumulate');
    }
    if (!bareReturnIsNoop) {
      parts.push('a bare return with no absence granted something (' +
        brief(baseD) + ' → ' + brief(afterD) + ')');
    }
    return result(name, pass,
      pass ? ('absence collapses: 1 event ≡ ' + burst + ' events ≡ ' + stack +
              ' away signals; bare return is a no-op')
           : parts.join('; '),
      {
        plain: afterA, saturated: afterB, stacked: afterC,
        bareReturn: { before: baseD, after: afterD },
        burst: burst, stack: stack,
        baseline: { A: baseA, B: baseB, C: baseC }
      });
  }

  /* ------------------------------------------------------- 4. additive-only */

  /**
   * Prove that repeated absence (or elapsed time) can only ever add.
   *
   * `measure()` may return:
   *   - a number  → must never decrease
   *   - an array  → earlier entries must be preserved, in order, as a prefix
   *   - anything  → must be deep-equal or grown per `grew`
   *
   * @param {object} o
   *   reset      {function():any}        Optional. Fresh state.
   *   step       {function(i):any}       REQUIRED. One absence / tick / epoch.
   *   measure    {function():any}        REQUIRED.
   *   iterations {number}                Default 25.
   *   grew       {function(prev,next):boolean}  Optional custom "did not shrink".
   */
  function checkAdditiveOnly(o) {
    o = o || {};
    var step = need(o, 'step', 'checkAdditiveOnly');
    var measure = need(o, 'measure', 'checkAdditiveOnly');
    var reset = typeof o.reset === 'function' ? o.reset : null;
    var n = o.iterations == null ? 25 : o.iterations;
    var name = o.label || 'additive-only';
    var grew = typeof o.grew === 'function' ? o.grew : defaultGrew;

    function defaultGrew(prev, next) {
      if (typeof prev === 'number' && typeof next === 'number') { return next >= prev; }
      if (isArr(prev) && isArr(next)) {
        if (next.length < prev.length) { return false; }
        for (var i = 0; i < prev.length; i++) {
          if (!same(prev[i], next[i])) { return false; }   // prefix must survive
        }
        return true;
      }
      return same(prev, next);          // opaque values: unchanged counts as additive
    }
    function isArr(v) { return Object.prototype.toString.call(v) === '[object Array]'; }

    if (reset) { reset(); }
    var history = [measure()];
    var violation = null;
    for (var i = 0; i < n && !violation; i++) {
      step(i);
      var next = measure();
      var prev = history[history.length - 1];
      if (!grew(prev, next)) {
        violation = { at: i, prev: prev, next: next };
      }
      history.push(next);
    }

    var pass = !violation;
    var first = history[0], last = history[history.length - 1];
    return result(name, pass,
      pass ? (n + ' absences: never subtracted, decayed, expired, or reordered (' +
              brief(first) + ' → ' + brief(last) + ')')
           : ('state shrank or was rewritten at step ' + violation.at + ': ' +
              brief(violation.prev) + ' → ' + brief(violation.next)),
      { iterations: n, first: first, last: last, violation: violation });
  }

  /* ----------------------------------------------------------- aggregation */

  /**
   * Run a set of checks and summarize.
   * @param {Array<object|function>} checks  result objects or thunks returning one
   * @returns {{pass:boolean, passed:number, total:number, results:Array}}
   */
  function runAll(checks) {
    var results = (checks || []).map(function (c) {
      if (typeof c === 'function') {
        try { return c(); }
        catch (e) { return result('(threw)', false, e && e.message ? e.message : String(e)); }
      }
      return c;
    });
    var passed = results.filter(function (r) { return r && r.pass; }).length;
    return { pass: passed === results.length, passed: passed, total: results.length, results: results };
  }

  /** Human-readable report. Pass a writer (default: build a string). */
  function format(summary) {
    var lines = (summary.results || []).map(function (r) {
      return (r.pass ? '  ok    ' : '  FAIL  ') + r.name + (r.detail ? '\n          ' + r.detail : '');
    });
    lines.push('');
    lines.push('  ' + summary.passed + '/' + summary.total + ' contract checks passed');
    return lines.join('\n');
  }

  /** Throwing variants, for use inside an existing test runner. */
  function makeAssert(fn, label) {
    return function (o) {
      var r = fn(o);
      if (!r.pass) { throw new Error((o && o.label) || label || r.name + ': ' + r.detail); }
      return r;
    };
  }

  var BloopyContract = {
    VERSION: VERSION,

    checkRandomSignalEquivalence: checkRandomSignalEquivalence,
    checkNoOutcomeValence: checkNoOutcomeValence,
    checkAbsenceCoalescing: checkAbsenceCoalescing,
    checkAdditiveOnly: checkAdditiveOnly,

    assertRandomSignalEquivalence: makeAssert(checkRandomSignalEquivalence),
    assertNoOutcomeValence: makeAssert(checkNoOutcomeValence),
    assertAbsenceCoalescing: makeAssert(checkAbsenceCoalescing),
    assertAdditiveOnly: makeAssert(checkAdditiveOnly),

    runAll: runAll,
    format: format,

    /** Exposed because they are useful when writing adapters. */
    stableStringify: stableStringify,
    same: same,
    mulberry32: mulberry32
  };

  if (typeof module === 'object' && module.exports) { module.exports = BloopyContract; }
  global.BloopyContract = BloopyContract;

})(typeof window !== 'undefined' ? window : globalThis);
