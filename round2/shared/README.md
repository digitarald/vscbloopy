# BloopySprite — shared pet sprite runtime

A zero-dependency, classic-script pixel-art pet runtime for standalone browser
prototypes. No modules, no build step, no network, no package manager.

```html
<link rel="stylesheet" href="../shared/pet-sprite.css">
<script src="../shared/pet-sprite.js"></script>
<script src="../shared/ambient-source.js"></script>
<script>
  var pet = BloopySprite.create({
    parent: document.getElementById('stage'),
    assetPath: '../shared/assets/chatPet/',
    scale: 2
  });
  pet.setState('rendering');
  pet.play('love');                       // transient, auto-reverts
  document.addEventListener('pointermove', function (e) { pet.lookAt(e.clientX, e.clientY); });
</script>
```

Open `demo.html` (served over `http://`) to see every state, gaze, reduced
motion, and the scripted ambient timeline. `file://` renders fine, but the
asset-preload check needs an origin.

---

## Files

```
pet-sprite.js        the runtime            (window.BloopySprite)
pet-sprite.css       presentation           (all sizing from one --pet-* var set)
ambient-source.js    agent/editor signals   (window.BloopyAmbient)
contract.js          conformance checks     (window.BloopyContract)
selftest.js          75 tests, node + browser
demo.html            interactive proof of every feature
vendor-notice.txt    MIT notice for the copied art  ← keep with the assets
assets/chatPet/      30 PNGs, 48.1 KiB, byte-identical to upstream
```

Run the tests headless:

```bash
node selftest.js      # 75/75, also checks every asset path exists on disk
```

---

## Assets

30 stable-variant PNGs copied byte-for-byte from
`microsoft/vscode → src/vs/workbench/contrib/chat/browser/widget/media/chatPet/`.
MIT licensed — **see `vendor-notice.txt`, and read its trademark section before
shipping anything public.**

Verified properties of the art:

| Property | Value |
|---|---|
| Frame height | 96 px, every file |
| Frame widths | 96, plus `typing` 168 and `buttonPress` 160 |
| Alpha | strictly binary (`0` or `255`) — **nearest-neighbour scaling is lossless** |
| Colours | 3 opaque body colours per variant; 21 across the whole set |
| Layout | single horizontal strip |

Body pixels occupy the leftmost 96 px of **every** frame, including wide ones —
the extra width is a prop extending to the right (a keyboard, a button). So
`left: 0` anchoring keeps the body stable across state changes.

### Why 30 files and not 28

`complete` uses the **eyed** idle art (`buddy-idle-stable-96`), while `idle`,
`rendering` and `clapping` use the eyeless `-tracking` art with DOM pupils
layered on top. Both idle sets are therefore required. The eyed set also serves
as the fallback when `gaze: false` — without it, disabling gaze on the most-used
state would render an eyeless blob.

### The orphaned yapping sheet

`buddy-yapping-stable-96.spritesheet.png` ships upstream with 5 authored frames
of a mouth-flap talk cycle, but upstream wires **no frame durations** for
`yapping`, so it only ever renders the static still and the sheet is dead
content. This runtime wires it up. The 5-frame timing (`[90,70,90,70,120]`) is
authored by this project, not transcribed — flagged in the source and in
`vendor-notice.txt`.

---

## `window.BloopySprite`

### `BloopySprite.create(opts) → Pet`

| option | default | meaning |
|---|---|---|
| `parent` | — | **required** mount element |
| `assetPath` | `'./assets/chatPet/'` | trailing slash required |
| `variant` | `'stable'` | only `stable` art is bundled |
| `scale` | `1` | 1 → 48 px. **Integers keep the pixel grid exact** |
| `state` | `'idle'` | initial state |
| `gaze` | `true` | DOM pupils on tracking states |
| `reducedMotion` | `'auto'` | `true` \| `false` \| `'auto'` (follows the media query, live) |
| `speech` | `true` | show the bubble during `rendering` |
| `pauseWhenHidden` | `true` | pause on `visibilitychange` |
| `onStateChange` | — | `fn(state)` |
| `onComplete` | — | `fn(state)` when a one-shot finishes |
| `onError` | — | `fn(url)` on asset load failure |

