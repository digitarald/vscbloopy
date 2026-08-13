# THE HELD CAUSE

**Bureau of Small Mishaps · Bench 3**

A forensic evidence bench that lives beside your editor. While you were not
looking, Bloopy attempted one small repair and got it slightly wrong. The
incident is now frozen on the bench in three frames. You do not fix it. You
reach into a thick physical ring of time, turn it about eight degrees, and
amend the *cause* — then watch, for five seconds, what nearly happened
instead.

Both outcomes are kept. Neither is the correct one.

---

## The one incident

There is exactly one hand-authored mishap. It is not generated, not seeded,
not branching, and it does not have a better ending.

> **HC-0447 — THE OVERTIGHTENED C**
> Exhibit A: resonance pin, brass, one (1).
> He held the pin while it was still ringing and wound it one turn too far.
> The pin let go. He followed it down. No harm recorded; some dignity
> unaccounted for.

The cause you can amend is not *"wind it less."* It is **when he let go.**

Rotating the ring does not pick between options. Each detent seats one clause
of a single sentence:

| Detent | Angle | Clause seated |
|--------|-------|----------------|
| 1 | 2.7° | `LET GO` |
| 2 | 5.4° | `A BREATH EARLIER,` |
| 3 | 8.0° | `WHILE IT WAS STILL SINGING.` |

Three detents compose the whole amended cause. Fewer than three and the bench
will not accept it — a half-sentence is not a cause.

---

## Controls

| Input | What it does |
|-------|--------------|
| **Press and drag the ring** | Touching it wakes him. Dragging turns it. |
| **Arrow keys** (ring focused) | Same gesture, in nudges. `←/↓` eases back, `→/↑` turns forward. |
| **Enter / Space** (ring focused) | Touch the ring while dormant. |
| **Tab** | Everything is reachable: ring, buttons, replay. |
| **PLAY THE INCIDENT** | Re-enact the original, as recorded. |
| **REPLAY** (either keepsake half) | Watch that half again. |
| **MOCK AGENT / FOCUS panel ▾** | Collapses. Simulates a background agent and focus loss. |

The ring is **viscous on purpose.** It resists at roughly 1.9°/s in free
travel and drops to 0.52°/s inside a detent's grab zone. That material —
not a timer — is what makes the full eight-degree sweep take about six
seconds. You cannot rush it and you are not being timed.

The ring **ratchets.** A seated clause never comes back out. Releasing,
reversing, blurring the window, or closing the tab mid-turn can never undo
work you already did.

---

## The rule: absence may author, never audit

This is the whole ethic of the thing, and it is enforced by tests.

**Absence may author.** Time you spend elsewhere can deepen the incident —
the bench records that it *sat*, as extra rings of sediment around the dial
and as a different filing name on the keepsake. That is texture, not credit.

**Absence never audits.** Nothing here measures you.

- Being away can only ever *add*. It never subtracts, decays, or expires.
- Any amount of absence coalesces into **at most one** pending incident.
  Away for four seconds or four days, you come back to the same single mishap,
  slightly more settled. There is no queue and no backlog.
- Once a case is sealed, absence is ignored entirely.
- Dwell **locks the instant you first touch the ring**, so being pulled away
  mid-gesture cannot change the keepsake underneath you.
- There is no score, no streak, no combo, no rank, no inventory, no secret,
  no branching tree, and nothing about your actual work.

Blurring the browser window does exactly what `SIMULATE AWAY` does. That is
deliberate — the panel is honest about the whole mechanism.

---

## Phases and sprite states

Every phase maps to one of **seven** real sprite states from the shared
runtime. No others are used anywhere, and the selftest enumerates every phase
at every elapsed time to prove it.

| Phase | Sprite state | Duration | What you see |
|-------|--------------|----------|--------------|
| `DORMANT` | `sleep` | ∞ | Asleep beside Exhibit A. The incident keeps. |
| `REENACT` | `falling` → `splat` | 5000 ms | The original, as recorded. |
| `WAKING` | `waking` | 880 ms | You touched the ring. He surfaces. |
| `AMENDING` | `idle` (tracking) | ∞ | He watches your cursor while you turn. |
| `COMMITTING` | `buttonPress` | 2850 ms | He sets the amended cause into the bench. |
| `RESIM` | `cool` | 5000 ms | The alternate outcome, watched in full. |
| `SEALED` | `idle` | ∞ | Both halves on file. |
| `REPLAY_LEFT` | `falling` → `splat` | 5000 ms | What happened. |
| `REPLAY_RIGHT` | `cool` | 5000 ms | What nearly happened. |

