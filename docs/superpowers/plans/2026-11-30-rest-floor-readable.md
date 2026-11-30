# Plan: rest screen readable from the floor (#318)

Spec: `docs/superpowers/specs/2026-11-30-rest-floor-readable-design.md`. Test first for each step; run `npx vitest run tests/ui tests/doodles` after each.

1. **Tight doodle crop.** Test: `tightViewBox(spec)` is never wider than `specViewBox(spec)`, equals it for wide drawings, and is narrower for a standing figure; `doodleMarkup(id, title, { tight: true })` carries that viewBox. Implement in `renderSvg.ts` / `doodleMarkup.ts` (cached per spec).
2. **Rest hero.** Test: phase `h1`, seconds, then a row with `.rest-next-move` (name, no "next"), `.rest-next-set` ("Set 2 of 4", work rest only), and the tight, `aria-hidden` doodle; cue `role=status`. Update pinned tests in `sessionScreen`, `sessionTransition`, `sessionStationSwipe`, `sessionRestA11y`, and e2e helpers (`restNextLine`, `GAP_PREFIX`).
3. **Rest bar.** Test: on work rest the bar holds the stepper (group labelled "Next set reps", "reps"/"s" unit), then Start set N, then "or swipe left"; gaps hold Start now + hint; the stage has no stepper.
4. **Pulse chip after warm-up.** Test: chip present on warm-up stations and gaps; absent on work, rest and cool-down; Strap present everywhere.
5. **Header during rest.** Test: `main` has `session--rest` on rest; block line has no "next …" on rest, keeps it on work.
6. **Timer.** Tests (fake timers, happy-dom): go-on line sets `data-rest-go-on` on the root, extension line clears it, `clear()` clears it; stepper buttons disabled at ≤5 s and re-enabled after an extension.
7. **CSS.** Sizes, reserved two-line cue, go-on swap, muted header, doodle stroke. Check with a Playwright screenshot at Pixel 7; full Vitest, tsc (TS 6), ESLint, e2e.