### Instance methods

```js
pet.setState(name, { restart, onComplete, silent })   // flash-free swap
pet.play(name, { back, holdMs, onComplete })          // transient, auto-reverts
pet.setScale(n)                                       // rescales art + eye geometry
pet.setReducedMotion(true | false | 'auto')
pet.setGaze(bool)
pet.lookAt(clientX, clientY)                          // quantized to 9 directions
pet.setGazeDirection(x, y)                            // x,y ∈ {-1,0,1}
pet.getGaze() → [x, y]
pet.getState() → string
pet.isReducedMotion() → boolean
pet.pause() / pet.resume()
pet.dispose()
pet.element                                           // root node
```

### Statics

```js
BloopySprite.VERSION
BloopySprite.STATES          // full metadata table
BloopySprite.STATE_NAMES     // 15 names
BloopySprite.SOURCE_SIZE     // 96
BloopySprite.BASE_DISPLAY    // 48
BloopySprite.EYE_GEOMETRY    // source-space pupil rects

// pure, DOM-free, unit-tested
BloopySprite.frameAt(durations, elapsedMs, once) → {frame, done, nextDelay}
BloopySprite.gazeDirection(cx, cy, px, py)       → [x, y]
BloopySprite.resolveSources(def, variant, path)  → {animated, reduced}
BloopySprite.assetManifest(variant, path)        → string[]   (30 urls)
BloopySprite.preload({variant, assetPath})       → Promise<{ok, failed}>

// DOM-only, see "Pet hygiene" below
BloopySprite.auditRendering(pet, opts?)          → {ok, clean, errors, warnings, issues, info}
BloopySprite.formatRenderingAudit(audit)         → string
```

### States

| state | frames | cycle | loop | notes |
|---|---|---|---|---|
| `idle` | 50 | 2000 ms | ∞ | gaze |
| `rendering` | 50 | 2000 ms | ∞ | gaze + speech bubble |
| `clapping` | 13 | 680 ms | ∞ | gaze; syncopated |
| `complete` | 50 | 2000 ms | ∞ | eyed art |
| `sleep` | 8 | 2400 ms | ∞ | |
| `waking` | 8 | 880 ms | **once** | hand-eased |
| `typing` | 2 | 1000 ms | ∞ | 168 px wide |
| `buttonPress` | 6 | 2850 ms | **once** | 160 px wide; 1000 ms hold |
| `love` | 6 | 2940 ms | ∞ | **1980 ms hold** |
| `cool` | 9 | 3000 ms | **once** | **1640 ms hold** |
| `falling` | 4 | 480 ms | ∞ | |
| `splat` | 4 | 520 ms | **once** | |
| `searching` | 4 | 2000 ms | **once** | |
| `onTheRun` | 1 | — | — | still |
| `yapping` | 5 | 440 ms | ∞ | timing authored here |

Those terminal holds are the point. `love` spends two thirds of its runtime on
the last frame — that is the joke landing, not dead air. Preserve them.

---

## `window.BloopyAmbient`

A companion reads as fully aware of your workflow from **four coarse booleans
plus a completion pulse**. No keystroke telemetry, no token stream.

```js
state  = { busy, awaitingApproval, drafting, idleMs, focused, approvalDetail }
events = human.input | task.started | task.completed{ok}
       | approval.requested{detail} | approval.resolved{approved}
       | host.focus{focused} | state.changed{state}
```

### Mood reducer

```js
BloopyAmbient.moodFrom(state, idleSleepMs?) → 'blocked'|'working'|'asleep'|'drafting'|'idle'
```

Priority: **approval outranks busy** — a blocked agent needs a human more
urgently than a working one needs watching.

### API