`falling` loops until `splat` lands at 1440 ms, then `splat` holds for the
rest of the five seconds. `RESIM` runs a full five seconds even though `cool`
holds terminally at 1640 ms. Both terminal holds are the point, and both
halves get exactly the same five seconds — see below.

---

## The two halves are equal, and the tests enforce it

Nothing here is the good ending. The amendment is not a repair — it is a
different small mishap with a different small cost.

> **WHAT HAPPENED** — held on through the third wind.
> The pin let go first. The note stopped on its way down.
>
> **WHAT NEARLY HAPPENED** — let go a breath earlier, while it was still
> singing. The pin landed flat and kept the note. It has not stopped since.

Equality is structural, not a promise:

| | original | alternate |
|---|---|---|
| running time | 5000 ms | 5000 ms |
| staged caption lines | 4, at 0 / 1200 / 2600 / 4000 ms | 4, at the same cues |
| card stock, border, shadow | identical | identical |
| replay control | yes | yes |
| verdict words | none | none |

Four assertions hold this in place. They compare the two durations, the two
stage tables cue-for-cue, the number of distinct lines the machine actually
emits for each half, and both halves against a verdict-word regex
(`better/worse/correct/wrong/success/fail/fixed/saved/should have/…`) plus a
prose-length ratio. In the browser, a fifth compares the two cards'
`backgroundColor`, `filter`, `boxShadow` and `opacity` and fails if either one
carries a gold accent the other lacks.

## The keepsake

Sealing produces one split card, both halves on the same manila stock, joined
by a perforated spine reading `KEPT TOGETHER`. Both halves replay.

Pressing **REPLAY** plays on the bench, which may be scrolled off-screen. The
bench is brought into view, marked with a `PLAYING — <half>` tag, and the
change is announced to a live region. Playback is never invisible.

The name and serial are a pure function of
`incidentId | dwell | detents` via FNV-1a — byte-identical in node and every
browser, stable across 200 repeats. Dwell changes the *filing name* and the
card's hue. It never changes a rank, because there is no rank.

The keepsake persists to `localStorage` under `heldcause.v1`. `FORGET` erases
it. Junk in storage is refused without throwing.

---

## Interruption safety

Designed for 10–30 second check-ins beside real work.

- Leaving mid-turn **parks** the gesture; the ring keeps your place.
- Leaving mid-outcome **pauses** it; it resumes where it stopped, never cancels.
- Parking a replay is harmless.
- A stalled tab that returns with a 60-second frame delta cannot skip a phase.
- Coming back never shows a wall of accumulated anything.

Focus is handled by exactly two machine methods, `leaveFocus()` and
`returnFocus(awayMs, thresholdMs)`. Both are idempotent, and `returnFocus`
resumes **at most once** and never coalesces an absence that already counted
as a park. Sequencing park / resume / absence by hand is what strands him
asleep mid-outcome, so the app is not allowed to do it. Repeated blur/focus
storms through every busy phase are a regression test.

**Nothing waits for a tidy exit.** Every seated clause, every dwell, every
away transition and every pause is written to storage the instant it happens.
Closing the tab in the middle of a turn is the same as parking it: reopen and
the ring is exactly where you left it, reading `RESUME THE TURN`.

**An eager hand is not punished.** He takes 880 ms to wake, and any twist you
make inside that window is *banked* — accumulated from the moment of
pointerdown and handed to the ring in full the instant it opens. Banked
degrees are fed to the same rate-limited material, so an early twist buys
position, never speed.

---

## Running it

Zero dependencies. No build step. No network. No bundler.

```sh
# from the round2 directory, so ../shared resolves
cd round2
python3 -m http.server 8080
# then open http://localhost:8080/held-cause/
```

### Query parameters

| Parameter | Effect |
|---|---|
| `?debug=1` | exposes `window.__game` — `state()`, `snapshot()`, `simulateAway()`, `reset()`. Absent otherwise. |
| `?motion=reduced` | forces reduced motion regardless of the OS setting |
| `?motion=full` | forces full motion, overriding an OS reduce preference |
| `?selftest=1` | runs the suite and prints a results panel |

`?motion=` is authoritative in CSS as well as JS: it sets `html[data-motion]`,
the `prefers-reduced-motion` block is scoped to
`html:not([data-motion="full"])`, and the resolved policy is forwarded to the
shared runtime via `pet.setReducedMotion('auto' | true | false)` so the
sprite's frame timing agrees with the page instead of drifting from it.
All six OS × URL combinations are verified.

