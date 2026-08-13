# FOLD ORCHARD

*A tiny impossible-room game played by resizing one simulated side pane.*

Bloopy lives in a constructivist architectural cutaway with three magnetic
widths. Each width exposes a different connected face of the same room:
**Red Court**, **Blue Bridge**, and **Yellow Well**.

Grip the red divider, visit all three creases in one continuous pull, and
release. Bloopy inspects the seam, falls through the fold, lands, and presses
the three widths into a deterministic impossible floor-plan artifact. **Hinge
07** is the proof: the same yellow-edged hinge enters from the drafting plane,
crosses every room face, and visibly folds with the paper between widths.

There are no hazards, timers, collectibles, efficiency scores, work-content
readers, or real editor controls.

## Run

No dependencies or build step:

```sh
cd round2
python3 -m http.server 4174
```

Open <http://127.0.0.1:4174/fold-orchard/>.

The game also works from `file://`; a local server is recommended for reliable
download behavior.

## Controls

- **Pointer/touch:** drag the red divider through all three magnetic widths,
  then release.
- **Keyboard:** focus the divider. Left/Right visits adjacent creases; Home/End
  traverses every intermediate crease to that edge; Enter commits.
- **Escape / interrupted pointer:** safely restores the starting width.
- **Signal weather:** the collapsed panel can simulate focus-away, neutral task
  phases, and return.

Early release is not failure: the paper unfolds and nothing is committed.

## Ambient contract

The prototype uses `../shared/ambient-source.js`, but deliberately does not use
its productivity-oriented default pet binding.

Only coarse focus/task pulses are observed. While away:

1. the first phase selects one neutral topology permutation;
2. unlimited later events coalesce without changing it;
3. return applies the shift once and clears the pending state.

Task content, duration, approval details, event count, and completion result
have no mechanical or visual value. The standalone mock buttons and a future
host adapter use the same reducer.

Short browser visibility changes under 650 ms are ignored. If attention leaves
during the landing choreography, the artifact's owned absolute clock continues
to govern the fold: sleep and any topology shift are deferred until the
artifact is sealed. Returning reconciles directly from the absolute timestamp,
so throttled animation frames and replaced pet states cannot soft-lock it.

## Real pet art

The prototype imports `../shared/pet-sprite.js`,
`../shared/pet-sprite.css`, and the assets in
`../shared/assets/chatPet/`. No assets are copied.

Used states:

- `idle` with tracking — watches the divider
- `searching` — inspects a magnetic seam
- `falling` — crosses the committed fold
- `splat` — lands
- `cool` — holds the alternate-route punchline
- `sleep` — focus away
- `waking` — return after a topology shift

The pet is always upright, unmodified, integer-scaled, and positioned at whole
CSS pixels. It is never tinted, stretched, rotated, masked, or interpolated.
Only `idle` uses tracking in this prototype.

## Architecture

```text
index.html   semantic shell, simulated pane, artifact dialog, signal controls
style.css    constructivist cutaway presentation and responsive layout
rules.js     pure magnetic, topology, route, interruption, artifact rules
game.js      input, pet choreography, canvas room/artifact rendering, signals
selftest.js  dependency-free Node/browser regression checks
```

## Tests

```sh
node selftest.js
```

The suite covers:

- three magnetic widths and snap/clamp behavior
- complete Home/End traversal and Home → Enter browser flow
- one topology selection per away epoch and unlimited-event coalescing
- per-epoch coalesced-count reset
- inspect → fall → splat → cool route transitions on an absolute commit clock
- hidden-time jumps, replaced pet state, deferred sleep, and watchdog recovery
- deterministic three-layer artifacts
- deterministic order-derived Bloopy marks
- early-release and interruption safety

The same suite runs in the browser and reports in the collapsed signal panel.

Development contracts:

- `?debug=1` exposes only
  `window.__game = { state(), snapshot(), simulateAway(), reset() }`.
- `?motion=reduced` forces reduced motion through both the app and shared pet.
- `?selftest=1` adds browser layout, shared-pet hygiene, integer-scale,
  whole-pixel, asset-reference, motion-forwarding, and overflow checks.

## Deliberate cuts

No manipulation of real VS Code panes, freeform construction, platforming,
jumping controls, hazards, collectibles, gameplay clock, scoring, task-result
coloring, unseen-event ledger, or reward for longer absence.
