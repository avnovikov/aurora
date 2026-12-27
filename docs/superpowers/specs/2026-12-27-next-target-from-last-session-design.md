# Next target from the last session

**Issues:** #464 (moves stay on their slot), #462 (average + 1, two sessions at the cap, next level), #459 (targets, planned next to actual), #460 (Progress scores)

## Why

The planner dosed a move from the bottom of the athlete's level minus reps in reserve. After 10 / 10 / 9 Australian chin-ups it asked for 3 × 7, and nothing raised it. The log stored the reps the athlete set on screen as the plan, so a short session looked like a success.

## Decisions

| Topic | Choice |
|---|---|
| Plan and actual | A logged set keeps the plan's target. History shows "plan 7" for sessions that kept it; older ones stay silent |
| Plan met on every set | The average + 1, rounded to a whole rep: 10 / 8 / 9 → 10, 10 / 9 / 7 → 10, 16 / 20 / 25 → 21 |
| Plan not met | As much as last time, rounded up to equal sets: 4 / 5 → 5 |
| Ceiling | The level's existing rep cap (`doseCaps.ts`). Sets already above it are repeated, not lowered |
| Moving up | A new harder move waits until every set reached the cap in two sessions in a row, both meeting the plan. One very good set no longer skips this. A harder move the athlete already trains stays. Without a session in the last 42 days an old result does not count; a level set by hand on the move does (#464) |
| Which move | A slot keeps its move from session to session. It is swapped only for a sore joint or joint history, missing equipment, an exclusion, or a move already used that day (#464) |
| Next level | The work screen shows the next level's reps beside the best ("PB 10 reps · 13 for Intermediate"). It is a goal, never the target. Not shown for holds and guarded steps |
| Age | After 42 days without the move the Library dose applies (`RETEST_AFTER_DAYS`) |
| Not covered | Holds, guarded skill steps, pinned slots (Joint care), light and deload days. Light and deload days do not become the last session |
| Existing athletes | Last sessions are read from History once, at the first start |

One more rep at a time is coaching convention, not a measured optimum. The caps and reserve keep their sources in `doseCaps.ts`.

### Evidence checked for #462

- **ACSM 2009** (Ratamess, MSSE 41:687, read in full text): add 2–10% load when the athlete does 1–2 reps over the target on two consecutive sessions. It speaks of load; applying it to a harder variation is our reading. ACSM published an update in 2026 that we could not open.
- **Kotarsky 2018**, push-ups: 3 × 6 up to 3 × 8, then a harder variation after two sessions in a row. Read in a secondary summary (House of Hypertrophy), not the paper.
- **Plotkin 2022** (PeerJ 10:e14142, abstract): adding reps worked about as well as adding load over 8 weeks. The step per session was not found.
- No study found compares +1 with +2 or +3 reps.
- **"Next level − 3" was not used as the target.** The 3 is reps in reserve, and the gaps between levels are uneven: a bodyweight mid row would go from 9 to 20.

## Moves stay on their slot (#464)

Three variety rules replaced moves that were still being built, and the replacement started low: no repeats on two days of the same kind in a row (#18), no C-day repeats of A or B (#353), and one never-logged move per workout (#428). All three are removed. A block still differs by day, because the generator picks different moves for A, B and C. New moves now come from progression, from a new block, or from the athlete's own swap.

## Progress scores

- The change since the last training day compares History with History, and shows gains only. Bests never go down, so a lower score means another move now speaks for the pattern.
- Adductor care (Copenhagen) stays under hinge for planning but no longer counts in the Hinge score.
- Bests from imported workouts were lowered for their age at import. That stays (decided 2026-12-27).