```js
var src = new BloopyAmbient.AmbientSource();
src.subscribe(fn) → unsubscribe
src.patch({...})                 // emits state.changed only on MOOD transitions
src.humanInput() / startTask() / completeTask(ok)
src.requestApproval(detail) / resolveApproval(approved)
src.setDrafting(b) / setFocused(b) / tickIdle(ms)
src.getMood(idleSleepMs?)

var mock = new BloopyAmbient.MockAgentSource({ script, loop, speed, idleSleepMs, onStep });
mock.start() / stop() / isRunning() / step(action, payload)

var unbind = BloopyAmbient.bindToPet(src, pet, { map, idleSleepMs, celebrate });
```

`MockAgentSource` is what makes a prototype demoable with **no editor
attached** — and the pattern is sound upstream too: VS Code already mounts its
pet with a constant `undefined` model at one of its two call sites.

### Default mapping

| mood | state | override via `bindToPet({ map })` |
|---|---|---|
| `blocked` | `clapping` | |
| `working` | `rendering` | |
| `asleep` | `sleep` | |
| `drafting` | `typing` | |
| `idle` | `idle` | |

Pulses fire transients on top: `task.completed{ok:true}` → `buttonPress`,
`{ok:false}` → `splat`. The base reasserts itself afterwards.

---

## Pet hygiene — `BloopySprite.auditRendering(pet)`

Pixel art survives exactly two things: **an integer device-pixel mapping**, and
**being left alone**. This walks a live pet and reports every place either is
broken. DOM-only, never throws, returns:

```js
{ ok, clean, errors, warnings, issues: [{severity, code, message, ...}], info }
// ok    = no errors AND no warnings
// clean = no errors (warnings tolerated)
console.log(BloopySprite.formatRenderingAudit(BloopySprite.auditRendering(pet)));
```

### The rules, and why

| Code | Severity | Rule |
|---|---|---|
| `filter` | **error** if it has a blur radius, **warn** if not | Any CSS `filter` on the pet **or any ancestor** routes the sprite through a filter pass. A zero-blur `drop-shadow` keeps the grid intact, so it is only a warning — but the pet is no longer untouched. |
| `transform` | **error** | `scale`/`rotate`/`skew` resamples the pixel grid. A pure translate is fine. |
| `fractional-translate` | warn | A pure translate by a fractional amount puts source pixels between device pixels. |
| `blend` | **error** | `mix-blend-mode` recolours the sprite. |
| `opacity` | warn | `< 1` tints the pet against whatever is behind it. |
| `fractional-position` | warn | The pet declares a fractional `left`/`top`. Round pet positions. |
| `fractional-rect` | info | The rendered rect is fractional. Usually inherited from ancestor layout rather than the pet's own placement — check `info.declaredPosition` and `info.chain` first. |
| `non-integer-scale` | warn | Reported against **device** pixels, not CSS pixels. |
| `smoothing` / `smoothing-2d` | **error** | `image-rendering` is interpolating, or the 2D context has `imageSmoothingEnabled`. |

### Choose a scale by device pixels, not CSS pixels

What matters is `devicePixelsPerSourcePixel = (cssWidth / 96) × devicePixelRatio`.
Source frames are 96 px; `scale: n` renders them at `48n` CSS px.

| scale | css px / source px | at dpr 1 | at dpr 2 | at dpr 2.5 |
|---|---|---|---|---|
| 1 | 0.5 | 0.5 ⚠ | **1** ✅ | 1.25 ⚠ |
| 2 | 1.0 | **1** ✅ | **2** ✅ | 2.5 ⚠ |
| 3 | 1.5 | 1.5 ⚠ | **3** ✅ | 3.75 ⚠ |
| 4 | 2.0 | **2** ✅ | **4** ✅ | 5 ✅ |

A non-integer ratio means nearest-neighbour makes *some rows wider than others*.
It is a warning, not an error, because you cannot control a user's DPR — but if
a prototype has a fixed target, pick the scale that lands whole there. Pass
`opts.devicePixelRatio` to audit against a hypothetical display.

`opts.stopAt` limits the ancestor walk (default: `documentElement`).

---

## `window.BloopyContract`

Four properties separate a companion from a productivity dashboard. These make
them **executable**, so they are enforced rather than asserted in a README.

