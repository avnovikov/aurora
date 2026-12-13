# Design: Progress level profile — +/- since last training day

**Status:** amended 2026-12-13 (#389)  
**Issue:** #377 (shipped), #389 (continuum + latest-day only)  
**Related:** `2026-11-17-progress-profile-history-design.md`, `2026-11-30-progress-profile-decay-design.md`

## Intent

On Progress → Level profile (“By pattern”), show how far the pattern moved on the **full ladder continuum** since the previous day that pattern’s tip voters were trained — but **only for patterns actually trained on the latest training day**. Skip pure historical decay / tip-reshuffle deltas for untouched patterns.

Worked example: after a squat session lifts continuum from 35% to 40%, the row reads `Squat · Beginner 60(+5)%` (label still shows within-tier %; `(±d)` is continuum points).

## Decisions

| Topic | Choice |
|-------|--------|
| Surface | Level profile rows only (`profileRowHtml`) |
| Label format | `{pattern} · {tierLabel} {withinPercent}({±delta})%` when delta ≠ 0; else `{pattern} · {tierLabel} {withinPercent}%` |
| Zero / missing | Omit `(±d)` when no prior day, delta is 0, or the pattern was **not** trained on the latest training day |
| Latest day gate | Most recent calendar day (on or before today) with any logged set; pattern counts as trained if any History set that day is an exercise of that pattern |
| Baseline day | Previous calendar day with a logged set on any of the pattern’s **current tip-voter** ids; skip empty days |
| Metric | **`continuumPercent`** (full novice→elite ladder), not within-tier % — so a tier drop reads negative |
| Aggregation | Same as Level profile: Body-weighted mean continuum of tip votes (`buildLevelProfile`, #393) |
| How computed | Replay History through end of baseline day → `buildLevelProfile`; `delta = now.continuumPercent − prior.continuumPercent` |
| Continuum bar | Unchanged — current percent only |
| Persistence | None — History is the source of truth |

## Behaviour

1. Build today’s Level profile as today (`collectProfileVotes` → `buildLevelProfile`).
2. For each pattern row, collect the exercise ids that vote for that pattern (same tip / cousin / decay rules as now).
3. From `loadHistory()`, find the latest calendar day **strictly before today** that contains a logged set for any of those exercise ids. If none, leave the label without a delta.
4. Build a synthetic memory map: for each exercise, `bestReps` = max `completedReps` over History sets with `loggedAt` on or before the end of that baseline day (and other fields needed so votes still form — reuse raise-only PB semantics; `lastSessionAt` capped to that day so Body decay matches “as of then”).
5. Run `buildLevelProfile` on that synthetic map (same `now` as the live pass, or a fixed “end of baseline day” — prefer **end of baseline day as `now`** so age weights match the historical moment).
6. `delta = current.continuumPercent − priorRow.continuumPercent` for the same `pattern`. If the pattern had no prior row (no votes then), omit the delta.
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
