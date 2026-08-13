# GLOWLOOM POND

*An art‑game about co‑creating with affectionate creatures.*

Feed a koi and it gifts you a **luminous thread**, bonded to **Bloopy** — a soft,
spring‑following blob companion. Guide Bloopy around glowing **pearl anchors** and
let the thread **cross itself**: each closed loop **crystallizes** into a shard of
**stained‑glass habitat**, alive with tiny drifting motes. After ~90 seconds the
pond slips into **dusk**, fireflies rise, stars come out, and your work is sealed
as a unique **collectible night garden** you can save and replay.

It’s not tracing polygons. It’s weaving light with a creature that likes you back.

---

## How to play

1. **Guide Bloopy** with your pointer (or **arrow keys / WASD**). Bloopy follows on
   a soft spring — it never *is* the cursor, it *chases* it, wobbling and glancing
   about.
2. **Feed the koi**: **tap** the water (or press **Space / F**) to toss a morsel.
   Feeding is a *tap*, so dragging to steer never feeds by accident. The koi darts
   over, eats with a little gulp, and a thread of light bonds to Bloopy.
3. **Weave a habitat**: move Bloopy so the trailing thread **loops over itself**.
   As a closure becomes imminent a soft dashed cue and a faint fill appear — your
   "about to weave" tell. The enclosed shape crystallizes into stained glass with a
   shockwave, a chime, and a scatter of sparks.
4. **Deepen it**: enclose more **pearls**, **overlap** earlier habitats so colours
   blend, keep the **bond** warm by feeding, and close loops in quick **streaks**.
5. **The clock waits for you.** Dusk's 90-second countdown only *begins after your
   first woven habitat* — learning to feed and weave never costs you the run.
6. **Dusk** falls near 90s. The garden is held for an unobstructed beat, then sealed
   into a keepsake with a poetic name, your **best** Resonance, **Save image**,
   **Replay this seed**, **View garden**, and **Weave another**.

Nothing is lost by playing “wrong.” Small, tender loops are cherished as much as
grand ones — the game rewards affection and colour, not efficiency.

---

## Controls

| Action | Input |
| --- | --- |
| Move Bloopy | Pointer / drag · Arrow keys · WASD |
| Feed the koi | **Tap** the water (a tap, not a drag) · **Space** · **F** |
| Weave a habitat | Loop Bloopy so the thread crosses itself |
| Mute / unmute audio | **M** · 🔊 button |
| Reduced motion | Motion button (follows your system setting by default) |
| Pause / resume | **P** (auto‑pauses when the tab is hidden, resumes on return) |
| Weave again | **R** (after dusk) |
| Help | **H** or **?** · **Esc** to close |

---

## Scoring — a few unusual, deliberate choices

The tally is called **Resonance**, not “points,” because it measures how richly you
co‑created, not how fast you optimized. Each closed loop earns:

- **Enclosed area — with diminishing returns.** Area is scored by its *square root*,
  so a dozen tender loops are worth more than one giant lazy one. Big gestures help;
  they don’t dominate.
- **Anchor complexity — super‑linear.** Enclosing more **pearls** in a single loop
  scales by `pearls^1.5`, so ambitious loops that gather several anchors feel
  genuinely special.
- **Lullaby bonus.** A tiny, intimate loop hugging a *single* pearl earns a bonus —
  the game explicitly values small, quiet acts of care.
- **Colour overlap & harmony.** Overlapping earlier habitats blends their glass and
  pays out; if the new hue is *analogous or complementary* to what it overlaps
  (real colour‑theory relationships), you earn an extra **harmony** bonus.
- **Closure streaks.** Loops closed in quick succession build a multiplier (capped,
  so it stays a flow reward, not an exploit).
- **Bond warmth.** Feeding the koi keeps the thread warm, and warmth **enriches every
  habitat** you weave. Generosity is mechanically rewarded.
- **Golden loops.** Rarely a loop crystallizes **golden** — a jackpot with brighter
  glass, petals, and a shimmering arpeggio.

---

## Rare emergent surprises

Now and then the pond offers something unbidden (each on a cooldown, so it stays
special):

- **Constellations** — the pearls briefly remember a line of stars.
- **Firefly hushes** — a drifting swarm blooms in.
- **Shooting stars** — a wish crosses the water.
- **Auroras** — colour ripples across the surface.
- **A second koi** — a mate arrives and the two dance for a while.

They’re logged poetically in the status line and announced to screen readers.

---

## Features

- **Tactile spring‑following** companion with squash‑&‑stretch, blinking, and a gaze
  that turns toward the koi.
