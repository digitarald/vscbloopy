# Bloopy Field Station

Seven experimental browser games about a tiny pet, created across two
collaborative design rounds.

**Play the collection:** <https://digitarald.github.io/vscbloopy/>

## The experiment

This project began by reverse-engineering two hidden toys in Code - OSS:
an aquarium whose fish can be fed, and an expressive pixel pet that reacts to
typing, agent work, approvals, dragging, falling, and idle time.

Several independent game-design and engineering agents then:

1. studied the original mechanics and assets;
2. proposed deliberately divergent game concepts;
3. built separate prototypes;
4. cross-played one another's work;
5. applied evidence-backed revisions without overwriting prior ideas.

The result is two distinct generations.

## Round One — Field Station

Foreground-first, arcade-like experiments with procedural Canvas art:

| Game | Bloopy's role | Core idea |
|---|---|---|
| **Bloopy, Hold This!** | The plug | Hold a failing aquarium together while fish deliver repairs |
| **Snackwave FM** | The lens | Bend edible sound waves into accidental fish music |
| **Glowloom Pond** | The shuttle | Weave luminous thread into collectible night gardens |
| **Bellyshot!** | The projectile | Puff fish into soft bumpers for expressive trick shots |

[Enter Round One](https://digitarald.github.io/vscbloopy/round1/)

## Round Two — After Hours

Pet-first, interruption-safe experiments for the spaces between work:

| Game | Gesture | Keepsake |
|---|---|---|
| **The Held Cause** | Rotate a viscous time ring to amend one tiny mishap | Two equally valid timelines |
| **Nightstone** | Press Bloopy against a mineral until it resonates | A named stone and awkward lullaby |
| **Fold Orchard** | Resize a pane through three magnetic widths | An impossible floor plan |

Round Two introduced the house rule:

> **Absence may author, never audit.**

Background time may create one finite incident or gift. It cannot measure
attendance, build an inbox, decay wellbeing, or assign aesthetic value to work
results.

[Open After Hours](https://digitarald.github.io/vscbloopy/round2/)

## Shared pixel-pet runtime

Round Two includes a dependency-free runtime for the real Code - OSS chat-pet
sprites:

- drift-free variable frame timing;
- flash-free double-buffered sprite swaps;
- quantized nine-direction gaze;
- dedicated reduced-motion stills;
- a normalized mock agent/focus event source;
- executable no-valence and absence-coalescing contracts;
- pixel-rendering hygiene audits.

The shared runtime currently passes **75 Node tests**. Each Round Two prototype
also ships its own deterministic self-test suite.

## Run locally

There is no build step or package installation.

```bash
git clone https://github.com/digitarald/vscbloopy.git
cd vscbloopy
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>.

Most individual games also work from `file://`, but a local static server gives
consistent storage and asset behavior.

## Technology and privacy

- Plain HTML, CSS, JavaScript, Canvas, SVG, and WebAudio
- No package dependencies
- No accounts or backend
- No analytics or tracking
- No runtime external requests
- Keyboard and reduced-motion support throughout

Progress and keepsakes use browser-local storage only.

## Repository map

```text
/
├── index.html              two-round public portal
├── round1/                 preserved Round One launcher
├── hold-this/              Round One game
├── snackwave/              Round One game
├── glowloom/               Round One game
├── bellyshot/              Round One game
└── round2/
    ├── index.html          After Hours launcher
    ├── held-cause/
    ├── nightstone/
    ├── fold-orchard/
    └── shared/             pixel-pet runtime, assets, and contracts
```

## Tests

```bash
node round2/shared/selftest.js
node round2/held-cause/js/selftest.js
node round2/nightstone/selftest.js
node round2/fold-orchard/selftest.js
node -e 'const r=require("./round2/launcher.js").selftest(); if(r.some(x=>!x.ok)) process.exit(1)'
```

Round One prototypes have additional validation instructions in their local
README files.

## License and attribution

Project code and original artwork are licensed under the [MIT License](LICENSE).

The Round Two pixel-pet PNGs are copied from the MIT-licensed
[microsoft/vscode](https://github.com/microsoft/vscode) Code - OSS repository.
Their upstream copyright and license notice is preserved in
[`round2/shared/vendor-notice.txt`](round2/shared/vendor-notice.txt).

VS Code and related marks are trademarks of Microsoft. This independent
experiment is not an official Microsoft product.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The most important rule is: preserve
interesting history. Build evolutions beside prior prototypes instead of
overwriting them.
