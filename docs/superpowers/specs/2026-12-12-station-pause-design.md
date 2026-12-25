# Station Pause / Unpause (warm-up + cool-down)

## Goal

On timed warm-up and cool-down stations, the athlete can freeze the countdown with **Pause** and continue with **Unpause** (same control, swapped label). Gaps between stations unchanged.

## Decisions

| Topic | Choice |
|-------|--------|
| Scope | Warm-up **and** cool-down stations (shared `startStationHold`) |
| Control | One bottom primary CTA; label **Pause** ↔ **Unpause** |
| Size | Button min width/height fits **Unpause** so layout does not jump |
| Gaps | No Pause on between-station rest |
| Work holds | Out of scope (separate Stop/log flow) |

## Behaviour

1. Running → show **Pause**. Tap → freeze hold tick (and side-switch tick if active); no further voice cues until resume.
2. Paused → show **Unpause**. Tap → resume from the same remaining seconds; cues continue for times not yet spoken.
3. Seconds stay visible while paused.
4. Forward swipe / finish while paused still ends the station.
5. **Change side** banner: Pause freezes that countdown too; Unpause continues it.
6. **Not for me** (warm-up) unchanged.

## UI

- Placement **A**: bottom primary button on the station stage (thumb reach), above quiet **Not for me** on warm-up.
- Cool-down: same Pause control; existing Finish/Skip chrome stays as today.

## Modules

- `src/ui/sessionWarmup.ts` — `pause()` / `resume()` on `WarmupTimerHandle`; skip ticks while paused
- `src/ui/sessionChalk.ts` — Pause/Unpause button markup (sized for Unpause)
- `src/ui/sessionView.ts` — wire click; track paused for repaint label
- `src/ui/sessionTypes.ts` — optional `stationPaused` flag for chalk
- Tests: runner pause/resume; chalk label; no tick while paused

## Out of scope

- Work-hold Pause (uses Stop/log)
- Pausing gap rest between stations
- Auto-pause on app background

## Acceptance

- [ ] Warm-up and cool-down stations show Pause while running
- [ ] Pause freezes countdown and cues; Unpause resumes
- [ ] Button footprint stable for Unpause label
- [ ] Side-switch countdown pauses/resumes with the station
- [ ] Gap rest unchanged
- [ ] Focused Vitest; PR to `dev`
