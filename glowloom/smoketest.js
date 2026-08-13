/* Headless smoke test: mock enough of the DOM/canvas/AudioContext to load all
 * modules, run the game for simulated seconds, force-feed the koi, drive Bloopy
 * in circles to trigger loop closures, and assert core behaviours + no errors. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---- Mock canvas 2D context -----------------------------------------
function mockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({
    canvas: { width: 1200, height: 800 },
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    save: noop, restore: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, ellipse: noop,
    rect: noop, fill: noop, stroke: noop, fillRect: noop, clip: noop,
    translate: noop, rotate: noop, scale: noop, setTransform: noop,
    drawImage: noop, fillText: noop, setLineDash: noop,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  }, {
    get(t, k) { return k in t ? t[k] : undefined; },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function mockCanvas(w, h) {
  return {
    width: w, height: h, clientWidth: w, clientHeight: h,
    style: {}, getContext: () => mockCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    addEventListener: () => {}, focus: () => {}, setAttribute: () => {},
    toDataURL: () => 'data:image/png;base64,AAAA',
  };
}

// ---- Mock DOM -------------------------------------------------------
const listeners = {};
function makeEl() {
  return {
    style: {}, classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; }, addEventListener() {},
    focus() {}, click() {}, remove() {}, appendChild() {},
    textContent: '', innerHTML: '', _children: [],
  };
}
const elements = {};
const ids = ['pond','score','time','streak','warmth-fill','habitats','toast','hint','aria-live',
  'start-overlay','begin-btn','end-overlay','garden-name','final-score','stat-list','replay-btn',
  'save-btn','seed-tag','mute-btn','reduced-btn','help-btn','help-panel','close-help','pause-indicator'];
ids.forEach((id) => { elements[id] = id === 'pond' ? mockCanvas(1200, 800) : makeEl(); });

const documentMock = {
  getElementById: (id) => elements[id] || makeEl(),
  createElement: (tag) => tag === 'canvas' ? mockCanvas(64, 64) : makeEl(),
  addEventListener: () => {}, body: { appendChild() {}, removeChild() {} },
  hidden: false,
};

let rafCbs = [];
const windowMock = {
  innerWidth: 1200, innerHeight: 800, devicePixelRatio: 2,
  addEventListener: (t, cb) => { (listeners[t] = listeners[t] || []).push(cb); },
  matchMedia: () => ({ matches: false, addEventListener: () => {}, addListener: () => {} }),
  requestAnimationFrame: (cb) => { rafCbs.push(cb); return rafCbs.length; },
  AudioContext: function () {
    const node = () => ({
      connect() {}, disconnect() {},
      gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      detune: { value: 0 }, pan: { value: 0 }, delayTime: { value: 0 }, Q: { value: 0 },
      type: '', start() {}, stop() {},
    });
    return {
      currentTime: 0, state: 'running', destination: {},
      createGain: node, createOscillator: node, createBiquadFilter: node,
      createDelay: node, createStereoPanner: node, resume() {},
    };
  },
  performance: { now: () => Date.now() },
  setTimeout: (fn) => { return 0; }, clearTimeout: () => {},
};
windowMock.webkitAudioContext = windowMock.AudioContext;

// ---- Build sandbox --------------------------------------------------
const sandbox = {
  window: windowMock, document: documentMock,
  performance: windowMock.performance,
  requestAnimationFrame: windowMock.requestAnimationFrame,
  setTimeout: windowMock.setTimeout, clearTimeout: windowMock.clearTimeout,
  Math, Date, console, Array, Object, Set, Map, JSON, Proxy,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const files = ['utils.js','audio.js','particles.js','entities.js','game.js'];
for (const f of files) {
  const code = fs.readFileSync(path.join(__dirname, 'js', f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

const GL = sandbox.window.GL;
const assert = (cond, msg) => { if (!cond) { console.error('ASSERT FAIL:', msg); process.exitCode = 1; } else { console.log('  ok:', msg); } };

// ---- Instantiate game with a fixed seed -----------------------------
const canvas = elements['pond'];
const ctx = canvas.getContext();
const audio = new GL.AudioEngine();
audio.start();
let announcements = [], toasts = [];
const game = new GL.Game(canvas, ctx, {
  audio,
  hooks: {
    announce: (m) => announcements.push(m),
    toast: (m, o) => toasts.push({ m, o }),
    hint: () => {}, hud: () => {},
    onEnd: (c) => { game._collectible = c; },
  },
});
game.newGarden(123456789);
game.begin();

assert(game.pearls.length >= 9, `pearls placed (${game.pearls.length})`);
assert(game.phase === 'play', 'phase is play');

// Feed the koi: teleport koi onto a dropped morsel and step.
function forceFeed() {
  game.feedCooldown = 0;
  game.dropFood(game.fish.x, game.fish.y);
  const f = game.foods[game.foods.length - 1];
  if (!f) return;
  game.fish.x = f.x; game.fish.y = f.y;
  game.fish.segs[0].x = f.x; game.fish.segs[0].y = f.y;
  game.update(1 / 60);
}
forceFeed();
assert(game.bonded === true, 'bonded after feeding');
assert(game.warmth > 0.9, `warmth high after feed (${game.warmth.toFixed(2)})`);
// The timed run must NOT start before the first successful weave.
assert(game.timerArmed === false, 'timer NOT armed before first closure');
assert(Math.round(game.timer) === game.duration, `timer frozen at full before first weave (${Math.round(game.timer)})`);

// Drive Bloopy in circles to weave loops. We move the *pointer*; Bloopy springs.
const cx = 600, cy = 400, R = 120;
let habitatsBefore = game.habitats.length;
let steps = 0;
for (let lap = 0; lap < 8; lap++) {
  for (let a = 0; a <= Math.PI * 2 + 0.2; a += 0.18) {
    game.setPointer(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    // Nudge Bloopy close to the target so the ribbon actually traces the circle.
    game.bloopy.x = cx + Math.cos(a) * R;
    game.bloopy.y = cy + Math.sin(a) * R;
    game.update(1 / 60);
    steps++;
  }
  if (game.habitats.length > habitatsBefore) break;
}
assert(game.habitats.length > habitatsBefore, `wove at least one habitat (${game.habitats.length})`);
assert(game.score > 0, `score increased (${game.score})`);
// First weave arms the timed run.
assert(game.timerArmed === true, 'timer armed after first closure');
// The closure toast carries a concise breakdown (area, pearls, warmth, ...).
const closureToast = toasts.find((t) => t.o && t.o.kind === 'closure' && Array.isArray(t.o.breakdown));
assert(!!closureToast, 'closure toast includes a breakdown array');
assert(closureToast && closureToast.o.breakdown.some((b) => b.label === 'area'),
  'breakdown lists an area component');

// Force a golden loop path + surprises for coverage.
game.surpriseCooldown = 0;
['constellation','fireflies','shootingStar','aurora','mate'].forEach((s) => game.triggerSurprise(s));
assert(game.fireflies.length > 0, 'fireflies spawned');
assert(game.shootingStars.length > 0, 'shooting star spawned');
assert(game.extraKoi.length > 0, 'mate koi spawned');

// Run a full render to exercise every draw path.
game.draw(ctx);

// Advance to dusk + freeze + the unobstructed viewing beat before the modal.
game.timer = 0.001;
game.update(1 / 60);
assert(game.phase === 'dusk', 'entered dusk');
game._collectible = null;
for (let i = 0; i < 480; i++) { game.update(1 / 60); game.draw(ctx); } // 4.2s dusk + 2.8s beat
assert(game.phase === 'frozen', 'froze into night garden');
assert(game._collectible && game._collectible.title, 'collectible built after viewing beat: ' + (game._collectible && game._collectible.title));
assert(typeof game._collectible.score === 'number', 'collectible has score ' + game._collectible.score);
assert(typeof game._collectible.seed === 'number', 'collectible exposes seed for replay: ' + game._collectible.seed);

// Determinism: same seed → same garden name.
const nameA = GL.util.gardenName(999);
const nameB = GL.util.gardenName(999);
assert(nameA === nameB, 'seeded name deterministic: ' + nameA);

// ---- Regression: a continuous tight circle for ~30s must NOT cascade into a
// huge pile of habitats (Snackwave reported ~135 from retained ribbon history).
// With detection reset on every crossing, we expect ~one habitat per lap.
game.newGarden(42);
game.begin();
forceFeed();
let err = null;
try {
  for (let i = 0; i < 1800; i++) {
    const a = i * 0.1;                       // ~one lap every 63 frames
    game.setPointer(600 + Math.cos(a) * 100, 400 + Math.sin(a) * 100);
    game.bloopy.x = 600 + Math.cos(a) * 100;
    game.bloopy.y = 400 + Math.sin(a) * 100;
    game.update(1 / 60);
    if (i % 30 === 0) game.draw(ctx);
    if (i % 200 === 0) forceFeed();
  }
} catch (e) { err = e; }
assert(!err, 'long run without throwing' + (err ? ': ' + err.stack : ''));
const laps = Math.floor((1800 * 0.1) / (2 * Math.PI)); // ~28
assert(game.stats.habitats >= 8 && game.stats.habitats <= 40,
  `30s circle bounded to ~one habitat per lap: got ${game.stats.habitats} (≈${laps} laps), score ${Math.round(game.score)}`);

// ---- Cascade guard: flicking to a corner must not machine-gun closures ----
game.newGarden(7);
game.begin();
forceFeed();
// Weave one deliberate loop (teleport a circle so the ribbon traces it).
for (let a = 0; a <= Math.PI * 2 + 0.3; a += 0.15) {
  const x = 600 + Math.cos(a) * 130, y = 400 + Math.sin(a) * 110;
  game.setPointer(x, y); game.bloopy.x = x; game.bloopy.y = y; game.update(1 / 60);
}
// Now flick the pointer to a far corner and let the SPRING carry Bloopy there
// (no teleport) while it settles — this is what previously cascaded.
game.setPointer(1150, 760);
let cascade = 0;
for (let i = 0; i < 200; i++) {
  const h0 = game.habitats.length;
  game.update(1 / 60);
  cascade += game.habitats.length - h0;
}
assert(cascade <= 4, `no closure cascade on flick+settle (added ${cascade})`);

console.log('\nAnnouncements sample:', announcements.slice(0, 4));
console.log('Toast sample:', toasts.slice(0, 5).map((t) => t.m));
console.log(process.exitCode ? '\nSMOKE TEST: FAILURES ABOVE' : '\nSMOKE TEST: ALL PASSED');
