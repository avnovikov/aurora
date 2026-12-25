# Easier-step dose (B day / below working step) — design

**Status:** approved for implementation (2026-12-12)  
**Date:** 2026-12-12  
**Issue:** #373

## Intent

When the planner picks a move **easier than** the athlete’s working step on that ladder (B day, variety, soft fallback), dose it as **one skill tier below** the athlete’s level — not as a beginner “baby” dose on that easy move’s own difficulty. Skip **`REP_CAP` / hold dose caps** on this path so table − RIR can stand (e.g. Supported Split advanced → 26, Glute march advanced → 53).

## Athlete tier (before stepping down)

`max` of:

1. **Plan level** (when set; dose default, not clamped by the easy move’s catalogue `difficulty`)
2. **Working-step tier** on the same ladder — `effectiveSkillTier` on the working-step move, only if that memory is **Body-fresh** (`sessionAgeWeight(lastSessionAt) ≥ PROFILE_VOTE_MIN_WEIGHT`)
3. **Evidence on the easier move** with **decayed PB**:
   - `effectiveBest = floor(bestReps × sessionAgeWeight(days since lastSessionAt))` (requires `lastSessionAt`)
   - Infer tier from `effectiveBest`; also use tested tiers on that move only when Body-fresh

Then **dose tier** = `stepDown(athleteTier)` (stay novice if already novice).

## When it applies

Prescribed move shares a ladder with a computable **working step**, and the move’s **rank &lt; working-step rank**. Otherwise today’s `applySkillDose` (RIR + dose caps) unchanged.

## Out of scope

- Changing displayed PB (stored best stays on the work screen)
- Changing Body Overall / Progress vote math (reuse `sessionAgeWeight` only)
- Unpinning / light-day / deload multipliers (still apply after skill dose as today)

## Acceptance

- Elite + fresh Hip Thrust tip, B-day Glute bridge march → advanced dose ~53 (no cap)
- Elite + fresh squat tip, B-day Supported Split Squat → advanced dose ~26 (no cap)
- Same-rank / working-step moves still use REP_CAP
- Stale working-step tip does not keep athlete tier elite for this boost
