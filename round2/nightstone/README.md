# NIGHTSTONE

*A dark mineral specimen you press by hand, beside your editor.*

There is one stone. You drag **Bloopy** — the real VS Code pixel pet — against its
crown and **hold**. A harmonic beat slows in your ears as the press *seats*; three
detents catch; at resonance (about **6–10 seconds**) Bloopy stamps **exactly one
facet and one note**, then loves it. Four facets name the specimen and give you its
small, **awkward lullaby** to replay. While you work, an agent only stirs the
**weather** in the case. If you step away, Bloopy sleeps — and may leave **one quiet
gift facet** for you, once per absence.

It is not a dashboard. Nothing here is graded, and a green build is never prettier
than an error or an idle hour.

---

## Run

No build, no dependencies, no network. It uses the shared pet runtime and art in
`../shared` **in place** (no copies). Serve `round2/` so the shared paths resolve:

```bash
cd round2
python3 -m http.server 8860
# open http://localhost:8860/nightstone/
```

`file://` renders too, but a local origin is best (asset preload + audio).

- `?seed=<word>` chooses the specimen (deterministic). Default is one persistent stone.
- `?motion=reduced` (or `?motion=full`) forces reduced/full motion at boot and forwards
  it to the pet (`pet.setReducedMotion`) and the audio/visual engines.
- `?debug=1` exposes a small `window.__ns` handle plus the standardized
  `window.__game = { state(), snapshot(), simulateAway(), reset() }` contract surface
  (off by default). `simulateAway()` runs one focus‑away epoch; `reset()` un‑presses the
  current specimen (same seed — never a new stone or a collection).

---

## The ritual

1. **Drag Bloopy onto the stone's crown** (a forgiving *pressure pocket*) and hold.
   Or focus him, **arrow-key him onto the stone**, and **hold Space / Enter** — the
   keyboard hold only counts while he's actually in the pocket.
2. **Feel the beat slow.** Two near-unison tones sum to an audible *beat*; as the
   press seats, the beat frequency falls toward zero. Three **detents** catch and
   settle on the way, lit as three **brass lamps** on the plinth — so with sound
   off (or motion reduced) you can still read how far you've come. It is never a bar.
3. **Let go any time — it's genuinely humane.** A brief slip is held through a short
   grace, and past that the seat only settles back to the **last detent you earned**.
   A half-second slip never erases an eight-second hold; re-holding resumes from there.
4. **Resonance** (a subtly-varied **6–10 s** of holding — honestly measured [6.6, 9.8]s
   across seeds) → Bloopy plays his `buttonPress` to **stamp one facet and one note**,
   then `love`. The stone compresses, dust lifts, the note rings. A steady (non-flashing)
   ring closes on the crown in the final approach — the "about to lock" tell.
5. **Four facets** engrave the brass label with the specimen's name and unlock
   **Replay lullaby**. After that, **holding the finished stone makes it sing** — the
   press becomes a gentle replay, not another facet.

**A gift while you're away.** When focus leaves and returns — via the mock panel **or a
real window blur / tab switch**, all funnelled through one gate so nothing double-counts
— Bloopy sleeps and wakes (`sleep`/`waking`), and **at most one** quiet, off-palette
**gift facet** may appear, once per absence, regardless of duration or results. When the
small gift pool is full, a later absence is acknowledged **peacefully** (no anxiety, no
counter). Gift facets are "his": dim, cool, and silent (they add no note).

**Safety.** Losing the window, hiding the tab, a cancelled pointer, or lifting the key
**ends the hold immediately** — a press can never advance or complete while unattended.

**Reveal / clapping.** Naming the stone (or the **Reveal** button) plays the pet's
`clapping` and replays the lullaby.

---

## The stone / environment carry the pressure — the pet is never touched

The brief was explicit: holding must feel *sensuous, not like a progress bar*, and
the **pet pixels must not be modified, rotated, or tinted**. So all the "pressure"
lives in the stone and the room:

- **Harmonic beating** (two oscillators converging to a still tone at resonance).
- **Pressure deformation of the stone** — a vertical squash and a crown dimple.
- **Rising dust** at the contact; **detent taps** as it settles.
- **Rim-light beating** on the stone and a spotlight that steadies as it locks.