- **Persistent light‑ribbon** that lingers and fades like light‑painting, with
  robust self‑intersection loop detection. After **every** crossing the detection
  buffer resets to the crossing point, and a lockout applies, so retained ribbon
  history can never cascade one gesture into a pile of habitats — weaving stays
  deliberate. A **prospective‑closure cue** (dashed connector + faint fill, plus a
  soft ready tone) forecasts a closure a few frames early so the first weave is
  discoverable and predictable.
- **Tap‑vs‑drag feeding**: feeding is a deliberate *tap*; steering by drag never
  drops food by accident (great for touch).
- **The clock waits for you**: the 90‑second dusk countdown only starts after your
  first successful weave, so learning never eats the run.
- **Queued messages**: closures and surprises **stack** rather than overwrite, and
  each closure shows a concise breakdown — area, pearls, overlap %, harmony,
  streak, warmth (and GOLDEN) — so you can read how a score was earned.
- **Procedural stained‑glass** habitats: leaded facets, hue‑varied glass cells, an
  outer came glow, and living motes drifting inside — each shard cached to an
  offscreen canvas for smooth performance as they accumulate.
- **Loop shockwaves**, rich particle bursts, drifting motes, petals, and bubbles.
- **Ambient procedural audio** (WebAudio): a breathing drone pad, pentatonic bells
  that climb with your streak, plus mechanic‑specific motifs — a koi **gulp** on
  eating, a rising **bond** chord on first feed, a soft **ready** shimmer when a
  closure is imminent, water ploops, pearl plucks, and a warm dusk swell. Fully
  **muteable**.
- **Dusk finale**: the pond darkens to night, fireflies and stars emerge, and after
  a brief **unobstructed viewing beat** the garden is sealed as a named, saveable
  collectible with a full stat breakdown. **View garden** dismisses the modal to
  admire it; a floating **Summary** button brings it back.
- **Persistent best + seed replay**: your best Resonance is saved locally, and any
  garden can be **replayed on its exact seed** (same layout and name) or rerolled
  fresh.
- **Deterministic keepsakes**: the garden’s poetic name is seeded, so a given garden
  always carries the same name.

---

## Accessibility

- **Reduced motion**: respects `prefers-reduced-motion` automatically, with a manual
  toggle. It calms particles, disables screen shake, and quiets the ambience —
  without removing the core play.
- **Full keyboard play**: a virtual cursor Bloopy follows (arrows/WASD), feeding on
  Space/F, and keyboard access to mute, pause, help, and replay.
- **Screen‑reader announcements** via an `aria-live` region for feeds, closures,
  streaks, surprises, and the final garden.
- **Labelled controls** with `aria-pressed` states and a focusable, described play
  area. Focus is moved to the replay button when the garden completes.
- **Audio is opt‑in on first gesture** (respecting autoplay policies) and always
  mutable.

---

## Running it

No build, no dependencies, no network — everything is procedural.

- **Simplest:** open `index.html` directly in a modern browser (the scripts are
  classic `<script>` tags, so `file://` works).
- **Recommended (so image saving always works):** serve the folder, e.g.

  ```bash
  cd glowloom
  python3 -m http.server 8848
  # then open http://localhost:8848/
  ```

Headphones and sound‑on are lovely, but not required.

---

## Project layout

```
glowloom/
├── index.html          # markup, overlays, HUD, ordered <script> tags
├── css/style.css       # dark glassy pond aesthetic (CSS‑procedural, reduced‑motion aware)
├── js/
│   ├── utils.js        # math, seeded RNG, noise, colour, geometry, name generator
│   ├── audio.js        # WebAudio ambient pad + pentatonic bells + cues
│   ├── particles.js    # bounded particle pool (sparks, motes, shockwaves, petals, bubbles)
│   ├── entities.js     # Bloopy, Koi, Pearl, Food, Ribbon, Habitat, ambient wonders
│   ├── game.js         # phases, weaving/closure, scoring, surprises, dusk, collectible
│   └── main.js         # canvas/DPR, input, UI wiring, the loop
├── smoketest.js        # headless Node test harness (mocks canvas/audio; no browser)
└── README.md
```

### Development

A dependency‑free headless test drives the full simulation (feeding, weaving,
closures, scoring + score breakdown, timer arming on first weave, surprises,
dusk → viewing beat → freeze, determinism, and — importantly — a **30‑second
continuous‑circle regression** that asserts closures stay bounded to ~one habitat
per lap rather than cascading) without a browser:

```bash
node smoketest.js
```

---

*Made with care by Team Glowloom. Be kind to your koi.*
