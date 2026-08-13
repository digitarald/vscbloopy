# SNACKWAVE FM

A standalone 75-second audiovisual instrument-game for the browser. Food sends visible sound waves through an underwater food court; fish sing when a wave reaches them; Bloopy acts as a draggable acoustic lens that bends and delays parts of each signal.

## Run

No build or dependencies are required. For reliable browser audio behavior, serve the folder locally:

```sh
cd snackwave
python3 -m http.server 8080
```

Open <http://localhost:8080>.

## Play

- Click a snack or press **1–5** to transmit its distinct wave.
- Drag and hold **Bloopy** inside a wave, then release to delay and cascade signals.
- Use the **arrow keys** to move Bloopy and **Space** to toggle a keyboard hold—even after clicking a snack button.
- Press **M** to mute and **R** to restart.
- The Motion control reduces ambient movement, particles, and ripple complexity.

Only three transmissions can be airborne at once, and channels recharge over 1.7 seconds. The visible, audible **TIDE** pulse makes timing bonuses controllable. Chords require three distinct pitch classes; a passive refraction scores ×1.35, rising to ×3 when the signal was deliberately held. Held notes also get a wider release window for playable cascades. The first broadcast includes a short, untimed lens demonstration.

The score also rewards consonant intervals, varied fish/snack sequences, and first-time pairings. At sign-off, a density-filtered melodic phrase is displayed with its real pitch contour and replayed. High score and accessibility preferences are stored locally.

There is one unlicensed frequency. The moon is not entirely decorative.

## Implementation

- Canvas 2D rendering with responsive high-DPI scaling
- Native WebAudio oscillators, filters, generated noise, dynamics, panning, and generated convolution reverb
- Pointer, touch, and keyboard controls with live-region announcements
- No fonts, images, libraries, network calls, or build tooling

## Validation

The shared scoring/input rules have a dependency-free regression check:

```sh
node validation.js
```

It compares modeled mash play with deliberate held-lens play and checks transmission capacity, distinct-pitch chords, and arrow/Space behavior from both canvas and snack-button focus.