| Check | The property |
|---|---|
| `checkRandomSignalEquivalence` | Signals may move ambience; they must never move the keepsake. |
| `checkNoOutcomeValence` | A success and a failure are indistinguishable to the game. |
| `checkAbsenceCoalescing` | Any amount of absence collapses to at most one pending thing. |
| `checkAdditiveOnly` | Absence and elapsed time may add; never subtract, decay, expire, or reorder. |

Every check is adapted through **callbacks**, so a prototype's own shape is
never assumed. DOM-free — runs in Node. Each returns
`{ name, pass, detail, ...evidence }`; `assert*` variants throw instead.

```js
BloopyContract.checkRandomSignalEquivalence({
  snapshot,   // () => any    REQUIRED  the protected state
  emit,       // (rand, i)    REQUIRED  fire one random signal; `rand` is a seeded PRNG
  observe,    // () => any              ambience that SHOULD move
  iterations, // default 200
  seed,       // default 0x5EED — a failure is replayable
  requireObservableChange // default true when `observe` is given
});

BloopyContract.checkNoOutcomeValence({
  emitOutcome, // (ok, i)     REQUIRED  fire one outcome
  snapshot, observe, reset, iterations /* 20 */, compare
});

BloopyContract.checkAbsenceCoalescing({
  reset, beginAway, endAway, measure,   // all REQUIRED
  duringAway,                            // one event while away
  burst /* 500 */, stack /* 3 */
});

BloopyContract.checkAdditiveOnly({
  step, measure,          // REQUIRED
  reset, iterations /* 25 */, grew
});

var summary = BloopyContract.runAll([fn, fn, ...]);   // {pass, passed, total, results}
console.log(BloopyContract.format(summary));
```

### Notes that matter when writing an adapter

- **`observe` is not optional in spirit.** Without it, an equivalence check
  passes trivially for a prototype that ignores signals entirely. When you pass
  `observe`, the check *requires* ambience to move, so it cannot pass vacuously.
- **`measure` for coalescing should return the thing that gets granted** —
  pending count, gift count, topology id. The check runs four arms: plain
  absence, absence saturated with `burst` events, `stack` away signals with one
  return, and a bare return with no absence at all. All must agree.
- **`measure` for additive-only may return a number or an array.** Arrays are
  checked as a *prefix*: earlier entries must survive, in order. That catches
  reordering and rewriting, not just shrinking.
- **Comparison is order-insensitive.** `stableStringify` sorts keys, so
  "identical" means identical content, not identical construction order.
- **Failures name the exact signal.** `firstDivergence` is the index of the
  first signal that moved the keepsake.

### Recommended per-prototype adapter shape

```js
// expose in debug builds:  ?debug=1
window.__game = {
  snapshot() { return session.keepsake; },      // must never move
  observe()  { return session.weather.gusts; }, // may move freely
  reset(), beginAway(), endAway(), measure(), step()
};
```

Then any harness — a launcher badge, CI, or a browser console — can run the full
contract against it without knowing anything else about the game.

---

## Three rules the implementation enforces

1. **Timing is drift-free.** The frame is derived from absolute elapsed time and
   the scheduler is told exactly when the next boundary falls. A counter
   incremented on an interval accumulates error; this cannot.
2. **State changes never flash.** Two canvases double-buffer; the swap happens
   inside the new image's `load` handler, guarded by a monotonic token so
   out-of-order loads are discarded.
3. **Reduced motion swaps the source, it does not disable the animation.** Every
   state has a 1-frame still at the same frame width. The pet stays fully
   present — only the movement is removed, never the character.

Plus: pause on `visibilitychange` **resyncs** from the absolute clock on return
rather than replaying queued frames, so there is no catch-up burst.

---

## Tests — 75, all passing

`node selftest.js`, and the same suite runs in `demo.html` (73 there; 2 are
filesystem-only).

