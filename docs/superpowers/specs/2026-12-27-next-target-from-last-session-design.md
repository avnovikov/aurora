# Next target from the last session

**Issues:** #459 (targets, planned next to actual), #460 (Progress scores)

## Why

The planner dosed a move from the bottom of the athlete's level minus reps in reserve. After 10 / 10 / 9 Australian chin-ups it asked for 3 × 7, and nothing raised it. The log stored the reps the athlete set on screen as the plan, so a short session looked like a success.

## Decisions

| Topic | Choice |
|---|---|
| Plan and actual | A logged set keeps the plan's target. History shows "plan 7" for sessions that kept it; older ones stay silent |
| Plan met on every set | The smallest equal target that adds up to more than last time: 10 / 8 / 9 → 10, 10 / 9 / 7 → 9 |
| Plan not met | As much as last time, rounded up to equal sets: 4 / 5 → 5 |
| Ceiling | The level's existing rep cap (`doseCaps.ts`). Sets already above it are repeated, not lowered |
| Moving up | A new harder move waits until every set reaches the cap, or a best shows mastery as before, and the last session met the plan. A harder move the athlete already trains stays |
| Age | After 42 days without the move the Library dose applies (`RETEST_AFTER_DAYS`) |
| Not covered | Holds, guarded skill steps, pinned slots (Joint care), light and deload days. Light and deload days do not become the last session |
| Existing athletes | Last sessions are read from History once, at the first start |

One more rep at a time is coaching convention, not a measured optimum. The caps and reserve keep their sources in `doseCaps.ts`.

## Progress scores

- The change since the last training day compares History with History, and shows gains only. Bests never go down, so a lower score means another move now speaks for the pattern.
- Adductor care (Copenhagen) stays under hinge for planning but no longer counts in the Hinge score.
- Bests from imported workouts were lowered for their age at import. That stays (decided 2026-12-27).
