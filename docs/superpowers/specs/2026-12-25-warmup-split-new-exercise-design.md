# Warm-up split and one new work exercise

Status: approved for implementation. Issue #428.

## Goal

A warm-up or cool-down hold prescription currently expands into back-to-back repeats of the same station (round 1 then round 2). Split those repeats so the same exercise is not done one after another when another station can sit between. Each planned workout also includes at least one work move the athlete has never logged, when a safe alternate exists.

## Warm-up and cool-down order

`buildWarmupView` (and `buildCooldownView`, which shares it) still expands hold prescriptions into timed steps. After expansion, reorder within each RAMP phase:

- One round is the unit: a single hold, or left then right of one per-side station.
- Left and right of the same round stay adjacent (a side switch, not a second set).
- Round 2 of a station is placed on a later pass through that phase, not immediately after round 1, when another station in the same phase still has a round left.
- Phases stay in RAMP order. Cool-down is not mixed into the warm-up.
- Gaps are recalculated with `withWarmupGaps`. Same-station left/right keep the 5 s side-switch gap.

A lone station, or leftover rounds after every other station in the phase is done, may still sit next to itself.

Mid-warm-up "Not for me" rewrites treat every remaining step of an exercise as one station even when rounds were split, then re-apply the same reorder on the rewritten tail.

## One never-logged work move

> Removed by #464: the swap replaced moves that were still being built.

After work slots are planned, if every work item already has a training log (`hasTrainingSignal` or `bestReps`), swap one eligible unpinned slot to a never-logged move:

- Same slot pattern, owned equipment, safe for joint history and today's pain joints.
- Not already used today, not harder than the planned move.
- Prefer a same-family unused easier-or-same move.

If the plan already contains a never-logged work move, leave it. If no safe alternate exists, keep the original plan and do not throw.

## Out of scope

Cousin dosing, rest go-on timing, and changing `stationSetProgress` labels for split rounds.
