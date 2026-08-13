# AFTER HOURS — the second cabinet

A launcher for the three Round Two benches: **The Held Cause**, **Nightstone**,
and **Fold Orchard**. It is a quiet, dim card cabinet rather than a dashboard,
because a dashboard is the exact thing the house rule forbids.

```sh
cd round2
python3 -m http.server 8899
# then open http://127.0.0.1:8899/
```

No build step, no dependencies, no network. It uses `shared/` in place and
copies nothing.

---

## The house rule

> **Absence may author, never audit.**

Time you spend elsewhere is allowed to *make* things here. It is never allowed
to *measure* you. The launcher states the rule and then obeys it:

- no streak, score, rank or completion
- no play counts, no "last visited", no urgency
- nothing waiting for you when you return
- the shelf is ordered by **when a thing was made**, never by how many, how
  recently, or how long it has been

The self-test enforces this: it scans the rendered page for streak/count/
progress/last-visited surfaces, asserts there is no `<progress>`, `<meter>` or
`role="progressbar"`, and asserts **the shelf contains no digit at all**. Days
are rendered as words (`fourteen days of looking after things`) precisely so a
number can never start behaving like a counter.

---

## Retiring generation one's care streak

The Field Station at the repository root keeps a revivable care streak in
`localStorage['bloopy-field-station']`. A streak is an audit of absence, so
Round Two does not continue it — but deleting the record would be its own small
audit. Instead the launcher performs a **one-way, read-only commutation**.

| Key | Read | Written |
|---|---|---|
| `bloopy-field-station` (v1) | once, on first Round Two load | **never** |
| `bloopy-round2.v2` | every load | on first load only |
| `bloopy-round2.motion` | every load | when you change it |

On the first Round Two load, and only then:

1. read v1 and take `max(streak, revivable)` — the largest care ever shown,
   which is already how generation one parks a lapsed streak;
2. mint **exactly one** closed shelf card, `THE FIRST SEASON`, reading
   *"fourteen days of looking after things. Filed. Closed. Not continued."*;
3. write it under the new v2 key and **never read v1 again**, whatever it later
   says.

Details that matter:

- **`plays` is never migrated.** Per-game play counts are the purest audit
  artifact in generation one; they are dropped silently, not totalled.
- **Zero or absent state still mints a card** — *"a first season, unrecorded."*
  A new player and a lapsed player arrive at the same non-judgemental shelf.
- **Junk in v1** is treated as an unrecorded season rather than throwing.
- **Junk in v2** is repaired as an unrecorded season and *still does not
  re-read v1*, because falling back would break the one-way guarantee.
- The card carries no successor slot, so nothing about it can lapse.

Generation one keeps working, untouched. If you play it after commutation and
your streak grows, Round Two will not notice — verified in the browser by
setting v1 to `999` after commuting and confirming the shelf still reads
`fourteen`.

---

## Artifacts: only what is really stored

The shelf surfaces game artifacts **only where the existing format allows it
without inventing anything or printing a count**. That turned out to be one of
three:

| Bench | Persists | Surfaced? |
|---|---|---|
| The Held Cause | `heldcause*` → `{phase, keepsake:{name, id, …}}` | **Yes — the filing name**, when a case is sealed |
| Nightstone | `nightstone.v1.<seed>` → `{pressCount, giftCount}` | **No.** Counts only; the specimen's *name* is derived from the stone's seed at the bench, not stored. Printing the counts would be a forbidden counter, and recomputing the name would mean loading the game's core. |
| Fold Orchard | nothing | **No.** The pressing is made in the session and saved as an image. |

The two that cannot be surfaced get an honest card saying where the artifact
actually lives. Nothing is guessed at, and the launcher never writes to a game's
storage. The Held Cause key is matched by **prefix** rather than hard-coded,
because it has already been renamed once.

---

## Motion

One preference, persisted, applied here and forwarded onward.

- Defaults to your `prefers-reduced-motion` setting; an explicit choice wins.
- Stored in `localStorage['bloopy-round2.motion']` as `reduced` or `full`.
- Every outbound link carries it: `held-cause/?motion=reduced`.
- Under reduced motion the shared runtime swaps every sprite to a one-frame
  still, the lamp stops breathing, and the gesture sequences **stop advancing on
  their own** — a `STEP` button appears on each card instead, so the gesture is
  still fully readable without unrequested movement. Nothing is removed, only
  the motion.

All three benches consume `?motion=reduced|full` and forward it to the shared
pet runtime, so the cabinet preference remains authoritative after launch.

---

## The gesture showcase

Each card runs the bench's real gesture on a real pet, using the shared runtime
and only states that bench actually uses. The caption line names each beat as it
plays, so you read the gesture rather than just watch it.

| Bench | Beats | Length |
|---|---|---|
| The Held Cause | `sleep → waking → idle → buttonPress → cool` | ~12 s |
| Nightstone | `idle → buttonPress → love` | ~10 s |
| Fold Orchard | `idle → searching → falling → splat → cool` | ~9 s |

The self-test asserts every beat names a state that exists in
`BloopySprite.STATES`, that every gesture is between 5 and 15 seconds, and that
none opens on a one-shot state.

### Pet hygiene

Sprites are the real VS Code chat pet from `shared/`, at integer scale 2, inside
containers with **no `filter`, `transform`, `mix-blend-mode` or `opacity`** —
depth comes from `box-shadow` and layered gradients only. The viewing slots have
even fixed dimensions so centring lands on whole pixels. The self-test runs the
runtime's own `BloopySprite.auditRendering()` on every pet and fails on any
error.

---

## Test status

The **shared runtime** row is genuinely executed in the page on every load
(`shared/selftest.js`, 73 checks in a browser), as is a live run of two
`BloopyContract` checks. There is no fake async, no spinner, no invented green
tick.

The **three bench rows are a record kept by hand**, from real local runs, and
say so on the card. The launcher cannot run another page's Node suite, so it
prints the command instead of pretending. Update `RECORDED_SUITES` in
`launcher.js` when you re-run them.

---

## Self-test

```sh
node launcher.js                 # not a runner; use the line below
node -e "console.log(require('./launcher.js').selftest().filter(r=>!r.ok))"
```

or in the browser, which additionally runs the DOM checks:

```
http://127.0.0.1:8899/?selftest=1
```

**29 checks in the browser, 19 headless** (DOM checks skip in Node). Coverage:

- **commutation** — one keepsake from a live streak; larger of streak/revivable;
  zero state; absent v1; junk v1; **never writes v1**; v1 byte-identical
  afterwards; **never migrates plays**; idempotent and never re-reads v1;
  25 loads still one keepsake; junk v2 repairs without re-reading v1; the card
  carries no digits
- **motion** — stored beats system; junk falls back; hrefs forward exactly
  `reduced` or `full`
- **benches** — every beat is a real sprite state; 5–15 s; no one-shot opener
- **boot** — three benches with live pets; every link carries the preference;
  exactly one commuted season on the shelf
- **content rules** — no digit on the shelf; no streak/count/progress/
  last-visited surface; no progressbar or meter; one `h1` and full landmarks;
  the motion toggle is a real `aria-pressed` control
- **pet hygiene** — every pet passes `auditRendering` with zero errors, at an
  integer scale

---

## Files

```
index.html     the cabinet
launcher.css   after-hours palette, ruled index cards, filing tabs
launcher.js    commutation, motion, gesture sequencers, shelf, self-test
README.md      this
```

Nothing outside these four files was touched. `shared/`, the three benches, the
root launcher and the generation-one games are all unmodified.
