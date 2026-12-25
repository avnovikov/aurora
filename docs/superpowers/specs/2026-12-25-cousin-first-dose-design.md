# Cousin first-time dose (option 1)

**Status:** locked for implementation  
**Date:** 2026-12-25  
**Issue:** #429

## Intent

When a work move has no own training log, do not open on the blank beginner table. Borrow a skill tier and a capacity from Body-fresh same-ladder cousins, then subtract the tier RIR. Own logged history still wins. Do not apply beginner `REP_CAP` / hold dose caps on this path.

## When it applies

The target has **no logged training signal** (`bestReps`, `loggedTier`, or session counts). Declared / plan tiers alone do not count as a log.

Then `applySkillDoseForContext` looks for usable cousins. If none, keep the current first-time path (easier-step when it applies, otherwise capped `applySkillDose`).

Own log → current path, including easier-step (#373).

## Cousins

Same family ladder, excluding the target. A cousin is usable when:

- memory is Body-fresh (`isBodyFresh` / `PROFILE_VOTE_MIN_WEIGHT`)
- same effort as the target (reps with reps, holds with holds)
- `decayedBestReps` and standards are present

## Level

1. Median cousin skill tier (`bodyFreshEvidenceTier`, else inferred from decayed best). Even counts use the lower median.
2. Compare the target’s ladder rank to the median cousin rank (same lower-median rule).
3. Harder target → step the median tier down one. Easier target → step up one. Same rank → keep. Clamp at novice / elite.

## Capacity and working dose

For each cousin, `decayedBestReps / standards[cousinTier]`. Average those fractions. Map onto `target.standards[chosenTier]`.

Working reps/seconds = `max(1, round(capacity) − rirForTier(...))`. Skip dose caps. Keep the Library prescription clamp.

## Out of scope

Warm-up reorder, rest go-on timing.
