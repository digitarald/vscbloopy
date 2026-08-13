/* NIGHTSTONE — ns-core.js
 * Pure, DOM-free, audio-free model. Node-requirable and browser-global
 * (window.Nightstone). This is the keepsake's whole truth:
 *
 *   - the single stone (deterministic facets, phrase, resonance, name)
 *   - PressModel: the sensuous 6–10s "seating" of a press (NOT a progress bar;
 *     it exposes a beat frequency that converges to silence at resonance)
 *   - GiftModel: at most one quiet gift facet per focus-away epoch
 *   - SessionCore: applies agent events to NEUTRAL WEATHER ONLY, never to the
 *     keepsake — so the piece is identical under a random signal generator.
 *
 * Nothing here reads the wall clock; time is passed in as dt. Nothing here
 * grades, ranks, cracks, polishes, or accumulates by idling.
 */
(function (root) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* ---- deterministic RNG (mulberry32) -------------------------------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    var r = mulberry32(seed >>> 0);
    r.range = function (lo, hi) { return lo + (hi - lo) * r(); };
    r.int = function (lo, hi) { return Math.floor(lo + (hi - lo + 1) * r()); };
    r.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    return r;
  }
  function shuffle(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* ---- specimen naming (mineral, never work provenance) -------------- */
  var LUSTRE = ['Umbral', 'Sable', 'Cinder', 'Slate', 'Ink', 'Char', 'Peat',
    'Onyx', 'Storm', 'Ash', 'Raven', 'Bruise', 'Coal', 'Basalt', 'Smoke'];
  var MINERAL = ['Cassiterite', 'Wolframite', 'Hematite', 'Galena', 'Schorl',
    'Cryolite', 'Melanite', 'Stannite', 'Ilmenite', 'Chalcocite', 'Basanite',
    'Bismuthite', 'Tourmaline', 'Perovskite'];
  var EPITHET = ['Nightjar', 'Small Hours', 'Kept Quiet', 'The Understudy',
    'Low Tide', 'Second Thoughts', 'No Fanfare', 'The Long Pause', 'Ditto',
    'Almost', 'A Held Breath', 'Off the Record'];
  function buildName(r) {
    return r.pick(LUSTRE) + ' ' + r.pick(MINERAL) + ' \u201C' + r.pick(EPITHET) + '\u201D';
  }

  /* ---- tones (dark mineral palette; HSL) ----------------------------- */
  function pressTone(r) {
    // cold steel to a single warm ember, all low-lit
    var warm = r() < 0.34;
    return warm
      ? { h: 26 + r.range(-8, 10), s: 62, l: 52 }
      : { h: 205 + r.range(-18, 22), s: 40, l: 58 };
  }
  function giftTone(r) {
    // cooler, dimmer — "his", quieter
    return { h: 168 + r.range(-14, 22), s: 30, l: 46 };
  }

  /* ---- the stone ----------------------------------------------------- */
  // A faceted specimen. Four PRESS slots wait on the crown; a small pool of
  // GIFT slots waits lower. Geometry is normalized [-1,1] so render can map it.
  function buildStone(seed) {
    var r = makeRng(seed >>> 0);
    var name = buildName(r);
    var f0 = 118 + r.range(0, 46);                 // stone resonance (Hz)
    var baseMidi = 47 + r.int(0, 5);               // low, intimate register

    // Awkward lullaby: four uneasy intervals (m2, tritone, m6, M7), reordered.
    var offs = shuffle([1, 6, 8, 11], r);
    var phrase = offs.map(function (o) { return midiToHz(baseMidi + o); });
    var phraseMidi = offs.map(function (o) { return baseMidi + o; });

    // Irregular gem silhouette (deterministic vertices) for render.
    var verts = [];
    var vN = 9 + r.int(0, 3);
    for (var v = 0; v < vN; v++) {
      var a = (v / vN) * Math.PI * 2;
      var rad = 0.72 + r.range(-0.14, 0.16);
      verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.92 });
    }

    // Press slots: spread around the upper crown.
    var startA = r.range(0, Math.PI * 2);
    var pressSlots = [];
    for (var i = 0; i < 4; i++) {
      var pa = startA + i * (Math.PI * 2 / 4) + r.range(-0.22, 0.22);
      var pr = 0.5 + r.range(-0.07, 0.07);
      pressSlots.push({
        i: i, kind: 'press',
        nx: Math.cos(pa) * pr, ny: -0.16 + Math.sin(pa) * pr * 0.66,
        tone: pressTone(r), a: pa, rr: pr
      });
    }
    // Gift slots: lower belly, cool, off to the side.
    var giftSlots = [];
    for (var g = 0; g < 4; g++) {
      var ga = r.range(Math.PI * 0.12, Math.PI * 0.88);
      var gr = 0.28 + r.range(0, 0.24);
      giftSlots.push({
        i: g, kind: 'gift',
        nx: Math.cos(ga) * gr * (r() < 0.5 ? -1 : 1),
        ny: 0.24 + Math.sin(ga) * gr * 0.5,
        tone: giftTone(r), a: ga, rr: gr
      });
    }

    return {
      seed: seed >>> 0, name: name, f0: f0, baseMidi: baseMidi,
      phrase: phrase, phraseMidi: phraseMidi,
      verts: verts, pressSlots: pressSlots, giftSlots: giftSlots
    };
  }

  /* ---- PressModel — the sensuous hold -------------------------------- */
  // seat ∈ [0,1] rises only while you hold within the pocket. Three DETENTS
  // catch and dwell (little tactile settles). At seat=1 the harmonic beat has
  // converged to silence → resonance. Continuous holding resonates in [6,10]s,
  // with subtle per-press variation (no tiers, no quality).
  //
  // Early release is HUMANE: a grace window holds your seat, and past that the
  // seat only settles back to the last detent you earned — a 0.5s slip never
  // erases an 8s hold. There is no bar drawn; the beat and the discrete detents
  // are the feedback.
  var CFG = {
    ACTIVE_BASE: 6.0,        // active seconds of pressing to travel 0→1 (before jitter)
    DETENTS: [0.34, 0.62, 0.86],
    DETENT_DWELL: 0.35,      // seconds paused at each detent
    DECAY: 1.6,              // settle rate toward the earned-detent floor
    GRACE: 0.85,             // seconds after release before any settle begins
    MAX_BEAT: 8.5,           // Hz of harmonic BEAT in audio at seat 0
    VIS_BEAT_CAP: 3.0,       // Hz cap for any VISUAL throb (never a strobe)
    JITTER_LO: -0.5,         // seeded per-press active-time offset, seconds
    JITTER_HI: 2.7
  };
  // Total resonance time under continuous holding =
  //   (ACTIVE_BASE + jitter) + DETENTS.length * DETENT_DWELL   (1.05s of dwell)
  // ⇒ roughly [6.55, 9.75] s, subtly different every press (no tiers/quality),
  // so the advertised "about 6–10 seconds" is honest. (Pinned in selftest.)

  function PressModel(seed, index) {
    var jr = makeRng(((seed >>> 0) ^ ((index + 1) * 0x9e3779b1)) >>> 0);
    // widen and skew the jitter so presses genuinely vary across ~6–10s
    var j = CFG.JITTER_LO + jr() * (CFG.JITTER_HI - CFG.JITTER_LO);
    this.effTime = CFG.ACTIVE_BASE + j;
    this.seat = 0;
    this.dwell = 0;
    this.detentIdx = 0;      // how many detents have been passed (0..3)
    this.resonated = false;
    this.held = 0;           // seconds held in the current grip
    this.grace = 0;          // remaining grace after a release
  }
  PressModel.prototype.floor = function () {
    // The seat can never settle below the last detent you earned.
    return this.detentIdx > 0 ? CFG.DETENTS[this.detentIdx - 1] : 0;
  };
  PressModel.prototype.update = function (dt, holding) {
    var out = { detent: false, resonance: false };
    if (this.resonated) return out;
    if (holding) {
      this.held += dt;
      this.grace = CFG.GRACE;                 // refill grace while attended
      if (this.dwell > 0) {
        this.dwell = Math.max(0, this.dwell - dt);
      } else {
        this.seat += dt / this.effTime;
        if (this.detentIdx < CFG.DETENTS.length && this.seat >= CFG.DETENTS[this.detentIdx]) {
          this.seat = CFG.DETENTS[this.detentIdx];   // settle exactly into the catch
          this.dwell = CFG.DETENT_DWELL;
          this.detentIdx++;
          out.detent = true;
        }
        if (this.seat >= 1) { this.seat = 1; this.resonated = true; out.resonance = true; }
      }
    } else {
      // HUMANE release: hold through grace, then settle only to the earned floor.
      this.held = 0;
      this.dwell = 0;
      if (this.grace > 0) {
        this.grace = Math.max(0, this.grace - dt);
      } else {
        var fl = this.floor();
        this.seat = Math.max(fl, this.seat - dt * CFG.DECAY);
      }
    }
    return out;
  };
  PressModel.prototype.beatHz = function () { return CFG.MAX_BEAT * (1 - this.seat); };
  // A ≤3 Hz proxy for any visual throb; steady (0) when reduced motion is on.
  PressModel.prototype.visBeatHz = function (reduced) {
    if (reduced) return 0;
    return Math.min(CFG.VIS_BEAT_CAP, this.beatHz());
  };
  // "Imminent" = final approach after the last detent — used for a steady
  // (non-flashing) locking cue that reads with sound off.
  PressModel.prototype.imminent = function () {
    return this.detentIdx >= CFG.DETENTS.length && !this.resonated
      ? clamp((this.seat - CFG.DETENTS[CFG.DETENTS.length - 1]) / (1 - CFG.DETENTS[CFG.DETENTS.length - 1]), 0, 1)
      : 0;
  };

  /* ---- FocusGate — dedupes real + mock focus into one epoch stream ---- */
  // Real window blur/focus/visibilitychange AND the mock panel all pass through
  // this gate, which emits a transition only when the observed state actually
  // changes. Redundant same-value events never create a second epoch.
  function FocusGate(initial) { this.focused = initial !== false; }
  FocusGate.prototype.set = function (focused) {
    focused = !!focused;
    if (focused === this.focused) return { changed: false, focused: focused };
    this.focused = focused;
    return { changed: true, focused: focused };
  };

  /* ---- GiftModel — at most one gift per focus-away epoch -------------- */
  function GiftModel() { this._inAway = false; this._gifted = false; }
  GiftModel.prototype.onFocusChange = function (focused) {
    if (!focused) { this._inAway = true; this._gifted = false; return { gift: false }; }
    if (this._inAway && !this._gifted) { this._gifted = true; this._inAway = false; return { gift: true }; }
    this._inAway = false;
    return { gift: false };
  };

  /* ---- SessionCore — keepsake + neutral weather ---------------------- */
  function SessionCore(seed) {
    this.seed = seed >>> 0;
    this.stone = buildStone(this.seed);
    this.awoken = [];       // ordered facets that have appeared
    this.pressCount = 0;
    this.giftCount = 0;
    // NEUTRAL weather. Agent signals only ever touch this.
    this.weather = { mood: 'idle', gusts: 0, lastEvent: null };
  }
  // Agent/editor signals affect WEATHER ONLY. pass/fail are treated identically;
  // there is no branch that makes success prettier than error or idle.
  SessionCore.prototype.applyAgentEvent = function (evt) {
    if (!evt) return this.weather;
    if (evt.type === 'state.changed' && typeof evt.state === 'string') {
      this.weather.mood = evt.state;
    }
    this.weather.gusts++;
    this.weather.lastEvent = evt.type || null;
    return this.weather;
  };
  SessionCore.prototype.stampPress = function () {
    if (this.pressCount >= this.stone.pressSlots.length) return null;
    var slot = this.stone.pressSlots[this.pressCount];
    var facet = { slot: slot, kind: 'press', note: this.stone.phrase[this.pressCount], index: this.pressCount };
    this.awoken.push(facet); this.pressCount++;
    return facet;
  };
  SessionCore.prototype.addGift = function () {
    if (this.giftCount >= this.stone.giftSlots.length) return null;
    var slot = this.stone.giftSlots[this.giftCount];
    var facet = { slot: slot, kind: 'gift', note: null, index: this.giftCount };
    this.awoken.push(facet); this.giftCount++;
    return facet;
  };
  SessionCore.prototype.isComplete = function () { return this.pressCount >= 4; };
  SessionCore.prototype.phrase = function () { return this.stone.phrase.slice(); };
  SessionCore.prototype.name = function () { return this.stone.name; };
  // Stable, comparable description of the keepsake (used by equivalence tests).
  SessionCore.prototype.snapshot = function () {
    return {
      name: this.stone.name,
      phrase: this.stone.phraseMidi.slice(),
      awoken: this.awoken.map(function (f) {
        return {
          kind: f.kind,
          note: f.note == null ? null : Math.round(f.note * 100) / 100,
          nx: Math.round(f.slot.nx * 1e4) / 1e4,
          ny: Math.round(f.slot.ny * 1e4) / 1e4
        };
      })
    };
  };

  var Nightstone = {
    VERSION: '1.1.0',
    CFG: CFG,
    clamp: clamp,
    makeRng: makeRng, shuffle: shuffle, midiToHz: midiToHz,
    buildStone: buildStone, buildName: buildName,
    PressModel: PressModel, GiftModel: GiftModel, FocusGate: FocusGate, SessionCore: SessionCore
  };

  if (typeof module === 'object' && module.exports) { module.exports = Nightstone; }
  root.Nightstone = Nightstone;
})(typeof window !== 'undefined' ? window : globalThis);