| group | n | covers |
|---|---|---|
| `frameAt` | 7 | boundaries, exact `nextDelay`, **no drift after 1000 cycles**, one-shot hold, negative clamp |
| `gazeDirection` | 4 | centre, cardinals, diagonals, **exactly 8 non-centre directions from a 360° sweep** |
| state table | 6 | metadata completeness, **durations match verified upstream totals**, terminal holds, one-shot set, tracking set, wide-frame set |
| eye geometry | 2 | source rects match the verified pixel diff; scale 1 reproduces upstream CSS px |
| `resolveSources` | 5 | suffixes, reduced always a still, still-only reuse, frame-width propagation |
| `moodFrom` | 7 | full priority ladder, inclusive threshold, custom threshold |
| `AmbientSource` | 7 | mood-only `state.changed`, pulse delivery, unsubscribe, **mid-dispatch unsubscribe**, approval lifecycle, idle accumulation |
| `MockAgentSource` | 5 | action validity, unknown rejection, **script visits every mood**, ordering, idempotent start/stop |
| asset manifest | 7 | dedup/sort, exactly 30 files, naming, speech pair, orphan yapping sheet, eyed idle, path prefix, **files exist on disk**, **no unreferenced files copied** |
| **contract helpers** | 3 | key-order-independent comparison, seeded PRNG determinism, **adapters validated not assumed** |
| **contract: equivalence** | 4 | passes when only ambience moves, **names the exact diverging signal**, **rejects a vacuously-passing no-op adapter**, replayable from seed |
| **contract: valence** | 3 | equal deltas pass, rewarding success fails, an outcome touching the keepsake fails |
| **contract: coalescing** | 4 | correct model passes; detects **event backlog**, **stacked epochs**, **bare return granting** |
| **contract: additive** | 5 | growth passes, no-change passes, detects **decay**, **prefix rewriting**, **expiry** |
| **contract: aggregation** | 2 | `runAll` reports throwers, `assert*` throws/returns |
| **contract vs real code** | 2 | `BloopyAmbient` satisfies equivalence and valence against its own signal surface |

### Additionally verified in a real browser

- All **30 asset paths load**, 0 failures.
- All 15 states draw real pixels; `complete` shows 4 colours (eyed) vs `idle` 3
  (eyeless) — the tracking distinction is live, not theoretical.
- Canvas output is **pixel-identical to the correct spritesheet crop** for all 9
  `cool` frames (hash-compared against a reference `drawImage`).
- All 13 `clapping` frames are reached by walking the absolute clock.
- Wide frames size correctly: `typing` canvas 168 → 84 CSS px, `buttonPress`
  160 → 80 CSS px at scale 1.
- Reduced motion swaps every state to a still and restores cleanly.
- Gaze yields 9 discrete positions; pupil travel is 2 / 4 / 6 px at scale
  1 / 2 / 3, matching upstream at 1×.
- Full ambient lifecycle: idle → drafting → working → **blocked** → working →
  `buttonPress` → idle → working → `splat` → idle → asleep → idle.
- **`auditRendering` detects all seven injected violations** at the right
  severity: ancestor blur → `error:filter`; zero-blur shadow → `warn:filter`;
  rotate → `error:transform`; opacity → `warn:opacity`; blend → `error:blend`;
  fractional `left` → `warn:fractional-position`; scale 3 → device ratio
  correctly recomputed 2.5 → 3.75.
- **Each contract check fails exactly the flaw it owns** when a toy model is
  deliberately broken — reward-success → valence, queue-away-events →
  coalescing, decay → additive-only, signals-touch-keepsake → equivalence —
  and 4/4 pass when the model is conformant.

> Two bugs were found and fixed by this validation: pupil travel was computed at
> half the upstream distance (now pinned by `EYE_GEOMETRY: scale 1 reproduces
> upstream CSS px exactly`), and the demo's decay model clamped at zero from a
> zero start, so it could not actually demonstrate the decay it advertised.

---

## Notes for prototype authors

- **Integer scales only** if you care about crisp pixels. `scale: 2` and
  `scale: 3` are exact; `1.5` will resample.
- Wide frames overflow their box to the **right** by `(frameWidth - 96) × scale/2`
  CSS px. Give `typing` and `buttonPress` room, or flip them near an edge.
- The runtime never reads back from canvas, so `file://` works for rendering.
  Only `preload()` needs a real origin.
- One `Pet` per visible pet. `dispose()` removes DOM, timers, and the
  media-query listener.
