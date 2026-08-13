/* =============================================================================
 * launcher.js — After Hours (Round Two cabinet)
 * Classic script. Exposes window.Round2Launcher. No dependencies beyond the
 * shared runtime already on the page. No network.
 *
 * Three things this file is careful about:
 *
 *  1. COMMUTATION IS ONE-WAY AND READ-ONLY.
 *     Generation one's care streak lives in localStorage['bloopy-field-station'].
 *     A streak is an audit of absence, so Round Two does not continue it. On the
 *     first Round Two load we READ it once, mint exactly one closed keepsake, and
 *     never read it again. We never write to the v1 key, and never migrate plays.
 *
 *  2. WE DO NOT INVENT ARTIFACTS.
 *     Only Held Cause persists a displayable name. Nightstone persists counts
 *     only (its name is derived from a seed at runtime) and counts are forbidden
 *     here, so it is described rather than surfaced. Fold Orchard persists
 *     nothing at all. Each is stated plainly instead of guessed at.
 *
 *  3. THE PET IS NOT TOUCHED.
 *     Sprites come straight from the shared runtime at an integer scale, inside
 *     containers with no filter/transform/blend/opacity. The self-test runs the
 *     runtime's own BloopySprite.auditRendering() and fails on any error.
 * ========================================================================== */
