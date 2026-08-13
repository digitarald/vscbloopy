# BLOOPY, HOLD THIS!

*A one-night shift as the emergency plug of a failing aquarium.*

The tank is springing leaks. You have exactly one asset: **Bloopy**, a squishy blob
who can be stuffed into a hole. He is a *temporary* fix — the permanent fix is the
fish, who ferry repair bubbles to cracks, but who will not swim anywhere near a jet
of pressurised water.

So the loop is: **plug it, calm it, feed them, let them mend it, yank Bloopy out,
run to the next hole.** Survive until sunrise.

Everything here is procedural — canvas drawing, WebAudio synthesis, no images, no
fonts, no network, no build step, no dependencies. Open `index.html` and play.

---

## Run it

```bash
open index.html                 # works straight from file://
# or, for a proper origin:
python3 -m http.server 8817     # then visit http://127.0.0.1:8817/
```

## Controls

| Input | Action |
| --- | --- |
| **Drag Bloopy** | Move him. Near a leak he leans in, locks eyes on it and gets sucked into place. |
| **Release** | He *stays* plugged. Let go and go do something else. |
| **Grab + yank (>130px)** | Pop him off. The goo resists, stretches, then snaps. |
| **Click / tap the water** | Drop a food pellet (max 6). |
| **WASD** / arrows | Move the cursor (keyboard play). |
| **Space** / **E** | Grab or release Bloopy. |
| **F** | Drop food at the cursor — only lands if the cursor is inside the tank, same rule as clicking. |
| **Q** | Jump the cursor to the most urgent leak (cycles by pressure × severity). If you're holding Bloopy, he comes with you. |
| **Shift** | Move the cursor faster. |
| **M** · **P**/**Esc** · **H** · **R** | Mute · pause · help · restart. |

## How the tank works

- **Leaks** drain faster the deeper they are (pressure). A leak above the waterline
  goes quiet — so as the water drops, the fight moves to the floor.
- Ignore a leak and it **widens**: drip → stream → gusher. Bigger cracks need more
  repair bubbles (1 / 2 / 3, shown as pips).
- **Bloopy** stops the drain entirely (a gusher still weeps ~16%). Holding costs
  stamina — the ring around him. At zero he **blows off**, sees stars for 2.4s, and
  the leak reopens angrier.
- **Fish** get hungry, get fed, and a fed fish carries a **repair bubble**. They
  refuse to approach spray and will **panic-dart** away from it. A leak Bloopy is
  plugging is calm water — that's your repair window. The green pulse ring on a leak
  means "safe to repair right now", and the dark pill of **pips** next to it is how
  many bubbles that crack still needs.
- **If a carrier can't get through**, it doesn't fail silently: it swims at the leak,
  hits the wall of fear, shouts **!**, its bubble turns orange and shakes, and the HUD
  says how many fish are stuck. That is the game telling you to stop feeding and start
  plugging.
- **Bloopy's grip** is shown twice on purpose: a ring around him *and* a bar parked
  clear of his body, because on touch your thumb is sitting on the ring. Under 34%
  the bar reads `SLIPPING!` and the tank rim flashes.
- **Sealing** a leak refills the tank a little. Chain bubble deliveries within 4s for
  a **combo**; the seal pays out the multiplier.
- **Water critical?** You get one automatic **emergency top-up** per shift, and if you
  drown anyway, the **bucket brigade** restores you mid-shift for a score penalty
  instead of throwing the run away.

## Why feeding sometimes stalls (and what stops it being unfair)

Fear radius scales with a leak's spray, so several gushers can blanket a lot of water.
When the tank is *also* low, the swimmable band is thin and those radii used to cover
essentially all of it — every carrier bounced forever, no repairs landed, and the run
died for a reason you could not see. Two things now prevent that:

- `L.fearScale()` shrinks every fear radius with the remaining swimmable depth
  (down to 42% at the bottom), so there is always a corridor to squeeze through.
- The blocked state is loud (shout, orange bubble, refusal arc, HUD count, coach line),
  so the failure is legible and the fix — plug one, calm the water — is obvious.

The mechanic is intact: spray still repels fish, and a wall of gushers is still a
crisis. It just can't lock you out invisibly any more.

## Scoring

Action score + water saved + fish happiness + combo bonus − bucket brigades.
Rank is a judgement of the *whole shift*: an S needs a full tank **and** happy fish
**and** no rescues, not just a big number. S / A / B / C / D.

## Secrets

There are five. No hints beyond these:
one involves letting Bloopy fall asleep, one involves getting him airborne, one
involves being nice to a fish, one involves *not* tapping the glass, and one is a
four-letter word you can type.

---

## Design notes — what was stolen, and from where

The brief was to steal principles from VS Code's design language. Specifically:

- **Bursty panic, not a steady drip.** Leaks arrive in telegraphed bursts (`⚠ PRESSURE
  SPIKE`, groaning pipes) followed by a deliberate calm gap. Constant pressure reads
  as noise; punctuated pressure reads as drama and gives you room to breathe and plan.
- **Predictive drag body-language.** Before you commit, the interface tells you what
  will happen: Bloopy leans toward the nearest leak, a dashed ghost shows the exact
  seat, a tether line connects them, his eyes lock onto the target, and a suction
  force starts pulling. The drop is confirmed *before* you release.
- **Humane failure and retry.** Running dry isn't a wall. There's a one-shot emergency
  valve, a nine-second gasp countdown with a clear instruction (`SEAL A LEAK TO
  REFILL`), and a bucket brigade that resumes the shift instead of resetting it.
  You pay in rank, not in progress.
- **Quantized eye gaze.** Bloopy's pupils don't track smoothly — they snap between 16
  discrete directions on a ~130ms timer, with three magnitude steps. Discretised
  attention reads as *deliberate thought*; smooth tracking reads as a physics toy.
  The fish do the same on a coarser 12-step wheel.
- **Rare secret interactions.** Five easter eggs that reward curiosity and idleness,
  including one you can only find by *not* playing optimally for twelve seconds.
- **Readable escalating states.** Every stage change is announced on three channels at
  once: visual (crack growth, jet length, red vignette, gasp line, drying streaks on
  exposed glass), audio (hiss volume, pad tension, tempo, alarm), and text (wave
  banners). You should never be surprised by a state you weren't warned about.
- **Reduced motion is a first-class mode.** `prefers-reduced-motion` is honoured
  automatically and there's a manual toggle (✳). It cuts particle counts, removes
  screen shake and flashes, disables CSS pulse animations, and drops the strobing
  fear-radius overlays — without removing any information.

### Juice inventory

Soft-body Bloopy (24-point spring ring with neighbour smoothing, velocity-driven
squash & stretch, hole-stuffing deformation, taffy-cone stretch under load, a nub that
bulges out the far side of the glass, goo strands, expression system with brows and
blush) · 128-column spring waterline with cross-column propagation, splash impulses on
entry/exit/spray · caustic bands and floor lensing · directional jets with drips,
mist, floor splats and a growing puddle · inward suction bubbles · fish with
sine-spine swimming, panic darts, hearts, sparkles and nuzzles · hit-stop on plug and
seal · screen shake, flash, vignette · night-to-sunrise palette across the whole room.

### Audio

Fully synthesised at runtime: one persistent bandpass noise bus carries *all* leak hiss
(so twelve leaks cost one node), a four-voice pad tracks tension and swaps chords by
wave, a heartbeat pulse speeds from 74 to 120 BPM with danger, and every event has its
own patch — suction pops, rubbery stretch groans, a pentatonic repair arpeggio that
climbs with your combo, pipe groans before a burst, and a major-chord sunrise swell.
Ducking keeps the important sounds on top. Nothing plays until you interact
(autoplay-safe), and 🔊 mutes everything.

## Files

```
index.html        markup, HUD, overlays
css/style.css     HUD, overlays, typography, reduced-motion rules
js/util.js        math, easing, seeded rng, world constants + all tuning in HT.CFG
js/audio.js       WebAudio synthesis
js/fx.js          particles, floating text, shake, hit-stop, rings
js/world.js       room, sky, tank, waterline simulation, glass, puddle
js/leaks.js       leaks: pressure, growth, cracks, jets, fear radius
js/bloopy.js      the blob: soft body, plugging, suction, stamina, face
js/fish.js        food pellets, fish AI, repair-bubble delivery
js/game.js        wave director, scoring, combo, crisis, secrets, render order
js/main.js        canvas sizing, input, HUD binding, main loop
```

```
js/selftest.js    dependency-free regression checks (see below)
```

All balance lives in `HT.CFG` in `js/util.js` if you want to make it meaner.

## Regression checks

Open the game with `?selftest=1` — from a server *or* straight off `file://`:

```
index.html?selftest=1
```

12 assertions run before you play, print to the console, land in
`window.HT_SELFTEST`, and render as a pass/fail panel in the corner. They cover the
plug invariant (a leak may only be flagged `plugged` while Bloopy is genuinely seated
in it — Bucket Brigade used to leave phantom plugs behind), blowout/seal release,
restart hygiene, the feeding boundary on both input paths, fear-radius scaling,
keyboard targeting, and that the opening grace ramp stays monotonic into the late game.

## Difficulty

Measured with a scripted bot at fixed reaction intervals, one full shift each:

| reaction | outcome | rank |
| --- | --- | --- |
| 0.9s | win, 86% water, 98% happy | **S** |
| 1.5s | win, 91% water, 70% happy | **A** |
| 1.8s | win, 12% water | **B** |
| 2.2s | tank runs dry | C |
| 4.0s | dry at ~2 min | C |
| no input | dry at ~73s | — |

The first ~13 seconds drain at 55% and the opening burst is delayed to 3.2s, so a new
player gets to read the tank before it starts costing them. That grace is fully gone by
13s and the late ramp was raised to compensate, so the top of the curve is unchanged.
