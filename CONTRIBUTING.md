# Contributing

Bloopy Field Station is an experimental game-design archive. Contributions are
welcome when they preserve that spirit.

## Principles

- Keep existing games as history. Evolve an idea in a new sibling folder rather
  than overwriting a prior prototype.
- Prefer expressive systems and surprising interactions over familiar game
  templates.
- Do not turn developer activity, agent results, or absence into judgment,
  scores, guilt, or urgency.
- Keep every experience dependency-free and playable from a static host.
- Preserve keyboard access, reduced-motion behavior, and offline operation.
- Do not add analytics, trackers, external fonts, or runtime network requests.

## Local development

```bash
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>.

Before submitting a change, run the relevant self-tests documented in the
prototype's README and confirm there are no browser console errors.

## Licensing

By contributing, you agree that your contribution is licensed under the
repository's MIT License. Round Two's vendored Code - OSS pet artwork retains
its upstream notice in `round2/shared/vendor-notice.txt`.