It also runs directly from `file://` — open `held-cause/index.html`. The
shared sprite runtime renders fine from `file://`; only its optional
`preload()` needs an origin, and this prototype does not call it.

### Tests

```sh
node js/selftest.js            # 43 headless assertions
```

or in the browser:

```
held-cause/index.html?selftest=1   # the same 43, plus 17 DOM checks = 60
```

The suite covers nine groups: ring physics and detent timing; the state
machine and its exact sprite vocabulary; absence coalescing; interruption
safety (every busy phase driven through three blur/focus cycles); keepsake
determinism; content rules (no score/guilt/work content); **equal framing** of
the two halves; persistence round-trips including mid-gesture snapshots; and
browser DOM wiring — early-input banking, replay visibility, equal card weight
no horizontal overflow at phone widths, no ancestor filter, whole-pixel
placement, the `?debug=1` handle shape and gating, and the `?motion=` policy.

Run the browser suite at a narrow viewport too — the layout assertions are
width-sensitive and are meant to be checked at 320 px.

---

## Accessibility

- The ring is a real focusable `slider` with `aria-valuenow` / `aria-valuetext`.
- Phase changes and the seal announce through a polite live region.
- `prefers-reduced-motion` drops the film grain, the doubled gel lag, and most
  suspended flecks. It never removes the mechanic: the ring still resists and
  the five-second outcome still plays in full, because those are the content.
- Everything is keyboard reachable. Nothing is timed against you.
- Starting a replay announces which half is playing and how long it runs.
- `?motion=reduced` and `?motion=full` override the OS in both directions.
- Down to 320 px nothing overflows the viewport. The tableau stacks, the ring
  scales to `72vw`, the clause strip becomes one column — and Bloopy keeps
  **integer scale 3**, never a fractional resample. `buttonPress` is a wide
  240 px frame that hangs to the right of the 144 px body, so the phone layout
  left-aligns him to give it room, and `overflow-x: clip` on the bench
  guarantees it can never create a horizontal scrollbar. A browser assertion
  checks the pet's width is an exact multiple of 48 px.

---

## Pixel hygiene

Two rules the portfolio contract asks for, both asserted in the browser suite:

- **No `filter` anywhere in the pet's ancestor chain.** A filter on an ancestor
  pushes the subtree into its own compositing layer, which resamples pixel art
  and creates a containing block. The bench shadow used to be a
  `drop-shadow()` on `.pet-stage`; it now lives on the `::after`
  pseudo-element, which is a sibling box rather than an ancestor. A test walks
  every ancestor up to `<html>` checking both `filter` and `backdrop-filter`.
- **Whole-pixel placement.** Flex centring and `clamp()` gutters land the
  sprite on fractional device pixels — measured at `top 719.391` on a 1367 px
  viewport at dpr 1.25. `snapPet()` measures the root's rect and cancels the
  sub-pixel remainder with a `transform`, re-running on resize, on every state
  change, and every 45 frames as a self-heal. The runtime only writes CSS
  custom properties on that element, so `transform` is safely ours.

Verified whole-pixel at 320 / 375 / 414 / 768 / 1024 / 1280 / 1440 / 1537 px,
and at dpr 1.25 across all seven sprite states.

---

## Assets

Uses the shared runtime by reference only — nothing is copied:

- `../shared/pet-sprite.js` / `pet-sprite.css` / `assets/chatPet/`
- `../shared/ambient-source.js`

`ambient-source.js` is used strictly as an attention signal. `bindToPet()` is
deliberately **not** used, because its default map reaches for states outside
this prototype's sanctioned seven. The phase machine owns every sprite state.

Everything else — the three incident frames, Exhibit A, the time ring, the
bench — is drawn procedurally to a canvas at low resolution and scaled with
smoothing off, so it is genuinely pixel art rather than crisp vectors.

---

## Files

```
held-cause/
  index.html
  css/style.css
  js/incident.js     the one mishap + pure deterministic keepsake sealer
  js/ring.js         viscous ring physics, detents, ratchet   (DOM-free)
  js/machine.js      phases, sprite mapping, absence, park/resume (DOM-free)
  js/app.js          all DOM, canvas drawing, input, persistence
  js/selftest.js     43 node assertions, 60 in the browser
  README.md
```

`incident.js`, `ring.js`, and `machine.js` are deliberately DOM-free so the
rules can be tested without a browser at all.
