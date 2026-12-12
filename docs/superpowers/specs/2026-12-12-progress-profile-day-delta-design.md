# Design: Progress level profile — +/- since last training day

**Status:** approved for implementation (2026-12-12)  
**Issue:** #377  
**Related:** `2026-11-17-progress-profile-history-design.md`, `2026-11-30-progress-profile-decay-design.md`

## Intent

On Progress → Level profile (“By pattern”), show how far the within-tier percent moved since the last day the athlete trained that pattern. The row already shows `Pattern · Tier n%`; extend it to `Pattern · Tier n(+d)%` when a prior training day exists and the percent changed.

Worked example: after a squat session lifts the pattern from 56% to 58% through Beginner, the row reads `Squat · Beginner 58(+2)%`.

## Decisions

| Topic | Choice |
|-------|--------|
| Surface | Level profile rows only (`profileRowHtml`) |
| Label format | `{pattern} · {tierLabel} {withinPercent}({±delta})%` when delta ≠ 0 and a baseline exists; else keep `{pattern} · {tierLabel} {withinPercent}%` |
| Zero / missing | Omit `(±d)` when there is no prior training day for that pattern, or when `delta === 0` |
| Baseline day | Previous **calendar day** (device local timezone) that logged at least one set on an exercise that contributes to that pattern’s profile votes; skip empty days |
| Metric | Same `withinPercent` as today’s Level profile (`buildLevelProfile` / weighted mean at median tier) |
| How computed | Replay History: rebuild per-exercise `bestReps` as of end of the baseline day, run the same profile pipeline, `delta = now.withinPercent − prior.withinPercent` |
| Tier change | If the pattern’s tier label changed since the baseline day, still show `(±d)` against the **current** row’s within-% (no “from Beginner” chrome in v1) |
| Continuum bar | Unchanged — current percent only |
| Persistence | None — History is the source of truth |

## Behaviour

1. Build today’s Level profile as today (`collectProfileVotes` → `buildLevelProfile`).
2. For each pattern row, collect the exercise ids that vote for that pattern (same tip / cousin / decay rules as now).
3. From `loadHistory()`, find the latest calendar day **strictly before today** that contains a logged set for any of those exercise ids. If none, leave the label without a delta.
4. Build a synthetic memory map: for each exercise, `bestReps` = max `completedReps` over History sets with `loggedAt` on or before the end of that baseline day (and other fields needed so votes still form — reuse raise-only PB semantics; `lastSessionAt` capped to that day so Body decay matches “as of then”).
5. Run `buildLevelProfile` on that synthetic map (same `now` as the live pass, or a fixed “end of baseline day” — prefer **end of baseline day as `now`** so age weights match the historical moment).
6. `delta = current.withinPercent − priorRow.withinPercent` for the same `pattern`. If the pattern had no prior row (no votes then), omit the delta.
7. Render the label with `(±delta)` only when `delta !== 0`.

## Modules

| Area | Change |
|------|--------|
| `src/progress/profileDayDelta.ts` (new) | Baseline day lookup, memory replay through a day, per-pattern delta map |
| `src/progress/levelProfile.ts` | Optional `deltaPercent` on `PatternProfileRow` (or compose in the view from the helper) |
| `src/ui/progressView.ts` | Format label with `(±d)` |
| `src/session/history.ts` | Read-only `loadHistory()` — no schema change |
| Tests | Prior day +2; skip empty days; omit when no prior; omit when 0; tier change still shows delta; no History → no delta |

## Out of scope

- Weak-links / “What to clear next” deltas
- Snapshot storage or Dependabot-style caching
- Continuum bar annotations
- Cross-tier narrative (“from Beginner”)
- Changing profile tip / cousin / decay rules

## Acceptance criteria

- [ ] GitHub issue + worktree from `origin/dev`; PR to `dev`
- [ ] Level profile shows `Tier n(+d)%` / `Tier n(-d)%` after a later training day moves within-%
- [ ] Rest days between sessions do not become the baseline
- [ ] No prior training day → unchanged label (no `(±0)` or empty parens)
- [ ] Unchanged percent → no `(±0)`
- [ ] Focused Vitest coverage for the replay helper and Progress label formatting
- [ ] `npm run smell` clean