Bloopy only ever uses his **authored sprite timing** at the right beats — `idle`
while you press, `buttonPress` to stamp, `love` after resonance, `sleep`/`waking`
around absence, `clapping` at reveal — drawn straight from the shared runtime,
un-tinted and un-rotated.

---

## Agent signals change the *weather* only

Task started / done ✓ / done ✗ / approval / drafting / focus all feed a **neutral
weather** layer (the drift and population of dust motes). **Pass and fail are treated
identically** — there is no branch that makes success brighter. Swap in the panel's
**Random signals** and the keepsake is provably unchanged; only the gusts move.

Open the collapsible **agent & focus signals** panel to drive all of this by hand,
run a scripted agent, or fire a random storm.

---

## What NIGHTSTONE deliberately does *not* have

No second stone or collection. No grades, quality tiers, or scores. No polishing,
cracking, or maintenance. No streaks. No music editor and no freehand carving — the
facets and notes are the stone's own, revealed by your patience, not authored by
your cursor. And no idle accumulation: nothing accretes from elapsed time — only
from a completed press, or a single gift across an absence.

---

## Files

```
index.html            scene + collapsible mock agent/focus panel
css/nightstone.css     dark mineral specimen styling
js/ns-core.js          pure model: RNG, stone, phrase, name, PressModel, GiftModel,
                       SessionCore (Node-requirable, window.Nightstone)
js/ns-audio.js         WebAudio: harmonic beating, detents, struck notes, lullaby
js/ns-render.js        specimen scene, stone deformation, facets, dust, reveal
js/main.js             wiring: shared pet, drag+pocket press, weather, focus, reveal
selftest.js            headless + browser tests
selftest.html          runs selftest.js in a browser and prints results
```

Shared runtime consumed in place: `../shared/pet-sprite.{js,css}`,
`../shared/ambient-source.js`, `../shared/assets/chatPet/` (no copies).

---

## Tests

```bash
node selftest.js          # 38 assertions
```

…or open `selftest.html` in a browser for the same suite. Coverage:

- **pressure pocket** — a continuous hold always resonates within the advertised
  **6–10 s** (measured [6.6, 9.8]s across 120×4 seeded presses), with subtle per-press
  variation (no tiers), stamping exactly one facet + one note; three detents settle first.
- **humane early release** — a 0.5 s slip within a grace window loses nothing; a longer
  release settles only to the **earned detent floor**, never erasing an 8 s hold;
  re-holding resumes and still resonates. A slip before any detent settles to 0.
- **focus gate** — real window blur/visibility and the mock panel share one gate, so
  simultaneous away signals collapse to a **single epoch** (no duplicate gifts).
- **one gift per epoch** — a focus-away→return adds exactly one gift; a bare return
  adds none; a new absence gifts again — independent of duration or results — and the
  finite gift pool peacefully adds nothing once exhausted.
- **visual caps** — the throb frequency is capped **≤3 Hz** (never a strobe), reduced
  motion eliminates it (0 Hz), and the imminent-resonance cue exists only in the final
  approach.
- **random-signal equivalence** — a heavy random agent stream leaves the keepsake
  snapshot (facets, notes, name) byte-identical while the weather gusts move; a pass
  and a fail move the weather identically (**no valence**).
- **determinism** — the same seed yields the same stone, silhouette, four uneasy
  intervals, and specimen name; different seeds differ.

Additionally verified live in a browser (`?debug=1` handle): keyboard Space only
presses while in the pocket; a window blur at seat 0.9 ends the hold and leaves the
seat parked at its detent floor with **no unattended facet**; blur+visibility = one
epoch; a full wired press stamps one facet; four facets reveal and name the stone;
holding the finished stone replays its lullaby; muted + reduced-motion run cleanly;
and the stone layout clears the (collapsible) signal panel on narrow/mid widths.

Additionally verified live in a browser: a real held press seats and resonates at
~8.2 s; a sustained hold weaves all four facets and names the specimen; the gift
lands on return from focus-away; random signals churn the weather with the stone
unchanged.

---

*The moon is not entirely decorative — but the gift is his to give, not yours to earn.*