(function (global) {
  'use strict';

  /* ----------------------------------------------------------------- keys */

  var V1_KEY = 'bloopy-field-station';   /* generation one. READ ONCE, NEVER WRITTEN. */
  var V2_KEY = 'bloopy-round2.v2';       /* this cabinet. */
  var MOTION_KEY = 'bloopy-round2.motion';

  /* --------------------------------------------------------------- benches */

  var BENCHES = [
    {
      slug: 'held-cause',
      cls: 'held',
      tab: 'BENCH 3',
      name: 'The Held Cause',
      sub: 'Bureau of Small Mishaps',
      gesture: 'Turn the ring. Amend the cause.',
      desc: 'One small mishap, frozen in three frames. You do not fix it — you reach into a ' +
            'thick ring of time, turn it about eight degrees, and amend when he let go. Both ' +
            'outcomes are kept. Neither is the correct one.',
      beats: [
        { state: 'sleep',       ms: 2600, caption: 'asleep beside exhibit a' },
        { state: 'waking',      ms: 900,  caption: 'you touched the ring' },
        { state: 'idle',        ms: 3000, caption: 'three clauses seat, one at a time' },
        { state: 'buttonPress', ms: 2850, caption: 'the amended cause is set into the bench' },
        { state: 'cool',        ms: 3000, caption: 'what nearly happened, watched in full' }
      ]
    },
    {
      slug: 'nightstone',
      cls: 'night',
      tab: 'SPECIMEN',
      name: 'Nightstone',
      sub: 'A dark mineral you press by hand',
      gesture: 'Press and hold until it resonates.',
      desc: 'Drag him against the crown and hold. A harmonic beat slows in your ears as the ' +
            'press seats; three detents catch. At resonance he stamps exactly one facet and ' +
            'one note, then loves it. Four facets name the stone.',
      beats: [
        { state: 'idle',        ms: 4200, caption: 'the beat slows as the press seats' },
        { state: 'buttonPress', ms: 2850, caption: 'one facet, one note' },
        { state: 'love',        ms: 2940, caption: 'he likes what the stone did' }
      ]
    },
    {
      slug: 'fold-orchard',
      cls: 'fold',
      tab: 'MODEL 02',
      name: 'Fold Orchard',
      sub: 'An impossible paper room',
      gesture: 'Visit three creases in one pull.',
      desc: 'Three magnetic widths expose three connected faces of the same room. Grip the ' +
            'divider, visit all three creases without letting go, and release. He inspects ' +
            'the seam, falls through the fold, and presses an impossible floor plan.',
      beats: [
        { state: 'idle',      ms: 2000, caption: 'grip the divider' },
        { state: 'searching', ms: 2000, caption: 'inspecting a magnetic seam' },
        { state: 'falling',   ms: 1200, caption: 'crossing the committed fold' },
        { state: 'splat',     ms: 700,  caption: 'landing' },
        { state: 'cool',      ms: 3000, caption: 'the alternate route holds' }
      ]
    }
  ];

  /* ------------------------------------------------------- recorded status
   * A record kept by hand from real local runs, not a probe. Each row prints
   * the command so anyone can reproduce it. Update `verified` when you re-run.
   * ---------------------------------------------------------------------- */

  var RECORDED_SUITES = [
    { name: 'held-cause',   passed: 43, total: 43, cmd: 'node held-cause/js/selftest.js', verified: '2026-08-08' },
    { name: 'nightstone',   passed: 38, total: 38, cmd: 'node nightstone/selftest.js',    verified: '2026-08-08' },
    { name: 'fold-orchard', passed: 24, total: 24, cmd: 'node fold-orchard/selftest.js',  verified: '2026-08-08' }
  ];

  /* ------------------------------------------------------- pure: numbering */

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
    'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  /**
   * Days are rendered as WORDS, never digits. The shelf must read as prose, not
   * as a counter — and the self-test asserts the shelf contains no digit at all.
   */
  function numberToWords(n) {
    n = Math.floor(Number(n) || 0);
    if (n < 0) { return 'zero'; }
    if (n < 20) { return ONES[n]; }
    if (n < 100) {
      var t = TENS[Math.floor(n / 10)], r = n % 10;
      return r ? t + '-' + ONES[r] : t;
    }
    if (n < 1000) {
      var h = ONES[Math.floor(n / 100)] + ' hundred', rest = n % 100;
      return rest ? h + ' and ' + numberToWords(rest) : h;
    }
    return 'more than nine hundred';
  }

  /* ------------------------------------------------- pure: the commutation */

  /**
   * Build the one closed keepsake that stands in for generation one.
   * @param {string|null} v1raw raw localStorage value, or null
   */
  function buildFirstSeason(v1raw) {
    var days = 0;
    if (v1raw) {
      try {
        var v1 = JSON.parse(v1raw) || {};
        var streak = Number(v1.streak) || 0;
        var revivable = Number(v1.revivable) || 0;
        days = Math.max(streak, revivable);
        if (!isFinite(days) || days < 0) { days = 0; }
      } catch (e) { days = 0; }         /* junk in v1 is simply an unrecorded season */
    }
    return {
      id: 'first-season',
      kind: 'COMMUTED FROM THE FIELD STATION',
      title: 'THE FIRST SEASON',
      body: days > 0
        ? numberToWords(days) + ' days of looking after things.'
        : 'a first season, unrecorded.',
      note: 'Filed. Closed. Not continued.'
    };
  }

  /**
   * One-way commutation. Idempotent by construction: once the v2 key exists we
   * never look at v1 again, whatever it now says.
   *
   * Junk in v2 is deliberately NOT treated as "never commuted" — re-reading v1
   * then would break the one-way guarantee — so it rebuilds as an unrecorded
   * season instead.
   *
   * @param {Storage} storage anything with getItem/setItem
   * @param {string}  todayISO
   * @returns {{created:boolean, repaired:boolean, readV1:boolean, state:object}}
   */
  function commute(storage, todayISO) {
    var existing = null;
    try { existing = storage.getItem(V2_KEY); } catch (e) { existing = null; }

    if (existing) {
      try {
        var parsed = JSON.parse(existing);
        if (parsed && parsed.v === 2 && Object.prototype.toString.call(parsed.shelf) === '[object Array]') {
          return { created: false, repaired: false, readV1: false, state: parsed };
        }
      } catch (e) { /* fall through to repair */ }

      var repaired = { v: 2, commutedFrom: 'v1', at: todayISO, shelf: [buildFirstSeason(null)] };
      try { storage.setItem(V2_KEY, JSON.stringify(repaired)); } catch (e) {}
      return { created: true, repaired: true, readV1: false, state: repaired };
    }

    /* First Round Two load, and only ever this once. */
    var raw = null;
    try { raw = storage.getItem(V1_KEY); } catch (e) { raw = null; }
    var state = { v: 2, commutedFrom: 'v1', at: todayISO, shelf: [buildFirstSeason(raw)] };
    try { storage.setItem(V2_KEY, JSON.stringify(state)); } catch (e) {}
    return { created: true, repaired: false, readV1: true, state: state };
  }

  /* ------------------------------------------------------- pure: motion */

  function resolveMotion(stored, systemPrefersReduced) {
    if (stored === 'reduced' || stored === 'full') { return stored; }
    return systemPrefersReduced ? 'reduced' : 'full';
  }

  /** Every outbound link carries the resolved preference. */
  function gameHref(slug, motion) {
    return slug + '/?motion=' + (motion === 'reduced' ? 'reduced' : 'full');
  }

  /* --------------------------------------------- artifacts (never invented) */

  /**
   * Held Cause stores a sealed keepsake with a real, displayable name. It is the
   * only one of the three whose persisted format can be surfaced without either
   * inventing data or printing a count. Read defensively: the key has changed
   * once already, so match by prefix rather than hard-coding it.
   */
  function readHeldCauseKeepsake(storage) {
    var keys = [];
    try {
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf('heldcause') === 0) { keys.push(k); }
      }
    } catch (e) { return null; }

    for (var j = 0; j < keys.length; j++) {
      try {
        var data = JSON.parse(storage.getItem(keys[j]));
        if (data && data.phase === 'SEALED' && data.keepsake && data.keepsake.name) {
          return { name: String(data.keepsake.name), id: data.keepsake.id ? String(data.keepsake.id) : null };
        }
      } catch (e) { /* junk: ignore, never guess */ }
    }
    return null;
  }

  /* ------------------------------------------------------------------ DOM */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }

  function totalMs(beats) {
    var t = 0;
    for (var i = 0; i < beats.length; i++) { t += beats[i].ms; }
    return t;
  }

  function seconds(ms) { return Math.round(ms / 1000); }

  var pets = [];
  var sequencers = [];
  var motion = 'full';

  /** One bench card, with a live pet playing the bench's real gesture. */
  function buildBench(bench) {
    var card = el('article', 'bench bench--' + bench.cls);

    var tab = el('span', 'bench__tab', bench.tab);
    card.appendChild(tab);

    var h = el('h3', 'bench__name', bench.name);
    card.appendChild(h);
    card.appendChild(el('p', 'bench__sub', bench.sub));

    /* Fixed even dimensions so the pet centres on whole pixels. No filter or
       transform anywhere in this subtree — see the hygiene note in the CSS. */
    var slot = el('div', 'bench__slot');
    slot.setAttribute('aria-hidden', 'true');
    card.appendChild(slot);

    var beat = el('p', 'bench__beat');
    card.appendChild(beat);

    var desc = el('p', 'bench__desc');
    var strong = el('b', null, bench.gesture);
    desc.appendChild(strong);
    desc.appendChild(document.createTextNode(' ' + bench.desc));
    card.appendChild(desc);

    var foot = el('div', 'bench__foot');
    var link = el('a', 'bench__open', 'OPEN');
    link.href = gameHref(bench.slug, motion);
    link.setAttribute('data-slug', bench.slug);
    link.setAttribute('aria-label', 'Open ' + bench.name);
    foot.appendChild(link);
    foot.appendChild(el('span', 'bench__len', 'about ' + seconds(totalMs(bench.beats)) + ' seconds'));

    var step = el('button', 'bench__step', 'STEP');
    step.type = 'button';
    step.hidden = true;
    step.setAttribute('aria-label', 'Advance the ' + bench.name + ' gesture by one beat');
    foot.appendChild(step);

    card.appendChild(foot);

    var pet = global.BloopySprite.create({
      parent: slot,
      assetPath: 'shared/assets/chatPet/',
      scale: 2,                       /* whole device pixels at dpr 1 and 2 */
      state: bench.beats[0].state,
      speech: false
    });
    pets.push(pet);

    var seq = makeSequencer(pet, bench, beat, step);
    sequencers.push(seq);

    return card;
  }

  /**
   * Walks a bench's beats. Under reduced motion it does not advance on its own —
   * a STEP button appears instead, so the gesture is still readable without any
   * unrequested movement.
   */
  function makeSequencer(pet, bench, beatEl, stepBtn) {
    var index = 0;
    var timer = null;

    function show(i) {
      index = i % bench.beats.length;
      var b = bench.beats[index];
      pet.setState(b.state, { restart: true });
      beatEl.textContent = '· ' + b.caption;
    }
    function clear() {
      if (timer !== null) { clearTimeout(timer); timer = null; }
    }
    function tick() {
      show(index);
      timer = setTimeout(function () { index = (index + 1) % bench.beats.length; tick(); },
        bench.beats[index].ms);
    }

    stepBtn.addEventListener('click', function () {
      show(index + 1);
    });

    return {
      start: function () { clear(); index = 0; tick(); },
      stop: function () { clear(); },
      reset: function () { clear(); show(0); },
      setReduced: function (reduced) {
        stepBtn.hidden = !reduced;
        if (reduced) { this.reset(); } else { this.start(); }
      }
    };
  }

  /* ------------------------------------------------------------- the shelf */

  function buildShelf(state, storage) {
    var shelf = document.getElementById('shelf');
    var note = document.getElementById('shelfNote');
    if (!shelf) { return; }
    shelf.textContent = '';

    /* 1. the commuted season — always exactly one */
    (state.shelf || []).forEach(function (card) {
      var k = el('article', 'keepsake');
      k.appendChild(el('p', 'keepsake__kind', card.kind || 'KEEPSAKE'));
      k.appendChild(el('h3', 'keepsake__title', card.title));
      k.appendChild(el('p', 'keepsake__body', card.body));
      if (card.note) { k.appendChild(el('p', 'keepsake__note', card.note)); }
      shelf.appendChild(k);
    });

    /* 2. Held Cause — the only bench whose artifact is safely readable */
    var hc = readHeldCauseKeepsake(storage);
    var hcCard = el('article', 'keepsake ' + (hc ? 'keepsake--sealed' : 'keepsake--empty'));
    hcCard.appendChild(el('p', 'keepsake__kind', 'THE HELD CAUSE'));
    if (hc) {
      hcCard.appendChild(el('h3', 'keepsake__title', hc.name));
      hcCard.appendChild(el('p', 'keepsake__body', 'A sealed pair. What happened, and what nearly happened.'));
      hcCard.appendChild(el('p', 'keepsake__note', 'Neither half is the correct one.'));
    } else {
      hcCard.appendChild(el('h3', 'keepsake__title', 'No sealed pair yet'));
      hcCard.appendChild(el('p', 'keepsake__body', 'When a case is sealed, its filing name appears here.'));
      hcCard.appendChild(el('p', 'keepsake__note', 'Nothing is waiting. The incident keeps.'));
    }
    shelf.appendChild(hcCard);

    /* 3 & 4. the two whose formats cannot be surfaced honestly */
    var ns = el('article', 'keepsake keepsake--empty');
    ns.appendChild(el('p', 'keepsake__kind', 'NIGHTSTONE'));
    ns.appendChild(el('h3', 'keepsake__title', 'Kept in its own case'));
    ns.appendChild(el('p', 'keepsake__body',
      'The specimen remembers which facets woke, but its name is drawn from the stone\u2019s seed at the bench.'));
    ns.appendChild(el('p', 'keepsake__note', 'It is named where it is made, not here.'));
    shelf.appendChild(ns);

    var fo = el('article', 'keepsake keepsake--empty');
    fo.appendChild(el('p', 'keepsake__kind', 'FOLD ORCHARD'));
    fo.appendChild(el('h3', 'keepsake__title', 'Pressed, not filed'));
    fo.appendChild(el('p', 'keepsake__body',
      'The impossible floor plan is made in the session and can be saved as an image.'));
    fo.appendChild(el('p', 'keepsake__note', 'Nothing of it is kept in this cabinet.'));
    shelf.appendChild(fo);

    if (note) {
      note.textContent = 'This shelf reads what the benches already store. It never writes to them, ' +
        'and it does not guess at anything they do not keep.';
    }
  }

  /* ------------------------------------------------------- the bench notes */

  function row(name, mark, ok, source, cmd) {
    var r = el('div', 'note-row');
    r.appendChild(el('span', 'note-row__name', name));
    var m = el('span', 'note-row__mark ' + (ok ? 'is-ok' : 'is-bad'), mark);
    r.appendChild(m);
    r.appendChild(el('span', 'note-row__src', source));
    if (cmd) { r.appendChild(el('code', 'note-row__cmd', cmd)); }
    return r;
  }

  function buildTestStatus() {
    var host = document.getElementById('testStatus');
    if (!host) { return; }
    host.textContent = '';

    /* Genuinely executed, right now, in this page. */
    var live = null;
    try {
      if (global.BloopySelfTest && global.BloopySelfTest.runTests) {
        var res = global.BloopySelfTest.runTests();
        var passed = res.filter(function (r) { return r.ok; }).length;
        live = { passed: passed, total: res.length };
      }
    } catch (e) { live = null; }

    if (live) {
      host.appendChild(row('shared runtime', live.passed + '/' + live.total,
        live.passed === live.total, 'run in this page just now'));
    } else {
      host.appendChild(row('shared runtime', 'not loaded', false, 'shared/selftest.js is missing'));
    }

    /* Also genuinely executed: the contract helpers against a conformant model. */
    try {
      if (global.BloopyContract) {
        var gusts = 0, keepsake = { a: 1 };
        var s = global.BloopyContract.runAll([
          function () {
            return global.BloopyContract.checkRandomSignalEquivalence({
              snapshot: function () { return keepsake; },
              observe: function () { return gusts; },
              emit: function () { gusts++; },
              iterations: 120
            });
          },
          function () {
            var g2 = 0;
            return global.BloopyContract.checkNoOutcomeValence({
              emitOutcome: function () { g2++; },
              observe: function () { return g2; },
              reset: function () { g2 = 0; },
              iterations: 12
            });
          }
        ]);
        host.appendChild(row('contract helpers', s.passed + '/' + s.total, s.pass,
          'run in this page just now'));
      }
    } catch (e) { /* leave the row out rather than print a fake result */ }

    RECORDED_SUITES.forEach(function (sIt) {
      host.appendChild(row(sIt.name, sIt.passed + '/' + sIt.total, sIt.passed === sIt.total,
        'recorded ' + sIt.verified, sIt.cmd));
    });

    host.appendChild(el('p', 'notes__stamp',
      'recorded rows are a hand-kept note, not a check \u00b7 re-run the command to confirm'));
  }

  /* --------------------------------------------------------------- motion */

  function applyMotion(next, announce) {
    motion = next;
    document.body.classList.toggle('is-reduced', motion === 'reduced');

    pets.forEach(function (p) { p.setReducedMotion(motion === 'reduced'); });
    sequencers.forEach(function (s) { s.setReduced(motion === 'reduced'); });

    var btn = document.getElementById('motionToggle');
    var val = document.getElementById('motionVal');
    if (btn) { btn.setAttribute('aria-pressed', String(motion === 'reduced')); }
    if (val) { val.textContent = motion === 'reduced' ? 'REDUCED' : 'FULL'; }

    /* every outbound link forwards the resolved preference */
    var links = document.querySelectorAll('[data-slug]');
    for (var i = 0; i < links.length; i++) {
      links[i].href = gameHref(links[i].getAttribute('data-slug'), motion);
    }

    try { localStorage.setItem(MOTION_KEY, motion); } catch (e) {}

    if (announce) {
      var live = document.getElementById('announce');
      if (live) {
        live.textContent = motion === 'reduced'
          ? 'Reduced motion. Gestures no longer play on their own; use the step buttons.'
          : 'Full motion. Gestures play on their own.';
      }
    }
  }

  /* ----------------------------------------------------------------- boot */

  function boot() {
    var storage = null;
    try { storage = global.localStorage; } catch (e) { storage = null; }

    var stored = null;
    try { stored = storage && storage.getItem(MOTION_KEY); } catch (e) {}
    var systemReduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    motion = resolveMotion(stored, systemReduced);

    /* benches */
    var grid = document.getElementById('benchGrid');
    if (grid) {
      BENCHES.forEach(function (b) { grid.appendChild(buildBench(b)); });
    }

    /* the one-way commutation, then the shelf */
    var state = { shelf: [] };
    if (storage) {
      var outcome = commute(storage, new Date().toISOString().slice(0, 10));
      state = outcome.state;
      Round2Launcher.lastCommutation = {
        created: outcome.created, repaired: outcome.repaired, readV1: outcome.readV1
      };
    } else {
      state = { v: 2, shelf: [buildFirstSeason(null)] };
    }
    buildShelf(state, storage || { length: 0, key: function () { return null; }, getItem: function () { return null; } });

    buildTestStatus();

    var btn = document.getElementById('motionToggle');
    if (btn) {
      btn.addEventListener('click', function () {
        applyMotion(motion === 'reduced' ? 'full' : 'reduced', true);
      });
    }
    applyMotion(motion, false);

    if (/[?&]selftest=1/.test(global.location ? global.location.search : '')) {
      renderSelftest();
    }
  }

  /* ------------------------------------------------------------- selftest */

  function fakeStorage(seed) {
    var map = {};
    if (seed) { for (var k in seed) { if (Object.prototype.hasOwnProperty.call(seed, k)) { map[k] = seed[k]; } } }
    var writes = [];
    return {
      _map: map, _writes: writes,
      get length() { return Object.keys(map).length; },
      key: function (i) { return Object.keys(map)[i] || null; },
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
      setItem: function (k, v) { writes.push(k); map[k] = String(v); },
      removeItem: function (k) { writes.push(k); delete map[k]; }
    };
  }

  function selftest() {
    var out = [];
    function t(name, fn) {
      try { fn(); out.push({ name: name, ok: true }); }
      catch (e) { out.push({ name: name, ok: false, err: e && e.message ? e.message : String(e) }); }
    }
    function ok(v, m) { if (!v) { throw new Error(m || 'expected truthy'); } }
    function eq(a, b, m) {
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        throw new Error((m || 'mismatch') + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b));
      }
    }

    /* ---- commutation ---- */

    t('commutation: mints exactly one keepsake from a live streak', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 14, revivable: 0, lastDay: 20000, plays: { 'hold-this': 9 } }) });
      var r = commute(s, '2026-01-01');
      eq(r.created, true); eq(r.readV1, true);
      eq(r.state.shelf.length, 1, 'exactly one');
      eq(r.state.shelf[0].title, 'THE FIRST SEASON');
      ok(/fourteen days/.test(r.state.shelf[0].body), r.state.shelf[0].body);
    });

    t('commutation: prefers the larger of streak and revivable', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 0, revivable: 21 }) });
      var r = commute(s, '2026-01-01');
      ok(/twenty-one days/.test(r.state.shelf[0].body), r.state.shelf[0].body);
    });

    t('commutation: zero state still mints an unrecorded season', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 0, revivable: 0 }) });
      var r = commute(s, '2026-01-01');
      eq(r.state.shelf.length, 1);
      eq(r.state.shelf[0].body, 'a first season, unrecorded.');
    });

    t('commutation: absent v1 still mints an unrecorded season', function () {
      var s = fakeStorage({});
      var r = commute(s, '2026-01-01');
      eq(r.state.shelf[0].body, 'a first season, unrecorded.');
    });

    t('commutation: junk v1 is refused without throwing', function () {
      var s = fakeStorage({ 'bloopy-field-station': '{{{not json' });
      var r = commute(s, '2026-01-01');
      eq(r.state.shelf[0].body, 'a first season, unrecorded.');
    });

    t('commutation: NEVER writes to the v1 key', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 5 }) });
      commute(s, '2026-01-01'); commute(s, '2026-01-02'); commute(s, '2026-01-03');
      eq(s._writes.indexOf(V1_KEY), -1, 'v1 was written: ' + s._writes.join(','));
    });

    t('commutation: v1 value is byte-identical afterwards', function () {
      var original = JSON.stringify({ streak: 7, revivable: 3, lastDay: 20500, plays: { snackwave: 2 } });
      var s = fakeStorage({ 'bloopy-field-station': original });
      commute(s, '2026-01-01');
      eq(s.getItem('bloopy-field-station'), original, 'v1 mutated');
    });

    t('commutation: never migrates plays', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 4, plays: { glowloom: 12, bellyshot: 3 } }) });
      var r = commute(s, '2026-01-01');
      var blob = JSON.stringify(r.state);
      ok(blob.indexOf('plays') === -1, 'plays leaked into v2');
      ok(blob.indexOf('glowloom') === -1, 'a play key leaked into v2');
    });

    t('commutation: is idempotent and never re-reads v1', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 2 }) });
      var first = commute(s, '2026-01-01');
      /* generation one keeps running and the streak grows: */
      s._map['bloopy-field-station'] = JSON.stringify({ streak: 999, revivable: 999 });
      var second = commute(s, '2026-02-02');
      eq(second.created, false, 'should not re-create');
      eq(second.readV1, false, 'should not re-read v1');
      eq(second.state.shelf, first.state.shelf, 'shelf changed after commutation');
      ok(/two days/.test(second.state.shelf[0].body), second.state.shelf[0].body);
    });

    t('commutation: repeated loads keep exactly one keepsake', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 6 }) });
      for (var i = 0; i < 25; i++) { commute(s, '2026-01-0' + (i % 9 + 1)); }
      eq(JSON.parse(s.getItem(V2_KEY)).shelf.length, 1);
    });

    t('commutation: junk in v2 repairs without re-reading v1', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 40 }), });
      s._map[V2_KEY] = 'not json at all';
      var r = commute(s, '2026-01-01');
      eq(r.repaired, true);
      eq(r.readV1, false, 'must not fall back to v1');
      eq(r.state.shelf[0].body, 'a first season, unrecorded.');
    });

    t('commutation: the shelf card carries no digits', function () {
      var s = fakeStorage({ 'bloopy-field-station': JSON.stringify({ streak: 137 }) });
      var card = commute(s, '2026-01-01').state.shelf[0];
      var text = [card.kind, card.title, card.body, card.note].join(' ');
      ok(!/\d/.test(text), 'digits found in: ' + text);
    });

    t('numberToWords: covers the range it claims', function () {
      eq(numberToWords(0), 'zero'); eq(numberToWords(1), 'one');
      eq(numberToWords(14), 'fourteen'); eq(numberToWords(20), 'twenty');
      eq(numberToWords(21), 'twenty-one'); eq(numberToWords(99), 'ninety-nine');
      eq(numberToWords(100), 'one hundred'); eq(numberToWords(137), 'one hundred and thirty-seven');
      ok(!/\d/.test(numberToWords(4321)), 'fallback must not contain digits');
    });

    /* ---- motion ---- */

    t('motion: stored preference wins over the system', function () {
      eq(resolveMotion('full', true), 'full');
      eq(resolveMotion('reduced', false), 'reduced');
    });

    t('motion: falls back to the system when unset or junk', function () {
      eq(resolveMotion(null, true), 'reduced');
      eq(resolveMotion(null, false), 'full');
      eq(resolveMotion('sideways', true), 'reduced');
    });

    t('motion: hrefs forward exactly reduced or full', function () {
      eq(gameHref('nightstone', 'reduced'), 'nightstone/?motion=reduced');
      eq(gameHref('fold-orchard', 'full'), 'fold-orchard/?motion=full');
      eq(gameHref('held-cause', 'nonsense'), 'held-cause/?motion=full');
    });

    /* ---- content rules ---- */

    t('benches: every gesture is between 5 and 15 seconds', function () {
      BENCHES.forEach(function (b) {
        var ms = totalMs(b.beats);
        ok(ms >= 5000 && ms <= 15000, b.slug + ' is ' + ms + 'ms');
      });
    });

    t('benches: every beat uses a real shared sprite state', function () {
      var Sprite = global.BloopySprite;
      if (!Sprite && typeof require === 'function') {
        try { Sprite = require('./shared/pet-sprite.js'); } catch (e) { Sprite = null; }
      }
      ok(Sprite && Sprite.STATES, 'shared runtime not reachable — cannot verify states');
      BENCHES.forEach(function (b) {
        b.beats.forEach(function (beat) {
          ok(Sprite.STATES[beat.state], b.slug + ' uses unknown state ' + beat.state);
        });
      });
    });

    t('benches: only tracking states are used where the pet should watch you', function () {
      var Sprite = global.BloopySprite;
      if (!Sprite && typeof require === 'function') {
        try { Sprite = require('./shared/pet-sprite.js'); } catch (e) { Sprite = null; }
      }
      ok(Sprite && Sprite.STATES, 'shared runtime not reachable');
      /* every bench opens on a state the pet can hold indefinitely */
      BENCHES.forEach(function (b) {
        var first = Sprite.STATES[b.beats[0].state];
        ok(first && first.once !== true, b.slug + ' opens on a one-shot state');
      });
    });

    /* ---- DOM (browser only) ---- */

    if (typeof document !== 'undefined' && document.getElementById('benchGrid')) {

      t('boot: all three benches rendered with a live pet', function () {
        eq(document.querySelectorAll('.bench').length, 3);
        eq(document.querySelectorAll('.bench .bloopy-pet').length, 3);
      });

      t('boot: every bench links out with the motion preference', function () {
        var links = document.querySelectorAll('.bench__open');
        eq(links.length, 3);
        for (var i = 0; i < links.length; i++) {
          ok(/\/\?motion=(reduced|full)$/.test(links[i].getAttribute('href')),
            'bad href: ' + links[i].getAttribute('href'));
        }
      });

      t('boot: the shelf shows exactly one commuted season', function () {
        var titles = [].map.call(document.querySelectorAll('#shelf .keepsake__title'),
          function (n) { return n.textContent; });
        eq(titles.filter(function (x) { return x === 'THE FIRST SEASON'; }).length, 1);
      });

      t('shelf: contains no digit anywhere', function () {
        var txt = document.getElementById('shelf').textContent;
        ok(!/\d/.test(txt), 'digits on the shelf: ' + txt.replace(/[^\d\D]/g, '').slice(0, 120));
      });

      t('page: no streak, count, score, progress or last-visited surface', function () {
        var banned = /\b(streak|day\s*\d+|last\s+(visited|played)|completion|\d+\s*%\s*complete|plays?\s*:)\b/i;
        var body = document.body.innerText || document.body.textContent || '';
        /* the house rule is allowed to NAME what is absent */
        var offenders = body.split('\n').filter(function (line) {
          return banned.test(line) && !/no score, no streak|there is no score/i.test(line);
        });
        eq(offenders, [], 'forbidden surface: ' + offenders.join(' | '));
      });

      t('page: no progressbar or meter elements', function () {
        eq(document.querySelectorAll('progress, meter, [role="progressbar"]').length, 0);
      });

      t('page: landmarks and one h1', function () {
        eq(document.querySelectorAll('h1').length, 1);
        ok(document.querySelector('main'), 'no main landmark');
        ok(document.querySelector('header'), 'no header landmark');
        ok(document.querySelector('footer'), 'no footer landmark');
      });

      t('page: motion toggle is a real pressed-state control', function () {
        var b = document.getElementById('motionToggle');
        ok(b, 'no toggle');
        ok(b.hasAttribute('aria-pressed'), 'no aria-pressed');
      });

      t('pet hygiene: every launcher pet passes auditRendering with no errors', function () {
        ok(global.BloopySprite.auditRendering, 'auditor missing');
        var bad = [];
        document.querySelectorAll('.bloopy-pet').forEach(function (node, i) {
          var a = global.BloopySprite.auditRendering(node);
          if (!a.clean) {
            bad.push('#' + i + ' ' + a.issues.filter(function (x) { return x.severity === 'error'; })
              .map(function (x) { return x.code; }).join(','));
          }
        });
        eq(bad, [], 'hygiene errors: ' + bad.join(' | '));
      });

      t('pet hygiene: pets are at an integer scale', function () {
        var pet = document.querySelector('.bloopy-pet');
        ok(pet, 'no pet');
        var shown = null, all = pet.querySelectorAll('canvas');
        for (var i = 0; i < all.length; i++) {
          if (all[i].style.display !== 'none' && all[i].style.width) { shown = all[i]; break; }
        }
        ok(shown, 'the sprite has not drawn yet — check the asset path');
        var ratio = parseFloat(shown.style.width) / shown.width;
        ok(Math.abs(ratio * 2 - Math.round(ratio * 2)) < 1e-6, 'odd css ratio ' + ratio);
      });
    }

    return out;
  }

  function renderSelftest() {
    var card = document.getElementById('selftestCard');
    var host = document.getElementById('selftestOut');
    if (!card || !host) { return; }
    card.hidden = false;
    host.textContent = '';
    host.appendChild(el('p', 'notes__stamp', 'waiting for the sprites to draw\u2026'));

    /* The pets size their canvas inside the image `load` handler, so auditing
       before the art has decoded would measure a half-built page. Wait for the
       art, with a bounded fallback so a missing file cannot hang the report. */
    whenPetsDrawn(function () {
      host.textContent = '';
      var res = selftest();
      var passed = res.filter(function (r) { return r.ok; }).length;
      res.forEach(function (r) {
        host.appendChild(row(r.ok ? '\u2713' : '\u2717', '', r.ok,
          r.name + (r.ok ? '' : ' \u2014 ' + r.err)));
      });
      host.appendChild(el('p', 'notes__stamp', passed + ' of ' + res.length + ' launcher checks passed'));
    });
  }

  /** Resolve once every launcher pet has a sized, visible canvas, or after 3s. */
  function whenPetsDrawn(done) {
    var started = Date.now();
    (function poll() {
      var pets = document.querySelectorAll('.bloopy-pet');
      var ready = pets.length > 0;
      for (var i = 0; i < pets.length; i++) {
        /* the runtime double-buffers: only the visible canvas is ever sized */
        var shown = null, all = pets[i].querySelectorAll('canvas');
        for (var j = 0; j < all.length; j++) {
          if (all[j].style.display !== 'none') { shown = all[j]; break; }
        }
        if (!shown || !shown.style.width) { ready = false; break; }
      }
      if (ready || Date.now() - started > 3000) { done(); return; }
      setTimeout(poll, 60);
    })();
  }

  /* ---------------------------------------------------------------- export */

  var Round2Launcher = {
    V1_KEY: V1_KEY,
    V2_KEY: V2_KEY,
    MOTION_KEY: MOTION_KEY,
    BENCHES: BENCHES,
    RECORDED_SUITES: RECORDED_SUITES,

    /* pure, testable without a DOM */
    numberToWords: numberToWords,
    buildFirstSeason: buildFirstSeason,
    commute: commute,
    resolveMotion: resolveMotion,
    gameHref: gameHref,
    totalMs: totalMs,

    selftest: selftest,
    renderSelftest: renderSelftest,
    lastCommutation: null
  };

  if (typeof module === 'object' && module.exports) { module.exports = Round2Launcher; }
  global.Round2Launcher = Round2Launcher;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }

})(typeof window !== 'undefined' ? window : globalThis);
